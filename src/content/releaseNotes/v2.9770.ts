import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9770',
  date: '2026-12-15',
  title: 'Check the owner again when a property changes',
  kind: 'fix',
  highlights: [
    'The Lien desk stops a notice when the owner, mailing address, parcel or job link changes. Confirm the owner and parcel together on each affected job.',
    'Take back an old printed notice before mailing. Sign and print a fresh copy after checking the record.',
    'Past mailings stay on file. Use Already mailed to record a notice that went out earlier.',
  ],
}
export default note
