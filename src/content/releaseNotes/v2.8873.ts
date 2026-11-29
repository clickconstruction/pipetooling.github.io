import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8873',
  date: '2026-11-29',
  title: 'Document builder: the ground for telling one visitor of a link from another',
  kind: 'infra',
  roles: ['dev'],
  highlights: [
    'A link’s card lists every open on its own line. Nothing says that two of them were the same person.',
    'The database gains a place to keep a mark for a browser, and a place to keep a try at a link that is off.',
    'Nothing on any screen changes yet. The grouped list on the link’s card comes next.',
  ],
}

export default note
