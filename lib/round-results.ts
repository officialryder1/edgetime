import 'server-only'
import { allRows } from '@/lib/all-rows'
import { qualify, type Result, type ResultKind, type ResultStatus } from '@/lib/results'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

export type CurrentResult = Result & {
  id: string
  heatId: string
  revisionNo: number
  wind: number | null
  note: string | null
  createdBy: string | null
  createdAt: string
}

/** A round's heats with their start lists, current results and approvals. RLS limits it to results staff. */
export async function loadRoundResults(supabase: Client, roundId: string) {
  const [{ data: heats }, results, { data: approvals }, extras, { data: firsts }] = await Promise.all([
    supabase
      .from('heats')
      .select('id, number, lanes, wind, bar_heights, heat_assignments(id, position, entry_id)')
      .eq('event_round_id', roundId)
      .order('number'),
    allRows((from, to) =>
      supabase
        .from('current_results')
        .select('id, heat_id, entry_id, revision_no, status, mark, wind, note, created_by, created_at, tiebreak')
        .eq('event_round_id', roundId)
        .order('id')
        .range(from, to),
    ),
    supabase
      .from('heat_approvals')
      .select('id, heat_id, approved_by, approved_at, revoked_at, revoked_by, revoke_reason')
      .eq('event_round_id', roundId)
      .order('approved_at'),
    allRows((from, to) => supabase.from('result_extras').select('heat_id, entry_id, advance, reaction').eq('event_round_id', roundId).order('heat_id').order('entry_id').range(from, to)),
    supabase.from('heat_first_approvals').select('heat_id, approved_by, approved_at').eq('event_round_id', roundId),
  ])

  const current: CurrentResult[] = results.flatMap((r) =>
    r.id && r.heat_id && r.entry_id && r.status && r.revision_no && r.created_at
      ? [
          {
            id: r.id,
            heatId: r.heat_id,
            entryId: r.entry_id,
            status: r.status as ResultStatus,
            mark: r.mark,
            tiebreak: r.tiebreak,
            advance: extras.find((x) => x.heat_id === r.heat_id && x.entry_id === r.entry_id)?.advance ?? null,
            revisionNo: r.revision_no,
            wind: r.wind,
            note: r.note,
            createdBy: r.created_by,
            createdAt: r.created_at,
          },
        ]
      : [],
  )

  return (heats ?? []).map((h) => {
    const heatResults = current.filter((r) => r.heatId === h.id)
    const history = (approvals ?? []).filter((a) => a.heat_id === h.id)
    const approval = history.find((a) => a.revoked_at === null) ?? null
    const assigned = [...h.heat_assignments].sort((a, b) => a.position - b.position)
    const missing = assigned.filter((a) => !heatResults.some((r) => r.entryId === a.entry_id)).length
    return {
      id: h.id,
      number: h.number,
      lanes: h.lanes,
      wind: h.wind,
      barHeights: h.bar_heights ?? [],
      assigned,
      results: heatResults,
      extras: extras.filter((x) => x.heat_id === h.id),
      approval,
      firstApproval: (firsts ?? []).find((f) => f.heat_id === h.id) ?? null,
      approvals: history,
      missing,
      complete: assigned.length > 0 && missing === 0,
      official: approval !== null,
      hasResults: heatResults.length > 0,
    }
  })
}

export type HeatResults = Awaited<ReturnType<typeof loadRoundResults>>[number]

/** Q and q for a round, from its current results. */
export function roundQualification(heats: HeatResults[], kind: ResultKind, byPlace: number | null, byTime: number | null) {
  return qualify(
    heats.map((h) => h.results),
    kind,
    byPlace,
    byTime,
  )
}
