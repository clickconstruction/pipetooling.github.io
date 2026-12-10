import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9655',
  date: '2026-12-10',
  title: 'Where the team is: the measure of a clock in against the job',
  kind: 'feature',
  highlights: [
    'The app can now say of a clock in whether it was on the lot or how far from the job it was (punch list #504, the first of five parts).',
    'On the lot means within a quarter mile of the job’s address. A place the phone only guessed is never measured.',
    'No screen shows it yet. The question at clock in and the line on Hours come in the next parts.',
    'Only a press is measured. Nobody is followed between presses.',
  ],
}

export default note
