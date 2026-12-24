import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/** Searches every public competition; the answer is the Competitions page, so it works without JavaScript too. */
export function MeetSearch({ q = '' }: { q?: string }) {
  return (
    <form action="/results" role="search" className="flex gap-2">
      <div className="relative flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" name="q" defaultValue={q} maxLength={60} aria-label="Search competitions by name, venue or city" placeholder="Meet or city" className="h-12 pl-11" />
      </div>
      <Button type="submit" size="lg" className="h-12 bg-night hover:bg-night/85">
        Search
      </Button>
    </form>
  )
}
