import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useNarrowViewport640 } from '../hooks/useNarrowViewport640'
import { confirmPressSize } from '../lib/confirmDialogPress'

/**
 * Small in-app confirm dialog (v2.1021) — replaces `window.confirm` where a
 * styled, theme-aware prompt should stack above a modal (leaf-dialog layer,
 * above ResponsiveModalShell's 1100). The cancel button takes focus on open —
 * safe default for destructive confirms. Escape and backdrop-click cancel.
 *
 * `keep` (v2.7690) is a second way to go ahead that loses nothing, for a question with two ways
 * out: it is drawn in blue over the red press, and the three presses stack, each the width of
 * the window, so no label is cut on a phone.
 *
 * The plain window's two presses take the shared confirm's size (`confirmPressSize`, v2.8429): 44 px
 * tall at a phone's width, the desk look unchanged. The `keep` window keeps its own 44 px at both.
 *
 * `details` (v2.9205) is content drawn under the body and over the presses, for a window that has to show what the
 * act would take: a list of changes about to be lost. A window that passes none draws exactly as it did.
 */
export default function ConfirmDialog({
  title,
  body,
  details,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  zIndex = 1300,
  keep,
}: {
  title: string
  body?: string
  /** Content under the body, a list for one. The caller draws it and keeps it short: a long one brings its own scroll box. */
  details?: ReactNode
  confirmLabel: string
  cancelLabel?: string
  onConfirm: () => void
  onCancel: () => void
  zIndex?: number
  /** A second way to go ahead, the one that loses nothing. The window then stacks its presses: this, the red one, the cancel. */
  keep?: { label: string; onPress: () => void }
}) {
  const titleId = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const narrow = useNarrowViewport640()
  /** 44 px presses at a phone's width, the desk look unchanged (`confirmPressSize`). */
  const pressSize = confirmPressSize(narrow)

  useEffect(() => {
    cancelRef.current?.focus()
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onCancel])

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onCancel}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem',
        boxSizing: 'border-box',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--surface)',
          borderRadius: 8,
          padding: '1.25rem',
          width: 'min(360px, 100%)',
          boxSizing: 'border-box',
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
        }}
      >
        <h3 id={titleId} style={{ margin: '0 0 0.5rem', fontSize: '1.0625rem' }}>{title}</h3>
        {body && <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{body}</p>}
        {details ? (
          <div data-confirm-details style={{ margin: '0 0 1rem' }}>
            {details}
          </div>
        ) : null}
        <div style={keep ? { display: 'flex', flexDirection: 'column', gap: 8 } : { display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {keep ? (
            <button
              type="button"
              data-confirm-keep
              onClick={keep.onPress}
              style={{ order: 1, minHeight: 44, padding: '0.5rem 1rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}
            >
              {keep.label}
            </button>
          ) : null}
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            style={{ ...pressSize, border: '1px solid var(--border-strong)', background: 'var(--surface)', borderRadius: 4, cursor: 'pointer', ...(keep ? { order: 3, minHeight: 44 } : null) }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{ ...pressSize, background: '#dc2626', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', ...(keep ? { order: 2, minHeight: 44 } : null) }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
