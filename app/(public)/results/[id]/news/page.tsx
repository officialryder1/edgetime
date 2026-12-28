import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { postedAt } from '@/lib/news'
import { loadPublicCompetition } from '../competition'

export async function generateMetadata({ params }: PageProps<'/results/[id]/news'>): Promise<Metadata> {
  const loaded = await loadPublicCompetition((await params).id)
  return { title: loaded ? `${loaded.competition.name}: news — EdgeTime` : 'News — EdgeTime' }
}

/** What the organizers have posted, newest first. */
export default async function PublicNewsPage({ params }: PageProps<'/results/[id]/news'>) {
  const loaded = await loadPublicCompetition((await params).id)
  if (!loaded) notFound()
  const { supabase, competition: c } = loaded
  const { data: posts } = await supabase
    .from('competition_posts')
    .select('id, title, body, created_at')
    .eq('competition_id', c.id)
    .order('created_at', { ascending: false })
    .throwOnError()

  return (
    <section aria-labelledby="news" className="mt-8 max-w-3xl">
      <h2 id="news" className="border-b-2 border-sprint pb-2 text-[22px] font-bold italic text-night">
        Latest news
      </h2>
      {!posts?.length ? (
        <p className="mt-4 text-[17px] text-muted-foreground">No news yet.</p>
      ) : (
        <ol className="divide-y divide-border">
          {posts.map((p) => (
            <li key={p.id} className="py-6">
              <article aria-labelledby={`post-${p.id}`}>
                <h3 id={`post-${p.id}`} className="text-[20px] font-bold leading-snug text-night">
                  {p.title}
                </h3>
                <p className="mt-1 text-[14px] text-muted-foreground">
                  <time dateTime={p.created_at}>{postedAt(p.created_at, c.timezone)}</time>
                </p>
                <p className="mt-3 max-w-[68ch] whitespace-pre-line text-[17px] leading-relaxed text-night">{p.body}</p>
              </article>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
