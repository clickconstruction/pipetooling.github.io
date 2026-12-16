import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9649',
  date: '2026-12-10',
  title: 'Projects: the office can name a superintendent on a GC project',
  kind: 'fix',
  highlights: [
    'Add superintendent on Projects now works on a GC project. Before, the app refused it for everyone, because a GC project has no owning leader.',
    'A superintendent named on a GC project is told when the customer signs a change order on it and when an RFI on it is answered.',
    'Nothing changes on other projects, and nobody new can open a project, a job or a bid.',
  ],
}

export default note
