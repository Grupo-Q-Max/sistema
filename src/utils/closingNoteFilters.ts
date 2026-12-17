export const CLOSING_NOTE_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Todas' },
  { value: 'WITH_NOTE', label: 'Com observação' },
  { value: 'WITHOUT_NOTE', label: 'Sem observação' },
] as const;

export function hasClosingNote(note: unknown): boolean {
  return String(note ?? '').trim().length > 0;
}

export function matchesClosingNoteFilter(note: unknown, filter: string): boolean {
  return filter === 'ALL' || filter === (hasClosingNote(note) ? 'WITH_NOTE' : 'WITHOUT_NOTE');
}

export function computeClosingNoteFilterOptions<T>(rows: T[], getNote: (row: T) => unknown) {
  const withNote = rows.filter(row => hasClosingNote(getNote(row))).length;
  const counts = { ALL: rows.length, WITH_NOTE: withNote, WITHOUT_NOTE: rows.length - withNote };
  return CLOSING_NOTE_FILTER_OPTIONS.map(option => ({ ...option, count: counts[option.value] }));
}
