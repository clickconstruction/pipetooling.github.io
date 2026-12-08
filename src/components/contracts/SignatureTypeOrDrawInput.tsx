import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { SIGN_PRESS_MIN_HEIGHT } from './signatureFormStyles'
import SignaturePad from 'signature_pad'
import { EstimateAcceptTypedSignatureLine } from '../estimates/EstimateAcceptTypedSignatureLine'
import { signatureFormStrings, type SignatureFormLang } from '../../lib/signatureFormStrings'
import { signatureCanvasSize } from '../../lib/signatureCanvasSize'

/**
 * The Type / Draw signature input every signing surface shares (v2.3159):
 * a two-button mode switch, the cursive typed-name preview line, or a
 * finger/mouse canvas (signature_pad) with a Clear button. Lifted out of
 * ContractAcceptSignatureForm so the Bid Room can offer a drawn signature
 * too, without adopting that form's heading / disclosure / submit chrome.
 *
 * The parent owns `mode` (so it can reset hints on a switch) and reads the
 * drawing through the imperative handle at submit time — the PNG only exists
 * once the signer presses the button, exactly like the contract form.
 */

export type SignatureMode = 'type' | 'draw'

export type SignatureTypeOrDrawHandle = {
  /** True when in draw mode and nothing has been drawn (or the pad isn't mounted). */
  isEmpty: () => boolean
  /** The drawn signature as a PNG data URL, or null when empty / in type mode. */
  toDataURL: () => string | null
  clear: () => void
}

export type SignatureTypeOrDrawInputProps = {
  mode: SignatureMode
  onModeChange: (mode: SignatureMode) => void
  /** Drives the typed-signature preview line. */
  printedName: string
  placeholderName?: string
  disabled?: boolean
  /** `center` (contract / lien pages) or `left` (the Bid Room's inline form). */
  align?: 'center' | 'left'
  /** Width cap for the preview line and canvas. */
  maxWidth?: number
  /** v2.3636: the language of Type / Draw, the draw hint and Clear. Default English. */
  lang?: SignatureFormLang
  /** v2.4274: the switch is hidden — the form allows this one mode only. */
  lockMode?: SignatureMode
  /** The typed line's date keeps a line of its own, at the right edge (the signing page, v2.9539). */
  dateOnOwnLine?: boolean
}

export const SIGNATURE_NAME_PLACEHOLDER = 'Your full legal name'

/**
 * The signature "paper" is always white with dark ink, in both themes: the
 * canvas IS the PNG the office files, prints and shows on the signed record,
 * so it must not follow the dark theme. Real colors, not tokens — a canvas
 * fillStyle cannot read CSS variables, and `'var(--surface)'` silently fell
 * back to black, hiding the ink (fixed v2.3164). rgb() on purpose: the
 * theme-tokenize check rewrites neutral hexes, and this literal is deliberate.
 */
export const SIGNATURE_PAPER_COLOR = 'rgb(255, 255, 255)'
export const SIGNATURE_INK_COLOR = 'rgb(17, 24, 39)'

const CANVAS_W = 400
const CANVAS_H = 160

const segmentBtnStyle = (active: boolean): CSSProperties => ({
  minHeight: SIGN_PRESS_MIN_HEIGHT,
  padding: '0 1.1rem',
  fontSize: '0.9rem',
  fontWeight: 600,
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  cursor: 'pointer',
  background: active ? '#ea580c' : 'var(--bg-subtle)',
  color: active ? 'white' : 'var(--text-700)',
})

