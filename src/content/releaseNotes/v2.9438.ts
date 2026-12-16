import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9438',
  date: '2026-12-07',
  title: 'Hire form: a grey Hire press says why',
  kind: 'fix',
  highlights: [
    'On People → Users → + Hire, the Hire press was grey with no word beside it while the pay rate was empty.',
    'A line beside the press now names the first thing to fix, and the press says it on hover.',
    'The list of everything to fix stays where it was, up in the form.',
  ],
}

export default note
