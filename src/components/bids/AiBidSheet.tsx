import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, X } from 'lucide-react'
import { useAiOverlayKeys } from '../../hooks/useAiOverlayKeys'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import './aiBoard.css'

type Props = {
  bidId: string
  name: string
  /** The group the bid sits in, over the details. */
  group: string
  /** The bid is open over the sheet. The sheet stays drawn under it, so the way back finds it where it was. */
  under: boolean
  back: RefObject<HTMLButtonElement>
  close: () => void
  /** Null when the list holds no other bid. */
  next: (() => void) | null
  children: ReactNode
}

/** A bid's details over the list, where the screen is too narrow for both (punch list #517, finding 13). */
export function AiBidSheet({ bidId, name, group, under, back, close, next, children }: Props) {
  const root = useRef<HTMLDivElement>(null)
  useBodyScrollLock(true)
  useAiOverlayKeys({ root, back, close, active: !under })
  // The next bid starts at its own top, and the focus stays on the press that asked for it.
  useLayoutEffect(() => {
    if (root.current) root.current.scrollTop = 0
  }, [bidId])
  useLayoutEffect(() => {
    if (!under) back.current?.focus({ preventScroll: true })
    // Once, as the sheet opens. After that the board says where the focus goes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return createPortal(
    <div
      className="aiBoard aiShade"
      style={under ? { visibility: 'hidden' } : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={'Details · ' + name}
        className="aiPanel aiSheet"
        data-click-bid={bidId}
        tabIndex={-1}
        ref={root}
      >
        <div className="aiTools">
          <strong>{group}</strong>
          {next && (
            <button type="button" data-bid-action="AiBoard/next-bid" onClick={next}>
              Next bid <ArrowRight size={15} />
            </button>
          )}
          <button type="button" ref={back} data-bid-action="AiBoard/close-details" onClick={close}>
            Close <X size={15} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
