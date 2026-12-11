export interface FilterPreset<T extends Record<string, any> = Record<string, any>> {
  id: string;
  name: string;
  filters: T;
  createdAt: string;
}

export function getPresetStorageKey(screenKey: string, userId?: string | null): string {
  return `fechamento_filter_presets::${userId || 'anon'}::${screenKey}`;
}

export function loadFilterPresets<T extends Record<string, any>>(
  screenKey: string,
  userId?: string | null,
  storage?: Pick<Storage, 'getItem'>
): FilterPreset<T>[] {
  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return [];
    const raw = store.getItem(getPresetStorageKey(screenKey, userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is FilterPreset<T> =>
        Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && item.filters && typeof item.filters === 'object')
    );
  } catch {
    return [];
  }
}

export function saveFilterPreset<T extends Record<string, any>>(
  screenKey: string,
  userId: string | null | undefined,
  name: string,
  filters: T,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): FilterPreset<T>[] {
  const cleanName = name.trim();
  if (!cleanName) return loadFilterPresets<T>(screenKey, userId, storage);

  const existing = loadFilterPresets<T>(screenKey, userId, storage);
  const now = new Date().toISOString();
  const normalizedLower = cleanName.toLowerCase();

  const existingIdx = existing.findIndex((p) => p.name.trim().toLowerCase() === normalizedLower);
  let next: FilterPreset<T>[];
  if (existingIdx >= 0) {
    next = existing.map((p, idx) =>
      idx === existingIdx ? { ...p, name: cleanName, filters: structuredClone(filters) } : p
    );
  } else {
    const id = `preset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    next = [...existing, { id, name: cleanName, filters: structuredClone(filters), createdAt: now }].slice(-20);
  }

  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem(getPresetStorageKey(screenKey, userId), JSON.stringify(next));
  } catch {
    // ignora quota cheia
  }
  return next;
}

export function deleteFilterPreset<T extends Record<string, any>>(
  screenKey: string,
  userId: string | null | undefined,
  presetId: string,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): FilterPreset<T>[] {
  const existing = loadFilterPresets<T>(screenKey, userId, storage);
  const next = existing.filter((p) => p.id !== presetId);
  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem(getPresetStorageKey(screenKey, userId), JSON.stringify(next));
  } catch {
    // ignora
  }
  return next;
}

export function presetMatchesFilters<T extends Record<string, any>>(
  presetFilters: T,
  currentFilters: T
): boolean {
  const keys = Object.keys(presetFilters);
  if (keys.length === 0) return false;
  return keys.every((k) => JSON.stringify(presetFilters[k]) === JSON.stringify(currentFilters[k]));
}
