import {
  buildExpirationWhatsAppMessage,
  collectExpirationAlerts,
  type ExpirationAlertItem,
} from './expirationAlerts';

export type MyDayCategory = 'PENDENCY' | 'EXPIRATION' | 'DTE' | 'CLOSING';
export type MyDayPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM';

export interface MyDayItem {
  id: string;
  category: MyDayCategory;
  priority: MyDayPriority;
  sector: string;
  sectorLabel: string;
  sectorColor: string;
  targetView: string;
  companyId?: string;
  companyCode?: string;
  companyName: string;
  title: string;
  subtitle: string;
  badgeText: string;
  daysRemaining?: number | null;
  whatsappMessage?: string;
}

export interface MyDayCounts {
  total: number;
  critical: number;
  pendencies: number;
  expirations: number;
  dte: number;
  closings: number;
}

export interface MyDayResponse {
  period: {
    year: number;
    month: number;
    label: string;
  };
  scope: 'mine' | 'all';
  canToggleScope: boolean;
  hasAssignedCompanies: boolean;
  counts: MyDayCounts;
  items: MyDayItem[];
}

export const MY_DAY_SECTOR_META: Record<
  string,
  { label: string; color: string; view: string }
> = {
  FISCAL: { label: 'Fiscal', color: '#10b981', view: 'closings' },
  DP: { label: 'DP', color: '#3b82f6', view: 'closings-dp' },
  CONTABIL: { label: 'Contábil', color: '#8b5cf6', view: 'closings-accounting' },
  CUSHMAN: { label: 'Cushman', color: '#ef4444', view: 'closings-cushman' },
  BPO: { label: 'BPO Financeiro', color: '#06b6d4', view: 'closings-bpo' },
  BPO_FISCAL: { label: 'BPO Fiscal', color: '#14b8a6', view: 'closings-bpo-fiscal' },
  CERTIFICADOS: { label: 'Cert./Proc.', color: '#f59e0b', view: 'certificates' },
  DTE: { label: 'Guardião DTE', color: '#f97316', view: 'dashboard' },
};

const PRIORITY_RANK: Record<MyDayPriority, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
};

const CATEGORY_RANK: Record<MyDayCategory, number> = {
  DTE: 0,
  PENDENCY: 1,
  EXPIRATION: 2,
  CLOSING: 3,
};

export function sortMyDayItems(items: MyDayItem[]): MyDayItem[] {
  return [...items].sort((a, b) => {
    const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pDiff !== 0) return pDiff;

    const cDiff = CATEGORY_RANK[a.category] - CATEGORY_RANK[b.category];
    if (cDiff !== 0) return cDiff;

    const aDays = typeof a.daysRemaining === 'number' ? a.daysRemaining : 9999;
    const bDays = typeof b.daysRemaining === 'number' ? b.daysRemaining : 9999;
    if (aDays !== bDays) return aDays - bDays;

    return a.companyName.localeCompare(b.companyName, 'pt-BR');
  });
}

