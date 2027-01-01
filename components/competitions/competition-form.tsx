'use client'

import { useActionState, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FormMessage } from '@/components/ui/field'
import { Select } from '@/components/ui/select'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import {
  ABOUT_MAX,
  CITY_MAX,
  COMPETITION_NAME_MAX,
  type CompetitionInput,
  LEVELS,
  POSTAL_CODE_MAX,
  PROFILES,
  SETTINGS,
  SPONSOR_ABOUT_MAX,
  SPONSOR_NAME_MAX,
  SPONSOR_SOCIALS,
  STREET_MAX,
  VENUE_MAX,
} from '@/lib/competitions'
import { AGE_RULES } from '@/lib/events'
import { NIGERIAN_STATES, REGION_MAX } from '@/lib/orgs'

type Props = {
  action: (prev: FormState, form: FormData) => Promise<FormState>
  /** Hidden fields sent with the form, such as the organization or competition id. */
  hidden: Record<string, string>
  initial: Partial<CompetitionInput>
  countries: { code: string; name: string }[]
  timeZones: string[]
  /** Create mode adds a banner file field (the edit page has its own banner section). */
  withBanner?: boolean
  submitLabel: string
  pendingLabel: string
  footnote?: ReactNode
}

export function CompetitionForm(props: Props) {
  const [state, action, pending] = useActionState(props.action, IDLE)
  // React clears a form after each action; remounting from the returned values keeps answers on screen.
  return <Fields key={JSON.stringify(state)} {...props} state={state} formAction={action} pending={pending} />
}

