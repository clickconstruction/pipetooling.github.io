import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9624',
  date: '2026-12-09',
  title: 'Change orders: three things the live walk asked',
  kind: 'fix',
  highlights: [
    'Bids → Change Order: the number beside Change orders on this bid now counts the form kept on this device too. It no longer reads 1 beside Needs you · 2.',
    'Copy & open Google Doc on a saved change order now carries the date issued, the Contract Summary and the Terms, as the form’s copy always has.',
    'After Create Job, the contract question and the contract window write the job’s number with its trade’s letters, as the rest of the app does.',
  ],
}

export default note
