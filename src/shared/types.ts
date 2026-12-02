import type { BpoFiscalConfig } from '../config/bpoFiscal';

export interface BpoBankAccount {
  id: string;
  bank: string;
  agency: string;
  account: string;
  user: string;
  pass: string;
}

export interface BpoFinanceConfig {
  system?: {
    name: string;
    user: string;
    pass: string;
  };
  bankPhone?: string;
  implementation?: string;
  implementationNotes?: string;
  costCenter?: string;
  banks?: BpoBankAccount[];
}

export interface ResponsibleUserSummary {
  id: string;
  name?: string | null;
  email: string;
  role?: string;
}

export interface CompanyResponsibleEntry {
  id: string;
  sector?: string | null;
  userId: string;
  user: ResponsibleUserSummary;
}

export interface CompanyRecord {
  id: string;
  code?: string | null;
  name: string;
  tradeName?: string | null;
  cnpj: string;
  taxRegime: string;
  groupName?: string | null;
  stateRegistration?: string | null;
  municipalRegistration?: string | null;
  city?: string | null;
  contractDate?: string | null;
  obligationStartDate?: string | null;
  exitDate?: string | null;
  exitMonthHasObligations?: boolean;
  isSuspended?: boolean;
  suspendedAt?: string | null;
  suspendedReason?: string | null;
  hasBpo?: boolean;
  bpoConfig?: BpoFinanceConfig | null;
  hasBpoFiscal?: boolean;
  bpoFiscalConfig?: BpoFiscalConfig | null;
  activeSectors?: string | null;
  responsibles?: CompanyResponsibleEntry[];
}
