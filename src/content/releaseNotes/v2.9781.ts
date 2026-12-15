import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9781',
  date: '2026-12-15',
  title: 'Retry a passing final check without taking it again',
  kind: 'fix',
  highlights: [
    'If the save is unconfirmed, reopen Final check in the same tab to see your questions, answers and score.',
    'Retry save checks the same attempt so a lost response cannot give you two passes.',
    'If another tab already recorded a newer pass, the older tab refreshes your record and leaves the renewal date alone.',
  ],
}

export default note
