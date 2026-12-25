const SIDE = 512

/** A square JPEG from the middle of the picture. Redrawing it also drops the place and time a phone stores in a photo. */
export async function squareJpeg(file: File): Promise<Blob> {
  const image = await createImageBitmap(file)
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIDE
  // Faces sit above the middle of a portrait photo.
  canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 4, side, side, 0, 0, SIDE, SIDE)
  image.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty'))), 'image/jpeg', 0.85))
}
