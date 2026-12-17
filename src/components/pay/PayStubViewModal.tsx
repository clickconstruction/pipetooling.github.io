import { useEffect, useRef } from 'react'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

export type PayStubViewModalProps = {
  /** Dialog title, e.g. "Pay report — Taunya (6/22 – 6/28)". */
  title: string
  /** Full pay-stub HTML document from buildPayStubHtml — rendered in a sandboxed-by-origin iframe. */
  html: string
  zIndex: number
  /** Start the print as soon as the report is drawn: a phone's **Print**. The window's own Print stays for a second copy. */
  printOnOpen?: boolean
  onClose: () => void
}

/**
 * In-app viewer for a generated pay report: the built HTML document renders in an iframe
 * (it is a complete `<!DOCTYPE html>` document with its own styles), and Print calls the
 * iframe window's print() so only the stub prints — not the app page.
 */
export function PayStubViewModal({ title, html, zIndex, printOnOpen = false, onClose }: PayStubViewModalProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const printed = useRef(false)
  /** On a phone the window takes the whole screen, so the report has all the width there is. */
  const narrow = useNarrowViewport640()
  const thumb = narrow ? { minHeight: PHONE_PRESS_MIN_HEIGHT, minWidth: PHONE_PRESS_MIN_HEIGHT } : null

  // Document-level Escape: the dialog's own onKeyDown only fires with focus
  // inside it, which a click-opened modal doesn't have.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  function handlePrint() {
    const win = iframeRef.current?.contentWindow
    if (!win) return
    win.focus()
    win.print()
  }

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex,
        padding: narrow ? 'var(--app-top-chrome, 0px) 0 0' : 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem',
        boxSizing: 'border-box',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pay-stub-view-modal-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
        }}
        style={{
          background: 'var(--surface)',
          borderRadius: narrow ? 0 : 8,
          maxWidth: 900,
          width: '100%',
          height: narrow ? '100%' : 'min(90vh, 100%)',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 10px 40px rgba(0,0,0,0.15)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: narrow ? '0.5rem 0.75rem' : '0.75rem 1.25rem',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            flexWrap: narrow ? 'nowrap' : 'wrap',
          }}
        >
          <h2 id="pay-stub-view-modal-title" style={{ margin: 0, fontSize: narrow ? '0.9375rem' : '1.05rem', fontWeight: 600, flex: 1, minWidth: narrow ? 0 : 200 }}>
            {title}
          </h2>
          <button
            type="button"
            onClick={handlePrint}
            style={{
              ...thumb,
              padding: '0.4rem 0.9rem',
              background: '#2563eb',
              color: 'white',
              border: 'none',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: '0.875rem',
              fontWeight: 600,
            }}
          >
            Print
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close"
            style={{
              ...thumb,
              padding: '0.4rem 0.7rem',
              background: 'var(--surface)',
              border: '1px solid var(--border-strong)',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: '0.875rem',
            }}
          >
            ×
          </button>
        </div>
        <iframe
          ref={iframeRef}
          title={title}
          srcDoc={html}
          onLoad={() => {
            if (!printOnOpen || printed.current) return
            printed.current = true
            handlePrint()
          }}
          style={{ flex: 1, width: '100%', border: 'none', background: 'var(--surface)' }}
        />
      </div>
    </div>
  )
}
