'use client'

import { PageHeading } from '@/components/site/page-heading'
import { Button } from '@/components/ui/button'

/** Shown when a page could not be put together, usually because the database or the sign-in service did not answer. */
export default function PageError({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-12 sm:px-8">
      <PageHeading title="This page didn’t load">EdgeTime could not get an answer in time. Everything you saved is safe. Wait a moment, then try again.</PageHeading>
      <Button type="button" size="lg" className="mt-8" onClick={() => retry()}>
        Try again
      </Button>
    </main>
  )
}
