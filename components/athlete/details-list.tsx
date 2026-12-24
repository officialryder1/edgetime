import { listName } from '@/lib/athletes'
import { Flag } from '@/components/ui/flag'
import { GenderText } from '@/components/ui/gender-text'
import type { OnboardingValues } from '@/lib/athlete-profile'
import { countryName } from '@/lib/orgs'

/** An athlete's details to read, not edit: on the profile, and to check before they are saved for good. */
export function DetailsList({ values: v }: { values: OnboardingValues }) {
  // An organizer's list can hold athletes without a birth date or country.
  const born = v.dob_year && new Date(Date.UTC(Number(v.dob_year), Number(v.dob_month) - 1, Number(v.dob_day)))
  const rows = [
    ['Name', listName(v.first_name, v.last_name)],
    ['Date of birth', born ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(born) : 'Not given'],
    ['Competes in', v.sex === 'female' ? 'Women’s events' : 'Men’s events'],
    ['Club or school', v.club || 'None'],
    ['Country', v.country ? countryName(v.country) : 'Not given'],
  ]
  return (
    <dl className="divide-y divide-border">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-2.5">
          <dt className="text-[15px] text-muted-foreground">{label}</dt>
          <dd className="flex min-w-0 items-center gap-2 break-words font-semibold text-night">
            {label === 'Country' && v.country && <Flag code={v.country} className="shrink-0" />}
            {label === 'Name' ? <span className={v.sex === 'female' ? 'text-women' : 'text-men'}>{value}</span> : label === 'Competes in' ? <span><GenderText>{value!}</GenderText></span> : value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** The last look before saving: details lock at once and only support can change them. */
export function CheckDetails({ values, own }: { values: OnboardingValues; own: boolean }) {
  return (
    <div className="rounded-md border border-amber bg-amber/10 px-4 pb-1 pt-4">
      <h2 id="check-title" className="text-[20px] font-bold italic leading-tight">
        Check {own ? 'your' : 'their'} details
      </h2>
      <p className="mt-1 text-[15px]">Once saved, they lock. After that only EdgeTime support can change them.</p>
      <div className="mt-2">
        <DetailsList values={values} />
      </div>
    </div>
  )
}
