import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8851',
  date: '2026-11-29',
  title: 'Document builder: the ground for a GC sending their picks',
  kind: 'infra',
  roles: ['dev'],
  highlights: [
    'A GC who is sent the Sub NDA builder can look at it and nothing more. This lays the ground for them to send the levels they picked.',
    'The database gains a place to keep a GC’s picks, and a switch on a builder that says whether a GC may send them. The switch starts off.',
    'Nothing on any screen changes yet. The press on a GC’s page and the list in the Document builder tab come next.',
  ],
}

export default note
