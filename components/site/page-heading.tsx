import type { ReactNode } from 'react'

/** Title block for signed-in pages: the heavy italic of the wordmark, then one plain sentence. */
export function PageHeading({ title, children, aside }: { title: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="max-w-[60ch]">
        <h1 className="text-[36px] font-extrabold italic leading-[1.02] tracking-tight text-balance sm:text-[44px]">
          {title}
        </h1>
        {children && <p className="mt-3 text-[17px] text-muted-foreground">{children}</p>}
      </div>
      {aside}
    </div>
  )
}