function Fields({
  state,
  formAction,
  pending,
  hidden,
  initial,
  countries,
  timeZones,
  withBanner = false,
  submitLabel,
  pendingLabel,
  footnote,
}: Props & { state: FormState; formAction: (form: FormData) => void; pending: boolean }) {
  const values: Partial<CompetitionInput> = { ...initial, ...state.values }
  const errors = state.fieldErrors ?? {}
  const [country, setCountry] = useState(values.country || 'NG')
  const [profile, setProfile] = useState('')
  const [ageCounted, setAgeCounted] = useState(values.ageCounted || 'year_end')
  const profileError = profile ? undefined : errors.profile

  return (
    <form action={formAction} className="grid gap-10" noValidate>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {state.status === 'error' && state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      {state.status === 'error' && !state.message && (
        <FormMessage tone="error">Some answers need another look. They are marked below.</FormMessage>
      )}

      <fieldset aria-describedby={profileError ? 'profile-error' : undefined} className="min-w-0">
        <legend className="text-[15px] font-semibold text-night">What kind of competition is it?</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {PROFILES.map((p) => (
            <div key={p.value} className="grid grid-rows-[1fr] gap-3">
              <label
                className="group relative flex cursor-pointer items-start gap-4 rounded-md border border-border py-4 pl-4 pr-3 transition-colors hover:bg-ice/60 has-[:checked]:border-sprint-deep has-[:checked]:bg-ice"
              >
                <input
                  type="radio"
                  name="profile"
                  value={p.value}
                  defaultChecked={values.profile === p.value}
                  onChange={() => setProfile(p.value)}
                  required
                  className="mt-1 size-5 shrink-0 accent-sprint-deep"
                />
                <span className="grid gap-1">
                  <span className="font-semibold leading-snug text-night">{p.label}</span>
                  <span className="text-[15px] leading-snug text-muted-foreground">{p.description}</span>
                </span>
              </label>
              {p.value === 'track_and_field' && (profile || values.profile) === p.value && (
                <SelectField label="Indoor or outdoor" name="setting" defaultValue={values.setting || 'outdoor'}>
                  {SETTINGS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </SelectField>
              )}
            </div>
          ))}
        </div>
        {profileError && (
          <p id="profile-error" className="mt-2 text-sm font-medium text-destructive">
            {profileError}
          </p>
        )}
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <Field
          name="name"
          label="Competition name"
          hint="As athletes and spectators will see it, for example Lagos Open Championships 2027."
          required
          maxLength={COMPETITION_NAME_MAX}
          defaultValue={values.name}
          error={errors.name}
        />
        <SelectField label="Level" name="level" defaultValue={values.level ?? ''} error={errors.level} alignEnd>
          <option value="" disabled>
            Choose
          </option>
          {LEVELS.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </SelectField>
      </div>

      <Section title="When" description="Use the time at the venue. EdgeTime shows every time in the venue’s time zone.">
        <div className="grid gap-5 sm:grid-cols-2">
          <DateTime
            label="Starts"
            dateName="startDate"
            timeName="startTime"
            date={values.startDate}
            time={values.startTime || '09:00'}
            error={errors.startDate}
          />
          <DateTime
            label="Finishes"
            dateName="endDate"
            timeName="endTime"
            date={values.endDate}
            time={values.endTime || '18:00'}
            error={errors.endDate}
            hint="Leave the day empty for a one-day competition."
          />
        </div>
        <div className="sm:max-w-[calc(50%-0.625rem)]">
          <DateTime
            label="Registration closes (optional)"
            dateName="closeDate"
            timeName="closeTime"
            date={values.closeDate}
            time={values.closeTime || '23:59'}
            error={errors.closeDate}
            hint="Athletes can ask to enter until then. Leave the day empty to keep it open until the competition starts."
          />
        </div>
        <div className="sm:max-w-sm">
          <SelectField label="Time zone" name="timezone" defaultValue={values.timezone || timeZones[0]} error={errors.timezone}>
            {timeZones.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replaceAll('_', ' ')}
              </option>
            ))}
          </SelectField>
        </div>
      </Section>

      <Section title="Where">
        <Field name="venue" label="Venue (optional)" hint="Stadium, school field or start line." maxLength={VENUE_MAX} defaultValue={values.venue} error={errors.venue} />
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <Field name="streetAddress" label="Street address (optional)" maxLength={STREET_MAX} autoComplete="street-address" defaultValue={values.streetAddress} error={errors.streetAddress} />
          <Field name="postalCode" label="Postal code (optional)" maxLength={POSTAL_CODE_MAX} autoComplete="postal-code" defaultValue={values.postalCode} error={errors.postalCode} />
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field name="city" label="Town or city (optional)" maxLength={CITY_MAX} autoComplete="address-level2" defaultValue={values.city} error={errors.city} />
          <Field
            name="region"
            label={country === 'NG' ? 'State (optional)' : 'State or region (optional)'}
            maxLength={REGION_MAX}
            list={country === 'NG' ? 'competition-ng-states' : undefined}
            autoComplete="address-level1"
            defaultValue={values.region}
            error={errors.region}
          />
          <SelectField label="Country" name="country" value={country} onChange={setCountry} error={errors.country}>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </div>
        <datalist id="competition-ng-states">
          {NIGERIAN_STATES.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </Section>

      <Section title="About and contact" description="Shown on the public page once the competition is published.">
          <div className="grid gap-1.5">
            <label htmlFor="about" className="text-[15px] font-semibold text-night">
              About (optional)
            </label>
            <p id="about-hint" className="text-sm text-muted-foreground">
              Entry rules, what to bring, how to get there.
            </p>
            <textarea
              id="about"
              name="about"
              rows={6}
              maxLength={ABOUT_MAX}
              defaultValue={values.about}
              aria-describedby={errors.about ? 'about-hint about-error' : 'about-hint'}
              aria-invalid={errors.about ? true : undefined}
              className="w-full rounded-md border border-input bg-line px-3 py-2.5 text-[16px] leading-relaxed text-night transition-colors focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive"
            />
            {errors.about && (
              <p id="about-error" className="text-sm font-medium text-destructive">
                {errors.about}
              </p>
            )}
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field name="contactEmail" type="email" label="Contact email (optional)" autoComplete="email" defaultValue={values.contactEmail} error={errors.contactEmail} />
            <Field name="contactPhone" type="tel" label="Contact phone (optional)" autoComplete="tel" defaultValue={values.contactPhone} error={errors.contactPhone} />
          </div>
          {withBanner && (
            <div className="grid gap-1.5">
              <label htmlFor="banner" className="text-[15px] font-semibold text-night">
                Banner (optional)
              </label>
              <p id="banner-hint" className="text-sm text-muted-foreground">
                JPEG, PNG or WebP, at most 2 MB. Use a wide image of about 1600 × 800 pixels with the logo or name in the middle: a square logo or a tall poster gets cut off. You can add or change it later.
              </p>
              <input
                id="banner"
                name="banner"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-describedby={errors.banner ? 'banner-hint banner-error' : 'banner-hint'}
                aria-invalid={errors.banner ? true : undefined}
                className="min-h-11 w-full rounded-md border border-input bg-line px-3 py-2 text-[15px] text-night file:mr-3 file:rounded file:border-0 file:bg-ice file:px-3 file:py-1.5 file:font-semibold file:text-sprint-deep aria-invalid:border-destructive"
              />
              {errors.banner && (
                <p id="banner-error" className="text-sm font-medium text-destructive">
                  {errors.banner}
                </p>
              )}
            </div>
          )}
        </Section>

      <Section title="Age groups" description="Which day an athlete’s age is worked out on, for events with an age group such as U18. EdgeTime then only lets athletes who fit enter.">
        <fieldset className="grid gap-3" aria-describedby={errors.ageCounted ? 'ageCounted-error' : undefined}>
          <legend className="text-[15px] font-semibold text-night">Count each athlete’s age on</legend>
          {AGE_RULES.map((r) => (
            <label
              key={r.value}
              className="flex cursor-pointer items-start gap-3 rounded-md border border-border py-3 pl-4 pr-3 transition-colors hover:bg-ice/60 has-[:checked]:border-sprint-deep has-[:checked]:bg-ice"
            >
              <input
                type="radio"
                name="ageCounted"
                value={r.value}
                checked={ageCounted === r.value}
                onChange={() => setAgeCounted(r.value)}
                className="mt-1 size-5 shrink-0 accent-sprint-deep"
              />
              <span className="grid gap-0.5">
                <span className="text-[15px] font-semibold text-night">{r.label}</span>
                <span className="text-sm text-muted-foreground">{r.hint}</span>
              </span>
            </label>
          ))}
          {errors.ageCounted && (
            <p id="ageCounted-error" className="text-sm font-medium text-destructive">
              {errors.ageCounted}
            </p>
          )}
        </fieldset>
        {ageCounted === 'date' && (
          <div className="sm:max-w-[16rem]">
            <Field name="ageDate" type="date" label="Your date" required defaultValue={values.ageDate} error={errors.ageDate} />
          </div>
        )}
      </Section>

      <Section
        title="Sponsor"
        description="Who supports your meet. With a name or logo, the public page gets a Sponsor tab showing all of this. Leave it empty if there is no sponsor."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <Field name="sponsorName" label="Sponsor’s name (optional)" maxLength={SPONSOR_NAME_MAX} defaultValue={values.sponsorName} error={errors.sponsorName} />
          <Field name="sponsorUrl" type="url" inputMode="url" label="Website (optional)" hint="Starts with https://" maxLength={300} defaultValue={values.sponsorUrl} error={errors.sponsorUrl} />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="sponsorAbout" className="text-[15px] font-semibold text-night">
            About the sponsor (optional)
          </label>
          <p id="sponsorAbout-hint" className="text-sm text-muted-foreground">
            A few lines on who they are and what they do. Press Enter twice to start a new paragraph.
          </p>
          <textarea
            id="sponsorAbout"
            name="sponsorAbout"
            rows={6}
            maxLength={SPONSOR_ABOUT_MAX}
            defaultValue={values.sponsorAbout}
            aria-describedby={errors.sponsorAbout ? 'sponsorAbout-hint sponsorAbout-error' : 'sponsorAbout-hint'}
            aria-invalid={errors.sponsorAbout ? true : undefined}
            className="w-full rounded-md border border-input bg-line px-3 py-2.5 text-[16px] leading-relaxed text-night transition-colors focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive"
          />
          {errors.sponsorAbout && (
            <p id="sponsorAbout-error" className="text-sm font-medium text-destructive">
              {errors.sponsorAbout}
            </p>
          )}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field name="sponsorEmail" type="email" label="Sponsor’s email (optional)" autoComplete="off" defaultValue={values.sponsorEmail} error={errors.sponsorEmail} />
          <Field name="sponsorPhone" type="tel" label="Sponsor’s phone (optional)" autoComplete="off" defaultValue={values.sponsorPhone} error={errors.sponsorPhone} />
        </div>
        <fieldset className="grid gap-5 sm:grid-cols-2">
          <legend className="mb-1 text-[15px] font-semibold text-night">Social media (optional)</legend>
          {SPONSOR_SOCIALS.map((s) => (
            <Field
              key={s.field}
              name={s.field}
              type="url"
              inputMode="url"
              label={s.label}
              placeholder={s.example}
              maxLength={300}
              defaultValue={values[s.field]}
              error={errors[s.field]}
            />
          ))}
        </fieldset>
      </Section>

      <Section title="On the public page" description="Extras spectators see on the competition’s page.">
        <Field
          name="streamUrl"
          type="url"
          inputMode="url"
          label="Live stream link (optional)"
          hint="YouTube, Facebook or any https:// address. A Watch live button links to it."
          maxLength={300}
          defaultValue={values.streamUrl}
          error={errors.streamUrl}
        />
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            name="hideScratched"
            defaultChecked={values.hideScratched === 'on'}
            className="mt-1 size-5 shrink-0 accent-sprint-deep"
          />
          <span className="grid gap-0.5">
            <span className="text-[15px] font-semibold text-night">Hide scratched entries</span>
            <span className="text-sm text-muted-foreground">Withdrawn athletes and teams drop off the public participants list. You still see them here.</span>
          </span>
        </label>
      </Section>

      <div className="grid gap-4 border-t border-border pt-6">
        {footnote && <p className="max-w-[60ch] text-[15px] text-muted-foreground">{footnote}</p>}
        <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
          {pending ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  )
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  const id = `section-${title.toLowerCase().replace(/\W+/g, '-')}`
  return (
    <section aria-labelledby={id} className="grid gap-5">
      <div>
        <h2 id={id} className="border-b-2 border-sprint pb-2 text-[20px] font-bold italic text-night">
          {title}
        </h2>
        {description && <p className="mt-2 max-w-[60ch] text-[15px] text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function DateTime({
  label,
  dateName,
  timeName,
  date,
  time,
  error,
  hint,
}: {
  label: string
  dateName: string
  timeName: string
  date?: string
  time: string
  error?: string
  hint?: string
}) {
  const errorId = error ? `${dateName}-error` : undefined
  const hintId = hint ? `${dateName}-hint` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <fieldset className="grid min-w-0 gap-1.5">
      <legend className="mb-1.5 text-[15px] font-semibold text-night">{label}</legend>
      <div className="grid grid-cols-[minmax(0,1fr)_9rem] gap-2">
        <input
          type="date"
          name={dateName}
          aria-label={`${label}: day`}
          defaultValue={date}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="h-11 w-full rounded-md border border-input bg-line px-3 text-[16px] text-night focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive"
        />
        <input
          type="time"
          name={timeName}
          aria-label={`${label}: time`}
          defaultValue={time}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="h-11 w-full rounded-md border border-input bg-line px-3 text-[16px] tabular-nums text-night focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive"
        />
      </div>
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

function SelectField({
  label,
  name,
  error,
  children,
  defaultValue,
  value,
  onChange,
  alignEnd,
}: {
  label: string
  name: string
  error?: string
  children: ReactNode
  defaultValue?: string
  value?: string
  onChange?: (v: string) => void
  alignEnd?: boolean
}) {
  const errorId = error ? `${name}-error` : undefined
  return (
    <div className={alignEnd ? 'grid content-end gap-1.5' : 'grid gap-1.5'}>
      <label htmlFor={name} className="text-[15px] font-semibold text-night">
        {label}
      </label>
      <Select
        id={name}
        name={name}
        {...(value !== undefined ? { value, onChange: (e) => onChange?.(e.target.value) } : { defaultValue })}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
      >
        {children}
      </Select>
      {error && (
        <p id={errorId} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
