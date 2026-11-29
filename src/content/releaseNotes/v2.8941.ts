import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8941',
  date: '2026-11-29',
  title: 'Training mode: a person in training adds, replaces and removes no file',
  kind: 'fix',
  roles: ['dev'],
  highlights: [
    'Training mode lets a person read everything their role reads and change nothing. Files were the gap: in most places a person in training could still add, replace or remove one.',
    'The database now refuses those three for a training account, in every place files are kept.',
    'Reading and opening a file is as before. Nothing changes for anyone who is not in training.',
  ],
}

export default note
