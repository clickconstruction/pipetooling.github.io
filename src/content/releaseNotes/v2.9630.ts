import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9630',
  date: '2026-12-09',
  title: 'A day on bids: the whole office session spread over its bids',
  kind: 'feature',
  highlights: [
    'People → Hours and a day in My Time: a session on the office job now sizes all of its time over the day’s bids. A quiet stretch goes to the bid opened next, and the time after the last bid goes to that bid.',
    'Each bid’s label says both times, like seen 25 min · likely 2 h 22 m. The likely times of a session add up to its length.',
    'The bar keeps its strong blocks for time the app saw, and draws the likely time as a thin lighter band of the same colour. A bid that was sent takes no quiet time after its send.',
    'This is a look only. Pay, approval, the clocked hours and a bid’s cost are unchanged.',
  ],
}

export default note
