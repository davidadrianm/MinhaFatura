import { describe, expect, it } from 'vitest';
import { buildNotifications, diffCalendarDays } from '../notifications';

describe('notifications', () => {
  const baseInvoice = {
    id: 'inv_1',
    status: 'closed',
    paidAt: null,
    closingDate: '2026-12-02T23:59:59.999Z',
    dueDate: '2026-12-10T23:59:59.999Z',
    totalAmount: 250.5,
    card: { name: 'Roxinho' },
    installments: [
      {
        splits: [
          { amount: 80, paid: false, debtor: { id: 'd1', name: 'Leticia' } },
          { amount: 40, paid: false, debtor: { id: 'd1', name: 'Leticia' } },
          { amount: 50, paid: true, debtor: { id: 'd2', name: 'Carlos' } },
        ],
      },
    ],
  };

  it('calcula diferença de dias corretamente', () => {
    expect(diffCalendarDays('2026-12-09', '2026-12-10')).toBe(1);
    expect(diffCalendarDays('2026-12-09', '2026-12-09')).toBe(0);
    expect(diffCalendarDays('2026-12-09', '2026-12-08')).toBe(-1);
  });

  it('notifica 1 dia antes do vencimento (sem notificar devedor ainda)', () => {
    const list = buildNotifications({
      todayIso: '2026-12-09',
      invoices: [baseInvoice],
      totalLimits: 1000,
      totalLimitUsed: 200,
      limitAlertPercent: 100,
    });

    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('invoice_due_tomorrow_inv_1');
    expect(list[0].title).toContain('vence amanhã');
  });

  it('no dia do vencimento notifica fatura vence hoje + devedores não pagos agrupados', () => {
    const list = buildNotifications({
      todayIso: '2026-12-10',
      invoices: [baseInvoice],
      totalLimits: 1000,
      totalLimitUsed: 200,
      limitAlertPercent: 100,
    });

    expect(list.map((n) => n.id)).toEqual([
      'invoice_due_today_inv_1',
      'debtor_pending_inv_1_d1_due',
    ]);
    expect(list[1].message).toContain('120,00'); // 80 + 40 agrupados; Carlos já pagou
  });

  it('1 dia após o vencimento notifica venceu há 1 dia + devedor em atraso', () => {
    const list = buildNotifications({
      todayIso: '2026-12-11',
      invoices: [baseInvoice],
      totalLimits: 1000,
      totalLimitUsed: 200,
      limitAlertPercent: 100,
    });

    expect(list.map((n) => n.id)).toEqual([
      'invoice_overdue_inv_1_1d',
      'debtor_pending_inv_1_d1_overdue',
    ]);
    expect(list[0].title).toBe('Fatura Roxinho venceu há 1 dia');
  });

  it('fatura paga não gera alerta de vencimento, mas continua cobrando devedor não pago', () => {
    const list = buildNotifications({
      todayIso: '2026-12-10',
      invoices: [{ ...baseInvoice, status: 'paid', paidAt: '2026-12-08T10:00:00.000Z' }],
      totalLimits: 1000,
      totalLimitUsed: 0,
      limitAlertPercent: 100,
    });

    expect(list).toHaveLength(1);
    expect(list[0].category).toBe('debtor_pending');
  });

  it('gera alerta de fechamento hoje e de limite ultrapassado quando régua < 100%', () => {
    const list = buildNotifications({
      todayIso: '2026-12-02',
      invoices: [baseInvoice],
      totalLimits: 1000,
      totalLimitUsed: 850,
      limitAlertPercent: 80,
    });

    expect(list.map((n) => n.category)).toEqual(['limit_exceeded', 'invoice_closing']);
  });
});
