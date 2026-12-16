import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useNarrowViewport640 } from '../hooks/useNarrowViewport640'
import { confirmOpensOn, confirmPressLook, confirmPressSize, type ConfirmDialogOptions, type ConfirmPressLook } from '../lib/confirmDialogPress'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'

/**
 * In-app replacement for window.confirm (owner request 2026-08-19: "all
 * confirmation notices should be modals" — the browser-native dialog is
 * unstyled, unthemed, and says "pipetooling.com says").
 *
 *   const confirmDialog = useConfirmDialog()
 *   if (!(await confirmDialog({ message: 'Delete this draft?', confirmLabel: 'Delete the draft', danger: true }))) return
 *
 * `confirmLabel` is required: the button names the act in the message's own
 * words ("Delete the draft", "Turn the reader off"), never a bare "OK".
 *
 * A plain confirm opens with the focus on the press that acts, so Enter does it. A red one
 * (`danger`) opens on Cancel (`confirmOpensOn`), so Enter keeps what would be lost.
 *
 * Promise-based: resolves true on confirm, false on cancel / Escape /
 * backdrop click. Renders above modal z-indexes so it works from inside
 * other dialogs. One dialog at a time; a second request while one is open
 * auto-cancels the first (matching how stacked window.confirm never
 * happened in practice).
 *
 * window.prompt gets the same treatment via usePromptDialog():
 *
 *   const promptDialog = usePromptDialog()
 *   const name = await promptDialog({ message: 'Name for the new roadmap?', confirmLabel: 'Create the roadmap' })
 *   if (name === null) return  // cancelled — same contract as window.prompt
 *
 * Resolves the entered string on confirm (Enter submits), null on cancel.
 *
 * `required: true` is for an answer the act cannot go without, such as the reason of a decline:
 * the confirm press is dead and Enter does nothing until the box holds words.
 */

/** What a confirm window is asked. The type lives in `src/lib/confirmDialogPress.ts`, so a kernel can name it without reading this file (punch list #434). */
export type { ConfirmDialogOptions }

export type PromptDialogOptions = {
  message: string
  /** Optional heading above the message. */
  title?: string
  /** Confirm button label. Required: it names the act ("Create the roadmap"), never "OK". */
  confirmLabel: string
  /** Cancel button label (default "Cancel"). */
  cancelLabel?: string
  /** Pre-filled input value (window.prompt's second argument). */
  defaultValue?: string
  placeholder?: string
  /** The box's own label, drawn over it and read out as its name ("The reason"). Without one the box has no name of its own. */
  inputLabel?: string
  /** The answer must hold words: the confirm press is dead, and Enter does nothing, while the box is empty or holds spaces alone. */
  required?: boolean
}

type ConfirmFn = (options: ConfirmDialogOptions) => Promise<boolean>
type PromptFn = (options: PromptDialogOptions) => Promise<string | null>

/**
 * The act's three looks (`confirmPressLook`). Filled blue on a plain confirm, filled red on one that cannot be taken
 * back, and outlined on the window's own ground beside a Cancel that is the safe answer, so the two are never drawn alike.
 */
const ACT_PRESS: Record<ConfirmPressLook['act'], { background: string; border: string; color: string }> = {
  filled: { background: '#2563eb', border: 'none', color: 'white' },
  red: { background: '#dc2626', border: 'none', color: 'white' },
  outlined: { background: 'var(--surface)', border: '1px solid var(--border-strong)', color: 'var(--text-link)' },
}

const ConfirmDialogContext = createContext<ConfirmFn | null>(null)
const PromptDialogContext = createContext<PromptFn | null>(null)

export function useConfirmDialog(): ConfirmFn {
  const fn = useContext(ConfirmDialogContext)
  if (!fn) throw new Error('useConfirmDialog must be used within ConfirmDialogProvider')
  return fn
}

/**
 * The confirm window where the page has one, else null. For a card that also mounts in a place with no window to
 * ask in (a card's own render test). The caller must treat null as *no*: with nowhere to ask, the act is not done.
 */
export function useConfirmDialogIfAny(): ConfirmFn | null {
  return useContext(ConfirmDialogContext)
}

export function usePromptDialog(): PromptFn {
  const fn = useContext(PromptDialogContext)
  if (!fn) throw new Error('usePromptDialog must be used within ConfirmDialogProvider')
  return fn
}

type PendingDialog =
  | { kind: 'confirm'; options: ConfirmDialogOptions; resolve: (value: boolean) => void }
  | { kind: 'prompt'; options: PromptDialogOptions; resolve: (value: string | null) => void }

