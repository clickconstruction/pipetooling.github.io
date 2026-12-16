import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9130',
  date: '2026-12-01',
  title: 'Lien desk To do: the headings add up to the tab, and name the leader',
  kind: 'fix',
  highlights: [
    'Each heading on the To do list now counts its rows, the same way the tab does. The headings above Waiting on someone else add up to the number on the tab.',
    'A row that stands for several papers is called a stack, as in Print and mail · 3 stacks. The row itself says how many papers are in it.',
    'Send for approval now names the leader its papers go to, for every login. It said the leader when nothing was already waiting on an approval.',
  ],
}

export default note
