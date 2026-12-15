import { notFound } from 'next/navigation'
import { loadCompetition } from '@/lib/competition-access'
import { argusFileName, argusPar } from '@/lib/argus'
import { lynxEvt, lynxPpl, lynxSch } from '@/lib/timing'
import { loadTimingRaces } from '@/lib/timing-races'
import { zip } from '@/lib/zip'

const FILES = ['lynx.evt', 'lynx.ppl', 'lynx.sch', 'argus-start-lists.zip'] as const

/** Timing files for one competition (FinishLynx, or a zip of Argus .par files), for its managers. Made fresh on every download. */
export async function GET(_request: Request, { params }: RouteContext<'/competitions/[id]/timing/[file]'>) {
  const { id, file } = await params
  if (!(FILES as readonly string[]).includes(file)) notFound()
  const { supabase, competition, canManage } = await loadCompetition(id, `/competitions/${id}/timing`)
  if (!canManage) notFound()

  const { races, athletes } = await loadTimingRaces(supabase, competition.id)
  const argus = file === 'argus-start-lists.zip'
  const body = argus
    ? new Uint8Array(zip(races.map((r, i) => ({ name: argusFileName(r, i + 1), data: Buffer.from(argusPar(r), 'utf8') }))))
    : file === 'lynx.evt'
      ? lynxEvt(races)
      : file === 'lynx.ppl'
        ? lynxPpl(athletes)
        : lynxSch(races)
  return new Response(body, {
    headers: {
      'Content-Type': argus ? 'application/zip' : 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${file}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
