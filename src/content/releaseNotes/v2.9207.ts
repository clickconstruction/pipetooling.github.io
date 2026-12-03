import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9207',
  date: '2026-12-02',
  title: 'Lien desk: a To do row to call counsel before a lien’s suit day',
  kind: 'feature',
  highlights: [
    'A filed lien that is still owed now has a To do row from 90 days before its last day to file suit. It reads The last day to file suit is Dec 19. Counsel has not been called.',
    'Call counsel › opens a small window. Pick the day counsel was called and press Record the call. Your name is kept on the lien with the day.',
    'The row then leaves the list, and the line under Lien in place says how many liens counsel was called on.',
    'The row is red from 30 days out. Nothing is filed by recording a call.',
  ],
}

export default note
