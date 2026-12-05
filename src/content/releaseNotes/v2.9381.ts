import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9381',
  date: '2026-12-05',
  title: 'Money in: a landed check no longer shows a bank id as its check number',
  kind: 'fix',
  highlights: [
    'A check applied from a bank deposit read Landed · check # and then a 36 character id from the bank. That id is not the check’s number.',
    'The chip now reads Landed · check. A number shows only when one was typed on the payment or read off the check by the bank.',
    'A check still at the bank shows the number the bank read, where the id used to hide it.',
  ],
}

export default note
