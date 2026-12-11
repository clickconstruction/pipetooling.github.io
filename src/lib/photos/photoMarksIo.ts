/**
 * Draw on a photo (punch list #497, PR 1): the browser's half. The photo is decoded at its own size, the drawing is
 * painted over it by the same painter the screen used (`paintMarks`), and the whole is read back as one JPEG: the
 * marked copy. The photo as taken is read and never written. Browser io, not pure.
 */
import { REPORT_PHOTO_MAX_BYTES } from './shrink'
import { paintMarks, type MarkCanvas, type MarkDrawing } from './photoMarks'

/** The copy's JPEG quality, first try to last: a busy photo steps down until the bucket's cap takes it. */
export const MARKED_COPY_QUALITIES = [0.86, 0.72, 0.58] as const

export type MarkedCopy = { blob: Blob; width: number; height: number }

type Decoded = { image: CanvasImageSource; width: number; height: number; done: () => void }

async function decode(photo: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(photo, { imageOrientation: 'from-image' })
      return { image: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() }
    } catch {
      // The page's own decoder, below.
    }
  }
  const url = URL.createObjectURL(photo)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('The phone could not read the photo.'))
      img.src = url
    })
    return { image: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}

function jpegOf(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The phone could not draw the marked copy.'))), 'image/jpeg', quality)
  })
}

/**
 * The marked copy of a photo: the photo at its own size with the drawing over it, as a JPEG the bucket takes. Throws
 * with the reason when the photo does not decode or the copy stays over the cap; the caller keeps the photo as taken.
 */
export async function flattenMarkedCopy(photo: Blob, drawing: MarkDrawing): Promise<MarkedCopy> {
  const src = await decode(photo)
  try {
    if (!(src.width > 0) || !(src.height > 0)) throw new Error('The phone could not read the photo.')
    const canvas = document.createElement('canvas')
    canvas.width = src.width
    canvas.height = src.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('The phone could not draw the marked copy.')
    ctx.drawImage(src.image, 0, 0, src.width, src.height)
    paintMarks(ctx as unknown as MarkCanvas, drawing, src.width, src.height)
    for (const quality of MARKED_COPY_QUALITIES) {
      const blob = await jpegOf(canvas, quality)
      if (blob.size <= REPORT_PHOTO_MAX_BYTES) return { blob, width: src.width, height: src.height }
    }
    throw new Error('The marked copy is over 2 MB.')
  } finally {
    src.done()
  }
}

/** The photo behind a tile's preview, read back from its object URL. Throws with the reason. */
export async function photoBlobFromPreview(previewUrl: string): Promise<Blob> {
  const res = await fetch(previewUrl)
  if (!res.ok) throw new Error('The photo did not open.')
  return res.blob()
}
