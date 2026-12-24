import { redirect } from 'next/navigation'

/** The old edit form; the Details page took its place. Kept so saved links still work. */
export default async function EditCompetitionPage({ params }: PageProps<'/competitions/[id]/edit'>) {
  redirect(`/competitions/${(await params).id}/details`)
}
