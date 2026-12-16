import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9613',
  date: '2026-12-09',
  title: 'A bid’s Labor tab fits a phone',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'On a phone the Labor tab now runs to the edges of the screen. The words get 359 px of a 375 px phone where they had 277.',
    'A row that needs hours is a stack. The Fixture, Task and Sub switch no longer sits under the stage boxes.',
    'The rows with hours show all three stage boxes and the row’s hours with no sideways scroll. The count sits beside the name and the chip under the row.',
    'Nothing changes at a desk.',
  ],
}

export default note
