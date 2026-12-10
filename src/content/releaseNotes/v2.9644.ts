import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9644',
  date: '2026-12-09',
  title: 'GC change orders and RFIs: a change no trade company was told of reads Not told yet',
  kind: 'feature',
  highlights: [
    'A signed change order that was sent to its trade, and an answered RFI a trade company should hear of, read Not told yet under the row until Tell the trades tells the company (punch list #494).',
    'When only some of the companies were told, the line names the ones still to tell.',
    'A change that reaches no trade company keeps no line.',
  ],
}

export default note
