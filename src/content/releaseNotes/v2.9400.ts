import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9400',
  date: '2026-12-06',
  title: 'On site: a scanned box is not called gone when its job did not load',
  kind: 'fix',
  highlights: [
    'A box’s label opens the box on its job. When the job’s boxes did not load, as on a weak signal, the page said the box was not on this job any more.',
    'Now the page says Loading the boxes while it reads. When the read fails it gives the reason with Retry, as the list of boxes does.',
    'It says a box is not on the job only after the boxes were read and the box was not among them.',
  ],
}

export default note
