/**
 * The wait chip by a person's name (v2.8773): *Our move · 3 h*, amber, the number drawn apart from its words. One
 * piece for New's rows, Needs a reply's rows and the Answer all desk's card, over the one sentence in
 * `lib/followUp/waitChip.ts`. It draws nothing when the row has no line to count from.
 */
import { OUR_MOVE_WHY, ourMoveWait, type WaitChipValue } from '../../lib/followUp/waitChip'
import { Chip } from '../gc/gcUi'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

export function OurMoveChip({ since, nowIso }: { since: string | null | undefined; nowIso: string }) {
  const words = ourMoveWait(since, nowIso)
  if (!words) return null
  return (
    <Chip tone="amber" title={OUR_MOVE_WHY}>
      {/* `.waitChip` keeps the number in the chip's own amber: a worked-out value is the page's strong colour elsewhere. */}
      <span className="waitChip" data-wait-chip>
        <ValueSentence<WaitChipValue> text={words} />
      </span>
    </Chip>
  )
}
