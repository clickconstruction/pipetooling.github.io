import { writeContractPreviewEntry } from './contractBookPreviewHandoff'
import type { ContractBookExportEntry } from './contractRichTextDocument'

export type { ContractBookExportEntry }

/**
 * Open a Contract Book entry as a full-page preview in a new browser tab.
 *
 * Hands the entry to a real, same-origin app route (`/contract/book-preview`)
 * via a one-shot localStorage handoff, then opens that route in a new tab.
 *
 * Earlier versions generated a synthetic document and put the Download button
 * there — first `window.open('') + document.write` (tab stuck on `about:blank`),
 * then a `blob:` URL. Chromium-based browsers (Chrome, Brave) suppress downloads
 * initiated from those non-navigated `about:blank`/`blob:` contexts, so the
 * Download button failed. Rendering the preview as a normal app page means the
 * Download button runs in the real app origin, where downloads work.
 *
 * Synchronous (no `await` before `window.open`) so it stays user-gesture-
 * attributed and is not caught by popup blockers. No-op if storage is
 * unavailable (quota / private mode).
 */
/** What the press did: the tab opened, the browser held it back, or the entry could not be handed over. */
export type ContractPreviewOpened = { kind: 'opened' } | { kind: 'held-back'; url: string } | { kind: 'no-storage' }

export const CONTRACT_PREVIEW_WORDS = {
  /** Said under the paper's row when the browser held the new tab back (finding 667). */
  heldBack: 'Your browser held the new tab back.',
  /** The link's own press, drawn beside `heldBack`: a link is never held back. */
  openHere: 'Open the preview here',
  noStorage: 'The preview could not open. This browser is not keeping what the page hands to a new tab.',
} as const

/**
 * `opener` is the browser's own `window.open`, a parameter for the tests. The answer says what happened, so the
 * library can say so: a tab the browser held back drew nothing and said nothing (finding 667, a walk of 2026-11-30).
 */
export function openContractBookEntryPreview(entry: ContractBookExportEntry, opener: (url: string, target: string) => Window | null = (url, target) => window.open(url, target)): ContractPreviewOpened {
  const key = writeContractPreviewEntry(entry)
  if (!key) return { kind: 'no-storage' }
  const url = `${import.meta.env.BASE_URL}contract/book-preview?k=${encodeURIComponent(key)}`
  let win: Window | null = null
  try {
    win = opener(url, '_blank')
  } catch {
    win = null
  }
  if (!win) return { kind: 'held-back', url }
  win.focus()
  return { kind: 'opened' }
}
