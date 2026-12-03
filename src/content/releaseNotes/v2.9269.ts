import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9269',
  date: '2026-12-03',
  title: 'Lien desk: the path knows when a release waits, and every lien of a job is counted',
  kind: 'fix',
  highlights: [
    'On the Lien desk a paid job whose last check has not cleared no longer says to file the release. Its path says the release waits for the check, with the day.',
    'A job with nothing open and no payment recorded says to record the payment first there too.',
    'A job with two filed liens is counted lien by lien. Make N release and Mail N copy leave none out, and To do lists each one.',
    'The job’s chip on the Board shows the lien that asks the most of the office. It says the count when the job has more than one lien there, like release owed · 2 liens.',
  ],
}

export default note
