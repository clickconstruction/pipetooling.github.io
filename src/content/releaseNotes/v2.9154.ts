import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9154',
  date: '2026-12-02',
  title: 'A scanned link no longer falls to sign-in or to a blank page',
  kind: 'fix',
  highlights: [
    'A phone that opened the site before could land on the sign-in page the first time it scanned a signing code. A second scan worked. Now an address the app on the phone does not know checks for a newer version first and loads the same address again.',
    'A link opened in the minute an update lands could draw a blank white page. Now the page says Loading…, loads itself again, and shows Try again if it still cannot load.',
    'This reaches a phone once it has this version. Until then, the fix for a first scan that asks for sign-in is to scan again.',
  ],
}

export default note
