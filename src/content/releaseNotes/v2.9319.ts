import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9319',
  date: '2026-12-04',
  title: 'Contract library: a template shelf, and papers started from it',
  kind: 'feature',
  highlights: [
    'Tick Keep it on the template shelf in a paper’s facts and the paper becomes a template. The library lists Templates above Papers in use.',
    'A template’s row has Start a paper from this where a paper has Send to…. The new paper says which template it was started from.',
    'Add Contract offers a Start from pick: a blank page, a template, or a copy of any paper.',
    'A template still belongs to a packet, and assigning that packet still sends it. Keep templates in a packet you do not assign.',
  ],
}

export default note
