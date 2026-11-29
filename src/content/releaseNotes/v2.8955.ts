import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8955',
  date: '2026-11-29',
  title: 'State roll: what a search found, on the person’s sheet',
  kind: 'feature',
  highlights: [
    'A person’s sheet on the State roll now has a block, What a search found. Each line names the page it came from and whose line a phone is.',
    'A find is grey until someone here checks it. Press Mark checked when it is right, or Not right to set it aside.',
    'A person can be marked Do not contact. They stay on the roll, their finds are hidden, and only a master or a dev lifts the mark.',
    'Add to Screen now carries the checked finds in the card’s notes. A company’s line never fills the card’s phone.',
  ],
}

export default note
