import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9273',
  date: '2026-12-03',
  title: 'Settings: check your connection when the app is slow',
  kind: 'feature',
  highlights: [
    'Settings → Advanced has a new press in the Fix app box: Check my connection. It times the site, the server, a small read and the Bid Board\'s read from your own device, three tries each.',
    'One sentence on top says whether the slow part is your connection or the app\'s own reads. Each line reads fast, slow, very slow or did not answer.',
    'Copy the report puts the lines on your clipboard, to paste in a message to the office. It carries the times, your browser, the app\'s version and your role, and no name. Nothing is kept or sent.',
  ],
}

export default note
