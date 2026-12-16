import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9181',
  date: '2026-12-02',
  title: 'Materials on site: Worth and Ledger value say Reading while the boxes load',
  kind: 'fix',
  highlights: [
    'While a site is still reading its boxes, Worth and Ledger value both say Reading. They no longer say No price yet, or that nothing has a price, for the moment before the boxes arrive.',
    'Ledger value also says Reading while its multiplier is read, where it said Not set.',
    'Undo on the Ledger value tile stands on a line of its own, and is as tall as the multiplier you press above it.',
    'The day a multiplier was set now carries its year: Set by Dana, Dec 2, 2026.',
  ],
}

export default note
