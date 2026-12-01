import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9106',
  date: '2026-11-30',
  title: 'Signing code: an empty list says nobody has typed in yet',
  kind: 'fix',
  highlights: [
    'Under a signing code, an empty list read "Nobody has scanned the code yet." It read so even while someone had the code’s page open on a phone.',
    'It now reads "Nobody has typed in yet. Turn the screen to them." A person joins the list when they type their name, not when they scan.',
  ],
}

export default note
