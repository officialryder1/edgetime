import Link from 'next/link'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { requirePlatformAdmin } from '@/lib/auth/session'
import { formatDate } from '@/lib/format'
import { countryName, ORG_KIND_LABEL } from '@/lib/orgs'
import type { Tables } from '@/lib/supabase/database.types'
import { unverifyOrganization, verifyOrganization } from './actions'

type OrgRow = Pick<Tables<'organizations'>, 'id' | 'name' | 'kind' | 'country_code' | 'region' | 'verified_at' | 'created_at' | 'created_by'> & {
  profiles: { full_name: string } | null
}

export default async function AdminOrganizationsPage() {
  const { supabase } = await requirePlatformAdmin('/admin')

  const { data } = await supabase
    .from('organizations')
    .select('id, name, kind, country_code, region, verified_at, created_at, created_by, profiles!organizations_created_by_fkey(full_name)')
    .order('created_at', { ascending: false })
    .limit(500)
  const orgs: OrgRow[] = data ?? []

  const creatorIds = [...new Set(orgs.map((o) => o.created_by).filter((v): v is string => Boolean(v)))]
  const { data: emails } = creatorIds.length
    ? await supabase.rpc('admin_user_emails', { p_ids: creatorIds })
    : { data: [] }
  const emailOf = new Map((emails ?? []).map((e) => [e.id, e.email]))

  const waiting = orgs.filter((o) => !o.verified_at).reverse() // oldest first: first come, first checked
  const verified = orgs.filter((o) => o.verified_at)

  return (
    <div className="grid gap-14">
      <PageHeading title="Organizations">
        Only EdgeTime creates organizations. Create one for each organizer who may host meets, then invite them as its admin. A club,
        school or university also sees the athletes who chose that name, many of them under 18, so check the person really runs it.
      </PageHeading>
      <Button asChild size="lg" className="-mt-6 w-full sm:w-auto sm:justify-self-start">
        <Link href="/organizations/new">Create an organization</Link>
      </Button>

      <section aria-labelledby="waiting">
        <SectionTitle id="waiting" count={waiting.length}>
          Waiting for verification
        </SectionTitle>
        {waiting.length === 0 ? (
          <p className="py-6 text-muted-foreground">Nothing waiting. New organizations are verified when you create them.</p>
        ) : (
          <ul className="divide-y divide-border border-b border-border">
            {waiting.map((org) => (
              <OrgListRow key={org.id} org={org} email={org.created_by ? emailOf.get(org.created_by) : undefined} date={org.created_at}>
                <form action={verifyOrganization}>
                  <input type="hidden" name="id" value={org.id} />
                  <Button type="submit" size="sm" className="w-full sm:w-auto">
                    Verify
                  </Button>
                </form>
              </OrgListRow>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="verified">
        <SectionTitle id="verified" count={verified.length}>
          Verified
        </SectionTitle>
        {verified.length === 0 ? (
          <p className="py-6 text-muted-foreground">No organization has been verified yet.</p>
        ) : (
          <ul className="divide-y divide-border border-b border-border">
            {verified.map((org) => (
              <OrgListRow key={org.id} org={org} email={org.created_by ? emailOf.get(org.created_by) : undefined} date={org.verified_at!}>
                <form action={unverifyOrganization} className="-ml-3 justify-self-start sm:ml-0 sm:justify-self-auto">
                  <input type="hidden" name="id" value={org.id} />
                  <Button type="submit" size="sm" variant="ghost" className="text-muted-foreground">
                    Remove verification
                  </Button>
                </form>
              </OrgListRow>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function SectionTitle({ id, count, children }: { id: string; count: number; children: string }) {
  return (
    <h2 id={id} className="flex items-baseline gap-3 border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
      {children}
      <span className="font-display text-[20px] not-italic tabular-nums text-muted-foreground">{count}</span>
    </h2>
  )
}

/** One organization as a start-list row: date in the narrow lane on the left, then who and where. */
function OrgListRow({ org, email, date, children }: { org: OrgRow; email?: string; date: string; children: React.ReactNode }) {
  const place = [org.region, countryName(org.country_code)].filter(Boolean).join(', ')
  const who = org.profiles?.full_name || 'Name not set'
  return (
    <li className="grid gap-x-6 gap-y-3 py-4 sm:grid-cols-[6.5rem_1fr_auto] sm:items-center">
      <span className="font-display text-[17px] font-semibold tabular-nums text-muted-foreground">{formatDate(date)}</span>
      <div className="min-w-0">
        <Link href={`/organizations/${org.id}`} className="font-semibold text-night underline-offset-4 hover:underline">
          {org.name}
        </Link>
        <p className="text-[15px] text-muted-foreground">
          {ORG_KIND_LABEL[org.kind]} in {place}
        </p>
        <p className="truncate text-[15px] text-muted-foreground">
          {org.created_by ? (
            <>
              Created by {who}
              {email && <> ({email})</>}
            </>
          ) : (
            'The account that created it no longer exists'
          )}
        </p>
      </div>
      {children}
    </li>
  )
}
