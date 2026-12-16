import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9464',
  date: '2026-12-07',
  title: 'Lien window: a held release reads held on the steps too',
  kind: 'fix',
  highlights: [
    'A saved release is held when the job’s bills owe money again. The Release of record tab said so, but the steps above it still said to record it at the county.',
    'Now the Release step reads saved and held, the wait line asks for the payment, and the press opens the release instead of the county’s stamp.',
    'A release let go with money open on a reason, and a recorded release, read as before.',
  ],
}

export default note
