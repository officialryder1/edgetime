/** The browser's offer to install the site (Chrome, Edge, Samsung Internet). Not in TypeScript's own types. */
export type InstallPrompt = Event & { prompt: () => Promise<unknown> }

/** How long "Not now" keeps the install notice away. */
export const QUIET_DAYS = 30

/** True while a "Not now" from `dismissedAt` (milliseconds, as stored) still counts. */
export function isQuiet(dismissedAt: string | null, now: number): boolean {
  return now - Number(dismissedAt ?? 0) < QUIET_DAYS * 86_400_000
}

/** iPhones and iPads, where only the person can install, from the Share menu. iPads call themselves Macs. */
export function isAppleTouch(userAgent: string, touchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)
}
