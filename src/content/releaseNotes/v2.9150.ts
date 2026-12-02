import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9150',
  date: '2026-12-01',
  title: 'Pay: a ledger you can print, for the dates you pick',
  kind: 'feature',
  highlights: [
    'Print ledger… on a person’s ledger, and on Payroll → Ledger, opens their pay as a paper. Two dates at the top are pressed to change them, and the paper redraws.',
    'Each week shows what was earned with its hours and rate, every Additional and Less line on it, each payment with its day and how it was sent, and what is left on the week.',
    'A box adds it up: earned, taken out, paid and still owed. The foot names any hours not yet on a pay report.',
    'It replaces the Pay statement, which listed payments and so left out a week that had none. The paper shows the person’s own pay only, never the office’s notes.',
  ],
}

export default note
