import { notFound } from 'next/navigation'
import { loadCompetition } from '@/lib/competition-access'
import { lynxEvt, lynxPpl, lynxSch } from '@/lib/timing'
import { loadTimingRaces } from '@/lib/timing-races'

const FILES = ['lynx.evt', 'lynx.ppl', 'lynx.sch'] as const

/** FinishLynx database files for one competition, for its managers. Made fresh on every download. */
export async function GET(_request: Request, { params }: RouteContext<'/competitions/[id]/timing/[file]'>) {
  const { id, file } = await params
  if (!(FILES as readonly string[]).includes(file)) notFound()
  const { supabase, competition, canManage } = await loadCompetition(id, `/competitions/${id}/timing`)
  if (!canManage) notFound()

  const { races, athletes } = await loadTimingRaces(supabase, competition.id)
  const body = file === 'lynx.evt' ? lynxEvt(races) : file === 'lynx.ppl' ? lynxPpl(athletes) : lynxSch(races)
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${file}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
