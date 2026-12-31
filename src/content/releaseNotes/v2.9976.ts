import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9976',
  date: '2026-12-31',
  title: 'Keep Fable’s takeoff when a price is missing',
  kind: 'fix',
  highlights: [
    'Open Robot Review to see which items need prices, their quantities and drawing references.',
    'Check priced lines and travel separately. The full total waits for a complete price.',
    'Large plans now upload in smaller pieces. An interrupted upload can resume after a check for duplicates.',
  ],
}
export default note