export function buildMyDayItems(params: {
  companies: any[];
  closings: any[];
  dteNotifications: any[];
  columnLabelMap?: Record<string, string>;
  referenceDate?: Date;
}): { items: MyDayItem[]; counts: MyDayCounts } {
  const ref = params.referenceDate || new Date();
  const columnLabelMap = params.columnLabelMap || {};
  const items: MyDayItem[] = [];

  // 1. Intimações DTE com prazo vencido ou em até 7 dias
  const todayUtc = Date.UTC(ref.getFullYear(), ref.getMonth(), ref.getDate());
  for (const dte of params.dteNotifications || []) {
    if (!dte || !['PENDENTE', 'EM_ANALISE'].includes(String(dte.status || '').toUpperCase())) continue;
    const parsed = dte.deadlineDate ? new Date(dte.deadlineDate) : null;
    if (!parsed || isNaN(parsed.getTime())) continue;
    const targetUtc = Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
    const diff = Math.round((targetUtc - todayUtc) / 86_400_000);
    if (diff > 7) continue;

    const meta = MY_DAY_SECTOR_META.DTE;
    items.push({
      id: `dte_${dte.id}`,
      category: 'DTE',
      priority: diff <= 3 ? 'CRITICAL' : 'HIGH',
      sector: 'DTE',
      sectorLabel: meta.label,
      sectorColor: meta.color,
      targetView: meta.view,
      companyId: dte.companyId || undefined,
      companyName: String(dte.companyName || 'Empresa'),
      title: String(dte.subject || 'Intimação eletrônica'),
      subtitle: `${dte.agency || 'Órgão'} · Prazo ${parsed.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}`,
      badgeText: diff < 0 ? `Vencido há ${Math.abs(diff)}d` : diff === 0 ? 'Vence hoje' : `Prazo em ${diff}d`,
      daysRemaining: diff,
    });
  }

  // 2. Certificados Digitais e Procurações (vencidos ou até 15 dias)
  const expSummary = collectExpirationAlerts(params.companies || [], ref);
  for (const exp of expSummary.items) {
    if (exp.daysRemaining > 15) continue;
    const meta = MY_DAY_SECTOR_META.CERTIFICADOS;
    items.push({
      id: `exp_${exp.id}`,
      category: 'EXPIRATION',
      priority: exp.daysRemaining <= 7 ? 'CRITICAL' : 'HIGH',
      sector: 'CERTIFICADOS',
      sectorLabel: meta.label,
      sectorColor: meta.color,
      targetView: meta.view,
      companyId: exp.companyId,
      companyCode: exp.companyCode,
      companyName: exp.companyName,
      title: exp.documentLabel,
      subtitle: `Vencimento: ${exp.expirationDateBr}`,
      badgeText:
        exp.daysRemaining < 0
          ? `Vencido há ${Math.abs(exp.daysRemaining)}d`
          : exp.daysRemaining === 0
            ? 'Vence hoje'
            : `Vence em ${exp.daysRemaining}d`,
      daysRemaining: exp.daysRemaining,
      whatsappMessage: buildExpirationWhatsAppMessage(exp as ExpirationAlertItem),
    });
  }

  // 3. Pendências explícitas e fechamentos em aberto
  for (const closing of params.closings || []) {
    if (!closing || !closing.company) continue;
    const sector = String(closing.type || '').toUpperCase();
    const meta = MY_DAY_SECTOR_META[sector] || {
      label: sector,
      color: '#94a3b8',
      view: 'closings',
    };
    const companyName = String(closing.company.name || 'Empresa');
    const companyCode = String(closing.company.code || '');
    const data =
      closing.columnsData && typeof closing.columnsData === 'object'
        ? (closing.columnsData as Record<string, any>)
        : {};

    let pendencyCountForClosing = 0;

    for (const [colKey, val] of Object.entries(data)) {
      const statusStr =
        typeof val === 'string'
          ? val.trim().toUpperCase()
          : val && typeof val === 'object' && typeof val.status === 'string'
            ? val.status.trim().toUpperCase()
            : '';

      if (statusStr === 'PENDENCIA' || statusStr === 'PENDÊNCIA') {
        pendencyCountForClosing++;
        const colLabel = columnLabelMap[`${sector}:${colKey}`] || columnLabelMap[colKey] || colKey;
        const reason =
          val && typeof val === 'object' && typeof val.reason === 'string' && val.reason.trim()
            ? val.reason.trim()
            : '';
        items.push({
          id: `pend_${closing.id}_${colKey}`,
          category: 'PENDENCY',
          priority: 'CRITICAL',
          sector,
          sectorLabel: meta.label,
          sectorColor: meta.color,
          targetView: meta.view,
          companyId: closing.companyId,
          companyCode,
          companyName,
          title: `Pendência em ${colLabel}`,
          subtitle: reason || `Sinalizada no fechamento ${meta.label}`,
          badgeText: 'Pendência',
        });
      }
    }

    const closingStatus = String(closing.status || 'PENDING').toUpperCase();
    if (
      closingStatus !== 'COMPLETED' &&
      closingStatus !== 'NOT_APPLICABLE' &&
      pendencyCountForClosing === 0
    ) {
      items.push({
        id: `close_${closing.id}`,
        category: 'CLOSING',
        priority: closingStatus === 'PENDING' ? 'HIGH' : 'MEDIUM',
        sector,
        sectorLabel: meta.label,
        sectorColor: meta.color,
        targetView: meta.view,
        companyId: closing.companyId,
        companyCode,
        companyName,
        title: `Fechamento ${meta.label} ${closingStatus === 'PENDING' ? 'não iniciado' : 'em andamento'}`,
        subtitle:
          closingStatus === 'PENDING'
            ? 'Nenhuma obrigação preenchida ainda na competência'
            : 'Há obrigações pendentes para concluir o fechamento',
        badgeText: closingStatus === 'PENDING' ? 'Pendente' : 'Em andamento',
      });
    }
  }

  const sorted = sortMyDayItems(items);
  const counts: MyDayCounts = {
    total: sorted.length,
    critical: sorted.filter((i) => i.priority === 'CRITICAL').length,
    pendencies: sorted.filter((i) => i.category === 'PENDENCY').length,
    expirations: sorted.filter((i) => i.category === 'EXPIRATION').length,
    dte: sorted.filter((i) => i.category === 'DTE').length,
    closings: sorted.filter((i) => i.category === 'CLOSING').length,
  };

  return { items: sorted, counts };
}
