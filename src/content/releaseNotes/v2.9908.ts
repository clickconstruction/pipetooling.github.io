import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9908',
  date: '2026-12-25',
  title: 'Two small pay presses are a thumb’s size on a phone',
  kind: 'fix',
  highlights: [
    'On a phone, Pay run, Balances and Payments are each 44 px tall. They stood 36.',
    'In Overhead, an amount that opens its breakdown is 44 px wide on a phone as well as 44 px tall. A short amount stood 33 wide.',
    'A desk is unchanged.',
  ],
  roles: ['dev', 'master_technician', 'controller'],
}

export default note
