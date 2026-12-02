export interface BpoFiscalItem {
  id: string;
  description: string;
  quantity: number;
  unitValue: number;
  isFixed: boolean;
  fixedValue: number;
}

export interface BpoFiscalConfig {
  items: BpoFiscalItem[];
  notes?: string;
}

export const DEFAULT_BPO_FISCAL_ITEMS: BpoFiscalItem[] = [
  {
    id: 'contrato',
    description: 'CONTRATO',
    quantity: 0,
    unitValue: 0,
    isFixed: true,
    fixedValue: 150,
  },
  {
    id: 'avulsa-nfe',
    description: 'AVULSA NFE',
    quantity: 0,
    unitValue: 15,
    isFixed: false,
    fixedValue: 0,
  },
  {
    id: 'avulsa-nfs',
    description: 'AVULSA NFS',
    quantity: 0,
    unitValue: 10,
    isFixed: false,
    fixedValue: 0,
  },
];

export function toNumber(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/\s+/g, '');
    if (!cleaned) return 0;
    // Suporta formato pt-BR (1.234,56) e padrão (1234.56)
    const normalized = cleaned.includes(',')
      ? cleaned.replace(/\./g, '').replace(',', '.')
      : cleaned;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function normalizeBpoFiscalItems(rawItems: unknown, resetQuantity = false): BpoFiscalItem[] {
  const source = Array.isArray(rawItems) && rawItems.length > 0 ? rawItems : DEFAULT_BPO_FISCAL_ITEMS;
  return source.map((item: any, idx: number) => {
    const isFixed = Boolean(item?.isFixed);
    const unitValue = Math.max(0, roundMoney(toNumber(item?.unitValue)));
    const fixedValue = Math.max(0, roundMoney(toNumber(item?.fixedValue)));
    const quantity = resetQuantity ? 0 : Math.max(0, toNumber(item?.quantity));
    return {
      id: String(item?.id || `item-${idx + 1}`),
      description: String(item?.description || '').trim() || `ITEM ${idx + 1}`,
      quantity,
      unitValue: isFixed ? 0 : unitValue,
      isFixed,
      fixedValue: isFixed ? fixedValue : 0,
    };
  });
}

export function computeBpoFiscalItemAmount(item: BpoFiscalItem): number {
  if (item.isFixed) {
    return roundMoney(Math.max(0, toNumber(item.fixedValue)));
  }
  return roundMoney(Math.max(0, toNumber(item.quantity)) * Math.max(0, toNumber(item.unitValue)));
}

export function computeBpoFiscalTotals(items: BpoFiscalItem[]): {
  totalQuantity: number;
  totalAmount: number;
} {
  let totalQuantity = 0;
  let totalAmount = 0;
  for (const item of items) {
    totalQuantity += Math.max(0, toNumber(item.quantity));
    totalAmount += computeBpoFiscalItemAmount(item);
  }
  return {
    totalQuantity: Math.round((totalQuantity + Number.EPSILON) * 1000) / 1000,
    totalAmount: roundMoney(totalAmount),
  };
}

export function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}
