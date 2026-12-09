import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9563',
  date: '2026-12-08',
  title: 'Margin report: the cost of bidding a general contractor’s work comes off the margin',
  kind: 'feature',
  roles: ['dev', 'master_technician'],
  highlights: [
    'A general contractor’s Margin report now counts what it cost us to bid their work. It is its own line under the unpaid jobs.',
    'The wages on bids with clocked time are measured. Where some bids have no time, the line stretches the average across all of them and is marked as an estimate.',
    'A row under the margins shows both again counting only the measured wages. Two small tables split the bids by trade and by outcome.',
    'Bids count from the same day jobs do. The line shows only for an account that reads pay.',
  ],
}

export default note
