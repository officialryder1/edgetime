'use client'

import { Camera } from 'lucide-react'
import { useActionState, useEffect, useRef, useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/field'
import { IDLE, type FormState } from '@/lib/auth/form-state'
import { savePhoto } from './actions'

const SIDE = 512

/** A square JPEG from the middle of the picture. Redrawing it also drops the place and time a phone stores in a photo. */
async function squareJpeg(file: File): Promise<Blob> {
  const image = await createImageBitmap(file)
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIDE
  // Faces sit above the middle of a portrait photo.
  canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 4, side, side, 0, 0, SIDE, SIDE)
  image.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty'))), 'image/jpeg', 0.85))
}

/** Choose a picture, see it, then save it. An athlete's picture locks once saved; organizers can replace theirs. */
export function PhotoPicker({ name, src, locks }: { name: string; src: string | null; locks: boolean }) {
  const [picked, setPicked] = useState<{ blob: Blob; url: string; saved?: boolean } | null>(null)
  const [problem, setProblem] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const [state, action, pending] = useActionState(async (prev: FormState): Promise<FormState> => {
    if (!picked) return prev
    const form = new FormData()
    form.set('photo', picked.blob, 'photo.jpg')
    const next = await savePhoto(prev, form)
    // The preview stays until the page brings the saved picture, so nobody is asked to add it again.
    if (next.status === 'success') setPicked({ ...picked, saved: true })
    return next
  }, IDLE)

  const preview = picked?.url
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function choose(file: File | undefined) {
    if (!file) return
    setProblem('')
    try {
      const blob = await squareJpeg(file)
      setPicked({ blob, url: URL.createObjectURL(blob) })
    } catch {
      setProblem('This file could not be opened as a picture. Try a JPEG or PNG photo.')
    }
    if (input.current) input.current.value = ''
  }

  const fixed = locks && (src !== null || picked?.saved === true)
  return (
    <div className="grid gap-4">
      {(problem || (state.status === 'error' && !pending)) && <FormMessage tone="error">{problem || state.message}</FormMessage>}
      <div className="flex flex-wrap items-center gap-5">
        <Avatar src={preview ?? src} name={name} className="size-24 text-[32px]" />
        {!fixed && (
          <form action={action} className="grid gap-2">
            <input
              ref={input}
              id="photo"
              type="file"
              accept="image/*"
              className="sr-only"
              tabIndex={-1}
              aria-label="Profile picture file"
              onChange={(e) => choose(e.target.files?.[0])}
            />
            <div className="flex flex-wrap gap-2">
              {picked && !picked.saved && (
                <Button type="submit" disabled={pending}>
                  {pending ? 'Saving…' : 'Save picture'}
                </Button>
              )}
              <Button type="button" variant="outline" disabled={pending} onClick={() => input.current?.click()} className="gap-2">
                <Camera aria-hidden="true" className="size-4" />
                {picked || src ? 'Choose another' : 'Add a picture'}
              </Button>
            </div>
            <p className="max-w-[42ch] text-sm text-muted-foreground">
              {locks
                ? 'A clear photo of your face. Only you, EdgeTime and organizers of meets you enter see it. Once saved, it can’t be changed.'
                : 'Only you and EdgeTime see it.'}
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
