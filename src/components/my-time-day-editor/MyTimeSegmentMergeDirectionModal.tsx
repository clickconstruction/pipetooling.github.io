import type { CSSProperties } from 'react'

export type MyTimeSegmentMergeDirectionModalProps = {
  open: boolean
  onClose: () => void
  mergeUpVisible: boolean
  mergeDownVisible: boolean
  onMergeUp: () => void
  onMergeDown: () => void
  disabled?: boolean
  /** When set, Merge up is disabled (e.g. incompatible clock row metadata). */
  mergeUpBlocked?: boolean
  mergeUpBlockedTitle?: string
  mergeDownBlocked?: boolean
  mergeDownBlockedTitle?: string
  /** When true, title is “Segment actions” and a Reject row is shown (compact mobile × flow). */
  showReject?: boolean
  onReject?: () => void
  rejectDisabled?: boolean
  /** Above Assign popover (1250); below full-screen My Time flows if any. */
  overlayZIndex?: number
}

const actionBtn: CSSProperties = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.55rem 0.85rem',
  fontSize: '0.8125rem',
  border: '1px solid var(--border-strong)',
  borderRadius: 8,
  background: 'var(--surface)',
  color: 'var(--text-700)',
  cursor: 'pointer',
  textAlign: 'center',
  fontFamily: 'inherit',
}

export function MyTimeSegmentMergeDirectionModal({
  open,
  onClose,
  mergeUpVisible,
  mergeDownVisible,
  onMergeUp,
  onMergeDown,
  disabled = false,
  mergeUpBlocked = false,
  mergeUpBlockedTitle,
  mergeDownBlocked = false,
  mergeDownBlockedTitle,
  showReject = false,
  onReject,
  rejectDisabled = false,
  overlayZIndex = 1260,
}: MyTimeSegmentMergeDirectionModalProps) {
  if (!open) return null

  const titleText = showReject ? 'Segment actions' : 'Merge'
  const rejectBusy = rejectDisabled

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: overlayZIndex,
        padding: 'calc(16px + var(--app-top-chrome, 0px)) 16px 16px',
      }}
      onClick={onClose}
      role="presentation"
    >
      <div
        style={{
          background: 'var(--surface)',
          borderRadius: 12,
          maxWidth: 360,
          width: '100%',
          padding: '1.1rem 1.2rem',
          boxShadow: '0 20px 40px rgba(0,0,0,0.15)',
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        data-day-editor
        aria-modal
        aria-labelledby="my-time-merge-direction-title"
      >
        <h3
          id="my-time-merge-direction-title"
          style={{ margin: '0 0 0.85rem', fontSize: '1rem', fontWeight: 700, color: 'var(--text-strong)' }}
        >
          {titleText}
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {mergeUpVisible ? (
            <button
              type="button"
              disabled={disabled || mergeUpBlocked}
              title={mergeUpBlocked ? mergeUpBlockedTitle : undefined}
              aria-label={mergeUpBlocked && mergeUpBlockedTitle ? mergeUpBlockedTitle : undefined}
              style={{
                ...actionBtn,
                cursor: disabled || mergeUpBlocked ? 'not-allowed' : 'pointer',
                opacity: disabled || mergeUpBlocked ? 0.6 : 1,
              }}
              onClick={() => {
                if (mergeUpBlocked) return
                onMergeUp()
                onClose()
              }}
            >
              Merge up
            </button>
          ) : null}
          {mergeDownVisible ? (
            <button
              type="button"
              disabled={disabled || mergeDownBlocked}
              title={mergeDownBlocked ? mergeDownBlockedTitle : undefined}
              aria-label={mergeDownBlocked && mergeDownBlockedTitle ? mergeDownBlockedTitle : undefined}
              style={{
                ...actionBtn,
                cursor: disabled || mergeDownBlocked ? 'not-allowed' : 'pointer',
                opacity: disabled || mergeDownBlocked ? 0.6 : 1,
              }}
              onClick={() => {
                if (mergeDownBlocked) return
                onMergeDown()
                onClose()
              }}
            >
              Merge down
            </button>
          ) : null}
          {showReject ? (
            <button
              type="button"
              disabled={disabled || rejectBusy}
              style={{
                ...actionBtn,
                border: '1px solid #fecaca',
                background: 'var(--bg-red-tint)',
                color: 'var(--text-red-700)',
                fontWeight: 600,
                cursor: disabled || rejectBusy ? 'not-allowed' : 'pointer',
                opacity: disabled || rejectBusy ? 0.6 : 1,
              }}
              onClick={() => {
                onReject?.()
                onClose()
              }}
            >
              Reject session
            </button>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          style={{
            marginTop: 12,
            display: 'block',
            width: '100%',
            padding: '0.5rem 0.85rem',
            fontSize: '0.8125rem',
            border: '1px solid var(--border)',
            borderRadius: 8,
            background: 'var(--bg-subtle)',
            color: 'var(--text-600)',
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
