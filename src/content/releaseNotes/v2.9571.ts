import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9571',
  date: '2026-12-09',
  title: 'Development page: a working job with nobody on it says nobody yet',
  kind: 'fix',
  highlights: [
    'At the top of a Development page and its window, *On site* names the team on the working jobs.',
    'A working job with nobody on its team now reads *nobody yet on* and the job. It used to read *a crew on* the job, as if someone were there.',
    'The line reads the job’s status and its team. It does not read the clock.',
  ],
}

export default note
