import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9565',
  date: '2026-12-08',
  title: 'Margin report: open it from a builder’s row in Bids and from a GC’s row in GC Review',
  kind: 'feature',
  roles: ['dev', 'master_technician'],
  highlights: [
    'Bids → By builder shows a Margin report press on each builder’s row. It opens that company’s report, ready to print.',
    'GC Review shows the same press in a GC’s opened row, beside its portal globe.',
    'As on the company’s own page, the press draws for the owner and a dev alone.',
  ],
}

export default note
