import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9125',
  date: '2026-12-01',
  title: 'Lien desk To do: the card on a row is only words',
  kind: 'fix',
  highlights: [
    'On a computer, the card that opens when you point at a row’s stage or its dots no longer holds a press. It could open by itself under a resting pointer with a press that writes inside it.',
    'The card no longer takes a press meant for something under it. A press aimed at Show every row, or at another row, now lands there.',
    'The row keeps its own press, so nothing is lost. A phone’s sheet opens only on a tap and keeps its press.',
  ],
}

export default note
