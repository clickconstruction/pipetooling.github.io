import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9187',
  date: '2026-12-02',
  title: 'Signing code: the witness press names the person, and the cursor stays in the window',
  kind: 'fix',
  highlights: [
    'Under a signing code, each signed line’s press now reads with the person’s name, such as I saw Lena Park sign. It read I saw them sign on every line.',
    'After you press it, the cursor stands on the note that says what was kept. It used to fall behind the window.',
    'The cursor never lands on the next person’s press, so a stray Enter cannot say you saw someone you did not.',
  ],
}

export default note
