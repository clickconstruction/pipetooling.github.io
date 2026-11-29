import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8875',
  date: '2026-11-29',
  title: 'On a phone the new version pill waits while any window is open',
  kind: 'fix',
  highlights: [
    'On a phone the pill that says a new version is ready no longer sits over a window’s last button. It waits while any window is open.',
    'It shows at the bottom of the screen as soon as you close the window.',
    'A sheet that rises from the bottom still sends the pill to the top. A pill you are answering never moves.',
    'Nothing changes at a desk.',
  ],
}

export default note
