import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9854',
  date: '2026-12-17',
  title: 'An empty Pay run offers Draft payroll by its own name',
  kind: 'fix',
  highlights: [
    'With no pay reports yet, the Pay run offers Draft payroll and its week right in the empty list. If nobody has a wage yet, it points to Pay setup instead.',
    'The help guide on missed payroll weeks and the tip in Weeks with no report yet now use the same name as the button.',
  ],
  roles: ['dev', 'controller', 'master_technician'],
}

export default note
