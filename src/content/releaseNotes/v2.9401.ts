import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9401',
  date: '2026-12-06',
  title: 'Materials desk: nothing is called empty before it is read',
  kind: 'fix',
  highlights: [
    'While the Materials desk was loading, and when it did not load, it said 0 jobs with containers and No job has a container yet.',
    'Now the desk shows Loading alone while it reads. When the read fails it shows the reason with Retry and nothing else.',
    'The Drive folders card waits for the jobs before it says every live job has a folder.',
    'On a phone the empty desk’s sentence stays inside the screen.',
  ],
}

export default note
