import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9162',
  date: '2026-12-02',
  title: 'A signing code is smaller, carries our mark, and opens on the first scan',
  kind: 'feature',
  highlights: [
    'A signing code, on the screen or on a printed sheet, now has our mark in the middle. Its squares are larger, so a phone reads it from farther off.',
    'The code carries a short address, prts.co. A phone that holds an older copy of the app opens the page on the first scan, where it used to land on sign-in.',
    'Codes already printed keep working until their last day. Nothing needs printing again.',
    'A signing link sent to one person is unchanged.',
  ],
}

export default note
