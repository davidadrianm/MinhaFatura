export type DashboardBlockId =
  | 'summary_cards'
  | 'current_invoice'
  | 'next_invoices'
  | 'monthly_evolution'
  | 'category_donut'
  | 'recent_transactions';

export interface DashboardBlockMeta {
  id: DashboardBlockId;
  label: string;
  description: string;
  icon: string;
}

export const DASHBOARD_BLOCKS: DashboardBlockMeta[] = [
  {
    id: 'summary_cards',
    label: 'Cards de Resumo',
    description: 'Limite Disponível, Total Utilizado e A Receber.',
    icon: 'account_balance_wallet',
  },
  {
    id: 'current_invoice',
    label: 'Fatura Atual',
    description: 'Resumo das faturas do mês atual por cartão.',
    icon: 'credit_card',
  },
  {
    id: 'next_invoices',
    label: 'Próximas Faturas',
    description: 'Faturas do mês seguinte ao atual por cartão.',
    icon: 'calendar_month',
  },
  {
    id: 'monthly_evolution',
    label: 'Evolução Mensal',
    description: 'Gráfico de barras dos gastos nos últimos 6 meses.',
    icon: 'bar_chart',
  },
  {
    id: 'category_donut',
    label: 'Gasto por Categoria',
    description: 'Gráfico de rosca com distribuição do mês por categoria.',
    icon: 'donut_large',
  },
  {
    id: 'recent_transactions',
    label: 'Últimas Transações',
    description: 'Lista das 5 compras mais recentes.',
    icon: 'receipt_long',
  },
];

export const DEFAULT_DASHBOARD_ORDER: DashboardBlockId[] = DASHBOARD_BLOCKS.map((b) => b.id);

export const DASHBOARD_ORDER_KEY = 'pref_dashboard_blocks_order';
export const DASHBOARD_HIDDEN_KEY = 'pref_dashboard_blocks_hidden';

const VALID_IDS = new Set<string>(DEFAULT_DASHBOARD_ORDER);

/**
 * Lê uma lista de ordem salva (ex.: "summary_cards,current_invoice,...") garantindo
 * todos os blocos válidos sem duplicatas e com novos blocos adicionados ao final.
 */
export function parseDashboardOrder(raw: string | null | undefined): DashboardBlockId[] {
  if (!raw) return [...DEFAULT_DASHBOARD_ORDER];
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is DashboardBlockId => VALID_IDS.has(s));

  const seen = new Set<DashboardBlockId>();
  const ordered: DashboardBlockId[] = [];
  for (const id of parts) {
    if (!seen.has(id)) {
      seen.add(id);
      ordered.push(id);
    }
  }
  for (const id of DEFAULT_DASHBOARD_ORDER) {
    if (!seen.has(id)) {
      ordered.push(id);
    }
  }
  return ordered;
}

/** Lê a lista de IDs de blocos ocultos pelo usuário. */
export function parseDashboardHidden(raw: string | null | undefined): DashboardBlockId[] {
  if (!raw) return [];
  const seen = new Set<DashboardBlockId>();
  const hidden: DashboardBlockId[] = [];
  for (const part of raw.split(',')) {
    const id = part.trim();
    if (VALID_IDS.has(id) && !seen.has(id as DashboardBlockId)) {
      seen.add(id as DashboardBlockId);
      hidden.push(id as DashboardBlockId);
    }
  }
  return hidden;
}
