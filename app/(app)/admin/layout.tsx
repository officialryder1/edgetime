import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { requirePlatformAdmin } from '@/lib/auth/session'
import { AdminTabs } from './admin-tabs'

export const metadata: Metadata = { title: 'Admin — EdgeTime', robots: { index: false } }

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requirePlatformAdmin('/admin')

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:px-8 sm:pt-10 lg:pt-12">
      {/* On desktop the sidebar lists these sections, so the tabs only show on smaller screens. */}
      <div className="pb-8 lg:hidden">
        <AdminTabs />
      </div>
      {children}
    </main>
  )
}
