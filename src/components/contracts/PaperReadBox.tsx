/**
 * The box a signer reads a paper in, with **Full screen** in its top right corner (v2.9279, the corner since v2.9539).
 * The box is the page's own: half a screen tall, scrolling. The press is the icon alone, named **Full screen**, over
 * the box and inside its border, so it takes no row of its own. It opens the same box over the whole window, and
 * **Back to signing**, at its head and at its foot, or Escape, puts it back. The words, the place kept both ways and
 * Tab's wrap are `paperFullWindow.ts`.
 *
 * It is one box that changes its shape, never a second copy of the paper, so what the signer reads in the window is
 * the paper they sign. The page is pinned light, and the window stands inside the page, so it is light too.
 *
 * The window is a column: its head, which never scrolls, over the box, which does. So the head stays under a phone's
 * status bar while the words run, and the window's own top keeps clear of it (`--app-top-chrome`).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { markPhoneWindowOpen } from '../../lib/phoneSheetOpen'
import { PAPER_FULL_WINDOW_WORDS, readPlace, scrollTopForPlace, tabWrap, type PaperWindowLang } from '../../lib/contracts/paperFullWindow'
import { ModalFullScreenIcon } from '../icons/ModalFullScreenIcon'

/** A fingertip, as the signing form's own presses stand. */
const PRESS_MIN_HEIGHT = 44

const openPress: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.4rem',
  minHeight: PRESS_MIN_HEIGHT,
  padding: '0.3rem 0.8rem',
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'var(--text-700)',
  fontFamily: 'inherit',
  fontSize: '0.875rem',
  fontWeight: 600,
  cursor: 'pointer',
}
/** The corner press: a fingertip's square with nothing drawn, over the box's top right corner. */
const cornerPress: CSSProperties = {
  position: 'absolute',
  top: 0,
  zIndex: 1,
  display: 'grid',
  placeItems: 'center',
  width: PRESS_MIN_HEIGHT,
  height: PRESS_MIN_HEIGHT,
  padding: 0,
  border: 'none',
  background: 'transparent',
  color: 'var(--text-700)',
  cursor: 'pointer',
}
/** What the corner press draws: the icon on a surface of its own, so it reads over the paper's words as they scroll. */
const CORNER_FACE = 34
const cornerFace: CSSProperties = {
  display: 'grid',
  placeItems: 'center',
  width: CORNER_FACE,
  height: CORNER_FACE,
  border: '1px solid var(--border-strong)',
  borderRadius: 8,
  background: 'var(--surface)',
  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.12)',
}
/**
 * Room for the corner press at the top of the paper's words, so the first lines end before it and never run under
 * it. The face ends 39px from the box's outer corner. The box's border is 1px and its padding 1rem, and the words
 * keep 6px clear beside the face and 2px under it.
 */
const cornerRoom: CSSProperties = { float: 'right', width: 'calc(44px - 1rem)', height: 'calc(40px - 1rem)' }
const fullWindow: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 9000,
  display: 'flex',
  flexDirection: 'column',
  background: 'var(--surface)',
  color: 'var(--text-base)',
  outline: 'none',
  paddingTop: 'var(--app-top-chrome, 0px)',
}
const head: CSSProperties = {
  flex: '0 0 auto',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.75rem',
  padding: '0.5rem 1rem',
  borderBottom: '1px solid var(--border)',
  background: 'var(--surface)',
}
/** The box while the window is open: the rest of the window, scrolling. */
const fullBox: CSSProperties = { flex: '1 1 auto', minHeight: 0, overflow: 'auto', overscrollBehavior: 'contain', fontSize: '0.95rem' }
const headName: CSSProperties = { minWidth: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-strong)', overflowWrap: 'anywhere' }
const words: CSSProperties = { maxWidth: '46rem', margin: '0 auto', padding: '1rem 1rem 1.25rem' }
const foot: CSSProperties = { maxWidth: '46rem', margin: '0 auto', padding: '0 1rem calc(1.5rem + env(safe-area-inset-bottom, 0px))' }
const footPress: CSSProperties = {
  width: '100%',
  minHeight: PRESS_MIN_HEIGHT,
  padding: '0.5rem 1rem',
  border: '1px solid #2563eb',
  borderRadius: 6,
  background: '#2563eb',
  color: 'white',
  fontFamily: 'inherit',
  fontSize: '1rem',
  fontWeight: 600,
  cursor: 'pointer',
}

