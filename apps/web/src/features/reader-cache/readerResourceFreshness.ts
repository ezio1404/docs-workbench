const CACHED_REVALIDATE_MIN_INTERVAL_MS = 30 * 1000;

export function createReaderResourceFreshness<K extends string>() {
  const validatedAtByKind = new Map<K, Map<string, number>>();

  const mapFor = (kind: K) => {
    let map = validatedAtByKind.get(kind);
    if (!map) {
      map = new Map<string, number>();
      validatedAtByKind.set(kind, map);
    }
    return map;
  };

  return {
    clear: () => validatedAtByKind.forEach((map) => map.clear()),
    clearKind: (kind: K) => mapFor(kind).clear(),
    delete: (kind: K, key: string) => mapFor(kind).delete(key),
    mark: (kind: K, key: string) => mapFor(kind).set(key, Date.now()),
    recentlyValidated: (kind: K, key: string) => {
      const validatedAt = mapFor(kind).get(key);
      return validatedAt !== undefined && Date.now() - validatedAt < CACHED_REVALIDATE_MIN_INTERVAL_MS;
    },
  };
}
