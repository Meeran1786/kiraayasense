/**
 * Keeps a slow answer in this server process. After `ttlMs` the next caller
 * still gets the old answer at once while a new one loads behind it, so only
 * the first visitor after a restart ever waits. For counts and lists where a
 * few minutes' delay is fine, never for anything personal.
 */
export function staleCache<T>(ttlMs: number, load: () => Promise<T>): () => Promise<T> {
  let value: Promise<T> | null = null;
  let loadedAt = 0;
  let refreshing = false;
  return () => {
    if (!value) {
      loadedAt = Date.now();
      const first = load();
      value = first;
      // Don't keep a failed load.
      first.catch(() => (value = null));
      return first;
    }
    if (Date.now() - loadedAt > ttlMs && !refreshing) {
      refreshing = true;
      load()
        .then((fresh) => {
          value = Promise.resolve(fresh);
          loadedAt = Date.now();
        })
        // Keep serving the old answer and try again on the next request.
        .catch((e) => console.error("[staleCache]", e))
        .finally(() => (refreshing = false));
    }
    return value;
  };
}

/** The same, with one answer per key. Only for keys from a short fixed list, never raw visitor input. */
export function staleCacheBy<T>(ttlMs: number, load: (key: string) => Promise<T>): (key: string) => Promise<T> {
  const byKey = new Map<string, () => Promise<T>>();
  return (key) => {
    let get = byKey.get(key);
    if (!get) byKey.set(key, (get = staleCache(ttlMs, () => load(key))));
    return get();
  };
}
