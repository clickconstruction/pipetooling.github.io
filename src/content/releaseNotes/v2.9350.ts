import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9350',
  date: '2026-12-05',
  title: 'Billing: hold a check for its bills from the Dashboard',
  kind: 'feature',
  highlights: [
    'Needs you on the Dashboard says when a check is at the bank, what bills it fits to the cent, and the day the bank says it clears.',
    'The same check sits on a Checks card inside Money in, so it can be reached from both places. One press in either holds the check for those bills. Nobody types the check.',
    'Both places speak again when the bank answers: the check cleared, it is late, the bank could not read it, or it came back.',
    'On the Lien desk, Payoffs says where a held check is and offers no second payment on the bills it covers.',
  ],
}

export default note
