import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

/** Scrolls a row of tabs sideways to the current one. scrollIntoView would also move the page, away from where a link's #place put it. */
export function centerCurrent(row: HTMLElement | null) {
  const tab = row?.querySelector('[aria-current]')?.getBoundingClientRect()
  if (!row || !tab) return
  const box = row.getBoundingClientRect()
  row.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2
}
