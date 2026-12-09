import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = {
  tx: null as Record<string, unknown> | null,
  cards: new Map<string, { id: string; closingDay: number; dueDay: number; isActive: boolean }>(),
  invoices: [] as Record<string, unknown>[],
  createdTransactions: [] as Record<string, unknown>[],
  deletedTransactions: [] as string[],
};

vi.mock('@/lib/auth', () => ({
  requireUser: async () => ({ userId: 'u1', email: 'test@example.com', name: 'Teste' }),
}));

vi.mock('@/lib/ownership', () => ({
  assertOwnership: async (_userId: string, { cardId }: { cardId: string }) => ({
    card: state.cards.get(cardId)!,
  }),
}));

vi.mock('@/lib/invoice-utils', async () => {
  const actual = await vi.importActual<typeof import('../invoice-utils')>('../invoice-utils');
  return {
    ...actual,
    ensureRecurringTransactions: async () => undefined,
  };
});

vi.mock('@/lib/prisma', () => {
  let seq = 0;

  const dbClient = {
    transaction: {
      findFirst: async () => state.tx,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        state.createdTransactions.push(data);
        throw new Error('Não deve criar nova transação durante PUT!');
      },
      delete: async ({ where }: { where: { id: string } }) => {
        state.deletedTransactions.push(where.id);
        throw new Error('Não deve deletar a transação original durante PUT!');
      },
      update: async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(state.tx!, data);
        return state.tx;
      },
    },
    transactionSplit: {
      deleteMany: async () => {
        (state.tx as { splits: unknown[] }).splits = [];
      },
      createMany: async ({ data }: { data: Record<string, unknown>[] }) => {
        (state.tx as { splits: unknown[] }).splits = data.map((r, idx) => ({ id: `ts_${idx}`, ...r }));
      },
    },
    transactionInstallment: {
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const insts = (state.tx as { installments: Record<string, unknown>[] }).installments;
        const found = insts.find((i) => i.id === where.id)!;
        Object.assign(found, data);
        return found;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const inst = { id: `inst_new_${++seq}`, splits: [], ...data };
        (state.tx as { installments: Record<string, unknown>[] }).installments.push(inst);
        return inst;
      },
      deleteMany: async ({ where }: { where: { id: { in: string[] } } }) => {
        const toRemove = new Set(where.id.in);
        const txObj = state.tx as { installments: Record<string, unknown>[] };
        txObj.installments = txObj.installments.filter((i) => !toRemove.has(i.id as string));
      },
      findMany: async ({ where }: { where: { invoiceId: string } }) => {
        const insts = (state.tx as { installments: Record<string, unknown>[] }).installments;
        return insts.filter((i) => i.invoiceId === where.invoiceId);
      },
    },
    installmentSplit: {
      deleteMany: async ({ where }: { where: { installmentId: string } }) => {
        const insts = (state.tx as { installments: Record<string, unknown>[] }).installments;
        const found = insts.find((i) => i.id === where.installmentId);
        if (found) found.splits = [];
      },
      createMany: async ({ data }: { data: Record<string, unknown>[] }) => {
        const insts = (state.tx as { installments: Record<string, unknown>[] }).installments;
        for (const row of data) {
          const found = insts.find((i) => i.id === row.installmentId);
          if (found) (found.splits as unknown[]).push({ id: `is_${++seq}`, ...row });
        }
      },
    },
    invoice: {
      upsert: async ({
        where,
        create,
      }: {
        where: { cardId_referenceMonth_referenceYear: { cardId: string; referenceMonth: number; referenceYear: number } };
        create: Record<string, unknown>;
      }) => {
        const k = where.cardId_referenceMonth_referenceYear;
        let inv = state.invoices.find(
          (i) => i.cardId === k.cardId && i.referenceMonth === k.referenceMonth && i.referenceYear === k.referenceYear
        );
        if (!inv) {
          inv = { id: `inv_${++seq}`, ...create };
          state.invoices.push(inv);
        }
        return inv;
      },
      findUnique: async ({ where }: { where: { id: string } }) => state.invoices.find((i) => i.id === where.id) ?? null,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const inv = state.invoices.find((i) => i.id === where.id)!;
        Object.assign(inv, data);
        return inv;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        state.invoices = state.invoices.filter((i) => i.id !== where.id);
      },
    },
    $transaction: async (fn: (db: unknown) => Promise<unknown>) => fn(dbClient),
  };

  return { prisma: dbClient };
});

