import Link from 'next/link'
import { PageHeading } from '@/components/site/page-heading'
import { Avatar } from '@/components/ui/avatar'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { FormMessage } from '@/components/ui/field'
import { Flag } from '@/components/ui/flag'
import { toValues } from '@/lib/athlete-profile'
import { requirePlatformAdmin } from '@/lib/auth/session'
import { UUID } from '@/lib/auth/validation'
import { clubNames } from '@/lib/clubs'
import { countryOptions } from '@/lib/orgs'
import { photoUrls } from '@/lib/photos'
import { listName, nameColor } from '@/lib/athletes'
import { removePhoto } from './actions'
import { CorrectForm, CorrectPhoneForm, FindForm } from './forms'

const H2 = 'border-b-2 border-sprint pb-2 text-[22px] font-bold italic'
const DETAILS = 'first_name, last_name, date_of_birth, sex, club, country_code'

/** Support: correct what athletes and coaches can no longer change themselves. */
export default async function AdminAthletesPage({ searchParams }: PageProps<'/admin/athletes'>) {
  const [{ supabase }, query] = await Promise.all([requirePlatformAdmin('/admin/athletes'), searchParams])
  const user = typeof query.user === 'string' && UUID.test(query.user) ? query.user : null

  const [{ data: profile }, { data: own }, { data: managed }, { data: emails }, photos, clubs] = user
    ? await Promise.all([
        supabase.from('profiles').select('full_name, phone').eq('id', user).maybeSingle(),
        supabase.from('athlete_profiles').select(DETAILS).eq('user_id', user).maybeSingle(),
        supabase.from('managed_athletes').select(`id, ${DETAILS}`).eq('manager_id', user).order('last_name').order('first_name'),
        supabase.rpc('admin_user_emails', { p_ids: [user] }),
        photoUrls(supabase, [user]),
        clubNames(supabase),
      ])
    : [{ data: null }, { data: null }, { data: null }, { data: null }, new Map<string, string>(), []]
  const picked = (managed ?? []).find((a) => a.id === query.athlete)
  const editing = picked ?? own
  const name = own ? listName(own.first_name, own.last_name) : profile?.full_name || 'Name not set'
  const photo = user ? photos.get(user) : undefined

  return (
    <div className="grid gap-12 lg:grid-cols-[20rem_1fr] lg:gap-16">
      <div>
        <PageHeading title="Correct details">
          Athletes and coaches can’t change saved details. Before you correct any, make sure the request comes from the account’s own email.
        </PageHeading>
        <div className="mt-8">
          <FindForm />
        </div>
      </div>

      {profile && user && (
        <div className="grid content-start gap-10">
          {query.saved && <FormMessage tone="success">Saved. The change is in the audit log, except for pictures.</FormMessage>}
          {query.failed && <FormMessage tone="error">The picture could not be removed. Try again.</FormMessage>}
          <div className="flex flex-wrap items-center gap-4">
            <Avatar src={photo} name={name} className="size-20 text-[26px]" />
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[20px] font-bold text-night">
                {own && <Flag code={own.country_code} />}
                <span className={nameColor(own?.sex)}>{name}</span>
              </p>
              <p className="break-words text-[15px] text-muted-foreground">{emails?.[0]?.email}</p>
              {photo && (
                <div className="-ml-3">
                  <ConfirmAction action={removePhoto} fields={{ user }} label="Remove picture" question="Remove this picture for good?" confirmLabel="Remove" pendingLabel="Removing…" summary={name} />
                </div>
              )}
            </div>
          </div>

          {editing ? (
            <section aria-labelledby="correct">
              <h2 id="correct" className={H2}>
                {picked ? `${listName(picked.first_name, picked.last_name)}, coached athlete` : 'Their own details'}
              </h2>
              <p className="mt-3 max-w-[60ch] text-[15px] text-muted-foreground">
                Meets they are already entered in keep the old details. Correct those too, under Athletes and clubs of each organization.
              </p>
              {picked && (
                <Link href={`/admin/athletes?user=${user}`} className="mt-2 inline-block text-[15px] font-semibold text-sprint-deep underline-offset-4 hover:underline">
                  Back to the account
                </Link>
              )}
              <div className="mt-6 max-w-xl">
                <CorrectForm key={picked?.id ?? user} user={user} athlete={picked?.id} values={toValues(editing)} countries={countryOptions()} clubs={clubs} />
              </div>
            </section>
          ) : (
            <p className="text-muted-foreground">This account has no athlete profile.</p>
          )}

          {!picked && own && (
            <section aria-labelledby="phone-title">
              <h2 id="phone-title" className={H2}>
                Phone number
              </h2>
              <div className="mt-6 max-w-sm">
                <CorrectPhoneForm user={user} phone={profile.phone ?? ''} />
              </div>
            </section>
          )}

          {!picked && managed && managed.length > 0 && (
            <section aria-labelledby="coached">
              <h2 id="coached" className={H2}>
                Athletes they coach
              </h2>
              <ul className="divide-y divide-border border-b border-border">
                {managed.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-4 py-3">
                    <span className="flex min-w-0 items-center gap-2 font-semibold text-night">
                      <Avatar name={listName(a.first_name, a.last_name)} className="size-8 text-[13px]" />
                      <Flag code={a.country_code} />
                      <span className={nameColor(a.sex)}>{listName(a.first_name, a.last_name)}</span>
                      <span className="font-normal text-muted-foreground">{a.date_of_birth.slice(0, 4)}</span>
                    </span>
                    <Link
                      href={`/admin/athletes?user=${user}&athlete=${a.id}`}
                      aria-label={`Correct ${listName(a.first_name, a.last_name)}`}
                      className="rounded-md px-3 py-2 text-[15px] font-semibold text-sprint-deep hover:bg-ice"
                    >
                      Correct
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
