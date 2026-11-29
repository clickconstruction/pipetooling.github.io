import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8830',
  date: '2026-11-29',
  title: 'Secrecy on this site: Build one from settings is always there',
  kind: 'fix',
  highlights: [
    'The Turn on panel now shows Build one from settings whatever the Contract library holds. It used to hide when no paper was built from settings, which left one door and no word why.',
    'With nothing to build from, the window says so. It says what a built paper takes and links Open Contracts and clauses, in a new tab.',
    'It also names the road that works today: write the paper by hand in the Contract library and tick Secrecy agreement.',
  ],
}

export default note
