import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import CardsClient from '@/components/CardsClient';
import { redirect } from 'next/navigation';
import { calculateUsedLimit } from '@/lib/invoice-utils';
import { Suspense } from 'react';
import CardsSkeleton from '@/components/skeletons/CardsSkeleton';

export const revalidate = 0; // Evita cache em desenvolvimento

export default async function CardsPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/');
  }

  return (
    <Suspense fallback={<CardsSkeleton />}>
      <CardsDataWrapper userId={user.userId} />
    </Suspense>
  );
}

async function CardsDataWrapper({ userId }: { userId: string }) {
  const user = { userId };

  // Busca os cartões ativos e arquivados do usuário em paralelo
  const [cards, archivedCards] = await Promise.all([
    prisma.creditCard.findMany({
      where: { userId: user.userId, isActive: true },
      orderBy: { createdAt: 'desc' }
    }),
    prisma.creditCard.findMany({
      where: { userId: user.userId, isActive: false },
      orderBy: { updatedAt: 'desc' }
    })
  ]);

  // Calcula o limite utilizado real de cada cartão ativo individualmente
  const cardsWithAdjustedInvoices = await Promise.all(
    cards.map(async (card) => {
      const usedLimit = await calculateUsedLimit(user.userId, card.id);
      return {
        ...card,
        invoices: [
          { totalAmount: usedLimit }
        ]
      };
    })
  );

  const archivedWithEmptyInvoices = archivedCards.map((card) => ({
    ...card,
    invoices: [{ totalAmount: 0 }],
  }));

  return (
    <CardsClient
      initialCards={cardsWithAdjustedInvoices}
      initialArchivedCards={archivedWithEmptyInvoices}
    />
  );
}
