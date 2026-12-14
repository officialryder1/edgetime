import type { ReactNode } from 'react'

export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-[36px] font-extrabold italic leading-[1.02] tracking-tight sm:text-[42px]">{title}</h1>
      {children && <p className="mt-3 text-[17px] leading-relaxed text-muted-foreground">{children}</p>}
    </div>
  )
}
