import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9863',
  date: '2026-12-22',
  title: 'Save & add another puts each part on the takeoff',
  kind: 'fix',
  highlights: [
    'On Bids → Takeoffs, Save & add another on the Add Part form now puts the part on the line you started from. Before, the part went to the parts book only and you had to search for it again.',
    'Each press also opens a new line under the same fixture, and the next part you save fills it. Save & add fills the last line and closes the form.',
    'From an assembly window, each press adds the part to that assembly.',
    'The green Saved line now says where the part went. It also shows after the first press, where it used to be missing.',
  ],
}

export default note
