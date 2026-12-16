import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9599',
  date: '2026-12-09',
  title: 'Bid Board: the job camera counts the photos just added',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'primary', 'superintendent'],
  highlights: [
    'On the Bid Board, the J camera beside a bid opens the photos of the job the bid became. After photos were added in that window, the camera still read "none yet" until the page was loaded again.',
    'The camera now counts the new photos as soon as they are added. It turns blue and shows the count with the window still open.',
    'Photos kept on a phone with no signal are counted when they go through.',
  ],
}

export default note
