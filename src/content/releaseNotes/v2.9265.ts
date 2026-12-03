import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9265',
  date: '2026-12-03',
  title: 'Lien release: a check waits seven days from the day the bank shows the deposit',
  kind: 'fix',
  highlights: [
    'A check now waits seven days from the day the bank shows the deposit, or until the bank’s own day when that is later. Checks have come back before.',
    'A check the bank shows no deposit of no longer clears by the calendar. The release waits until the check is deposited. A leader, a controller or a dev can still let it go.',
    'Payoffs says so when a check’s wait ends within three days of the day a release is due, or after it, so someone can ask the bank or counsel.',
  ],
}

export default note
