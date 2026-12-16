import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9807',
  date: '2026-12-15',
  title: 'See which property detail holds a lien affidavit',
  kind: 'fix',
  highlights: [
    'The property checklist includes the parcel ID. Enter it directly from the county record or paste the CAD page.',
    'When the owner is already saved, the Lien desk points to the missing parcel ID or opens the owner review.',
  ],
}
export default note
