import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9433',
  date: '2026-12-07',
  title: 'People → Hours: the Pending window shows a day’s bids',
  kind: 'feature',
  highlights: [
    'The small window behind a pending day on the Hours grid now shows the bids the person kept for that day.',
    'A session on the office job says Bids and their count beside the job’s name, with a label for each bid under it.',
    'Press a label to read what was done on the bid, then Open the bid to go to it on the Bid Board.',
    'Nothing in the window was taken away or moved. A day whose list was not kept reads as before.',
  ],
}

export default note
