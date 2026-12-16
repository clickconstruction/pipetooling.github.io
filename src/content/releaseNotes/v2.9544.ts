import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9544',
  date: '2026-12-08',
  title: 'Bids → Change Order: the change orders on a bid, in one list',
  kind: 'feature',
  highlights: [
    'A bid that has change orders now opens on a list of them, above the form. The top adds up the contract: its price, the signed change orders, the price now, and what still waits on the customer (punch list #491).',
    'Each row shows five small bars for its steps (written, sent, signed, on the job, billed) and one press for the next step: *Finish and send*, *Remind*, *Put on job*, *Write it again* or *Keep writing*. What needs you comes first.',
    'Press the bars on a row and a window lists every step with its day and its person. Its foot has *Copy & open Google Doc*, built from the saved change order.',
    '*Create draft* now keeps you on the bid, and the new draft shows in the list. The form waits behind *+ New change order* on a bid that already has one.',
  ],
}

export default note
