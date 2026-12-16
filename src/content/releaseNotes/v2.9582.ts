import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9582',
  date: '2026-12-08',
  title: 'Pricing: after Apply, one press still goes back to the price you opened at',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    "The Pricing tab now keeps the price you opened at on your device, from your first solve. After Apply, the line under the solver's controls names it, with ↩ Back to that price beside it.",
    'One press writes those prices back. Rows you added since keep their prices, and the message says how many.',
    'History shows an Apply as one line, and going back as one line. Undo on either takes the whole line back.',
    'The press goes away once you use it, or once the bid is sent. Apply now says how many prices it wrote and the new total.',
  ],
}

export default note
