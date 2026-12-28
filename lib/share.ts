/**
 * Runs `load` once per `seconds` for the same arguments and shares its answer between visitors. Next's own
 * unstable_cache hands the first visitor after a quiet spell the last copy, however old; here they wait for a new one.
 * A failed load is not kept. Everyone gets their own copy, so a page that sorts or changes it cannot touch another's.
 * shortcut: each server process keeps its own copies in memory, use a shared store when many run side by side.
 */
export function shareFor<A extends unknown[], R>(seconds: number, load: (...args: A) => Promise<R>) {
  const kept = new Map<string, { until: number; text: Promise<string> }>()
  return async (...args: A): Promise<R> => {
    const key = JSON.stringify(args)
    const now = Date.now()
    const found = kept.get(key)
    if (found && found.until > now) return JSON.parse(await found.text)
    for (const [k, old] of kept) if (old.until <= now) kept.delete(k)
    const text = load(...args).then((answer) => JSON.stringify(answer))
    const entry = { until: now + seconds * 1000, text }
    kept.set(key, entry)
    text.catch(() => {
      if (kept.get(key) === entry) kept.delete(key)
    })
    return JSON.parse(await text)
  }
}
