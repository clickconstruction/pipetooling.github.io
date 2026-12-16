import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9174',
  date: '2026-12-02',
  title: 'Settings on a narrow screen: the Section list is the app’s own',
  kind: 'fix',
  highlights: [
    'The Section pick used to open the browser’s own list. It was a grey slab over the page that looked like nothing else in the app.',
    'It is now one press that shows the open section. It opens a sheet with every section under You, Company, System and Help.',
    'The open section is tinted blue. Press a row to go there. Escape or the × closes the sheet and changes nothing.',
    'A wide screen keeps the list down the left side, as before.',
  ],
}

export default note