function cancelValue(pending: PendingDialog): void {
  if (pending.kind === 'confirm') pending.resolve(false)
  else pending.resolve(null)
}

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingDialog | null>(null)
  const pendingRef = useRef<PendingDialog | null>(null)
  const confirmButtonRef = useRef<HTMLButtonElement>(null)
  const cancelButtonRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const [inputValue, setInputValue] = useState('')
  const narrow = useNarrowViewport640()

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      // A second request while one is open cancels the first.
      if (pendingRef.current) cancelValue(pendingRef.current)
      const next: PendingDialog = { kind: 'confirm', options, resolve }
      pendingRef.current = next
      setPending(next)
    })
  }, [])

  const prompt = useCallback<PromptFn>((options) => {
    return new Promise<string | null>((resolve) => {
      if (pendingRef.current) cancelValue(pendingRef.current)
      const next: PendingDialog = { kind: 'prompt', options, resolve }
      pendingRef.current = next
      setPending(next)
      setInputValue(options.defaultValue ?? '')
    })
  }, [])

  const settleCancel = useCallback(() => {
    if (pendingRef.current) cancelValue(pendingRef.current)
    pendingRef.current = null
    setPending(null)
  }, [])

  const settleConfirm = useCallback(() => {
    const current = pendingRef.current
    // A required answer with no words stays open: the press is dead, and this holds Enter to the same rule.
    if (current?.kind === 'prompt' && current.options.required && !(inputRef.current?.value ?? '').trim()) return
    if (current) {
      if (current.kind === 'confirm') current.resolve(true)
      else current.resolve(inputRef.current?.value ?? '')
    }
    pendingRef.current = null
    setPending(null)
  }, [])

  useEffect(() => {
    if (!pending) return
    if (pending.kind === 'prompt') inputRef.current?.focus()
    // A red confirm opens on Cancel (finding 339), as one that asks for it does: Enter then keeps what would be lost.
    else if (confirmOpensOn(pending.options) === 'cancel') cancelButtonRef.current?.focus()
    else confirmButtonRef.current?.focus()
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        settleCancel()
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [pending, settleCancel])

  const safeCancel = pending?.kind === 'confirm' && pending.options.cancelIsSafe === true
  /** How the act is drawn: filled blue, red, or outlined beside a safe Cancel (`confirmPressLook`). A prompt's act is always filled. */
  const actLook = pending?.kind === 'confirm' ? confirmPressLook(pending.options).act : 'filled'
  /** 44 px presses at a phone's width, the desk look unchanged (`confirmPressSize`). */
  const pressSize = confirmPressSize(narrow)
  /** A required answer that holds no words yet: the confirm press is dead. */
  const needsWords = pending?.kind === 'prompt' && pending.options.required === true && !inputValue.trim()

  return (
    <ConfirmDialogContext.Provider value={confirm}>
      <PromptDialogContext.Provider value={prompt}>
        {children}
        {pending ? (
          <div
            role="presentation"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 3000,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem',
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) settleCancel()
            }}
          >
            <div
              role={pending.kind === 'prompt' ? 'dialog' : 'alertdialog'}
              aria-modal="true"
              aria-label={pending.options.title ?? pending.options.message}
              style={{
                background: 'var(--surface)',
                color: 'var(--text-strong)',
                border: '1px solid var(--border)',
                borderRadius: 10,
                maxWidth: 420,
                width: '100%',
                padding: '1.1rem 1.25rem 1rem',
                boxShadow: '0 1px 3px rgba(0,0,0,0.1), 0 16px 48px rgba(0,0,0,0.18)',
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {pending.options.title ? (
                <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem', fontWeight: 600 }}>{pending.options.title}</h2>
              ) : null}
              <p style={{ margin: 0, fontSize: '0.95rem', lineHeight: 1.5, whiteSpace: 'pre-line' }}>
                {pending.options.message}
              </p>
              {pending.kind === 'prompt' && pending.options.inputLabel ? (
                <label htmlFor={inputId} style={{ display: 'block', marginTop: '0.75rem', marginBottom: '-0.45rem', fontSize: '0.85rem', fontWeight: 600 }}>
                  {pending.options.inputLabel}
                </label>
              ) : null}
              {pending.kind === 'prompt' ? (
                <input
                  ref={inputRef}
                  id={inputId}
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      settleConfirm()
                    }
                  }}
                  placeholder={pending.options.placeholder}
                  aria-required={pending.options.required ? true : undefined}
                  style={{
                    marginTop: '0.75rem',
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '0.5rem 0.65rem',
                    background: 'var(--surface)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 6,
                    color: 'var(--text-strong)',
                    fontSize: '0.95rem',
                  }}
                />
              ) : null}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1.1rem' }}>
                <button
                  ref={cancelButtonRef}
                  type="button"
                  onClick={settleCancel}
                  style={{
                    ...pressSize,
                    background: safeCancel ? '#2563eb' : 'var(--bg-muted)',
                    border: safeCancel ? '1px solid #2563eb' : '1px solid var(--border-strong)',
                    borderRadius: 6,
                    color: safeCancel ? 'white' : 'var(--text-700)',
                    fontWeight: safeCancel ? 600 : 500,
                    fontSize: '0.875rem',
                    cursor: 'pointer',
                  }}
                >
                  {pending.options.cancelLabel ?? 'Cancel'}
                </button>
                <button
                  ref={confirmButtonRef}
                  type="button"
                  onClick={settleConfirm}
                  disabled={needsWords}
                  style={{
                    ...pressSize,
                    background: needsWords ? DEAD_PRESS_FILL : ACT_PRESS[actLook].background,
                    border: needsWords ? 'none' : ACT_PRESS[actLook].border,
                    borderRadius: 6,
                    color: needsWords ? DEAD_PRESS_TEXT : ACT_PRESS[actLook].color,
                    fontWeight: 600,
                    fontSize: '0.875rem',
                    cursor: needsWords ? 'not-allowed' : 'pointer',
                  }}
                >
                  {pending.options.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </PromptDialogContext.Provider>
    </ConfirmDialogContext.Provider>
  )
}
