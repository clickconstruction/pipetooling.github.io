import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8990',
  date: '2026-11-29',
  title: 'Signing in keeps the app on your device',
  kind: 'fix',
  highlights: [
    'Signing in no longer makes your phone download the whole app again.',
    'A phone signed in with a password still opens with no signal. Before, it held nothing until the next update.',
    'The app still finds a new version by itself. Hard Reload in the gear menu brings the newest one at once.',
  ],
}

export default note
