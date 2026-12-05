import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9383',
  date: '2026-12-05',
  title: 'A sign-in link is no longer lost when the app updates itself as it opens',
  kind: 'fix',
  highlights: [
    'A sign-in link opened on a phone that held an older copy of the app could end on the sign-in page, with the link already used.',
    'The app was reloading itself onto the new version in the moment between reading the link and saving the sign-in.',
    'The update now waits until the sign-in is saved. Then it loads the new version as before.',
  ],
}

export default note
