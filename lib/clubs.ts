// The shared list of clubs and schools (club_directory). The database adds a new name by itself when an athlete or an
// organizer's club is saved with it.
import type { createClient } from '@/lib/supabase/server'

export const CLUB_NAME_MAX = 80
/** Chosen instead of a club: saved as no club. */
export const UNATTACHED = 'Unattached'

/** Same as private.club_key in the database: "King's College" and "KINGS COLLEGE" are one club. */
export const clubKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

export function clubError(name: string): string | undefined {
  if (name.length > CLUB_NAME_MAX) return `Use at most ${CLUB_NAME_MAX} characters.`
  if (name.length < 2 || !clubKey(name)) return 'Enter the full name, with at least 2 letters.'
}

/** Clubs matching what was typed, and whether that exact club is on the list already. */
export function findClubs(names: string[], typed: string) {
  const words = typed.trim().split(/\s+/).map(clubKey)
  const key = clubKey(typed)
  return { shown: names.filter((n) => words.every((w) => clubKey(n).includes(w))), exact: names.find((n) => clubKey(n) === key) }
}

// shortcut: offers the first 1000 clubs, search on the server when the list outgrows that (typed names still match).
export async function clubNames(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string[]> {
  const { data } = await supabase.from('club_directory').select('name').order('name').limit(1000)
  return (data ?? []).map((c) => c.name)
}