import { PUT } from '@/app/api/transactions/[id]/route';

function build10xTransaction() {
  const installments = Array.from({ length: 10 }, (_, idx) => {
    const num = idx + 1;
    const dueDate = new Date(Date.UTC(2026, 6 + idx, 5, 12)); // Jul/2026 .. Abr/2027
    const dueMonth = dueDate.getUTCMonth() + 1;
    const dueYear = dueDate.getUTCFullYear();
    const invId = `inv_orig_${num}`;
    state.invoices.push({
      id: invId,
      cardId: 'card_nubank',
      referenceMonth: dueMonth,
      referenceYear: dueYear,
      totalAmount: 78.76,
      status: 'open',
      paidAt: null,
    });
    return {
      id: `inst_${num}`,
      transactionId: 'tx_1',
      installmentNumber: num,
      amount: 78.76,
      cardId: 'card_nubank',
      invoiceId: invId,
      dueMonth,
      dueYear,
      status: 'pending',
      splits: [
        {
          id: `sp_${num}`,
          installmentId: `inst_${num}`,
          debtorId: 'deb_1',
          amount: 30,
          paid: num <= 6,
          paidAt: null,
        },
      ],
    };
  });

  return {
    id: 'tx_1',
    userId: 'u1',
    description: 'Placa mae ota',
    purchaseDate: new Date('2026-07-05T12:00:00.000Z'),
    amountTotal: 787.6,
    installmentsCount: 10,
    installmentStart: 1,
    notes: null,
    recurrenceType: 'installments',
    recurrencePeriod: 'monthly',
    cardId: 'card_nubank',
    categoryId: 'cat_old',
    installments,
    splits: [{ id: 'txsp_1', transactionId: 'tx_1', debtorId: 'deb_1', amount: 300 }],
  };
}

