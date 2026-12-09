import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import {
  addPeriod,
  calculateInvoiceDate,
  ensureRecurringTransactions,
  getOrCreateInvoice,
  recalculateInvoices,
  splitStatusFrom,
  TX_OPTIONS,
} from '@/lib/invoice-utils';
import { installmentShare, roundMoney, sumMoney } from '@/lib/money';
import { utcDateOnly } from '@/lib/date-utils';
import {
  errorResponse,
  parseDateOnly,
  parseEnum,
  parseId,
  parseIntInRange,
  parseMoney,
  parseSplits,
  parseString,
  requireString,
  ValidationError,
  type SplitInput,
} from '@/lib/validation';
import { assertOwnership } from '@/lib/ownership';
import { EDIT_SCOPES, MAX_INSTALLMENTS } from '@/lib/constants';

/** Multiplica (ou divide) os valores das divisões, arredondando para centavos. */
function scaleSplits(splits: SplitInput[], factor: number): SplitInput[] {
  return splits.map((s) => ({ debtorId: s.debtorId, amount: roundMoney(s.amount * factor) }));
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();

    const { id } = await params;
    const body = await request.json();

    const transaction = await prisma.transaction.findFirst({
      where: { id, userId: user.userId },
      include: {
        installments: { include: { splits: true } },
        splits: true,
      },
    });

    if (!transaction) {
      return NextResponse.json({ success: false, error: 'Transação não encontrada' }, { status: 404 });
    }

    const description = requireString(body.description, 'Descrição', 200);
    const amountInput = parseMoney(body.amountTotal, 'Valor');
    const cardId = parseId(body.cardId, 'Cartão');
    const categoryId = parseId(body.categoryId, 'Categoria');
    const notes = parseString(body.notes, 'Observações', { max: 1000, required: false }) ?? null;
    const splitsInput = parseSplits(body.splits, amountInput);
    const purchaseDateInput = body.purchaseDate ? parseDateOnly(body.purchaseDate, 'Data da compra') : null;
    const isInstallmentLevelValues = body.isInstallmentLevelValues === true;
    const installmentIdInput = typeof body.installmentId === 'string' && body.installmentId ? body.installmentId : null;

    const { card } = await assertOwnership(user.userId, {
      cardId,
      categoryId,
      debtorIds: splitsInput.map((s) => s.debtorId),
      allowInactiveCardId: transaction.cardId,
    });

    const isRecurring = transaction.recurrenceType !== 'none';
    const isInstallments = transaction.recurrenceType === 'installments';
    const isFixed = transaction.recurrenceType === 'fixed' || transaction.recurrenceType === 'fixed_ended';

    if (isInstallments && cardId !== transaction.cardId) {
      throw new ValidationError('Não é possível alterar o cartão de uma transação parcelada');
    }
    const period = transaction.recurrencePeriod || 'monthly';
    const dbStart = transaction.installmentStart || 1;
    const scope = isRecurring ? parseEnum(body.editScope, 'Escopo da edição', EDIT_SCOPES) : 'all';

    // Posição (em períodos) de uma parcela em relação à data base da transação.
    const stepsOf = (installmentNumber: number) => (isFixed ? installmentNumber - 1 : installmentNumber - dbStart);

    // Valor e divisões referentes a parcelas anteriores a `installmentStart` (quando a compra começou já em andamento).
    const existingInstallmentsSum = sumMoney(transaction.installments.map((i) => i.amount));
    const preStartAmount = dbStart > 1 ? roundMoney(transaction.amountTotal - existingInstallmentsSum) : 0;
    const preStartSplitOf = (debtorId: string) => {
      if (dbStart <= 1) return 0;
      const oldTxSplit = transaction.splits.find((s) => s.debtorId === debtorId)?.amount ?? 0;
      const oldInstSplitSum = sumMoney(
        transaction.installments.map((i) => i.splits.find((s) => s.debtorId === debtorId)?.amount ?? 0)
      );
      return roundMoney(oldTxSplit - oldInstSplitSum);
    };

    // ------------------------------------------------------------------ TODAS
    if (scope === 'all') {
      const newCount = isInstallments && body.installmentsCount !== undefined
        ? parseIntInRange(body.installmentsCount, 'Quantidade de parcelas', 1, MAX_INSTALLMENTS)
        : transaction.installmentsCount;
      const startInput = isInstallments && body.installmentStart !== undefined
        ? parseIntInRange(body.installmentStart, 'Parcela inicial', 1, newCount)
        : dbStart;
      if (dbStart > newCount) {
        throw new ValidationError('A quantidade de parcelas não pode ser menor que a parcela inicial');
      }

      let finalAmountTotal = amountInput;
      let finalSplits = splitsInput;
      if (isInstallmentLevelValues && isInstallments) {
        finalAmountTotal = roundMoney(amountInput * newCount);
        finalSplits = scaleSplits(splitsInput, newCount);
      }

      // Se o usuário mudou "qual parcela é esta", a data base da compra é recuada/avançada.
      let basePurchaseDate = purchaseDateInput ?? new Date(transaction.purchaseDate);
      if (isInstallments && startInput !== dbStart) {
        basePurchaseDate = addPeriod(basePurchaseDate, period, -(startInput - dbStart));
      }
      const newStart = dbStart;

      const sortedExisting = [...transaction.installments].sort((a, b) => a.installmentNumber - b.installmentNumber);
      const loopStart = isFixed ? 1 : newStart;
      const loopEnd = isFixed ? sortedExisting.length : newCount;

      await prisma.$transaction(async (db) => {
        await db.transaction.update({
          where: { id },
          data: {
            description,
            categoryId,
            cardId,
            notes,
            amountTotal: finalAmountTotal,
            installmentsCount: newCount,
            installmentStart: newStart,
            purchaseDate: basePurchaseDate,
          },
        });

        await db.transactionSplit.deleteMany({ where: { transactionId: id } });
        if (finalSplits.length > 0) {
          await db.transactionSplit.createMany({
            data: finalSplits.map((s) => ({ transactionId: id, debtorId: s.debtorId, amount: s.amount })),
          });
        }

        const affectedInvoiceIds = new Set<string>();

        for (let i = loopStart; i <= loopEnd; i++) {
          const amount = isFixed ? finalAmountTotal : installmentShare(finalAmountTotal, newCount, i);
          const instDate = addPeriod(basePurchaseDate, period, isFixed ? i - 1 : i - newStart);
          const { referenceMonth, referenceYear, closingDate, dueDate } = calculateInvoiceDate(
            instDate, card.closingDay, card.dueDay
          );
          const invoice = await getOrCreateInvoice(
            user.userId, cardId, referenceMonth, referenceYear, closingDate, dueDate, db
          );
          affectedInvoiceIds.add(invoice.id);
          const newStatus = invoice.status === 'paid' ? 'paid' : 'pending';

          const existing = sortedExisting[i - loopStart];
          let instId: string;
          let preserved = new Map<string, { paid: boolean; paidAt: Date | null }>();

          if (existing) {
            instId = existing.id;
            preserved = splitStatusFrom(existing.splits);
            if (existing.invoiceId) affectedInvoiceIds.add(existing.invoiceId);
            await db.transactionInstallment.update({
              where: { id: instId },
              data: {
                installmentNumber: i,
                amount,
                cardId,
                invoiceId: invoice.id,
                dueMonth: referenceMonth,
                dueYear: referenceYear,
                // Mantém o status se continuar na mesma fatura; se mudou de fatura, segue a fatura nova.
                status: existing.invoiceId === invoice.id ? existing.status : newStatus,
              },
            });
          } else {
            const created = await db.transactionInstallment.create({
              data: {
                userId: user.userId,
                cardId,
                transactionId: id,
                invoiceId: invoice.id,
                installmentNumber: i,
                amount,
                dueMonth: referenceMonth,
                dueYear: referenceYear,
                status: newStatus,
              },
            });
            instId = created.id;
          }

          // Recria as divisões preservando quem já pagou (antes, tudo voltava para "pendente").
          await db.installmentSplit.deleteMany({ where: { installmentId: instId } });
          if (finalSplits.length > 0) {
            await db.installmentSplit.createMany({
              data: finalSplits.map((split) => {
                const status = preserved.get(split.debtorId);
                return {
                  installmentId: instId,
                  debtorId: split.debtorId,
                  amount: isFixed ? split.amount : installmentShare(split.amount, newCount, i),
                  paid: status?.paid ?? false,
                  paidAt: status?.paidAt ?? null,
                };
              }),
            });
          }
        }

        // Remove parcelas que sobraram se a quantidade diminuiu.
        const expected = loopEnd - loopStart + 1;
        const toDelete = sortedExisting.slice(Math.max(expected, 0));
        for (const inst of toDelete) {
          if (inst.invoiceId) affectedInvoiceIds.add(inst.invoiceId);
        }
        if (toDelete.length > 0) {
          await db.transactionInstallment.deleteMany({ where: { id: { in: toDelete.map((i) => i.id) } } });
        }

        await recalculateInvoices(affectedInvoiceIds, db);
      }, TX_OPTIONS);

      await ensureRecurringTransactions(user.userId, { force: true });
      return NextResponse.json({ success: true });
    }

    const selectedMonth = body.selectedMonth !== undefined
      ? parseIntInRange(body.selectedMonth, 'Mês selecionado', 1, 12)
      : undefined;
    const selectedYear = body.selectedYear !== undefined
      ? parseIntInRange(body.selectedYear, 'Ano selecionado', 2000, 2100)
      : undefined;

    if (!installmentIdInput && (selectedMonth === undefined || selectedYear === undefined)) {
      throw new ValidationError('Parcela ou mês de referência não informado');
    }

    // ------------------------------------------------------------- SÓ ESTA
    // Nunca cria outra transação: atualiza a parcela no lugar mantendo o mesmo ID de transação.
    if (scope === 'only_this') {
      const target = installmentIdInput
        ? transaction.installments.find((inst) => inst.id === installmentIdInput)
        : transaction.installments.find((inst) => inst.dueMonth === selectedMonth && inst.dueYear === selectedYear);
      if (!target) {
        return NextResponse.json({ success: false, error: 'Parcela não encontrada para o mês selecionado' }, { status: 404 });
      }

      const defaultInstDate = addPeriod(transaction.purchaseDate, period, stepsOf(target.installmentNumber));
      const instPurchaseDate = purchaseDateInput ?? defaultInstDate;

      let newAmount = amountInput;
      let newSplits = splitsInput;
      if (isInstallments && !isInstallmentLevelValues) {
        newAmount = roundMoney(amountInput / transaction.installmentsCount);
        newSplits = scaleSplits(splitsInput, 1 / transaction.installmentsCount);
      }

      const otherInstallments = transaction.installments.filter((i) => i.id !== target.id);
      const allSameCard = otherInstallments.every((i) => i.cardId === cardId);
      const candidateBase = addPeriod(instPurchaseDate, period, -stepsOf(target.installmentNumber));
      const sameMonthAsBase =
        candidateBase.getUTCFullYear() === transaction.purchaseDate.getUTCFullYear() &&
        candidateBase.getUTCMonth() === transaction.purchaseDate.getUTCMonth();
      const updatedTxPurchaseDate =
        otherInstallments.length === 0
          ? candidateBase
          : utcDateOnly(instPurchaseDate) !== utcDateOnly(defaultInstDate) && sameMonthAsBase
            ? candidateBase
            : transaction.purchaseDate;

      await prisma.$transaction(async (db) => {
        const affectedInvoiceIds = new Set<string>();
        if (target.invoiceId) affectedInvoiceIds.add(target.invoiceId);

        const { referenceMonth, referenceYear, closingDate, dueDate } = calculateInvoiceDate(
          instPurchaseDate,
          card.closingDay,
          card.dueDay
        );
        const invoice = await getOrCreateInvoice(
          user.userId,
          cardId,
          referenceMonth,
          referenceYear,
          closingDate,
          dueDate,
          db
        );
        affectedInvoiceIds.add(invoice.id);
        const newStatus = invoice.status === 'paid' ? 'paid' : 'pending';
        const preserved = splitStatusFrom(target.splits);

        await db.transactionInstallment.update({
          where: { id: target.id },
          data: {
            amount: newAmount,
            cardId,
            invoiceId: invoice.id,
            dueMonth: referenceMonth,
            dueYear: referenceYear,
            status: target.invoiceId === invoice.id ? target.status : newStatus,
          },
        });

        await db.installmentSplit.deleteMany({ where: { installmentId: target.id } });
        if (newSplits.length > 0) {
          await db.installmentSplit.createMany({
            data: newSplits.map((s) => {
              const st = preserved.get(s.debtorId);
              return {
                installmentId: target.id,
                debtorId: s.debtorId,
                amount: s.amount,
                paid: st?.paid ?? false,
                paidAt: st?.paidAt ?? null,
              };
            }),
          });
        }

        // Atualiza metadados na mesma transação (mesmo ID). Em parcelados, recalcula o total somando as parcelas.
        const updatedAmountTotal = isInstallments
          ? sumMoney([preStartAmount, newAmount, ...otherInstallments.map((i) => i.amount)])
          : otherInstallments.length === 0
            ? newAmount
            : transaction.amountTotal;

        await db.transaction.update({
          where: { id },
          data: {
            description,
            categoryId,
            notes,
            cardId: allSameCard ? cardId : transaction.cardId,
            purchaseDate: updatedTxPurchaseDate,
            amountTotal: updatedAmountTotal,
          },
        });

        if (isInstallments) {
          const debtorIds = new Set([
            ...transaction.splits.map((s) => s.debtorId),
            ...newSplits.map((s) => s.debtorId),
            ...otherInstallments.flatMap((i) => i.splits.map((s) => s.debtorId)),
          ]);
          const splitRows = [...debtorIds]
            .map((debtorId) => {
              const instSum = sumMoney([
                newSplits.find((s) => s.debtorId === debtorId)?.amount ?? 0,
                ...otherInstallments.map((i) => i.splits.find((s) => s.debtorId === debtorId)?.amount ?? 0),
              ]);
              const amount = instSum === 0 ? 0 : sumMoney([preStartSplitOf(debtorId), instSum]);
              return { transactionId: id, debtorId, amount };
            })
            .filter((r) => r.amount !== 0);
          await db.transactionSplit.deleteMany({ where: { transactionId: id } });
          if (splitRows.length > 0) await db.transactionSplit.createMany({ data: splitRows });
        } else if (otherInstallments.length === 0) {
          await db.transactionSplit.deleteMany({ where: { transactionId: id } });
          if (newSplits.length > 0) {
            await db.transactionSplit.createMany({
              data: newSplits.map((s) => ({ transactionId: id, debtorId: s.debtorId, amount: s.amount })),
            });
          }
        }

        await recalculateInvoices(affectedInvoiceIds, db);
      }, TX_OPTIONS);

      await ensureRecurringTransactions(user.userId, { force: true });
      return NextResponse.json({ success: true });
    }

    // ------------------------------------------------------- DESTA EM DIANTE
    // Nunca divide a transação em duas: atualiza as parcelas >= âncora no lugar e mantém o mesmo ID.
    const anchor = installmentIdInput
      ? transaction.installments.find((inst) => inst.id === installmentIdInput)
      : undefined;
    if (installmentIdInput && !anchor) {
      return NextResponse.json({ success: false, error: 'Parcela não encontrada' }, { status: 404 });
    }

    const sortedAll = [...transaction.installments].sort((a, b) => a.installmentNumber - b.installmentNumber);
    const future = sortedAll.filter((inst) =>
      anchor
        ? inst.installmentNumber >= anchor.installmentNumber
        : inst.dueYear > selectedYear! || (inst.dueYear === selectedYear! && inst.dueMonth >= selectedMonth!)
    );

    if (future.length === 0) {
      return NextResponse.json({ success: false, error: 'Nenhuma parcela futura encontrada' }, { status: 404 });
    }

    const first = future[0];
    const past = sortedAll.filter((inst) => inst.installmentNumber < first.installmentNumber);

    const newCount = isInstallments && body.installmentsCount !== undefined
      ? parseIntInRange(body.installmentsCount, 'Quantidade de parcelas', first.installmentNumber, MAX_INSTALLMENTS)
      : transaction.installmentsCount;
    if (isInstallments && dbStart > newCount) {
      throw new ValidationError('A quantidade de parcelas não pode ser menor que a parcela inicial');
    }

    const perInstallment = isInstallments
      ? (isInstallmentLevelValues ? amountInput : roundMoney(amountInput / newCount))
      : amountInput;
    const perSplits = isInstallments
      ? (isInstallmentLevelValues ? splitsInput : scaleSplits(splitsInput, 1 / newCount))
      : splitsInput;

    const defaultAnchorDate = addPeriod(transaction.purchaseDate, period, stepsOf(first.installmentNumber));
    const anchorBaseDate = purchaseDateInput ?? defaultAnchorDate;
    const sameDate = !purchaseDateInput || utcDateOnly(purchaseDateInput) === utcDateOnly(defaultAnchorDate);
    const candidateBase = addPeriod(anchorBaseDate, period, -stepsOf(first.installmentNumber));
    const sameMonthAsBase =
      candidateBase.getUTCFullYear() === transaction.purchaseDate.getUTCFullYear() &&
      candidateBase.getUTCMonth() === transaction.purchaseDate.getUTCMonth();
    const updatedTxPurchaseDate = sameDate
      ? transaction.purchaseDate
      : past.length === 0 || sameMonthAsBase
        ? candidateBase
        : transaction.purchaseDate;

    await prisma.$transaction(async (db) => {
      const affectedInvoiceIds = new Set<string>();
      let futureUpdatedCount = 0;

      if (isInstallments) {
        const existingByNumber = new Map(sortedAll.map((inst) => [inst.installmentNumber, inst]));

        for (let i = first.installmentNumber; i <= newCount; i++) {
          futureUpdatedCount++;
          const instDate = addPeriod(anchorBaseDate, period, i - first.installmentNumber);
          const { referenceMonth, referenceYear, closingDate, dueDate } = calculateInvoiceDate(
            instDate,
            card.closingDay,
            card.dueDay
          );
          const invoice = await getOrCreateInvoice(
            user.userId,
            cardId,
            referenceMonth,
            referenceYear,
            closingDate,
            dueDate,
            db
          );
          affectedInvoiceIds.add(invoice.id);
          const newStatus = invoice.status === 'paid' ? 'paid' : 'pending';

          const existing = existingByNumber.get(i);
          let instId: string;
          let preserved = new Map<string, { paid: boolean; paidAt: Date | null }>();

          if (existing) {
            instId = existing.id;
            preserved = splitStatusFrom(existing.splits);
            if (existing.invoiceId) affectedInvoiceIds.add(existing.invoiceId);
            await db.transactionInstallment.update({
              where: { id: instId },
              data: {
                amount: perInstallment,
                cardId,
                invoiceId: invoice.id,
                dueMonth: referenceMonth,
                dueYear: referenceYear,
                status: existing.invoiceId === invoice.id ? existing.status : newStatus,
              },
            });
          } else {
            const created = await db.transactionInstallment.create({
              data: {
                userId: user.userId,
                cardId,
                transactionId: id,
                invoiceId: invoice.id,
                installmentNumber: i,
                amount: perInstallment,
                dueMonth: referenceMonth,
                dueYear: referenceYear,
                status: newStatus,
              },
            });
            instId = created.id;
          }

          await db.installmentSplit.deleteMany({ where: { installmentId: instId } });
          if (perSplits.length > 0) {
            await db.installmentSplit.createMany({
              data: perSplits.map((s) => {
                const st = preserved.get(s.debtorId);
                return {
                  installmentId: instId,
                  debtorId: s.debtorId,
                  amount: s.amount,
                  paid: st?.paid ?? false,
                  paidAt: st?.paidAt ?? null,
                };
              }),
            });
          }
        }

        // Remove parcelas excedentes caso o total de parcelas tenha sido reduzido.
        const toDelete = future.filter((inst) => inst.installmentNumber > newCount);
        for (const inst of toDelete) {
          if (inst.invoiceId) affectedInvoiceIds.add(inst.invoiceId);
        }
        if (toDelete.length > 0) {
          await db.transactionInstallment.deleteMany({ where: { id: { in: toDelete.map((i) => i.id) } } });
        }
      } else {
        // Recorrência fixa: atualiza todas as parcelas de `first` em diante no lugar.
        for (let idx = 0; idx < future.length; idx++) {
          const existing = future[idx];
          futureUpdatedCount++;
          const instDate = addPeriod(anchorBaseDate, period, idx);
          const { referenceMonth, referenceYear, closingDate, dueDate } = calculateInvoiceDate(
            instDate,
            card.closingDay,
            card.dueDay
          );
          const invoice = await getOrCreateInvoice(
            user.userId,
            cardId,
            referenceMonth,
            referenceYear,
            closingDate,
            dueDate,
            db
          );
          affectedInvoiceIds.add(invoice.id);
          if (existing.invoiceId) affectedInvoiceIds.add(existing.invoiceId);
          const newStatus = invoice.status === 'paid' ? 'paid' : 'pending';
          const preserved = splitStatusFrom(existing.splits);

          await db.transactionInstallment.update({
            where: { id: existing.id },
            data: {
              amount: perInstallment,
              cardId,
              invoiceId: invoice.id,
              dueMonth: referenceMonth,
              dueYear: referenceYear,
              status: existing.invoiceId === invoice.id ? existing.status : newStatus,
            },
          });

          await db.installmentSplit.deleteMany({ where: { installmentId: existing.id } });
          if (perSplits.length > 0) {
            await db.installmentSplit.createMany({
              data: perSplits.map((s) => {
                const st = preserved.get(s.debtorId);
                return {
                  installmentId: existing.id,
                  debtorId: s.debtorId,
                  amount: s.amount,
                  paid: st?.paid ?? false,
                  paidAt: st?.paidAt ?? null,
                };
              }),
            });
          }
        }
      }

      const updatedAmountTotal = isInstallments
        ? sumMoney([
            preStartAmount,
            ...past.map((i) => i.amount),
            ...Array.from({ length: futureUpdatedCount }, () => perInstallment),
          ])
        : perInstallment;

      await db.transaction.update({
        where: { id },
        data: {
          description,
          categoryId,
          cardId,
          notes,
          purchaseDate: updatedTxPurchaseDate,
          installmentsCount: isInstallments ? newCount : transaction.installmentsCount,
          amountTotal: updatedAmountTotal,
        },
      });

      await db.transactionSplit.deleteMany({ where: { transactionId: id } });
      if (isInstallments) {
        const debtorIds = new Set([
          ...transaction.splits.map((s) => s.debtorId),
          ...past.flatMap((i) => i.splits.map((s) => s.debtorId)),
          ...perSplits.map((s) => s.debtorId),
        ]);
        const splitRows = [...debtorIds]
          .map((debtorId) => {
            const pastSum = sumMoney(past.map((i) => i.splits.find((s) => s.debtorId === debtorId)?.amount ?? 0));
            const futurePer = perSplits.find((s) => s.debtorId === debtorId)?.amount ?? 0;
            const instSum = sumMoney([pastSum, ...Array.from({ length: futureUpdatedCount }, () => futurePer)]);
            const amount = instSum === 0 ? 0 : sumMoney([preStartSplitOf(debtorId), instSum]);
            return { transactionId: id, debtorId, amount };
          })
          .filter((r) => r.amount !== 0);
        if (splitRows.length > 0) await db.transactionSplit.createMany({ data: splitRows });
      } else if (perSplits.length > 0) {
        await db.transactionSplit.createMany({
          data: perSplits.map((s) => ({ transactionId: id, debtorId: s.debtorId, amount: s.amount })),
        });
      }

      await recalculateInvoices(affectedInvoiceIds, db);
    }, TX_OPTIONS);

    await ensureRecurringTransactions(user.userId, { force: true });
    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, 'Erro ao editar transação');
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'all'; // 'all' or 'future'

    const transaction = await prisma.transaction.findFirst({
      where: { id, userId: user.userId },
      include: { installments: true },
    });

    if (!transaction) {
      return NextResponse.json({ success: false, error: 'Transação não encontrada' }, { status: 404 });
    }

    if (type === 'future') {
      // "Excluir desta em diante" só faz sentido para assinaturas (recorrência fixa).
      if (transaction.recurrenceType !== 'fixed') {
        throw new ValidationError('A exclusão de parcelas futuras só está disponível para recorrências fixas');
      }
      const targetMonth = parseIntInRange(searchParams.get('month'), 'Mês', 1, 12);
      const targetYear = parseIntInRange(searchParams.get('year'), 'Ano', 2000, 2100);

      const anchorId = searchParams.get('installmentId');
      const anchor = anchorId ? transaction.installments.find((inst) => inst.id === anchorId) : undefined;
      const futureInstallments = transaction.installments.filter((inst) =>
        anchor
          ? inst.installmentNumber >= anchor.installmentNumber
          : inst.dueYear > targetYear || (inst.dueYear === targetYear && inst.dueMonth >= targetMonth)
      );

      await prisma.$transaction(async (db) => {
        await db.transactionInstallment.deleteMany({
          where: { id: { in: futureInstallments.map((i) => i.id) } },
        });
        // 'fixed_ended' impede que ensureRecurringTransactions gere novas parcelas.
        await db.transaction.update({ where: { id }, data: { recurrenceType: 'fixed_ended' } });
        await recalculateInvoices(futureInstallments.map((i) => i.invoiceId).filter((v): v is string => !!v), db);
      }, TX_OPTIONS);

      return NextResponse.json({ success: true });
    }

    await prisma.$transaction(async (db) => {
      // As parcelas são removidas em cascata.
      await db.transaction.delete({ where: { id } });
      await recalculateInvoices(transaction.installments.map((i) => i.invoiceId).filter((v): v is string => !!v), db);
    }, TX_OPTIONS);

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, 'Erro ao deletar transação');
  }
}
