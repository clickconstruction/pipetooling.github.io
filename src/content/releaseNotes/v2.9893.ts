import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9893',
  date: '2026-12-25',
  title: 'A day’s hours from a phone: the day audit, the clock session window and Review Hours',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
  highlights: [
    'On a phone, the day audit says what a chip means when you tap it: Approved, Pending, overhead, a split with no clock.',
    'A clock note is shown whole in the day audit and in Review Hours. It used to be cut short, with the rest on a hover a phone does not have.',
    'The window that adds, edits or splits a clock session is never wider than a phone’s screen, and slides when its fields run long.',
    'Every button in the three windows is tall enough for a thumb on a phone. A desk draws them as it did.',
  ],
}

export default note
