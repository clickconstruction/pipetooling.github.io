import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9797',
  date: '2026-12-15',
  title: 'Keep bidding costs together on the printed margin report',
  kind: 'fix',
  roles: ['dev', 'master_technician'],
  highlights: [
    'When the bidding section fits on one page, the printed report keeps the heading, tables and estimate explanation together.',
  ],
}

export default note
