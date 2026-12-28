// Competition banners, sponsor logos and information PDFs: files in the public Storage bucket competition-banners, one
// folder per competition.
import type { SupabaseClient } from '@supabase/supabase-js'
import { publicEnv } from '@/lib/env'
import type { Database } from '@/lib/supabase/database.types'

export const BANNER_BUCKET = 'competition-banners'
export const BANNER_MAX_BYTES = 2 * 1024 * 1024
export const PDF_MAX_BYTES = 5 * 1024 * 1024

const KINDS = [
  { ext: 'jpg', type: 'image/jpeg', starts: [0xff, 0xd8, 0xff] },
  { ext: 'png', type: 'image/png', starts: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
] as const

/** Why a banner was refused, by the code the upload passes back to the page. */
export const BANNER_ERRORS = {
  empty: 'Choose an image file.',
  size: 'Use an image of at most 2 MB.',
  type: 'Use a JPEG, PNG or WebP image.',
  upload: 'The banner could not be uploaded. Try again.',
  denied: 'Only the organization’s admins and this competition’s managers can change the banner.',
} as const
export type BannerError = keyof typeof BANNER_ERRORS

export const PDF_ERRORS: Record<BannerError, string> = {
  empty: 'Choose a PDF file.',
  size: 'Use a PDF of at most 5 MB.',
  type: 'That file is not a PDF. In Word, use Save as and choose PDF.',
  upload: 'The PDF could not be uploaded. Try again.',
  denied: 'Only the organization’s admins and this competition’s managers can change the PDF.',
}

/** What the file really is, from its first bytes (the browser's stated type is not trusted), or why it is refused. */
export function checkBanner(bytes: Uint8Array): { ok: true; ext: string; type: string } | { ok: false; error: BannerError } {
  if (bytes.length === 0) return { ok: false, error: 'empty' }
  if (bytes.length > BANNER_MAX_BYTES) return { ok: false, error: 'size' }
  for (const k of KINDS) if (k.starts.every((b, i) => bytes[i] === b)) return { ok: true, ext: k.ext, type: k.type }
  // WebP: "RIFF", four bytes of size, then "WEBP".
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to))
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { ok: true, ext: 'webp', type: 'image/webp' }
  return { ok: false, error: 'type' }
}

/** The same for a PDF, which starts with "%PDF-"; some programs write a few bytes before it. */
export function checkPdf(bytes: Uint8Array): { ok: true; ext: string; type: string } | { ok: false; error: BannerError } {
  if (bytes.length === 0) return { ok: false, error: 'empty' }
  if (bytes.length > PDF_MAX_BYTES) return { ok: false, error: 'size' }
  return String.fromCharCode(...bytes.slice(0, 1024)).includes('%PDF-') ? { ok: true, ext: 'pdf', type: 'application/pdf' } : { ok: false, error: 'type' }
}

/**
 * Uploads a checked file and points the competition at it (its banner, its sponsor's logo or its information PDF); the old file is
 * removed. Returns why it failed, or null.
 */
export async function storeBanner(
  supabase: SupabaseClient<Database>,
  competitionId: string,
  bytes: Uint8Array,
  kind: { ext: string; type: string },
  oldPath: string | null,
  column: 'banner_path' | 'sponsor_logo_path' | 'info_pdf_path' = 'banner_path',
): Promise<'upload' | 'denied' | null> {
  const path = `${competitionId}/${crypto.randomUUID()}.${kind.ext}`
  const { error } = await supabase.storage.from(BANNER_BUCKET).upload(path, bytes, { contentType: kind.type, cacheControl: '31536000' })
  if (error) return 'upload'
  const { data: saved } = await supabase.from('competitions').update({ [column]: path } as { banner_path: string }).eq('id', competitionId).select('id')
  if (!saved?.length) {
    await supabase.storage.from(BANNER_BUCKET).remove([path])
    return 'denied'
  }
  if (oldPath) await supabase.storage.from(BANNER_BUCKET).remove([oldPath])
  return null
}

export function bannerUrl(path: string): string {
  return `${publicEnv.supabaseUrl()}/storage/v1/object/public/${BANNER_BUCKET}/${path}`
}
