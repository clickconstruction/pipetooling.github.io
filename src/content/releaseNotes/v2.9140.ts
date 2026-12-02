import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9140',
  date: '2026-12-01',
  title: 'Signed record: it says who saw the paper signed',
  kind: 'feature',
  highlights: [
    'Under a signing code you can press I saw them sign. The window showed "Signed, seen" and then shut, and no screen said it afterwards.',
    'The paper’s signed record now names who saw it signed, with the day and the time.',
    'A paper nobody marked says nothing of it.',
  ],
}

export default note
