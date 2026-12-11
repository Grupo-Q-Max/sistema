import { formatFlexibleDateBr, parseFlexibleDate } from './dateUtils';

export type ExpirationCategory = 'CERTIFICADO' | 'PROCURACAO';
export type ExpirationBucket = 'EXPIRED' | 'DAYS_7' | 'DAYS_15' | 'DAYS_30';

export interface ExpirationAlertItem {
  id: string;
  companyId: string;
  companyCode: string;
  companyName: string;
  cnpj: string;
  category: ExpirationCategory;
  documentLabel: string;
  expirationDateRaw: string;
  expirationDateBr: string;
  daysRemaining: number;
  bucket: ExpirationBucket;
}

export interface ExpirationSummary {
  expired: number;
  days7: number;
  days15: number;
  days30: number;
  total: number;
  items: ExpirationAlertItem[];
}

function daysUntil(dateVal: any, referenceDate: Date): number | null {
  const parsed = parseFlexibleDate(dateVal);
  if (!parsed) return null;
  const targetDay = Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  const todayDay = Date.UTC(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  return Math.round((targetDay - todayDay) / 86_400_000);
}

export function classifyExpirationBucket(daysRemaining: number): ExpirationBucket | null {
  if (daysRemaining < 0) return 'EXPIRED';
  if (daysRemaining <= 7) return 'DAYS_7';
  if (daysRemaining <= 15) return 'DAYS_15';
  if (daysRemaining <= 30) return 'DAYS_30';
  return null;
}

export function collectExpirationAlerts(
  companies: any[],
  referenceDate: Date = new Date()
): ExpirationSummary {
  const items: ExpirationAlertItem[] = [];

  for (const company of companies) {
    if (!company || company.exitDate || company.isSuspended) continue;

    const checks: Array<{
      key: string;
      enabled: boolean;
      rawDate: any;
      category: ExpirationCategory;
      label: string;
    }> = [
      {
        key: 'cert',
        enabled: Boolean(company.hasClientCertificate && company.certificateExpiration),
        rawDate: company.certificateExpiration,
        category: 'CERTIFICADO',
        label: `Certificado Digital${company.certificateType ? ` (${company.certificateType})` : ''}`,
      },
      {
        key: 'rfb',
        enabled: Boolean(company.targetProxyDate),
        rawDate: company.targetProxyDate,
        category: 'PROCURACAO',
        label: 'Procuração Receita Federal (e-CAC)',
      },
      {
        key: 'fgts',
        enabled: Boolean(company.fgtsProxyDate),
        rawDate: company.fgtsProxyDate,
        category: 'PROCURACAO',
        label: 'Procuração FGTS Digital',
      },
      {
        key: 'dec',
        enabled: Boolean(company.decProxyDate),
        rawDate: company.decProxyDate,
        category: 'PROCURACAO',
        label: 'Procuração DEC',
      },
      {
        key: 'empregador',
        enabled: Boolean(company.empregadorProxyDate),
        rawDate: company.empregadorProxyDate,
        category: 'PROCURACAO',
        label: 'Procuração Empregador Web',
      },
    ];

    for (const check of checks) {
      if (!check.enabled) continue;
      const diff = daysUntil(check.rawDate, referenceDate);
      if (diff === null) continue;
      const bucket = classifyExpirationBucket(diff);
      if (!bucket) continue;

      items.push({
        id: `${company.id}_${check.key}`,
        companyId: company.id,
        companyCode: String(company.code || ''),
        companyName: String(company.name || 'Empresa'),
        cnpj: String(company.cnpj || ''),
        category: check.category,
        documentLabel: check.label,
        expirationDateRaw: String(check.rawDate),
        expirationDateBr: formatFlexibleDateBr(check.rawDate) || String(check.rawDate),
        daysRemaining: diff,
        bucket,
      });
    }
  }

  items.sort((a, b) => {
    if (a.daysRemaining !== b.daysRemaining) return a.daysRemaining - b.daysRemaining;
    return a.companyName.localeCompare(b.companyName, 'pt-BR');
  });

  let expired = 0;
  let days7 = 0;
  let days15 = 0;
  let days30 = 0;

  for (const item of items) {
    if (item.bucket === 'EXPIRED') expired++;
    else if (item.bucket === 'DAYS_7') days7++;
    else if (item.bucket === 'DAYS_15') days15++;
    else if (item.bucket === 'DAYS_30') days30++;
  }

  return {
    expired,
    days7,
    days15,
    days30,
    total: items.length,
    items,
  };
}

export function buildExpirationWhatsAppMessage(item: ExpirationAlertItem): string {
  const statusText =
    item.daysRemaining < 0
      ? `venceu em *${item.expirationDateBr}* (há ${Math.abs(item.daysRemaining)} dia${Math.abs(item.daysRemaining) === 1 ? '' : 's'})`
      : item.daysRemaining === 0
        ? `vence *hoje (${item.expirationDateBr})*`
        : `vence em *${item.expirationDateBr}* (em ${item.daysRemaining} dia${item.daysRemaining === 1 ? '' : 's'})`;

  const actionText =
    item.category === 'CERTIFICADO'
      ? 'Para evitarmos bloqueios na emissão de notas fiscais, envio de obrigações e entrega da folha, poderiam providenciar a renovação e nos encaminhar o novo arquivo/senha?'
      : 'Para mantermos o envio regular das obrigações acessórias e consultas fiscais/trabalhistas sem interrupção, precisamos renovar esta procuração eletrônica.';

  return (
    `Olá, equipe *${item.companyName}*!\n\n` +
    `Identificamos em nosso controle que o documento *${item.documentLabel}* ${statusText}.\n\n` +
    `${actionText}\n\n` +
    `Qualquer dúvida estamos à disposição para auxiliar no processo.\n` +
    `Equipe Q-Max Contabilidade`
  );
}
