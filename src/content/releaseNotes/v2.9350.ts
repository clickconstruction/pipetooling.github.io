import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9350',
  date: '2026-12-04',
  title: 'Billing: hold a check for its bills from the Dashboard',
  kind: 'feature',
  highlights: [
    'The Dashboard has a Checks card. It says when a check is at the bank, what bills it fits to the cent, and the day the bank says it clears.',
    'One press holds the check for those bills. Nobody types the check. The bills stay open until the bank makes the check good.',
    'The card speaks again when the bank answers: the check cleared, it is late, the bank could not read it, or it came back.',
    'On the Lien desk, Payoffs says where a held check is and offers no second payment on the bills it covers.',
  ],
}

export default note
