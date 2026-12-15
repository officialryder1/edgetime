// "Organizer login" in the public header: the console's own sign-in page.
import { redirect } from 'next/navigation'
import { consoleUrl } from '@/lib/hosts'

export function GET() {
  const at = consoleUrl()
  redirect(at ? new URL('/sign-in', at).toString() : '/sign-in?next=/competitions')
}
