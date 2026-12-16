import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9636',
  date: '2026-12-09',
  title: 'GC change orders and RFIs: the office reads which trade companies were told and which have seen it',
  kind: 'feature',
  highlights: [
    'A change order’s row and an answered RFI’s card say which trade companies were told of it, such as Told 2 companies on Dec 9. 1 has seen it (punch list #494).',
    'The line names each company that has not pressed We saw it in its portal.',
    'The line shows once a company is told. Tell the trades sends these two changes next.',
  ],
}

export default note
