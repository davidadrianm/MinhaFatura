import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { parseCardInput } from '@/lib/card-input';
import { errorResponse, ValidationError } from '@/lib/validation';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();

    const { id } = await params;

    // Verifica se o cartão pertence ao usuário
    const card = await prisma.creditCard.findFirst({
      where: { id, userId: user.userId },
    });

    if (!card) {
      return NextResponse.json({ success: false, error: 'Cartão não encontrado' }, { status: 404 });
    }

    // Verifica se o cartão está em uso (parcelas pendentes ou faturas não pagas)
    const activeInstallmentsCount = await prisma.transactionInstallment.count({
      where: {
        cardId: id,
        OR: [
          { status: 'pending' },
          { invoice: { status: { in: ['open', 'closed', 'due_today', 'overdue'] } } }
        ]
      }
    });

    // Verifica se o cartão tem splits de devedores não pagos
    const activeSplitsCount = await prisma.installmentSplit.count({
      where: {
        paid: false,
        installment: { cardId: id }
      }
    });

    // Verifica se há faturas não pagas ligadas ao cartão que possuem parcelas
    const activeInvoicesCount = await prisma.invoice.count({
      where: {
        cardId: id,
        status: { in: ['open', 'closed', 'due_today', 'overdue'] },
        installments: {
          some: {}
        }
      }
    });

    if (activeInstallmentsCount > 0 || activeSplitsCount > 0 || activeInvoicesCount > 0) {
      return NextResponse.json({
        success: false,
        error: 'Não é possível arquivar o cartão pois ele possui faturas abertas/fechadas, parcelas pendentes ou reembolsos de devedores pendentes.'
      }, { status: 400 });
    }

    // Remove o vínculo de limite compartilhado de qualquer cartão secundário
    await prisma.creditCard.updateMany({
      where: { parentCardId: id },
      data: { parentCardId: null },
    });

    // Apenas arquiva o cartão (isActive = false)
    await prisma.creditCard.update({
      where: { id },
      data: { isActive: false },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(error, 'Erro ao arquivar cartão');
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();

    const { id } = await params;

    // Verifica se o cartão pertence ao usuário
    const card = await prisma.creditCard.findFirst({
      where: { id, userId: user.userId },
    });

    if (!card) {
      return NextResponse.json({ success: false, error: 'Cartão não encontrado' }, { status: 404 });
    }

    const input = parseCardInput(await request.json());
    const parentCardId = input.parentCardId;
    let validatedParentCardId: string | null = null;
    let finalLimit = input.limit ?? 0;

    if (parentCardId) {
      if (parentCardId === id) {
        throw new ValidationError('Um cartão não pode compartilhar o limite consigo mesmo');
      }

      const parentCard = await prisma.creditCard.findFirst({
        where: { id: parentCardId, userId: user.userId, isActive: true },
      });
      if (!parentCard) {
        throw new ValidationError('Cartão principal não encontrado');
      }

      // Verifica se o cartão atual possui filhos (não permite hierarquia multinível)
      const hasChildren = await prisma.creditCard.count({
        where: { parentCardId: id, isActive: true }
      });
      if (hasChildren > 0) {
        throw new ValidationError('Este cartão já é o limite principal de outros cartões e não pode ser compartilhado com outro');
      }

      // Verifica se o cartão pai também é filho (não permite 2 níveis de filhos)
      if (parentCard.parentCardId) {
        throw new ValidationError('O cartão principal selecionado já compartilha o limite de outro cartão');
      }

      validatedParentCardId = parentCardId;
      finalLimit = parentCard.limit;
    }

    const updatedCard = await prisma.creditCard.update({
      where: { id },
      data: {
        name: input.name,
        bankName: input.bankName,
        brand: input.brand,
        limit: finalLimit,
        closingDay: input.closingDay,
        dueDay: input.dueDay,
        color: input.color,
        parentCardId: validatedParentCardId,
      },
    });

    // Se este cartão for um principal e o seu limite mudou, atualiza o limite de todos os filhos vinculados a ele
    if (!validatedParentCardId) {
      await prisma.creditCard.updateMany({
        where: { parentCardId: id },
        data: { limit: finalLimit }
      });
    }

    return NextResponse.json({ success: true, card: updatedCard });
  } catch (error) {
    return errorResponse(error, 'Erro ao atualizar cartão');
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const card = await prisma.creditCard.findFirst({
      where: { id, userId: user.userId },
    });

    if (!card) {
      return NextResponse.json({ success: false, error: 'Cartão não encontrado' }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const isActive = body.isActive === false ? false : true;

    // Se o cartão compartilhava limite com um cartão pai que agora está arquivado, remove o vínculo ao reativar.
    let parentCardId = card.parentCardId;
    if (isActive && parentCardId) {
      const parent = await prisma.creditCard.findFirst({
        where: { id: parentCardId, userId: user.userId, isActive: true },
        select: { id: true },
      });
      if (!parent) parentCardId = null;
    }

    const updatedCard = await prisma.creditCard.update({
      where: { id },
      data: { isActive, parentCardId },
    });

    return NextResponse.json({ success: true, card: updatedCard });
  } catch (error) {
    return errorResponse(error, 'Erro ao atualizar status do cartão');
  }
}

