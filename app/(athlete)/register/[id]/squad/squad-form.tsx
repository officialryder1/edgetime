'use client'

import { ChevronDown } from 'lucide-react'
import { startTransition, useActionState, useState } from 'react'
import { MarkBoxes } from '@/components/athlete/mark-boxes'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { Select } from '@/components/ui/select'
import { listName, nameColor } from '@/lib/athletes'
import { IDLE, keepTypedOnFailure, type FormState } from '@/lib/auth/form-state'
import type { MarkBox, MarkEvent } from '@/lib/registration-marks'
import { cn } from '@/lib/utils'
import { requestSquad } from '../actions'

type SquadEvent = { id: string; name: string; status: 'pending' | 'accepted' | 'declined' | 'full' | 'closed' | null; kind: MarkEvent; boxes: MarkBox[]; standard: string | null }
type SquadAthlete = { id: string; first_name: string; last_name: string; sex: 'female' | 'male'; country_code: string; events: SquadEvent[] }

const STATUS = { pending: 'waiting', accepted: 'accepted', declined: 'declined', full: 'full', closed: 'closed' } as const
// Longer programmes start folded, so the list of athletes stays easy to scan.
const SHOW_AT_MOST = 8
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function SquadForm({ competitionId, open, athletes, teams }: { competitionId: string; open: boolean; athletes: SquadAthlete[]; teams: { id: string; name: string; sex: string }[] }) {
  // Each tick is "athlete:event", the way the action reads it.
  const [ticks, setTicks] = useState<string[]>([])
  const [state, run, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const next = await keepTypedOnFailure(requestSquad)(prev, form)
    if (next.status === 'success') setTicks([])
    return next
  }, IDLE)
  const people = new Set(ticks.map((t) => t.split(':')[0])).size
  const teamPicks = (['female', 'male'] as const)
    .map((sex) => ({
      name: sex === 'female' ? 'women_team' : 'men_team',
      label: sex === 'female' ? 'Team for your women (optional)' : 'Team for your men (optional)',
      list: athletes.some((a) => a.sex === sex) ? teams.filter((t) => t.sex === 'mixed' || t.sex === (sex === 'female' ? 'women' : 'men')) : [],
    }))
    .filter((p) => p.list.length > 0)

  return (
    <form
      // Not `action`: that would clear the ticks on screen when the request is refused.
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        startTransition(() => run(form))
      }}
      className="mt-6"
    >
      <input type="hidden" name="competition_id" value={competitionId} />
      <ul className="divide-y divide-border border-y border-border">
        {athletes.map((a) => {
          const picked = a.events.filter((e) => ticks.includes(`${a.id}:${e.id}`))
          const name = listName(a.first_name, a.last_name)
          return (
            <li key={a.id}>
              <details open={a.events.length <= SHOW_AT_MOST} className="group py-3">
                <summary className="flex min-h-11 cursor-pointer items-center gap-3">
                  <Avatar name={name} className="size-9 text-[14px]" />
                  <Flag code={a.country_code} />
                  <span className={cn('min-w-0 flex-1 truncate text-[17px] font-semibold', nameColor(a.sex))}>{name}</span>
                  <span className={cn('shrink-0 text-[15px]', picked.length ? 'font-semibold text-night' : 'text-muted-foreground')}>
                    {picked.length ? `${picked.length} ticked` : count(a.events.length, 'event', 'events')}
                  </span>
                  <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                </summary>
                {a.events.length === 0 ? (
                  <p className="mt-1 text-[15px] text-muted-foreground">No events in this competition fit this athlete’s age and category.</p>
                ) : (
                  <ul aria-label={`Events for ${name}`} className="mt-2 flex flex-wrap gap-2">
                    {a.events.map((e) => {
                      const key = `${a.id}:${e.id}`
                      return (
                        <li key={e.id}>
                          {e.status ? (
                            <span className="flex min-h-11 items-center rounded-md bg-ice px-3 text-[15px] text-night">
                              {e.name}: <span className={cn('ml-1 font-semibold', e.status === 'declined' && 'text-destructive')}>{STATUS[e.status]}</span>
                            </span>
                          ) : (
                            <label
                              className={cn(
                                'flex min-h-11 items-center gap-2.5 rounded-md border px-3 text-[16px] text-night has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sprint-deep',
                                open ? 'cursor-pointer' : 'opacity-60',
                                ticks.includes(key) ? 'border-sprint-deep bg-ice font-semibold' : 'border-input bg-line',
                              )}
                            >
                              <input
                                type="checkbox"
                                name="pick"
                                value={key}
                                checked={ticks.includes(key)}
                                disabled={!open || pending}
                                onChange={(ev) => setTicks(ev.target.checked ? [...ticks, key] : ticks.filter((t) => t !== key))}
                                className="size-5 shrink-0 accent-sprint-deep"
                              />
                              {e.name}
                            </label>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
                {picked.some((e) => e.boxes.length > 0) && (
                  <ul aria-label={`Marks for ${name}`} className="mt-4 grid gap-4 border-l-4 border-sprint pl-4">
                    {picked
                      .filter((e) => e.boxes.length > 0)
                      .map((e) => (
                        <li key={e.id}>
                          <p className="mb-1.5 text-[15px] text-night">
                            <span className="font-semibold">{e.name}</span>
                            {e.standard && `. Entry standard: ${e.standard}`}
                          </p>
                          <MarkBoxes name={`${a.id}:${e.id}`} boxes={e.boxes} event={e.kind} what={`${e.name}, ${name}`} />
                        </li>
                      ))}
                    <li className="text-[14px] text-muted-foreground">Leave a box empty if the athlete doesn’t have one.</li>
                  </ul>
                )}
              </details>
            </li>
          )
        })}
      </ul>
      {open && teamPicks.length > 0 && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {teamPicks.map((p) => (
            <label key={p.name} className="grid gap-1.5">
              <span className="text-[15px] font-semibold text-night">{p.label}</span>
              <Select name={p.name}>
                <option value="">Leave as it is</option>
                {p.list.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </label>
          ))}
          <p className="text-[15px] text-muted-foreground sm:col-span-2">This meet has teams, such as state teams. Your pick goes to every athlete you ticked. The organizer can change it.</p>
        </div>
      )}
      {open && (
        // Above the phone's tab bar.
        <div className="sticky bottom-16 z-10 -mx-5 mt-6 grid gap-3 border-t border-border bg-line px-5 py-3 sm:-mx-4 sm:px-4 md:bottom-0">
          <div role="status">{state.message && ticks.length === 0 && state.status === 'success' && <FormMessage tone="success">{state.message}</FormMessage>}</div>
          {state.status === 'error' && <FormMessage tone="error">{state.message}</FormMessage>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] text-night">
              {ticks.length ? `${count(people, 'athlete', 'athletes')}, ${count(ticks.length, 'entry', 'entries')}` : 'Nothing ticked yet'}
            </p>
            <Button type="submit" size="lg" disabled={pending || ticks.length === 0}>
              {pending ? 'Sending…' : 'Ask to enter them'}
            </Button>
          </div>
        </div>
      )}
    </form>
  )
}
