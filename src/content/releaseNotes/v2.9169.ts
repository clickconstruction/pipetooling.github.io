import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9169',
  date: '2026-12-02',
  title: 'Contract library: another tab, Edit or Make a copy asks first when a form holds words you did not save',
  kind: 'fix',
  highlights: [
    'With words typed into a paper and not saved, a press on another tab of the library took the form away at once. So did Edit or Make a copy on another paper, and Add Contract.',
    'Each of those presses now asks Close without saving? first, as Escape and Close already did.',
    'Keep editing goes back to the form with your words. Close without saving does what the press was for.',
    'A form you did not change is still replaced in one press.',
  ],
}

export default note
