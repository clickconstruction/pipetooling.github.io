import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9017',
  date: '2026-11-29',
  title: 'Contract library: the delete windows say what is true, Escape closes one window, and Open the PDF gets past a pop-up blocker',
  kind: 'fix',
  highlights: [
    'Deleting a paper no longer says nobody holds a copy when a company holds one, and deleting a packet says its papers leave the library with it.',
    'Escape on a window opened over the Contract library closes that window alone.',
    'Open the PDF on a signed paper opens its tab as you press, so a pop-up blocker lets it through. If a browser still holds it back, the page gives you the link.',
    'Cancel on a copy made from a version goes back to that paper’s page, and the keyboard cursor follows each window.',
  ],
}

export default note
