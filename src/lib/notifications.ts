import { formatCalendarDate, utcDateOnly } from './date-utils';
import { sumMoney } from './money';

export type NotificationCategory =
  | 'invoice_due'
  | 'debtor_pending'
  | 'invoice_closing'
  | 'limit_exceeded';

export type NotificationSeverity = 'error' | 'warning' | 'info';

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  href: string;
  icon: string;
  priority: number;
  dateLabel: string;
}

export interface NotificationInvoiceInput {
  id: string;
  status: string;
  paidAt: Date | string | null;
  closingDate: Date | string;
  dueDate: Date | string;
  totalAmount: number;
  card: {
    name: string;
  };
  installments: {
    splits: {
      amount: number;
      paid: boolean;
      debtor: {
        id: string;
        name: string;
      };
    }[];
  }[];
}

export interface BuildNotificationsInput {
  todayIso: string;
  invoices: NotificationInvoiceInput[];
  totalLimits: number;
  totalLimitUsed: number;
  limitAlertPercent: number;
}

function isoToUtcMidnightMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Diferença em dias inteiros entre `todayIso` e `targetIso` (>0 futuro, 0 hoje, <0 passado). */
export function diffCalendarDays(todayIso: string, targetIso: string): number {
  return Math.round((isoToUtcMidnightMs(targetIso) - isoToUtcMidnightMs(todayIso)) / 86_400_000);
}

function fmtMoney(val: number): string {
  return val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Gera a lista de notificações ativas a partir do estado atual das faturas,
 * devedores pendentes e comprometimento de limite.
 */
export function buildNotifications({
  todayIso,
  invoices,
  totalLimits,
  totalLimitUsed,
  limitAlertPercent,
}: BuildNotificationsInput): AppNotification[] {
  const notifications: AppNotification[] = [];

  for (const inv of invoices) {
    const isPaid = inv.status === 'paid' || !!inv.paidAt;
    const dueIso = utcDateOnly(inv.dueDate);
    const closingIso = utcDateOnly(inv.closingDate);
    const dueDiff = diffCalendarDays(todayIso, dueIso);
    const closingDiff = diffCalendarDays(todayIso, closingIso);

    // 1. Vencimento de faturas não pagas com valor positivo
    if (!isPaid && inv.totalAmount > 0) {
      if (dueDiff === 1) {
        notifications.push({
          id: `invoice_due_tomorrow_${inv.id}`,
          category: 'invoice_due',
          severity: 'info',
          title: `Fatura ${inv.card.name} vence amanhã`,
          message: `Valor de R$ ${fmtMoney(inv.totalAmount)} com vencimento em ${formatCalendarDate(dueIso)}.`,
          href: '/invoices',
          icon: 'event_upcoming',
          priority: 5,
          dateLabel: 'Amanhã',
        });
      } else if (dueDiff === 0) {
        notifications.push({
          id: `invoice_due_today_${inv.id}`,
          category: 'invoice_due',
          severity: 'warning',
          title: `Fatura ${inv.card.name} vence hoje!`,
          message: `Fatura em aberto no valor de R$ ${fmtMoney(inv.totalAmount)}. Marque como paga após quitar.`,
          href: '/invoices',
          icon: 'notification_important',
          priority: 2,
          dateLabel: 'Vence hoje',
        });
      } else if (dueDiff < 0) {
        const daysOverdue = Math.abs(dueDiff);
        const dayText = daysOverdue === 1 ? '1 dia' : `${daysOverdue} dias`;
        notifications.push({
          id: `invoice_overdue_${inv.id}_${daysOverdue === 1 ? '1d' : 'late'}`,
          category: 'invoice_due',
          severity: 'error',
          title: `Fatura ${inv.card.name} venceu há ${dayText}`,
          message: `Em atraso no valor de R$ ${fmtMoney(inv.totalAmount)} (vencimento em ${formatCalendarDate(dueIso)}).`,
          href: '/invoices',
          icon: 'error',
          priority: 1,
          dateLabel: `Venceu há ${dayText}`,
        });
      }

      // 2. Fechamento da fatura hoje
      if (closingDiff === 0 && dueDiff > 0) {
        notifications.push({
          id: `invoice_closing_${inv.id}`,
          category: 'invoice_closing',
          severity: 'info',
          title: `Fatura ${inv.card.name} fecha hoje`,
          message: `Total parcial de R$ ${fmtMoney(inv.totalAmount)}. Compras de hoje já entram na próxima fatura.`,
          href: '/invoices',
          icon: 'lock_clock',
          priority: 6,
          dateLabel: 'Fecha hoje',
        });
      }
    }

    // 3. Devedores que não pagaram até o vencimento da fatura (no dia ou após)
    if (dueDiff <= 0) {
      const pendingByDebtor = new Map<string, { name: string; amounts: number[] }>();
      for (const inst of inv.installments) {
        for (const split of inst.splits) {
          if (split.paid || split.amount <= 0) continue;
          const entry = pendingByDebtor.get(split.debtor.id) ?? { name: split.debtor.name, amounts: [] };
          entry.amounts.push(split.amount);
          pendingByDebtor.set(split.debtor.id, entry);
        }
      }

      for (const [debtorId, info] of pendingByDebtor.entries()) {
        const pendingTotal = sumMoney(info.amounts);
        if (pendingTotal <= 0) continue;
        const isOverdue = dueDiff < 0;
        notifications.push({
          id: `debtor_pending_${inv.id}_${debtorId}_${isOverdue ? 'overdue' : 'due'}`,
          category: 'debtor_pending',
          severity: isOverdue ? 'error' : 'warning',
          title: `${info.name} ainda não pagou`,
          message: `Pendente R$ ${fmtMoney(pendingTotal)} na fatura ${inv.card.name} (${
            isOverdue ? `venceu em ${formatCalendarDate(dueIso)}` : 'vence hoje'
          }).`,
          href: '/debtors',
          icon: 'group',
          priority: 3,
          dateLabel: isOverdue ? 'Em atraso' : 'Vence hoje',
        });
      }
    }
  }

  // 4. Alerta de limite utilizado acima da régua configurada
  if (totalLimits > 0 && limitAlertPercent < 100) {
    const usedPercent = (totalLimitUsed / totalLimits) * 100;
    if (usedPercent > limitAlertPercent) {
      notifications.push({
        id: `limit_exceeded_${limitAlertPercent}`,
        category: 'limit_exceeded',
        severity: 'warning',
        title: `Limite utilizado acima de ${limitAlertPercent}%`,
        message: `Comprometimento de ${usedPercent.toFixed(1)}% (R$ ${fmtMoney(totalLimitUsed)} de R$ ${fmtMoney(totalLimits)}).`,
        href: '/dashboard',
        icon: 'warning',
        priority: 4,
        dateLabel: `${usedPercent.toFixed(0)}% usado`,
      });
    }
  }

  return notifications.sort((a, b) => a.priority - b.priority);
}
