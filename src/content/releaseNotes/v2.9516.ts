import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9516',
  date: '2026-12-08',
  title: 'Agreements: a place to keep a site’s link',
  kind: 'infra',
  highlights: [
    'The database can now keep an id for a site, made by chance, for a link to that site’s papers.',
    'The id holds no address and no name. Nothing on a screen changes yet: the press Copy a link comes next.',
  ],
}

export default note
