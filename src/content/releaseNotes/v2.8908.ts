import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8908',
  date: '2026-11-29',
  title: 'Bid Board: the ground for naming a bid’s job by its Click number',
  kind: 'infra',
  roles: ['dev'],
  highlights: [
    'A job made in the app has a Click number and no HCP number. The Bid Board’s J camera and J folder said the job for it, and not which.',
    'The database’s read for that pair now answers the job’s Click number beside its HCP number.',
    'Nothing on any screen changes yet. The J pair naming its job comes next.',
  ],
}

export default note
