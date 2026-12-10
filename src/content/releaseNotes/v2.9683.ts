import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9683',
  date: '2026-12-10',
  title: 'GC change orders: the reason box has a label, and the keyboard stays on the row',
  kind: 'fix',
  highlights: [
    'The Let it start window now names its box The reason, so a screen reader says what to type there.',
    'After you close the work a change order holds, by Escape, Cancel or its keep press, the keyboard is back on the underlined line (punch list #507).',
  ],
}

export default note
