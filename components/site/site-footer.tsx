import Link from 'next/link'
import { FooterAccountLinks } from '@/components/site/account-links'
import { Wordmark } from '@/components/site/wordmark'
import { SUPPORT_EMAIL, supportHref } from '@/lib/support'

const LINK = 'py-2.5 hover:text-night'

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-line">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 text-[15px] sm:px-8 md:grid-cols-[1fr_auto]">
        <div>
          <Wordmark />
          <p className="mt-4 text-muted-foreground">© {new Date().getFullYear()} EdgeTime</p>
          <a href="https://www.rydertech.ng/" className="inline-block py-2.5 text-muted-foreground hover:text-night">
            Built by RyderTech
          </a>
        </div>
        <nav aria-label="Footer" className="grid content-start text-muted-foreground sm:grid-cols-2 sm:gap-x-12">
          <Link href="/results" className={LINK}>Competitions</Link>
          <Link href="/for-organizers" className={LINK}>For organizers</Link>
          <FooterAccountLinks className={LINK} />
          <a href={supportHref('EdgeTime question')} className={LINK}>{SUPPORT_EMAIL}</a>
        </nav>
      </div>
    </footer>
  )
}
