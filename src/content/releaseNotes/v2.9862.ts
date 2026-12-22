import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9862',
  date: '2026-12-22',
  title: 'Cover Letter: add a second GC right on the letter',
  kind: 'feature',
  roles: ['estimator', 'dev', 'master_technician', 'assistant', 'controller'],
  highlights: [
    'The Cover Letter now shows the Addressed to row on a bid with one GC too. Before, the row only appeared once the bid already had a second GC.',
    'Press + GC on the row to add another builder. Their chip appears beside the bid’s GC. No new version and no packet is made.',
    'Pick a chip to head the letter with that builder’s name and address. The amount, the prices and the wording stay the same. Pick the bid’s GC to put their name back.',
    'A line under the row says what + GC is for until the first builder is added.',
  ],
}

export default note
