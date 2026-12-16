import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9190',
  date: '2026-12-02',
  title: 'Lien desk: the county’s stamp goes on the lien you pressed',
  kind: 'fix',
  highlights: [
    'On a job with two filed liens, Record the county’s stamp on the second lien’s row could open the Release of record tab on the first lien.',
    'The press now opens the tab on the lien whose row you pressed, in Payoffs and on the day’s run of releases.',
    'The tab stays on that lien after you keep Recorded on, so the instrument number goes on the same release.',
  ],
}

export default note
