import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9496',
  date: '2026-12-07',
  title: 'Lien copies to mail: each fix on a held filing names its own thing',
  kind: 'fix',
  highlights: [
    'Under Print the copies to mail, a held filing read Add the clerk’s stamped scan on the job’s Lien window. Add it on the property record.',
    'The second line meant the owner’s mailing address, and read as the scan.',
    'It now reads Add the owner’s mailing address on the property record. The line for the GC’s address names it too.',
  ],
}

export default note
