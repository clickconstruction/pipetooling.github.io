import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9929',
  date: '2026-12-29',
  title: 'The Bridge follows subcontractor pay dates from Jobs',
  kind: 'fix',
  highlights: [
    'Every open sheet counts in Owed by you. The forecast uses the first pay run a sheet qualifies for.',
    'Without a weekly pay day, the Bridge estimates ready payments for today and queued payments for their payable dates.',
    'Open Subcontractors without a pay date to see why money is waiting.',
  ],
}

export default note
