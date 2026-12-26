'use client'

import { LoaderCircle } from 'lucide-react'
import { useLinkStatus } from 'next/link'

/** Inside a Link: a spinner in place of its mark while the page it leads to loads. */
export function LinkPending({ children }: { children: React.ReactNode }) {
  const { pending } = useLinkStatus()
  return pending ? <LoaderCircle aria-label="Opening" className="size-5 animate-spin self-center text-sprint-deep motion-reduce:animate-none" /> : children
}
