import { notFound } from 'next/navigation'
import { loadBibList } from '@/lib/bib-list'
import { loadCompetition } from '@/lib/competition-access'
import { csvFile } from '@/lib/csv-export'
import { slugify } from '@/lib/orgs'

/** The bib list as a spreadsheet file, for EdgeTime admins only: organizers ask EdgeTime for data. Scratched events are left out. Made fresh on every download. */
export async function GET(_request: Request, { params }: RouteContext<'/competitions/[id]/participants/bibs.csv'>) {
  const { id } = await params
  const { supabase, competition: c, isPlatformAdmin } = await loadCompetition(id, `/competitions/${id}/participants`)
  if (!isPlatformAdmin) notFound()

  const people = await loadBibList(supabase, c.id)
  const body = csvFile([
    ['bib', 'last_name', 'first_name', 'sex', 'country', 'club', 'events'],
    ...people.map((p) => [p.bib, p.lastName, p.firstName, p.sex, p.countryCode, p.club, p.events.filter((e) => !e.scratched).map((e) => e.label).join('; ')]),
  ])
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${slugify(c.name)}-bibs.csv"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
