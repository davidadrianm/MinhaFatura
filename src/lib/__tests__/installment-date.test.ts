import { describe, expect, it } from 'vitest';
import {
  getInstallmentCalendarDate,
  getInstallmentInvoiceMonthYear,
  getInstallmentPurchaseMonthYear,
  getInstallmentTargetMonthYear,
} from '../installment-date';

describe('installment-date', () => {
  const tx = {
    purchaseDate: '2026-07-04',
    recurrenceType: 'installments',
    recurrencePeriod: 'monthly',
    installmentStart: 1,
  };

  const inst6 = {
    installmentNumber: 6,
    dueMonth: 12,
    dueYear: 2026,
    invoice: { dueDate: '2027-01-10T23:59:59.999Z' },
  };

  it('modo conforme fatura (true) usa o mês de vencimento da fatura', () => {
    expect(getInstallmentInvoiceMonthYear(inst6)).toEqual({ month: 1, year: 2027 });
    expect(getInstallmentTargetMonthYear(tx, inst6, true)).toEqual({ month: 1, year: 2027 });
  });

  it('modo mês de compra (false) usa o mês da data de compra da parcela', () => {
    expect(getInstallmentPurchaseMonthYear(tx, inst6)).toEqual({ month: 12, year: 2026 });
    expect(getInstallmentTargetMonthYear(tx, inst6, false)).toEqual({ month: 12, year: 2026 });
  });

  it('não estoura dia 31 em fevereiro (31/01 + 1 mês → 28/02)', () => {
    const jan31 = { purchaseDate: '2026-01-31', recurrenceType: 'installments', recurrencePeriod: 'monthly', installmentStart: 1 };
    const inst2Date = getInstallmentCalendarDate(jan31, 2);
    expect(inst2Date.toISOString().slice(0, 10)).toBe('2026-02-28');
    expect(getInstallmentTargetMonthYear(jan31, { installmentNumber: 2, dueMonth: 2, dueYear: 2026 }, false)).toEqual({
      month: 2,
      year: 2026,
    });
  });

  it('recorrência fixa usa vencimento da fatura quando ativo e dueMonth quando desativado', () => {
    const fixedTx = { purchaseDate: '2026-01-05', recurrenceType: 'fixed', recurrencePeriod: 'monthly' };
    expect(getInstallmentTargetMonthYear(fixedTx, inst6, true)).toEqual({ month: 1, year: 2027 });
    expect(getInstallmentTargetMonthYear(fixedTx, inst6, false)).toEqual({ month: 12, year: 2026 });
  });
});
