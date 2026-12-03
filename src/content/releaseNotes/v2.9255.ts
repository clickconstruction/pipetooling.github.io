import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9255',
  date: '2026-12-03',
  title: 'Release of record: a release’s line names its lien',
  kind: 'fix',
  highlights: [
    'Under Filings on this job, a release’s line read Release of record and nothing else. Two releases on one job could not be told apart.',
    'The line now names the lien by its instrument number, the day the release was saved, and that the county has not recorded it yet.',
    'Once the county’s day is kept, the line shows that day and the release’s own instrument number.',
    'A release whose lien was voided says so on its line.',
  ],
}

export default note
