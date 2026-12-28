export interface Bucket {
  key: string
  count: number
}

const byName = new Intl.Collator(undefined, { numeric: true }).compare

/**
 * How many items share each key. Ordered by name, never by count: live counts change every second,
 * and nothing on screen may trade places because of that. `keys` are listed even when no item has them.
 */
export function countBy<T>(items: readonly T[], keyOf: (item: T) => string, keys: Iterable<string> = []): Bucket[] {
  const counts = new Map<string, number>()
  for (const key of keys) counts.set(key, 0)
  for (const item of items) {
    const key = keyOf(item)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return Array.from(counts, ([key, count]) => ({ key, count })).sort((a, b) => byName(a.key, b.key))
}

const searchMemo = new WeakMap<object, string>()

export function cachedSearch<T extends object>(item: T, build: (item: T) => string): string {
  let key = searchMemo.get(item)
  if (key === undefined) {
    key = build(item).toLowerCase()
    searchMemo.set(item, key)
  }
  return key
}
