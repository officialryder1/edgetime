import { redirect } from 'next/navigation'

/** The old Scoring page; the Statistics page took its place. Kept so saved links still work. */
export default async function ScoringPage({ params }: PageProps<'/competitions/[id]/scoring'>) {
  redirect(`/competitions/${(await params).id}/statistics`)
}
