import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import ConfirmDialog from '../ConfirmDialog'
import { LIBRARY_CLOSE_ASK_WORDS, type LibraryFormChange } from '../../lib/contracts/libraryUnsaved'
import { LibraryLostChanges } from './LibraryLostChanges'

/**
 * The ask before the Contract library, or the Contract Book opened by itself, closes on a form that holds unsaved
 * words (finding 755). `askClose` stands in for the window's own close: with nothing changed it closes at once, as
 * it always did. With a changed form it opens one confirm. **Keep editing** shuts the confirm and hands the cursor
 * back to where it was, the box of words when Escape was pressed there. **Close without saving** closes the window.
 * Escape on the confirm keeps editing: it is the confirm's own, so the window's listener leaves the key while
 * `asking` is true.
 *
 * `readUnsaved` is asked at the press itself, never kept from a draw (finding 771). The library used to hold the
 * form's answer in its own state, one draw behind the form, and its key listener one more behind that, so Escape
 * pressed right after a letter read the answer from before the letter and closed with no ask.
 *
 * `askBefore` is the same ask before any other press that would replace the form (finding 757): another tab of the
 * library, **Edit** or **Make a copy** on another row, **Add Contract** over an Edit form. With nothing changed the
 * press acts at once. **Close without saving** then does what the press was for, and **Keep editing** drops it.
 *
 * `readLost` is what the form would lose (finding 793): the ask reads it at the press, as it reads `readUnsaved`,
 * and lists it under its words, one changed box a line, the old words and then the new. It is the same window on
 * every road into it, so the list shows on each. The form's own **Cancel** comes through `askBefore` too.
 *
 * `onDrop` is told when **Close without saving** is pressed, before the press's own act (punch list #459, step 5):
 * the form's words are kept on this computer as they are typed, and the person has just said to drop them.
 */
export function useLibraryCloseAsk(
  open: boolean,
  readUnsaved: () => boolean,
  onClose: () => void,
  readLost?: () => LibraryFormChange[],
  onDrop?: () => void,
): { asking: boolean; askClose: () => void; askBefore: (act: () => void) => void; ask: ReactNode } {
  const [asking, setAsking] = useState(false)
  /** What the form would lose, read as the ask opened. */
  const [lost, setLost] = useState<LibraryFormChange[]>([])
  /** What held the cursor when the ask opened. */
  const from = useRef<HTMLElement | null>(null)
  /** What the press that opened the ask was for: the window's close, or the act that replaces the form. */
  const waiting = useRef<(() => void) | null>(null)

  const askBefore = useCallback(
    (act: () => void) => {
      if (!readUnsaved()) {
        act()
        return
      }
      from.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      waiting.current = act
      setLost(readLost?.() ?? [])
      setAsking(true)
    },
    [readUnsaved, readLost],
  )
  const askClose = useCallback(() => askBefore(onClose), [askBefore, onClose])

  const keep = useCallback(() => {
    waiting.current = null
    setAsking(false)
  }, [])
  const drop = useCallback(() => {
    const act = waiting.current
    waiting.current = null
    from.current = null
    setAsking(false)
    onDrop?.()
    act?.()
  }, [onDrop])

  // The cursor goes back once the confirm is gone, so a person who kept editing types on where they were.
  useEffect(() => {
    if (asking || !from.current) return
    const el = from.current
    from.current = null
    if (el.isConnected) el.focus()
  }, [asking])

  // A window closed from outside takes its ask with it.
  useEffect(() => {
    if (open) return
    from.current = null
    waiting.current = null
    setAsking(false)
  }, [open])

  const ask =
    open && asking ? (
      <ConfirmDialog title={LIBRARY_CLOSE_ASK_WORDS.title} body={LIBRARY_CLOSE_ASK_WORDS.body} details={lost.length > 0 ? <LibraryLostChanges changes={lost} /> : undefined} confirmLabel={LIBRARY_CLOSE_ASK_WORDS.confirm} cancelLabel={LIBRARY_CLOSE_ASK_WORDS.cancel} onConfirm={drop} onCancel={keep} />
    ) : null
  return { asking, askClose, askBefore, ask }
}
