import { useEffect, useRef, type RefObject } from 'react'
import { useModalStackEntry } from './useModalStackEntry'

const WINDOWS =
  '[role="dialog"],[role="alertdialog"],[aria-modal="true"],dialog[open]'

/** A window on screen over this one. One left open in a tab that is now hidden does not count. */
function windowOver(root: HTMLElement, within: ParentNode) {
  return Array.from(within.querySelectorAll(WINDOWS)).some(
    (el) =>
      !el.contains(root) &&
      // What lies under the open bid stays drawn with `visibility: hidden`, which counts as visible unless asked.
      (el.checkVisibility?.({ visibilityProperty: true }) ?? true),
  )
}

/**
 * The keys of the two things AI mode on Bids opens over its list: the open bid, and a bid's details on a phone. Escape
 * closes, also after a press on an empty area, and Tab stays inside. A window over either one takes the key first.
 * `back` is the visible way out: Escape in a field goes there, and a second Escape closes.
 */
export function useAiOverlayKeys({
  root,
  back,
  close,
  active = true,
}: {
  root: RefObject<HTMLElement | null>
  back: RefObject<HTMLElement | null>
  close: () => void
  /** False while the open bid lies over the details: the keys are the bid's. */
  active?: boolean
}) {
  const top = useModalStackEntry(active)
  /** The key this one may act on: nothing stood over it when the key went down. */
  const mine = useRef<KeyboardEvent | null>(null)
  /** The last field typed in, which a press on an empty area leaves behind. */
  const typed = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)
  useEffect(() => {
    if (!active) return
    // Asked before any other listener hears the key. A window over this one closes on this same
    // key, and by the time `key` runs this one would already read as the top one.
    function before(e: KeyboardEvent) {
      const within = e.target === document.body ? document : root.current
      const free =
        top() && root.current && within && !windowOver(root.current, within)
      mine.current = free ? e : null
    }
    function type(e: Event) {
      if (
        (e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement) &&
        root.current?.contains(e.target)
      )
        typed.current = e.target
    }
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        mine.current !== e ||
        !root.current ||
        !(e.target instanceof HTMLElement)
      )
        return
      // A press on an empty area hands the focus to the body, which is still this bid.
      if (e.target === document.body) {
        if (e.key !== 'Escape') return
        e.preventDefault()
        // Words just typed get the same step first as Escape inside their field.
        const field = typed.current
        typed.current = null
        if (field?.isConnected && field.value)
          back.current?.focus({ preventScroll: true })
        else close()
        return
      }
      if (!root.current.contains(e.target)) return
      if (
        e.target.closest('[role="dialog"],dialog,[role="alertdialog"]') !==
        root.current
      )
        return
      if (e.key === 'Escape') {
        if (e.target.matches('textarea,input,[contenteditable]')) {
          back.current?.focus({ preventScroll: true })
          return
        }
        e.preventDefault()
        close()
      } else if (e.key === 'Tab') {
        const items = Array.from(
          root.current.querySelectorAll<HTMLElement>(
            'a[href],button,input,select,textarea,summary,[tabindex]',
          ),
        ).filter(
          (el) =>
            el.tabIndex >= 0 &&
            !el.matches(':disabled') &&
            el.getClientRects().length &&
            (el.checkVisibility?.({ visibilityProperty: true }) ?? true),
        )
        const first = items[0],
          last = items[items.length - 1]
        if (
          first &&
          last &&
          ((e.shiftKey && (e.target === first || e.target === root.current)) ||
            (!e.shiftKey && e.target === last))
        ) {
          e.preventDefault()
          ;(e.shiftKey ? last : first).focus()
        }
      }
    }
    window.addEventListener('keydown', before, true)
    window.addEventListener('keydown', key)
    window.addEventListener('input', type, true)
    return () => {
      window.removeEventListener('keydown', before, true)
      window.removeEventListener('keydown', key)
      window.removeEventListener('input', type, true)
    }
  }, [top, close, active, root, back])
}
