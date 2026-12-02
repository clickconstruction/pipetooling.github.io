import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9147',
  date: '2026-12-01',
  title: 'Paying past a report: the extra is an advance, and comes off what we owe',
  kind: 'fix',
  highlights: [
    'Money sent past what a pay report had left was filed as an employee credit. A credit adds to what we owe, so Settle up asked for that money a second time.',
    'Record payment now offers Record the extra as an advance…, and Move extra files an advance when no other week is open. An advance is a charge, taken out of a later report in its Less step.',
    'In Add offset, Employee credit now reads “money we owe them”. Opening an advance to edit it keeps it an advance. Before, Save turned it into a backcharge.',
    'Credits already on file are not changed. Open each one under People → Offsets and set its type to Advance where it was an overpayment.',
  ],
}

export default note
