import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9087',
  date: '2026-11-30',
  title: 'Lien desk: a check reads by its own number, not a long string of letters and numbers',
  kind: 'fix',
  highlights: [
    'A check matched from the bank read on the Release of record tab as "check" followed by a long code. That code was the bank’s own id for the deposit.',
    'The tab now names the check by the number the bank read off it, such as "check 01184". A check with no number reads "the check".',
    'Payoffs and the Dashboard’s Issue release list name the check the same way.',
  ],
}

export default note
