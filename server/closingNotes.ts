type NoteSector = 'FISCAL' | 'DP' | 'CONTABIL';

type CompanyNotes = {
  notes?: string | null;
  notesScope?: string | null;
};

export function legacySectorNote(company: CompanyNotes, sector: NoteSector): string {
  return company.notesScope === sector ? company.notes ?? '' : '';
}

export function hasStoredClosingNote(value: unknown): value is string | null {
  // `null` marks a note that was cleared. Old closing rows may use an empty string as a default.
  return value === null || (typeof value === 'string' && value.trim() !== '');
}

export function projectClosingNote(value: unknown, company: CompanyNotes, sector: 'DP' | 'CONTABIL'): string {
  return hasStoredClosingNote(value) ? value ?? '' : legacySectorNote(company, sector);
}
