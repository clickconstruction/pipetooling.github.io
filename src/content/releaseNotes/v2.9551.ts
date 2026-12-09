import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9551',
  date: '2026-12-08',
  title: 'Job window → Bill: the change orders on a job, and what they do to its price',
  kind: 'feature',
  highlights: [
    'The Bill tab of a job now lists the job’s change orders under its lines, in a card named *Change orders on this job*. Each row shows its five step bars and one press for the next step, as on Bids → Change Order (punch list #491).',
    'Above the lines the job adds up its price: *Contract*, *Change orders on the job* and *Now*, which is the job total. A change order the customer signed that is not on the job yet stands under them in amber, and one still out for signature in grey.',
    'The card finds a change order three ways: it is on the job, it was written on the bid the job came from, or it was made on the job with *Make change order*.',
    'A job with no change order keeps one folded line. Open it and it says where to write the first.',
  ],
}

export default note
