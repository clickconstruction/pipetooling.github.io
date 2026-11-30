import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9074',
  date: '2026-11-30',
  title: 'Contract library: the cursor follows you in and back out',
  kind: 'fix',
  highlights: [
    'The Contract library takes the cursor when it opens, and hands it back to the press that opened it when it closes.',
    'Edit opens with the cursor on its form. Cancel or Save puts it back on that paper’s Edit, with the row in view, and Cancel on Add Contract puts it back on Add Contract.',
    'A delete confirm opens with the cursor on Cancel, never on Delete, and Cancel or Escape hands it back to the press under it.',
  ],
}

export default note
