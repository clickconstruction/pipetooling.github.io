import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9071',
  date: '2026-11-30',
  title: 'Signing code: the groundwork for a code anyone at the table can use',
  kind: 'infra',
  highlights: [
    'The app can now keep a signing code: one code for one paper and one site, made by one of the office’s four roles.',
    'A code shown in a window works for one hour and makes 25 papers at the most. A code made to print ends on the day its maker sets, with the limit its maker sets.',
    'Each person who scans a code gets a paper of their own. Any paper a send can send goes off one: words, a form, or a link.',
    'Nothing looks different yet. The page a scan opens and the window that shows the code follow.',
  ],
}

export default note
