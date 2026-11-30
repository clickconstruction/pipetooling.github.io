/**
 * The signing page sends a signature once more by itself when the first send got no answer (finding 715).
 *
 * A signer scans a code, reads the paper, then presses **Submit signature**. On a phone the page's connection to the
 * server has sat idle while they read, and the network may have dropped it. A desk's browser notices and sends
 * again by itself. Safari on a phone does not send a POST again: the press answered *No connection. Nothing was
 * sent.* on the first try, two times of two on the phone walk of 2026-11-30, and **Try again** then signed.
 *
 * So the page does what the desk's browser does. When a send is refused before any answer came back, it waits a
 * moment and sends the same signature once more. Only a second refusal shows the words and **Try again**.
 *
 * The trap, and how it is handled. A send that got no answer may still have reached the server and signed. The
 * function empties a paper's link as it signs (finding 698), so the next send by that link is answered 404, the
 * answer of a link that was replaced. A signer who has signed must never read that their link is dead. So once any
 * send of this page has gone unanswered, a 404 is worded as what is known: the connection was lost, the signature
 * may already be on file, and the office can check (`signGoneWords`). A 404 on a send that was answered every time
 * still reads as a replaced link (finding 691). A 409 with no code of the page's own is worded the same way after an
 * unanswered send: that send was still signing when the next one arrived, and the function let one of them through.
 *
 * Sending twice cannot sign twice: a signed paper has no link left to sign by.
 */
import { CONTRACT_LINK_GONE_WORDS } from './contractAcceptLink'

/** How long the page waits before it sends again: long enough for a phone to open a fresh connection. */
export const SIGN_RESEND_PAUSE_MS = 400

/** What a signer reads when a send went unanswered and the link then answers as gone. */
export const CONTRACT_SIGN_UNCONFIRMED_WORDS =
  'We lost the connection while your signature was being sent. It may already be on file. Ask the office that sent this paper to check.'

export type SendOnceMoreOptions = {
  /** Whether a thrown error means the request got no answer at all (the network class), not a server's no. */
  noAnswer: (error: unknown) => boolean
  /** Waits the pause. The page gives a timer; a test gives its own. */
  pause: (ms: number) => Promise<void>
  /** Told each time a send goes unanswered, so the page remembers it for the words of a later 404. */
  onLost?: () => void
  pauseMs?: number
}

/**
 * Runs `send`. If it is refused with no answer, waits and runs it once more. A second refusal is thrown as it came.
 * An error that is not the network class is thrown at once, with no second send.
 */
export async function sendOnceMore<R>(send: () => Promise<R>, opts: SendOnceMoreOptions): Promise<R> {
  try {
    return await send()
  } catch (first) {
    if (!opts.noAnswer(first)) throw first
    opts.onLost?.()
    await opts.pause(opts.pauseMs ?? SIGN_RESEND_PAUSE_MS)
    try {
      return await send()
    } catch (second) {
      if (opts.noAnswer(second)) opts.onLost?.()
      throw second
    }
  }
}

/** The words for a signature answered 404: a replaced link, unless a send of this page went unanswered before it. */
export function signGoneWords(lostBefore: boolean): string {
  return lostBefore ? CONTRACT_SIGN_UNCONFIRMED_WORDS : CONTRACT_LINK_GONE_WORDS
}
