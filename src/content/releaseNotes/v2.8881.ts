import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8881',
  date: '2026-11-29',
  title: 'A primary reads a stage checklist only on their own jobs',
  kind: 'fix',
  highlights: [
    'A primary now reads checklist answers, skipped questions and checklist photos only on jobs they manage or work on.',
    'A primary can still write a field report on any job. A photo on a checklist question still saves with the report.',
    'Nothing changes for the office or the crew.',
  ],
}

export default note
