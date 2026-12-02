import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9167',
  date: '2026-12-02',
  title: 'Agreements on a phone: the Filters and More sheets, tidied',
  kind: 'fix',
  highlights: [
    'Upload a document now closes More first. Its window used to open over the sheet, which was still open after.',
    'The chips and presses in both sheets stand in from the screen’s edge, as far as the title does.',
    'A sheet takes the cursor when it opens. Done, Escape or the × hands it back to the press that opened the sheet.',
    'In Send a paper, the Contract library link under the papers is a fingertip tall on a phone. It stood 15 px.',
  ],
}

export default note
