import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8949',
  date: '2026-11-29',
  title: 'Checklist: tasks sent on one day list oldest first, and the faces under For hold',
  kind: 'fix',
  highlights: [
    'On Manage, open one-off tasks that share a day now list oldest first, as the head of the list says. Before, tasks sent on the same day listed newest first.',
    'In the New task window, the faces under For no longer drop out for one open after a send. They stay until the app has read them again.',
  ],
}

export default note
