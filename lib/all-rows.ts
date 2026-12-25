/** The database returns at most this many rows at a time. */
const PAGE = 1000

/** Every row of a query that can be longer than that. `load` asks for rows `from` to `to`, in an order that never changes. */
export async function allRows<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await load(rows.length, rows.length + PAGE - 1)
    if (error || !data) throw new Error('The list could not be loaded.')
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}
