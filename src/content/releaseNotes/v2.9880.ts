import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9880',
  date: '2026-12-24',
  title: 'What a desk shows on hover, a phone shows as words',
  kind: 'fix',
  highlights: [
    'On a phone, a payment row shows its transfer id, whether the method was read from the memo, and its time of day when it has one.',
    'In Offsets, a line says why Apply is grey for a credit.',
    'In Employment, What these four mean opens under the pay figures. Lines say what the Office wage is for and why Schedule is grey.',
    'In Overhead, What this counts opens under each average and each maintenance note.',
  ],
  roles: ['dev', 'master_technician', 'controller'],
}

export default note
