'use client'

import { useState } from 'react'
import { ClubPicker } from '@/components/athlete/club-picker'
import { Field } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { Select } from '@/components/ui/select'
import { NAME_MAX, type OnboardingValues } from '@/lib/athlete-profile'
import type { FieldErrors } from '@/lib/auth/validation'
import { nameColor } from '@/lib/athletes'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const THIS_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: THIS_YEAR - 1929 }, (_, i) => THIS_YEAR - i)

/**
 * Name, date of birth, sex, club and country: the same fields for an athlete about themselves ("you")
 * and for a coach about one of their athletes ("they").
 */
export function AthleteDetailsFields({
  values: v,
  errors,
  countries,
  clubs,
  who,
}: {
  values: OnboardingValues
  errors: FieldErrors
  countries: { code: string; name: string }[]
  clubs: string[]
  who: 'you' | 'they'
}) {
  const [country, setCountry] = useState(v.country || 'NG')
  const own = who === 'you'

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="first_name" label="First name" autoComplete={own ? 'given-name' : 'off'} required maxLength={NAME_MAX} defaultValue={v.first_name} error={errors.first_name} />
        <Field name="last_name" label="Last name" autoComplete={own ? 'family-name' : 'off'} required maxLength={NAME_MAX} defaultValue={v.last_name} error={errors.last_name} />
      </div>

      <fieldset aria-describedby={errors.dob ? 'dob-error' : undefined} className="min-w-0">
        <legend className="text-[15px] font-semibold text-night">Date of birth</legend>
        <div className="mt-1.5 grid grid-cols-[5rem_minmax(0,1fr)_6.5rem] gap-2">
          <Select name="dob_day" aria-label="Day" required defaultValue={v.dob_day} autoComplete={own ? 'bday-day' : 'off'}>
            <option value="">Day</option>
            {Array.from({ length: 31 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </Select>
          <Select name="dob_month" aria-label="Month" required defaultValue={v.dob_month} autoComplete={own ? 'bday-month' : 'off'}>
            <option value="">Month</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </Select>
          <Select name="dob_year" aria-label="Year" required defaultValue={v.dob_year} autoComplete={own ? 'bday-year' : 'off'}>
            <option value="">Year</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
        </div>
        {errors.dob && (
          <p id="dob-error" className="mt-2 text-sm font-medium text-destructive">
            {errors.dob}
          </p>
        )}
      </fieldset>

      <fieldset aria-describedby={errors.sex ? 'sex-error' : 'sex-hint'} className="min-w-0">
        <legend className="text-[15px] font-semibold text-night">{own ? 'You compete in' : 'Competes in'}</legend>
        <p id="sex-hint" className="mt-0.5 text-sm text-muted-foreground">
          Decides which events {own ? 'you' : 'they'} can enter.
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {[
            ['female', 'Women'] as const,
            ['male', 'Men'] as const,
          ].map(([value, label]) => (
            <label
              key={value}
              className="flex h-11 cursor-pointer items-center gap-3 rounded-md border border-input bg-line px-3 text-[16px] text-night has-[:checked]:border-sprint-deep has-[:checked]:bg-ice"
            >
              <input type="radio" name="sex" value={value} required defaultChecked={v.sex === value} className="size-5 accent-sprint-deep" />
              <span className={nameColor(value)}>{label}</span>
            </label>
          ))}
        </div>
        {errors.sex && (
          <p id="sex-error" className="mt-2 text-sm font-medium text-destructive">
            {errors.sex}
          </p>
        )}
      </fieldset>

      <div className="grid gap-7">
        <ClubPicker
          name="club"
          label="Club or school (optional)"
          hint={`Pick it from the list, or type its full name to add it. Leave empty if ${own ? 'you' : 'they'} compete unattached. If the club is on EdgeTime, it sees ${own ? 'your' : 'their'} name, sex, year of birth and country, and confirms ${own ? 'you' : 'them'}.`}
          clubs={clubs}
          defaultValue={v.club}
          error={errors.club}
        />
        <div className="grid gap-1.5 sm:max-w-sm">
          <label htmlFor="country" className="text-[15px] font-semibold text-night">
            Country {own ? 'you represent' : 'they represent'}
          </label>
          <div className="relative">
            <Flag code={country} className="pointer-events-none absolute left-3 top-1/2 z-10 h-3.5 -translate-y-1/2" />
            <Select
              id="country"
              name="country"
              required
              defaultValue={country}
              onChange={(e) => setCountry(e.target.value)}
              aria-invalid={errors.country ? true : undefined}
              className="pl-10"
            >
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          {errors.country && <p className="text-sm font-medium text-destructive">{errors.country}</p>}
        </div>
      </div>
    </>
  )
}
