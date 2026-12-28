/** The database returns at most this many rows at a time. */
const PAGE = 1000

/** Every row of a query that can be longer than that. `load` asks for rows `from` to `to`, in an order that never changes. */
// shortcut: the database checks access row by row, also for the rows it skips, so a list of many thousands gets slow and
// may time out; make the access rules cheaper (docs/HANDOFF.md) before a meet has 5,000 entries.
export async function allRows<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await load(rows.length, rows.length + PAGE - 1)
    if (error || !data) throw new Error('The list could not be loaded.')
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

/** Ids travel in the address, which has a length limit. */
const IDS = 150

/** The rows for a list of ids of any length, asked for in parts. */
export async function inChunks<T>(ids: string[], load: (ids: string[]) => PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  const chunks = Array.from({ length: Math.ceil(ids.length / IDS) }, (_, i) => ids.slice(i * IDS, (i + 1) * IDS))
  return (await Promise.all(chunks.map(load))).flatMap((r) => {
    if (!r.data) throw new Error('The list could not be loaded.')
    return r.data
  })
}