describe('PUT /api/transactions/[id] — nunca divide a transação', () => {
  beforeEach(() => {
    state.invoices = [];
    state.createdTransactions = [];
    state.deletedTransactions = [];
    state.cards = new Map([
      ['card_nubank', { id: 'card_nubank', closingDay: 3, dueDay: 10, isActive: true }],
      ['card_itau', { id: 'card_itau', closingDay: 3, dueDay: 10, isActive: true }],
    ]);
    state.tx = build10xTransaction();
  });

  it('from_this_forward mantém mesmo ID e numeração 6/10 mesmo alterando descrição, categoria, observação, data e valor', async () => {
    const req = new Request('http://localhost/api/transactions/tx_1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: 'Placa mae atualizada',
        categoryId: 'cat_new',
        cardId: 'card_nubank',
        notes: 'Alteração da 6 em diante',
        purchaseDate: '2026-12-08',
        amountTotal: '90.00',
        isInstallmentLevelValues: true,
        installmentsCount: 10,
        installmentStart: 6,
        installmentId: 'inst_6',
        selectedMonth: 1,
        selectedYear: 2027,
        editScope: 'from_this_forward',
        splits: [{ debtorId: 'deb_1', amount: '40.00' }],
      }),
    });

    const res = await PUT(req, { params: Promise.resolve({ id: 'tx_1' }) });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(state.createdTransactions).toHaveLength(0);
    expect(state.deletedTransactions).toHaveLength(0);

    const tx = state.tx as Record<string, unknown>;
    expect(tx.id).toBe('tx_1');
    expect(tx.description).toBe('Placa mae atualizada');
    expect(tx.categoryId).toBe('cat_new');
    expect(tx.cardId).toBe('card_nubank');
    expect(tx.notes).toBe('Alteração da 6 em diante');
    expect(tx.installmentsCount).toBe(10);
    // 5 * 78.76 + 5 * 90.00 = 393.80 + 450.00 = 843.80
    expect(tx.amountTotal).toBe(843.8);

    const insts = (tx.installments as Record<string, unknown>[]).sort(
      (a, b) => (a.installmentNumber as number) - (b.installmentNumber as number)
    );
    expect(insts.map((i) => i.installmentNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(insts.slice(0, 5).map((i) => i.amount)).toEqual([78.76, 78.76, 78.76, 78.76, 78.76]);
    expect(insts.slice(5).map((i) => i.amount)).toEqual([90, 90, 90, 90, 90]);

    // Status pago da parcela 6 preservado ao editar
    const inst6Splits = insts[5].splits as Record<string, unknown>[];
    expect(inst6Splits[0].paid).toBe(true);
    expect(inst6Splits[0].amount).toBe(40);
  });

  it('only_this mantém mesmo ID e numeração 6/10 mesmo alterando descrição, categoria, observação, data e valor', async () => {
    const req = new Request('http://localhost/api/transactions/tx_1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: 'Placa mae c/ ajuste na 6',
        categoryId: 'cat_new',
        cardId: 'card_nubank',
        notes: 'Ajuste pontual',
        purchaseDate: '2026-12-08',
        amountTotal: '100.00',
        isInstallmentLevelValues: true,
        installmentsCount: 10,
        installmentStart: 6,
        installmentId: 'inst_6',
        selectedMonth: 1,
        selectedYear: 2027,
        editScope: 'only_this',
        splits: [{ debtorId: 'deb_1', amount: '50.00' }],
      }),
    });

    const res = await PUT(req, { params: Promise.resolve({ id: 'tx_1' }) });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(state.createdTransactions).toHaveLength(0);
    expect(state.deletedTransactions).toHaveLength(0);

    const tx = state.tx as Record<string, unknown>;
    expect(tx.id).toBe('tx_1');
    expect(tx.description).toBe('Placa mae c/ ajuste na 6');
    expect(tx.categoryId).toBe('cat_new');
    expect(tx.notes).toBe('Ajuste pontual');
    // 9 * 78.76 + 100.00 = 808.84
    expect(tx.amountTotal).toBe(808.84);

    const insts = (tx.installments as Record<string, unknown>[]).sort(
      (a, b) => (a.installmentNumber as number) - (b.installmentNumber as number)
    );
    expect(insts).toHaveLength(10);
    expect(insts.map((i) => i.installmentNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(insts[5].amount).toBe(100);
    expect(insts[4].amount).toBe(78.76);
    expect(insts[6].amount).toBe(78.76);
  });

  it('bloqueia troca de cartão ao editar transação parcelada', async () => {
    const req = new Request('http://localhost/api/transactions/tx_1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: 'Placa mae ota',
        categoryId: 'cat_old',
        cardId: 'card_itau',
        amountTotal: '78.76',
        isInstallmentLevelValues: true,
        installmentsCount: 10,
        installmentStart: 6,
        installmentId: 'inst_6',
        editScope: 'from_this_forward',
        splits: [],
      }),
    });

    const res = await PUT(req, { params: Promise.resolve({ id: 'tx_1' }) });
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.success).toBe(false);
    expect(json.error).toContain('cartão');
  });

  it('permite troca de cartão em recorrência fixa mantendo o mesmo ID', async () => {
    (state.tx as Record<string, unknown>).recurrenceType = 'fixed';

    const req = new Request('http://localhost/api/transactions/tx_1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: 'Assinatura mensal',
        categoryId: 'cat_old',
        cardId: 'card_itau',
        amountTotal: '59.90',
        installmentId: 'inst_6',
        editScope: 'from_this_forward',
        splits: [],
      }),
    });

    const res = await PUT(req, { params: Promise.resolve({ id: 'tx_1' }) });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(state.createdTransactions).toHaveLength(0);
    expect((state.tx as Record<string, unknown>).id).toBe('tx_1');
    expect((state.tx as Record<string, unknown>).cardId).toBe('card_itau');
  });
});
