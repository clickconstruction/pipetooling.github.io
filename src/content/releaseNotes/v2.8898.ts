import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8898',
  date: '2026-11-29',
  title: 'New task: a task that did not send whole says so',
  kind: 'fix',
  highlights: [
    'When a new task is made but its people or its days do not save, the New task window now stays open and says so. Before, it closed as if the task was sent.',
    'The words say why, and that an edit of the task from Checklist, Manage finishes it.',
    'A task that was not sent at all says why in plain words. A lost signal reads as a lost signal.',
    'Under Remind, the window no longer says a person has no phone alerts when it could not check.',
  ],
}

export default note
