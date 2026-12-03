export function setBoundedCache<K, V>(map: Map<K, V>, key: K, value: V, maxEntries: number): void {
  if (map.has(key)) {
    map.delete(key);
  }
  map.set(key, value);
  while (map.size > maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

export function pruneMapByTimestamp<K, V extends { ts?: number; timestamp?: number; resetAt?: number }>(
  map: Map<K, V>,
  maxAgeMs: number,
  now = Date.now()
): void {
  for (const [key, entry] of map.entries()) {
    if (typeof entry.resetAt === 'number') {
      if (now > entry.resetAt) map.delete(key);
      continue;
    }
    const ts = typeof entry.ts === 'number' ? entry.ts : entry.timestamp;
    if (typeof ts === 'number' && now - ts > maxAgeMs) {
      map.delete(key);
    }
  }
}