export const SignatureTypeOrDrawInput = forwardRef<SignatureTypeOrDrawHandle, SignatureTypeOrDrawInputProps>(
  function SignatureTypeOrDrawInput(
    { mode, onModeChange, printedName, placeholderName = SIGNATURE_NAME_PLACEHOLDER, disabled = false, align = 'center', maxWidth = CANVAS_W, lang = 'en', lockMode, dateOnOwnLine = false },
    ref,
  ) {
    const s = signatureFormStrings(lang)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const padRef = useRef<SignaturePad | null>(null)
    const centered = align === 'center'

    useLayoutEffect(() => {
      if (mode !== 'draw') {
        padRef.current?.off()
        padRef.current = null
        return
      }
      const canvas = canvasRef.current
      if (!canvas) return
      // The picture takes the size of the box it is drawn in (finding 681): the pad library places ink by the
      // finger's place on the page, so a picture 400 wide in a phone's 285 box drew to the left of the finger.
      const size = (): ReturnType<typeof signatureCanvasSize> => signatureCanvasSize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio)
      const setSize = (to: ReturnType<typeof signatureCanvasSize>) => {
        // Setting either side empties the picture and puts its scale back to one.
        canvas.width = to.width
        canvas.height = to.height
        if (to.ratio !== 1) canvas.getContext('2d')?.scale(to.ratio, to.ratio)
      }
      setSize(size())
      const pad = new SignaturePad(canvas, {
        backgroundColor: SIGNATURE_PAPER_COLOR,
        penColor: SIGNATURE_INK_COLOR,
      })
      padRef.current = pad
      // A phone turned on its side, or a window dragged narrower: the box changes, so the picture follows it and
      // what was drawn is drawn again where it stood.
      const refit = () => {
        const to = size()
        if (canvas.width === to.width && canvas.height === to.height) return
        const drawn = pad.toData()
        setSize(to)
        if (drawn.length > 0) pad.fromData(drawn)
        else pad.clear()
      }
      const watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(refit) : null
      watcher?.observe(canvas)
      return () => {
        watcher?.disconnect()
        pad.off()
        padRef.current = null
      }
    }, [mode])

    useImperativeHandle(
      ref,
      () => ({
        isEmpty: () => mode !== 'draw' || !padRef.current || padRef.current.isEmpty(),
        toDataURL: () => {
          if (mode !== 'draw') return null
          const pad = padRef.current
          if (!pad || pad.isEmpty()) return null
          return pad.toDataURL('image/png')
        },
        clear: () => padRef.current?.clear(),
      }),
      [mode],
    )

    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: centered ? 'center' : 'stretch', width: '100%' }}>
        {lockMode ? null : (
          <div
            role="group"
            aria-label={s.modeAria}
            style={{
              display: 'flex',
              gap: '0.5rem',
              flexWrap: 'wrap',
              marginTop: '0.75rem',
              justifyContent: centered ? 'center' : 'flex-start',
              width: '100%',
            }}
          >
            <button type="button" disabled={disabled} onClick={() => onModeChange('type')} style={segmentBtnStyle(mode === 'type')}>
              {s.type}
            </button>
            <button type="button" disabled={disabled} onClick={() => onModeChange('draw')} style={segmentBtnStyle(mode === 'draw')}>
              {s.draw}
            </button>
          </div>
        )}

        {mode === 'type' ? (
          <div style={{ marginTop: '0.75rem', width: '100%', maxWidth }}>
            <EstimateAcceptTypedSignatureLine
              printedName={printedName}
              placeholderName={placeholderName}
              previewDate={new Date()}
              nameMutedOverride={!printedName.trim()}
              dateOnOwnLine={dateOnOwnLine}
              ariaHidden
            />
          </div>
        ) : (
          <div style={{ marginTop: '0.75rem', width: '100%', maxWidth, textAlign: centered ? 'center' : 'left' }}>
            <span style={{ display: 'block', fontWeight: 500, marginBottom: '0.35rem' }}>{s.signBelow}</span>
            <div style={{ width: '100%', maxWidth, marginLeft: centered ? 'auto' : 0, marginRight: centered ? 'auto' : 0 }}>
              <canvas
                ref={canvasRef}
                // It takes the cursor when the form brings a signer to an empty pad (finding 1050), never by Tab.
                tabIndex={-1}
                aria-label={s.drawAreaAria}
                style={{
                  display: 'block',
                  width: '100%',
                  maxWidth,
                  height: CANVAS_H,
                  touchAction: 'none',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 6,
                  background: SIGNATURE_PAPER_COLOR,
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => padRef.current?.clear()}
              disabled={disabled}
              style={{
                marginTop: '0.5rem',
                // A thumb's height, as Type and Draw stand (finding 683: it stood 40).
                minHeight: SIGN_PRESS_MIN_HEIGHT,
                padding: '0 0.85rem',
                fontSize: '0.85rem',
                border: '1px solid var(--border-strong)',
                borderRadius: 6,
                background: 'var(--bg-subtle)',
                cursor: 'pointer',
              }}
            >
              {s.clearSignature}
            </button>
          </div>
        )}
      </div>
    )
  },
)
