import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Barlow, Barlow_Condensed } from 'next/font/google'
import { AwayWatch } from '@/components/site/away-watch'
import { InstallNotice } from '@/components/site/install-notice'
import { KEEP_INSTALL_PROMPT } from '@/components/site/install-script'
import './globals.css'

const barlow = Barlow({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], style: ['normal', 'italic'], variable: '--font-barlow', display: 'swap' })
const barlowCondensed = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '700', '800'], style: ['normal', 'italic'], variable: '--font-barlow-condensed', display: 'swap' })

export const metadata: Metadata = {
  title: 'EdgeTime — Track and field meet management',
  description:
    'Run athletics meets end to end: online entries and fees, seeded start lists and live results for organizers, athletes and fans.',
}

export const viewport: Viewport = { themeColor: '#0c1e30' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: KEEP_INSTALL_PROMPT }} />
        {children}
        <InstallNotice />
        <AwayWatch />
      </body>
    </html>
  )
}
