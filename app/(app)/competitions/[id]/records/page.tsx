import { redirect } from 'next/navigation'

/** Records are part of the Statistics page now. Kept so saved links still work. */
export default async function RecordsPage({ params }: PageProps<'/competitions/[id]/records'>) {
  redirect(`/competitions/${(await params).id}/statistics/records`)
}
