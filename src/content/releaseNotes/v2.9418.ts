import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9418',
  date: '2026-12-06',
  title: 'Supply houses on a phone: Edit opens on top',
  kind: 'fix',
  highlights: [
    'On a phone, Edit on a supply house seemed to do nothing. Its window opened under the house and showed only after Back.',
    'The Edit Supply House window now opens above the house, so its fields and its presses can be used at once.',
  ],
}

export default note
