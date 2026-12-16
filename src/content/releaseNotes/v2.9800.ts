import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9800',
  date: '2026-12-15',
  title: 'Read what is in a loose pile on its paper label',
  kind: 'feature',
  highlights: [
    'Choose Paper sheet in Print labels. A loose pile’s description appears under its name in small type.',
    'Your own words come first. Otherwise the label uses the parts on hand. An empty pile with no description has no extra line.',
    'Long lists continue on numbered Letter sheets. Each sheet repeats the container name, job and scan code. Tape strips and CSV exports stay the same.',
    'Print the labels that fit. The window lists each held label by name and code and tells you what to shorten. Only the held labels stay ticked after a mixed run.',
  ],
}

export default note
