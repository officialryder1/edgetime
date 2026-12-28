import { listName } from '@/lib/athletes'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ClubStatus } from '@/components/athlete/club-status'
import { DetailsList } from '@/components/athlete/details-list'
import { SupportLink } from '@/components/site/support-link'
import { toValues } from '@/lib/athlete-profile'
import { photoUrls } from '@/lib/photos'
import type { Database } from '@/lib/supabase/database.types'
import { PhoneForm } from './phone-form'
import { PhotoPicker } from './photo-picker'
import { ProfileForm } from './profile-form'

/** Picture, name and phone. An athlete's are read-only once given; an organizer with no athlete profile edits theirs. */
export async function YourDetails({ supabase, userId, email }: { supabase: SupabaseClient<Database>; userId: string; email: string }) {
  const [{ data: profile }, { data: athlete }, photos, { data: standings }] = await Promise.all([
    supabase.from('profiles').select('full_name, phone').eq('id', userId).single(),
    supabase.from('athlete_profiles').select('first_name, last_name, date_of_birth, sex, club, country_code').eq('user_id', userId).maybeSingle(),
    photoUrls(supabase, [userId]),
    supabase.rpc('my_clubs'),
  ])
  const standing = standings?.find((s) => s.managed_athlete_id === null)
  return (
    <section aria-labelledby="details">
      <h2 id="details" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
        Your details
      </h2>
      <div className="mt-6 grid max-w-lg gap-7">
        <PhotoPicker name={athlete ? listName(athlete.first_name, athlete.last_name) : (profile?.full_name ?? '')} src={photos.get(userId) ?? null} locks={athlete !== null} />
        <div>
          <p className="text-[15px] font-semibold text-night">Email</p>
          <p className="mt-1 break-words text-night">{email}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            You sign in with this address. Need a different one? <SupportLink subject="Change my EdgeTime email address" />.
          </p>
        </div>
        {athlete ? (
          <>
            <div>
              <DetailsList values={toValues(athlete)} />
              {standing && (
                <div className="border-t border-border py-1.5">
                  <ClubStatus standing={standing} />
                </div>
              )}
              {profile?.phone && (
                <dl className="border-t border-border">
                  <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-2.5">
                    <dt className="text-[15px] text-muted-foreground">Phone</dt>
                    <dd className="font-semibold text-night">{profile.phone}</dd>
                  </div>
                </dl>
              )}
              <p className="mt-4 rounded-md bg-ice px-4 py-3 text-[15px]">
                Your details are locked so results stay with the right person. Something wrong? <SupportLink />.
              </p>
            </div>
            {!profile?.phone && <PhoneForm />}
          </>
        ) : (
          <ProfileForm fullName={profile?.full_name ?? ''} phone={profile?.phone ?? ''} />
        )}
      </div>
    </section>
  )
}
