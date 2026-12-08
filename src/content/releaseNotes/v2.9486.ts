import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9486',
  date: '2026-12-07',
  title: 'Dashboard: Remind on Team’s open tasks sits inside its row',
  kind: 'fix',
  highlights: [
    'On a phone, Remind beside a person on Team’s open tasks was drawn as a tall box. It covered the bottom of the task’s line and hung over the edge of its row.',
    'Remind is now a small rounded press in line with the chip beside it, on a phone and at a desk. On a phone a thumb still gets the same room to press it.',
    'While a reminder is on its way the press turns grey, so it shows that a second press would do nothing.',
  ],
}

export default note
