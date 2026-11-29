import type { CSSProperties } from 'react'

/**
 * What a confirm window is asked (`useConfirmDialog` of `ConfirmDialogContext`). Its home is here, so a kernel
 * that writes a confirm's words need not read the context (punch list #434: a lower layer reads nothing from one
 * above it, `npm run check:layers`). `src/contexts/ConfirmDialogContext.tsx` exports it again.
 */
export type ConfirmDialogOptions = {
  message: string
  /** Optional heading above the message. */
  title?: string
  /** Confirm button label. Required: it names the act ("Remove the code"), never "OK". */
  confirmLabel: string
  /** Cancel button label (default "Cancel"). */
  cancelLabel?: string
  /** Red confirm button for destructive actions. The window opens with the focus on Cancel, so Enter does not act. */
  danger?: boolean
  /** The cancel button is the safe answer: it is the filled blue one and takes the focus, so Enter stays put. The act is then outlined, unless it is red. */
  cancelIsSafe?: boolean
}

/** The height a thumb needs (Apple's 44 pt), the floor every phone press in the app keeps. */
export const CONFIRM_PRESS_PHONE_MIN_PX = 44

/**
 * The size of a confirm window's two presses, Cancel and the act: the shared one
 * (`ConfirmDialogContext`) and the older `ConfirmDialog` component's plain window.
 * At a desk they keep the look they always had, 35.5 px from their padding and words. At a phone's
 * width (640 px and under) they stand 44 px tall, the words centred, so a thumb lands on them. The
 * colours are the window's own and stay there. Pure.
 */
export function confirmPressSize(narrow: boolean): CSSProperties {
  return narrow
    ? { padding: '0.5rem 1rem', minHeight: CONFIRM_PRESS_PHONE_MIN_PX, boxSizing: 'border-box' }
    : { padding: '0.5rem 1rem' }
}

/**
 * Which press a confirm window opens with the focus on, so which one Enter presses (finding 339, a walk of
 * 2026-11-27, and the person's word the same day: a red confirm opens on Cancel).
 *
 * A plain confirm opens on the press that acts, as it always did: Enter does the thing asked for. A red one opens on
 * Cancel. Red means the act cannot be taken back, and until this a stray Enter on **Remove from the bench** removed.
 * `cancelIsSafe` asks for Cancel on any confirm, and still paints Cancel blue. Red alone moves the focus and paints
 * nothing. Escape cancels every confirm, as before. Pure.
 */
export function confirmOpensOn(options: { danger?: boolean; cancelIsSafe?: boolean }): 'cancel' | 'confirm' {
  return options.cancelIsSafe || options.danger ? 'cancel' : 'confirm'
}

/** How a confirm window's two presses are drawn. `quiet` is Cancel's grey. `outlined` is the act on the window's own ground, with the link's colour. */
export type ConfirmPressLook = { cancel: 'quiet' | 'filled'; act: 'filled' | 'red' | 'outlined' }

/**
 * Which press of a confirm window is filled (punch list #416, the five-fix walk of 2026-11-24, and the person's word
 * of 2026-11-29: the safe press filled, the act outlined). With `cancelIsSafe` both presses were filled blue, so
 * **Not yet** and **Publish revision 2** read as one kind of press. Now only the safe one is filled.
 *
 * - A plain confirm: the act is filled blue and Cancel is quiet, as it always was.
 * - Cancel is the safe answer: Cancel is filled blue and the act is outlined.
 * - A red confirm keeps its own rule: the act is filled red, and Cancel is blue only when the caller says it is safe.
 *
 * The two are never both filled the same way. Pure.
 */
export function confirmPressLook(options: { danger?: boolean; cancelIsSafe?: boolean }): ConfirmPressLook {
  const cancel = options.cancelIsSafe ? 'filled' : 'quiet'
  if (options.danger) return { cancel, act: 'red' }
  return { cancel, act: options.cancelIsSafe ? 'outlined' : 'filled' }
}

