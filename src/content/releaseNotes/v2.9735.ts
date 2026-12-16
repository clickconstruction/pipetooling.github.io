import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9735',
  date: '2026-12-13',
  title: 'Field reports: a report that moves nothing leaves a job with no percent blank',
  kind: 'fix',
  highlights: [
    'A field report that moves nothing, on a job with no percent yet, no longer writes 0% onto the job. Before, the job read 0%, its thread got the note “0% complete — from field report”, and the Bill tab warned about a job 0% done (finding 1110, punch list #400).',
    'The report itself is saved as before. The first report that moves something still sets the job’s percent.',
    'A report that says 0% on a job that already holds a percent still corrects it, as before.',
  ],
}

export default note
