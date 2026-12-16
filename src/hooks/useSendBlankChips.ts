/**
 * The send window's strip of blanks: what it stands on, read once for each paper the send carries, with the window's
 * typed name and title laid over it at every draw. So a chip follows the box as it is typed, with no read between.
 * The read is a help and never a gate: the press makes its own (`blankHoldForSend`).
 */
import { useEffect, useMemo, useState } from 'react'
import { readSendBlankGround } from '../lib/contracts/personPaperSendIo'
import type { ReadThePaperSource } from '../lib/contracts/readThePaper'
import { sendBlankChips, sendBlankHeldLine, type SendBlankChip, type SendBlankGround } from '../lib/contracts/sendBlankChips'

type Read = { key: string; words: { body: string; format: string }; ground: SendBlankGround }

export type SendBlankChipsState =
  /** Nothing to draw: no paper, a paper that holds no blank, a read still out, or one that failed. */
  | { state: 'none' }
  | { state: 'read'; chips: SendBlankChip[]; held: string | null }

const keyOf = (source: ReadThePaperSource): string => (source.kind === 'copy' ? `copy:${source.docId}` : `held:${source.words.format}:${source.words.body}`)

export function useSendBlankChips(source: ReadThePaperSource | null, typed: { name: string; title: string }): SendBlankChipsState {
  const [read, setRead] = useState<Read | null>(null)
  const key = source ? keyOf(source) : null

  useEffect(() => {
    if (!source || !key) return
    let wanted = true
    // A read that fails draws nothing, as one still out does: most papers hold no blank, and the press answers for itself.
    Promise.resolve()
      .then(() => readSendBlankGround(source))
      .then(
        (got) => wanted && setRead({ key, ...got }),
        () => {},
      )
    return () => {
      wanted = false
    }
    // `key` says everything `source` does: a caller may hand in a new object for the same paper at every draw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const mine = read && read.key === key ? read : null
  const { name, title } = typed
  return useMemo((): SendBlankChipsState => {
    if (!key || !mine) return { state: 'none' }
    const chips = sendBlankChips(mine.words.body, mine.words.format, mine.ground, { name, title })
    return chips.length === 0 ? { state: 'none' } : { state: 'read', chips, held: sendBlankHeldLine(chips) }
  }, [key, mine, name, title])
}
