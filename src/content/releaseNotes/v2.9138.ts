import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9138',
  date: '2026-12-01',
  title: 'Signing code: a line keeps the name the person typed in',
  kind: 'fix',
  highlights: [
    'Under a signing code, a person’s line showed the name they typed in, then changed to the name they signed with. One person’s line changed its name while you watched.',
    'The line now keeps the name they typed in. When they sign with another name, it adds "signed as" and that name beside it.',
    'The I saw them sign press names the person by the same name.',
  ],
}

export default note
