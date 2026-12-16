import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9224',
  date: '2026-12-02',
  title: 'Release of record: a download is a copy, and a print is marked',
  kind: 'fix',
  highlights: [
    'Download PDF on a release filed no copy on the job. It now files one, as Print for notarization does.',
    'A saved release printed or downloaded from its tab is now marked as printed for the notary.',
    'So the day’s run no longer offers the same release to print again, and a check that comes back finds the release that went out.',
  ],
}

export default note
