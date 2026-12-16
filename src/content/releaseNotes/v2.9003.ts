import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9003',
  date: '2026-11-29',
  title: 'Contract library: Edit marks a kept paper whose words it changes',
  kind: 'fix',
  highlights: [
    'A kept paper said Read by an attorney even after its words were changed with Edit in the Contract library. An attorney read the built words, not the ones typed over them.',
    'A save that changes a kept paper’s words now marks it. Its row says Its words were changed in the Contract library.',
    'Every list that offers the paper for a site then reads Not yet read by an attorney. Nothing stops you picking it.',
    'A save that changes only the name, a tag or the date marks nothing.',
  ],
}

export default note
