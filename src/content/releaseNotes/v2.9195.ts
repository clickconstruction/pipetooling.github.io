import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9195',
  date: '2026-12-02',
  title: 'Lien desk: a saved release no longer reads Released',
  kind: 'fix',
  highlights: [
    'A release that was saved and not yet recorded at the county read Released at the top of the Lien window, on the desk’s path and on the job’s row in Accounts Receivable.',
    'Those places now say the release was made, with its day, and that it is still to record at the county. They read Released once Recorded on is kept.',
    'The suit date keeps counting until the county records the release, because the lien stands on the county’s record until then.',
    'On a job with two liens, a release of one no longer makes the whole job read released.',
  ],
}

export default note
