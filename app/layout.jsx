import { Barlow, Barlow_Condensed } from 'next/font/google'
import './globals.css'

const barlow = Barlow({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-barlow', display: 'swap' })
const barlowCondensed = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-barlow-condensed', display: 'swap' })

export const metadata = {
  title: 'EdgeTime — Track and field meet management for Nigeria',
  description:
    'Run athletics meets end to end: online entries, fees in naira, seeded start lists and live results for organizers, athletes and fans across Nigeria.',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en-NG" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body>{children}</body>
    </html>
  )
}
