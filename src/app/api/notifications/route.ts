import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { calculateUsedLimit } from '@/lib/invoice-utils';
import { todayInAppTz } from '@/lib/date-utils';
import { buildNotifications } from '@/lib/notifications';
import { errorResponse } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireUser();
    const { year, month, day, iso: todayIso } = todayInAppTz();

    const cookieStore = await cookies();
    const rawLimitAlert = parseInt(cookieStore.get('pref_limit_alert_percent')?.value || '100', 10);
    const limitAlertPercent = !isNaN(rawLimitAlert) && rawLimitAlert >= 1 && rawLimitAlert <= 100 ? rawLimitAlert : 100;

    // Janela de busca: faturas vencendo até amanhã, fechando hoje, ou já vencidas com devedor pendente.
    const todayStart = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    const todayEnd = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
    const tomorrowEnd = new Date(Date.UTC(year, month - 1, day + 1, 23, 59, 59, 999));

    const [invoices, limitAgg, totalLimitUsed] = await Promise.all([
      prisma.invoice.findMany({
        where: {
          userId: user.userId,
          OR: [
            {
              status: { not: 'paid' },
              paidAt: null,
              totalAmount: { gt: 0 },
              OR: [
                { dueDate: { lte: tomorrowEnd } },
                { closingDate: { gte: todayStart, lte: todayEnd } },
              ],
            },
            {
              dueDate: { lte: todayEnd },
              installments: {
                some: {
                  splits: {
                    some: { paid: false },
                  },
                },
              },
            },
          ],
        },
        select: {
          id: true,
          status: true,
          paidAt: true,
          closingDate: true,
          dueDate: true,
          totalAmount: true,
          card: {
            select: { name: true },
          },
          installments: {
            select: {
              splits: {
                where: { paid: false },
                select: {
                  amount: true,
                  paid: true,
                  debtor: {
                    select: { id: true, name: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.creditCard.aggregate({
        where: { userId: user.userId, isActive: true, parentCardId: null },
        _sum: { limit: true },
      }),
      calculateUsedLimit(user.userId),
    ]);

    const notifications = buildNotifications({
      todayIso,
      invoices,
      totalLimits: limitAgg._sum.limit ?? 0,
      totalLimitUsed,
      limitAlertPercent,
    });

    return NextResponse.json({ success: true, notifications });
  } catch (error) {
    return errorResponse(error, 'Erro ao buscar notificações');
  }
}
