import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9576',
  date: '2026-12-09',
  title: 'Bids: the robot chips fit a thumb, and Counts no longer scrolls sideways',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'primary'],
  highlights: [
    'On a phone, the six Robots chips over the Bid Board were too short to press. Each now stands as tall as a fingertip.',
    'On Counts, the robot line sat beside the bid’s name and pushed the page wider than the screen. It now sits on its own line under the name, and Import from /Tooling stays in view.',
    'A bid with no robot line no longer keeps an empty space for one at the top of its tabs.',
  ],
}

export default note
