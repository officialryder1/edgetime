import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { AppHeader } from '@/components/site/app-header'
import { requirePlatformAdmin } from '@/lib/auth/session'
import { AdminTabs } from './admin-tabs'

export const metadata: Metadata = { title: 'Admin — EdgeTime', robots: { index: false } }

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requirePlatformAdmin('/admin')

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader current="admin" isPlatformAdmin />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-10">
        <AdminTabs />
        <div className="pt-8">{children}</div>
      </main>
    </div>
  )
}
