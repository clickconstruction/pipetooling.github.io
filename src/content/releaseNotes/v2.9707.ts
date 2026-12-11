import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9707',
  date: '2026-12-11',
  title: 'Under the hood: a photo’s row can say where its time came from',
  kind: 'infra',
  highlights: [
    'Groundwork for the line under a photo. A job photo and a report photo can now keep whether their time is the camera’s own or the moment the picture reached the app.',
    'Photos already on a job say neither. Their line will say so in plain words.',
    'Nothing changes on any screen yet. The line under a photo comes next.',
  ],
}

export default note
