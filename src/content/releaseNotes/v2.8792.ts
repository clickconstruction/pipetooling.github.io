import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8792',
  date: '2026-11-28',
  title: 'Trade partners: the table takes no direct delete',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'Remove from the bench… keeps a company that has history with us. The database under it would still have let a company be deleted another way, with its asks and call log.',
    'The database now refuses that. A company leaves Trade partners through Remove from the bench… and no other way.',
    'Nothing on the screen changes. The office still reads, adds and changes companies as before.',
  ],
}

export default note
