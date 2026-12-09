import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9619',
  date: '2026-12-09',
  title: 'The dev seat reads a change order’s bills as the Bill tab does',
  kind: 'fix',
  highlights: [
    'An agent that asks about a job now hears what the job’s Bill tab shows: a change order on the job and on no bill is under Needs you, as not billed yet.',
    'Before, the agent heard Done for the same change order. The tab was right, and the agent was not told about the bills.',
    'The same holds when an agent asks about a bid, as on Bids → Change Order.',
    'Nothing changes on any screen.',
  ],
}

export default note
