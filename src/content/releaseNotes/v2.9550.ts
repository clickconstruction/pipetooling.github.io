import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9550',
  date: '2026-12-08',
  title: 'Change orders: Put on job in one press, and Put it on a bid',
  kind: 'feature',
  highlights: [
    'A signed change order whose bid has one job now offers *Put on job* with the job’s number on the press. One press and one confirm put it on that job, with no search (punch list #491).',
    'The confirm says how many lines join the job’s Specific Work and what the job price goes up or down by. The press is on the row in Bids → Change Order and on the change order’s own page.',
    'A signed row now names the job it waits for, such as *not on JP2231 yet*. A bid with no job, or with several, still opens the window where you pick or make the job.',
    'A change order that names no bid now offers *Put it on a bid* on its page. Type part of the bid’s name or number, pick it, and the change order joins that bid’s list. It works on a draft and on a signed change order.',
  ],
}

export default note
