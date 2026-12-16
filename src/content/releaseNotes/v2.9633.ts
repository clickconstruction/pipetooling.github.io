import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9633',
  date: '2026-12-09',
  title: 'A day on bids: a door for time spent in CountTooling',
  kind: 'feature',
  highlights: [
    'The app can now take in time a person spends in CountTooling and count it as seen time on the bid that holds the project.',
    'It counts once CountTooling starts sending it. Until then nothing on screen changes.',
    'Pay, approval and clocked hours are unchanged.',
  ],
}

export default note
