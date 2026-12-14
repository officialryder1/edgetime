import type { ReactNode } from 'react'
import { Wordmark } from '@/components/site/wordmark'

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center px-5 py-5 sm:px-8">
        <Wordmark />
      </header>
      <main className="mx-auto w-full max-w-[440px] flex-1 px-5 pb-16 pt-6 sm:pt-12">{children}</main>
      <div aria-hidden="true" className="h-2 bg-sprint-deep" />
    </div>
  )
}
