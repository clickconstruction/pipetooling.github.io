/**
 * The size of a signature pad's own picture (finding 681).
 *
 * A canvas has two sizes: the box it is drawn in on the page, and the picture it holds inside. The pad library
 * (signature_pad) places ink by where the finger is on the page, measured from the box's corner, with no scale.
 * The pad kept a picture 400 wide whatever its box, so on a phone, where the box is 285 wide, a finger 208 in
 * drew at 148: the ink trailed to the left of the finger and the right 29 percent of the pad took no ink.
 * At 400 or wider the two sizes agreed, which is why no desk ever showed it.
 *
 * So the picture takes the box's size. On a sharp screen it holds more dots than the box has points, and the
 * drawing is scaled by `ratio` so the library's page distances still land under the finger. Pure.
 */

/** The picture's size before the box has been laid out (a test page, a pad not yet on the screen). */
export const SIGNATURE_CANVAS_FALLBACK = { width: 400, height: 160, ratio: 1 } as const

/** A sharper picture than this adds bytes to the PNG the office files and nothing a signature needs. */
export const SIGNATURE_CANVAS_MAX_RATIO = 2

export type SignatureCanvasSize = { width: number; height: number; ratio: number }

/**
 * `boxWidth` and `boxHeight` are the canvas's drawn size in page points, inside its border. `screenRatio` is the
 * screen's dots per point (`window.devicePixelRatio`).
 */
export function signatureCanvasSize(boxWidth: number, boxHeight: number, screenRatio: number | null | undefined): SignatureCanvasSize {
  if (!(boxWidth > 0) || !(boxHeight > 0)) return { ...SIGNATURE_CANVAS_FALLBACK }
  const asked = typeof screenRatio === 'number' && Number.isFinite(screenRatio) ? screenRatio : 1
  const ratio = Math.min(SIGNATURE_CANVAS_MAX_RATIO, Math.max(1, asked))
  return { width: Math.round(boxWidth * ratio), height: Math.round(boxHeight * ratio), ratio }
}
