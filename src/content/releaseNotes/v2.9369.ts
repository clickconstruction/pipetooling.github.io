import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9369',
  date: '2026-12-05',
  title: 'Dashboard: a busy sign-in reads again by itself, and says so in plain words',
  kind: 'fix',
  highlights: [
    'The Dashboard opened in a new tab, beside other tabs, could draw one red line of raw words: AbortError: Lock was stolen by another request. Nothing was there to press.',
    'The Dashboard now reads again by itself when the app was busy renewing your sign-in. Most of the time you see nothing at all.',
    'When it still cannot load, the line says why in plain words and offers Retry.',
  ],
}

export default note
