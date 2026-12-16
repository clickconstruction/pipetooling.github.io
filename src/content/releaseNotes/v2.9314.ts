import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9314',
  date: '2026-12-04',
  title: 'Contract library: words you typed and did not save are kept on your computer',
  kind: 'feature',
  highlights: [
    'A paper’s Edit form keeps your unsaved words on this computer as you type. A closed tab or a page that reloads no longer loses them.',
    'The paper’s row says it has unsaved words. Edit opens on them, and a panel says when they were typed and shows how they differ from the saved paper.',
    'Put my words aside opens the saved paper and keeps your words one press away for 30 days.',
    'A save lets the kept words go, and so does Close without saving. A secrecy paper’s words are never kept on a computer.',
  ],
}

export default note
