import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8804',
  date: '2026-11-28',
  title: 'The job window, the Lien desk’s papers and People keep their data shapes in the lowest layer of the code',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'The app’s code is being sorted into layers so its code check can read one layer at a time and hold less memory.',
    '20 files in the lowest layer read a data shape from a screen above them: a job’s Activity, a billed payment, a GC statement, the Legal desk’s tabs, a lien stop’s paper, pay stubs, the Hours teams, the kinds of person and the Team Summary. Each shape now has a home in the lowest layer.',
    'The list of reads that still cross layers fell from 104 to 83.',
  ],
}

export default note
