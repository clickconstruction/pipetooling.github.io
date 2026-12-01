import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9100',
  date: '2026-11-30',
  title: 'Signing code: the press that says you saw someone sign names the person',
  kind: 'fix',
  highlights: [
    'Under a signing code’s list, the press read "I saw this person sign" when one signed paper waited. With two people on the list, one already marked seen, it did not say which one it was for.',
    'The press now names the person, as in "I saw Lena Park sign". It is still one press for every signed paper that waits, and you never have to press it.',
    'For several people it reads "I saw these 2 sign" as before. When the list holds other lines too, a line under the press says it marks the ones that read Signed.',
    'The help guide now says the press for a phone with no signal reads "Sign on this computer" on a computer.',
  ],
}

export default note
