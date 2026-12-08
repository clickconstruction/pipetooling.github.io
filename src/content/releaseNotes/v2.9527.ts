import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9527',
  date: '2026-12-08',
  title: "The office's round: a read that fails says so, and no round reads as missed",
  kind: 'fix',
  highlights: [
    "When the Dashboard could not read the week's rounds, The office's round drew every workday as missed, in red.",
    'The card now says the read failed, with its reason. On a lost signal it offers Retry and reads again by itself when the signal is back.',
    'A week with no round in it still draws as before.',
  ],
}

export default note
