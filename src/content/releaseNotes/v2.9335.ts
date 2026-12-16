import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9335',
  date: '2026-12-04',
  title: 'Lien desk To do: every row says which paper it is about',
  kind: 'feature',
  highlights: [
    'A row’s chip now names its paper in plain words: Monthly notice, Lien affidavit, Retainage notice, Release of a lien or Lien in place. It read Notice, Affidavit or Retainage.',
    'A reminder on a notice already mailed reads Reminder on a notice, in its own colour, so it never reads as a notice still to send.',
    'A stack of printed notices and a stack of affidavits say their paper too. They read Run and Affidavits.',
    'On a phone a row that says its sentence has no dots, so the paper’s name and what the job owes share one line.',
  ],
}

export default note
