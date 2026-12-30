import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { removePost, savePost } from '@/app/(app)/competitions/news-actions'
import { CompetitionTabs } from '@/components/competitions/competition-tabs'
import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'
import { ConfirmAction } from '@/components/ui/confirm-action'
import { Field, FormMessage } from '@/components/ui/field'
import { ForgetNotice } from '@/components/ui/forget-notice'
import { loadCompetition } from '@/lib/competition-access'
import { POST_BODY_MAX, POST_TITLE_MAX, postedAt } from '@/lib/news'

export const metadata: Metadata = { title: 'News — EdgeTime' }

const NOTICES: Record<string, { tone: 'success' | 'error'; text: string }> = {
  posted: { tone: 'success', text: 'Posted. It is on the News tab of the competition page now.' },
  saved: { tone: 'success', text: 'Changes saved.' },
  removed: { tone: 'success', text: 'Post removed.' },
  'too-long': { tone: 'error', text: `Give the post a title of at most ${POST_TITLE_MAX} characters and a message of at most ${POST_BODY_MAX}.` },
  'not-allowed': { tone: 'error', text: 'That change was not made. Only this competition’s organizers can post news.' },
}

/** Short news for everyone following the meet: timetable changes, weather, results ready. Newest first. */
export default async function NewsPage({ params, searchParams }: PageProps<'/competitions/[id]/news'>) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const { supabase, competition: c, org, canManage, isStaff } = await loadCompetition(id, `/competitions/${id}/news`)
  if (!isStaff) notFound()

  const { data: posts } = await supabase
    .from('competition_posts')
    .select('id, title, body, created_at, updated_at')
    .eq('competition_id', c.id)
    .order('created_at', { ascending: false })
  const notice = typeof query.notice === 'string' ? NOTICES[query.notice] : undefined

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <p className="crumb mb-4 text-[15px]">
        <Link href={`/organizations/${org.id}`} className="font-medium text-sprint-deep underline-offset-4 hover:underline">
          {org.name}
        </Link>
      </p>
      {notice && (
        <div className="mb-8">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
          <ForgetNotice />
        </div>
      )}
      <PageHeading title={c.name} />
      <CompetitionTabs id={c.id} current="news" staff={isStaff} manage={canManage} />

      {canManage && (
        <section aria-labelledby="new-post" className="mt-8 rounded-md border border-border p-5">
          <h2 id="new-post" className="mb-4 text-[18px] font-bold italic text-night">
            Post news
          </h2>
          <PostForm competitionId={c.id} submit="Post it" />
        </section>
      )}

      <section aria-labelledby="posted" className="mt-10">
        <h2 id="posted" className="flex items-baseline justify-between gap-4 border-b-2 border-sprint pb-2 text-[22px] font-bold italic">
          Posted
          <span className="font-display text-[16px] font-semibold not-italic tabular-nums text-muted-foreground">{posts?.length ?? 0}</span>
        </h2>
        {!posts?.length ? (
          <p className="mt-4 max-w-[60ch] text-muted-foreground">
            Nothing posted yet. Once you post, the competition page gets a News tab that athletes, coaches and fans can read.
          </p>
        ) : (
          <ol className="divide-y divide-border">
            {posts.map((p) => (
              <li key={p.id} className="py-5">
                <h3 className="text-[19px] font-bold text-night">{p.title}</h3>
                <p className="mt-0.5 text-[14px] text-muted-foreground">
                  {postedAt(p.created_at, c.timezone)}
                  {p.updated_at !== p.created_at && new Date(p.updated_at).getTime() - new Date(p.created_at).getTime() > 60_000 && ', edited'}
                </p>
                <p className="mt-2 max-w-[68ch] whitespace-pre-line text-[16px] leading-relaxed text-night">{p.body}</p>
                {canManage && (
                  <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-2">
                    <details className="min-w-0 flex-1 basis-full sm:basis-auto">
                      <summary className="cursor-pointer text-[15px] font-medium text-sprint-deep underline-offset-4 hover:underline">Edit</summary>
                      <div className="mt-3 rounded-md border border-border p-4">
                        <PostForm competitionId={c.id} post={p} submit="Save changes" />
                      </div>
                    </details>
                    <ConfirmAction
                      action={removePost}
                      fields={{ competition_id: c.id, post_id: p.id }}
                      label="Remove"
                      question="Remove this post?"
                      confirmLabel="Yes, remove"
                      pendingLabel="Removing…"
                      summary={p.title}
                    />
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  )
}

/** Title and message; empty for a new post, filled in when editing one. */
function PostForm({ competitionId, post, submit }: { competitionId: string; post?: { id: string; title: string; body: string }; submit: string }) {
  const key = post?.id ?? 'new'
  return (
    <form action={savePost} className="grid gap-4">
      <input type="hidden" name="competition_id" value={competitionId} />
      {post && <input type="hidden" name="post_id" value={post.id} />}
      <Field
        id={`title-${key}`}
        name="title"
        label="Title"
        required
        maxLength={POST_TITLE_MAX}
        defaultValue={post?.title}
        placeholder="100m final moved to 15:30"
      />
      <div className="grid gap-1.5">
        <label htmlFor={`body-${key}`} className="text-[15px] font-semibold text-night">
          Message
        </label>
        <textarea
          id={`body-${key}`}
          name="body"
          required
          rows={5}
          maxLength={POST_BODY_MAX}
          defaultValue={post?.body}
          className="w-full rounded-md border border-input bg-line px-3 py-2.5 text-[16px] leading-relaxed text-night transition-colors focus-visible:border-sprint-deep focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
        />
      </div>
      <Button type="submit" className="sm:justify-self-start">
        {submit}
      </Button>
    </form>
  )
}
