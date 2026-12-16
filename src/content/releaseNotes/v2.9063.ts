import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9063',
  date: '2026-11-30',
  title: 'Contract library: see what a save changes, and who signed the old words, before you save',
  kind: 'feature',
  highlights: [
    'In Edit, a line under the form now says how many paragraphs this save changes, as you type.',
    'See what this save changes shows the words taken out struck through and the words added underlined, before anything is saved.',
    'The same press says how many people signed the words before this save, and lists them with the version and the day.',
  ],
}

export default note