export function PaperReadBox({
  paperName,
  lang = 'en',
  boxStyle,
  testId = 'paper-read-box',
  children,
}: {
  /** The paper's name: the full window's heading, and its name for a screen reader. */
  paperName: string
  lang?: PaperWindowLang
  /** The box as the page draws it while it is not full. */
  boxStyle: CSSProperties
  testId?: string
  children: ReactNode
}) {
  const [full, setFull] = useState(false)
  const win = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const open = useRef<HTMLButtonElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  /** The reader's place, read just before the box changes its shape. */
  const place = useRef(0)
  const turned = useRef(false)
  /** The width of the box's own scrollbar, where a browser draws one inside the box: the press stands clear of it. */
  const [bar, setBar] = useState(0)
  const w = PAPER_FULL_WINDOW_WORDS[lang]

  const turn = useCallback((next: boolean) => {
    if (box.current) place.current = readPlace(box.current)
    turned.current = true
    setFull(next)
  }, [])

  // The page behind stays still, and on a phone the app's pill waits as it does for any window that fills the screen.
  useBodyScrollLock(full)
  useEffect(() => (full ? markPhoneWindowOpen() : undefined), [full])

  // After the box has changed its shape: the same place, and the cursor on the press that undoes what was pressed.
  useLayoutEffect(() => {
    if (!turned.current) return
    turned.current = false
    const el = box.current
    if (el) el.scrollTop = scrollTopForPlace(place.current, el)
    ;(full ? back.current : open.current)?.focus()
  }, [full])

  // A scrollbar a browser draws inside the box (a desk, never a phone) keeps its top: the press moves left of it.
  useLayoutEffect(() => {
    const el = box.current
    if (!el || full) return
    const cs = window.getComputedStyle(el)
    const wide = el.offsetWidth - el.clientWidth - (parseFloat(cs.borderLeftWidth) || 0) - (parseFloat(cs.borderRightWidth) || 0)
    setBar(wide > 0 ? wide : 0)
  }, [full, children])

  useEffect(() => {
    if (!full) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        turn(false)
        return
      }
      if (e.key !== 'Tab' || !win.current) return
      const stops = Array.from(win.current.querySelectorAll<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])'))
      const to = tabWrap(stops.length, stops.indexOf(document.activeElement as HTMLElement), e.shiftKey)
      if (to == null) return
      e.preventDefault()
      stops[to]?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [full, turn])

  return (
    <div data-testid={testId} style={{ position: 'relative' }}>
      <button ref={open} type="button" aria-label={w.open} title={w.open} style={{ ...cornerPress, right: bar }} onClick={() => turn(true)} data-testid={`${testId}-open`}>
        <span style={cornerFace}>
          <ModalFullScreenIcon fullScreen={false} size={16} />
        </span>
      </button>
      <div
        ref={win}
        {...(full ? { role: 'dialog', 'aria-modal': true, 'aria-label': w.windowName(paperName), tabIndex: -1 } : {})}
        data-paper-full={full ? '' : undefined}
        data-testid={`${testId}-window`}
        style={full ? fullWindow : undefined}
      >
        {full ? (
          <div style={head}>
            <span style={headName}>{paperName}</span>
            <button ref={back} type="button" style={{ ...openPress, flex: '0 0 auto' }} onClick={() => turn(false)} data-testid={`${testId}-back`}>
              <ModalFullScreenIcon fullScreen size={14} />
              {w.back}
            </button>
          </div>
        ) : null}
        <div ref={box} lang={lang} data-testid={`${testId}-paper`} style={full ? fullBox : boxStyle}>
          {full ? null : <span aria-hidden="true" style={cornerRoom} data-testid={`${testId}-open-room`} />}
          <div style={full ? words : undefined}>{children}</div>
          {full ? (
            <div style={foot}>
              <button type="button" style={footPress} onClick={() => turn(false)} data-testid={`${testId}-back-foot`}>
                {w.back}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export default PaperReadBox
