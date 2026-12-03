import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9274',
  date: '2026-12-03',
  title: 'Bids and the Dashboard open with far fewer requests',
  kind: 'fix',
  highlights: [
    'Opening Bids or the Dashboard no longer asks the server once for every robot bid waiting on an audit. One request now answers for all of them.',
    'That burst was 74 requests at once on each open, the largest load the app put on its database. The pages it slowed, the Bid Board first, have that time back.',
    'Nothing looks different. The Audits tab and the Needs you card count the same audits as before.',
  ],
}

export default note
