export const SHOW_TX_BY_INVOICE_KEY = 'pref_show_tx_by_invoice';

export interface InstallmentDateSource {
  installmentNumber: number;
  dueMonth: number;
  dueYear: number;
  invoice?: { dueDate: string | Date } | null;
}

export interface TransactionDateSource {
  purchaseDate: string | Date;
  recurrenceType?: string | null;
  recurrencePeriod?: string | null;
  installmentStart?: number | null;
}

/** Desloca uma data UTC em `months` meses sem estourar o dia (31/01 + 1 mês → 28/02). */
export function shiftUtcMonth(year: number, monthIdx: number, day: number, months: number): Date {
  const first = new Date(Date.UTC(year, monthIdx + months, 1, 12));
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth();
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day, lastDay), 12));
}

/** Calcula a data de calendário de uma parcela a partir da data da compra e periodicidade. */
export function getInstallmentCalendarDate(
  tx: TransactionDateSource,
  installmentNumber: number
): Date {
  let year: number;
  let month: number;
  let day: number;
  if (typeof tx.purchaseDate === 'string') {
    [year, month, day] = tx.purchaseDate.split('T')[0].split('-').map(Number);
  } else {
    year = tx.purchaseDate.getUTCFullYear();
    month = tx.purchaseDate.getUTCMonth() + 1;
    day = tx.purchaseDate.getUTCDate();
  }

  const isFixed = tx.recurrenceType === 'fixed' || tx.recurrenceType === 'fixed_ended';
  const steps = isFixed ? installmentNumber - 1 : installmentNumber - (tx.installmentStart || 1);

  if (tx.recurrencePeriod === 'daily') {
    const d = new Date(Date.UTC(year, month - 1, day, 12));
    d.setUTCDate(d.getUTCDate() + steps);
    return d;
  }
  if (tx.recurrencePeriod === 'weekly') {
    const d = new Date(Date.UTC(year, month - 1, day, 12));
    d.setUTCDate(d.getUTCDate() + steps * 7);
    return d;
  }
  if (tx.recurrencePeriod === 'biweekly') {
    const d = new Date(Date.UTC(year, month - 1, day, 12));
    d.setUTCDate(d.getUTCDate() + steps * 15);
    return d;
  }
  return shiftUtcMonth(year, month - 1, day, steps);
}

/**
 * Mês/ano da fatura em que a parcela vence, igual à tela de Faturas.
 * `dueMonth`/`dueYear` no banco guardam o mês de referência (início do ciclo).
 */
export function getInstallmentInvoiceMonthYear(inst: InstallmentDateSource): { month: number; year: number } {
  if (inst.invoice?.dueDate) {
    const due = new Date(inst.invoice.dueDate);
    if (!isNaN(due.getTime())) {
      return { month: due.getUTCMonth() + 1, year: due.getUTCFullYear() };
    }
  }
  return { month: inst.dueMonth, year: inst.dueYear };
}

/** Mês/ano da parcela pelo mês de compra (ou referência da fatura em recorrência fixa). */
export function getInstallmentPurchaseMonthYear(
  tx: TransactionDateSource,
  inst: InstallmentDateSource
): { month: number; year: number } {
  const isFixed = tx.recurrenceType === 'fixed' || tx.recurrenceType === 'fixed_ended';
  if (isFixed) {
    return { month: inst.dueMonth, year: inst.dueYear };
  }
  const d = getInstallmentCalendarDate(tx, inst.installmentNumber);
  return { month: d.getUTCMonth() + 1, year: d.getUTCFullYear() };
}

/** Mês/ano efetivo da parcela conforme o parâmetro "Mostrar transações conforme fatura". */
export function getInstallmentTargetMonthYear(
  tx: TransactionDateSource,
  inst: InstallmentDateSource,
  showByInvoice: boolean
): { month: number; year: number } {
  if (showByInvoice) {
    return getInstallmentInvoiceMonthYear(inst);
  }
  return getInstallmentPurchaseMonthYear(tx, inst);
}
