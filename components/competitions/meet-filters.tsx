'use client'

import { ArrowDownWideNarrow, ClipboardList, Globe, ListFilter, Search, type LucideIcon } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { filtersHref, QUICK_RANGES, quickRange, readFilters, SORTS, type MeetFilters as Filters } from '@/lib/meet-filters'
import { cn } from '@/lib/utils'

const QUICK = 'min-h-11 whitespace-nowrap text-[15px] font-medium text-muted-foreground underline-offset-4 hover:text-night hover:underline aria-pressed:font-bold aria-pressed:text-night sm:min-h-9'

const localToday = () => new Intl.DateTimeFormat('en-CA').format(new Date())
const never = () => () => {}

/** The country whose clock the visitor's device follows; the browser's language says little (en-US is common in Lagos). */
function deviceCountry(codes: string[]): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const zones = (code: string) => {
    const l = new Intl.Locale('und', { region: code }) as Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] }
    return l.getTimeZones?.() ?? l.timeZones ?? []
  }
  return codes.find((c) => zones(c).includes(zone)) ?? new Intl.Locale(navigator.language).region ?? ''
}

/** Search box and filters over the public meet list. Every change opens /results with the filters in the address. */
export function MeetFilters({ value, countries }: { value: Filters; countries: { code: string; name: string }[] }) {
  const router = useRouter()
  const form = useRef<HTMLFormElement>(null)
  const today = useSyncExternalStore(never, localToday, () => '')
  const [open, setOpen] = useState(filtersHref({ ...value, q: '' }) !== '/results')

  // The address is the truth: Clear, the quick links and the Back button all land here.
  useEffect(() => {
    for (const [name, v] of Object.entries(value)) {
      const el = form.current?.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null
      if (el && el.value !== v) el.value = v
    }
  }, [value])

  const current = () => {
    const data = new FormData(form.current!)
    return readFilters((name) => data.get(name))
  }
  const go = (change: Partial<Filters> = {}) => router.push(filtersHref({ ...current(), ...change }), { scroll: false })
  const onDate = (typed: string) => {
    if (!typed || typed >= '2000') go()
  }

  return (
    <form
      ref={form}
      action="/results"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        go()
      }}
    >
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" name="q" defaultValue={value.q} maxLength={60} aria-label="Search meets by name, venue or city" placeholder="Search meets" className="h-12 pl-11 pr-24" />
        <button type="submit" className="absolute inset-y-1 right-1 rounded px-4 text-[15px] font-semibold text-sprint-deep hover:bg-ice focus-visible:outline-2 focus-visible:outline-sprint-deep">
          Search
        </button>
      </div>

      <button
        type="button"
        aria-expanded={open}
        aria-controls="meet-filters"
        onClick={() => setOpen(!open)}
        className="mt-1 flex min-h-11 items-center gap-2 text-[15px] font-medium text-muted-foreground hover:text-night sm:hidden"
      >
        <ListFilter aria-hidden="true" className="size-4" />
        {open ? 'Fewer options' : 'More options'}
      </button>

      <div id="meet-filters" className={cn('sm:mt-3 sm:block', !open && 'hidden')}>
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-[1fr_1fr_2fr_1fr]">
          <Box icon={Globe}>
            <Select name="country" aria-label="Country" defaultValue={value.country} onChange={() => go()} className="truncate pl-10">
              <option value="">Country</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </Select>
          </Box>
          <Box icon={ArrowDownWideNarrow}>
            <Select name="sort" aria-label="Order" defaultValue={value.sort} onChange={() => go()} className="truncate pl-10">
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </Select>
          </Box>
          <div className="col-span-2 grid grid-cols-2 gap-2 sm:gap-0 lg:col-span-1">
            <DateBox name="from" label="From" value={value.from} onDate={onDate} className="sm:rounded-r-none sm:pl-14" />
            <DateBox name="to" label="To" value={value.to} onDate={onDate} className="sm:rounded-l-none sm:border-l-0 sm:pl-10" />
          </div>
          <Box icon={ClipboardList} className="col-span-2 lg:col-span-1">
            <Select name="entries" aria-label="Registration status" defaultValue={value.entries} onChange={() => go()} className="truncate pl-10">
              <option value="">Any registration</option>
              <option value="open">Registration open</option>
            </Select>
          </Box>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-6">
          <button type="button" onClick={() => go({ country: deviceCountry(countries.map((c) => c.code)) })} className={cn(QUICK, 'sm:mr-auto')}>
            My country
          </button>
          {QUICK_RANGES.map((name) => {
            const range = today ? quickRange(name, today) : null
            return (
              <button
                key={name}
                type="button"
                aria-pressed={range !== null && range.from === value.from && range.to === value.to}
                onClick={() => go(quickRange(name, localToday()))}
                className={QUICK}
              >
                {name}
              </button>
            )
          })}
          <button type="button" onClick={() => router.push('/results', { scroll: false })} className={QUICK}>
            Clear filters
          </button>
        </div>
      </div>
    </form>
  )
}

function Box({ icon: Icon, className, children }: { icon: LucideIcon; className?: string; children: ReactNode }) {
  return (
    <div className={cn('relative', className)}>
      <Icon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 size-5 -translate-y-1/2 text-muted-foreground" />
      {children}
    </div>
  )
}

function DateBox({ name, label, value, onDate, className }: { name: string; label: string; value: string; onDate: (typed: string) => void; className: string }) {
  return (
    <label className="relative block">
      <span className="mb-1 block text-[13px] font-medium text-muted-foreground sm:pointer-events-none sm:absolute sm:left-3 sm:top-0 sm:mb-0 sm:text-[15px] sm:leading-[2.75rem]">{label}</span>
      <Input type="date" name={name} aria-label={`${label} date`} defaultValue={value} onChange={(e) => onDate(e.target.value)} className={className} />
    </label>
  )
}
