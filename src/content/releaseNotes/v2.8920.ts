import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8920',
  date: '2026-11-29',
  title: 'Edit task: a save that did not finish says so',
  kind: 'fix',
  highlights: [
    'When an edit saves a task but cannot save its people or its days, the Edit task window now stays open and says so. Before, it closed as if all of it was saved.',
    'If the people were taken off and could not be put back, it says nobody is on the task now.',
    'Pressing Save again finishes the same task.',
  ],
}

export default note
