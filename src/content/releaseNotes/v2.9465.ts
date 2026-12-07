import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9465',
  date: '2026-12-07',
  title: 'Lien desk: two liens on one job are not called two jobs',
  kind: 'fix',
  highlights: [
    'A stack in To do opens its list with a press that read The 2 jobs, even when both papers were liens on one job.',
    'Now the press counts both: The 2 papers on 1 job. A stack with a job for each paper still reads The 3 jobs.',
    'Each of a job’s liens that owes its copies names itself by its instrument number, so the two lines can be told apart.',
  ],
}

export default note
