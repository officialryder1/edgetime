'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { FormState } from '@/lib/auth/form-state'
import { text } from '@/lib/auth/validation'
import { COUNTRY_CODE_SET, isOrgKind, REGION_MAX, slugify, validateOrgName } from '@/lib/orgs'
import { createClient } from '@/lib/supabase/server'

const UNIQUE_VIOLATION = '23505'

export async function registerOrganization(_prev: FormState, form: FormData): Promise<FormState> {
  const name = text(form, 'name').replace(/\s+/g, ' ')
  const kind = text(form, 'kind')
  const country = text(form, 'country').toUpperCase()
  const region = text(form, 'region')
  const values = { name, kind, country, region }

  const fieldErrors = {
    name: validateOrgName(name),
    kind: isOrgKind(kind) ? undefined : 'Choose the kind of organization.',
    country: COUNTRY_CODE_SET.has(country) ? undefined : 'Choose a country.',
    region: region.length > REGION_MAX ? `Use at most ${REGION_MAX} characters.` : undefined,
  }
  if (Object.values(fieldErrors).some(Boolean) || !isOrgKind(kind)) return { status: 'error', fieldErrors, values }

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { status: 'error', message: 'Your session has ended. Sign in again.', values }

  // The web-address name must be unique; if it is taken, add a short random suffix and retry.
  const base = slugify(name)
  let created: { id: string } | null = null
  for (let attempt = 0; attempt < 4 && !created; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 6)}`
    const { data, error } = await supabase
      .from('organizations')
      .insert({ name, slug, kind, country_code: country, region: region || null })
      .select('id')
      .single()
    if (data) created = data
    else if (error?.code !== UNIQUE_VIOLATION) {
      return { status: 'error', message: 'The organization could not be registered. Try again.', values }
    }
  }
  if (!created) return { status: 'error', message: 'The organization could not be registered. Try again.', values }

  revalidatePath('/', 'layout')
  redirect(`/organizations/${created.id}?notice=registered`)
}
