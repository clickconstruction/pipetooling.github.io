import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9189',
  date: '2026-12-02',
  title: 'Hours: a bar of the day under a session that kept bids',
  kind: 'feature',
  highlights: [
    'On People → Hours a session whose day kept a list of bids now draws a bar as long as the session.',
    'A coloured block marks where each bid was in front. Grey is time the app did not see.',
    'The line above the labels says how much of the session the app saw in Bids, such as 1 hour 20 minutes of 7h 29m.',
    'A day in two sessions shows each bid on the session whose hours it fell in. A list kept before this update draws its labels with no bar.',
  ],
}

export default note
