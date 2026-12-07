import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9435',
  date: '2026-12-07',
  title: 'Lien desk To do: a stack of two liens on one job shows the job’s open amount once',
  kind: 'fix',
  highlights: [
    'Two filed liens on one job that owe their copies are one stack on To do. The stack showed twice the job’s open amount.',
    'The stack and the head over it now count the job once.',
    'The same holds on By date and in Start here.',
    'The earlier fix of this, v2.9430, changed a grouping the desk no longer draws, so the list did not change then.',
  ],
}

export default note
