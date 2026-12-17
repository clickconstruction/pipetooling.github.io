import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9852',
  date: '2026-12-17',
  title: 'AI mode on Bids has filters and says how late each bid is',
  kind: 'feature',
  highlights: [
    'New filters over the list: Needs you, Robot working, Past due and My bids. Each shows how many bids it holds.',
    'Each bid shows its GC, address and amount again, and the search finds a bid by its address.',
    'Late bids say so in words, such as 45 days past due. A near one says Due tomorrow.',
    'Every step on a bid keeps its name, so you can read the list after you scroll.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
}

export default note
