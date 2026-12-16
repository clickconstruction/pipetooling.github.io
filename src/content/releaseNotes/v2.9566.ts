import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9566',
  date: '2026-12-08',
  title: 'Job photos: the groundwork for one link to a few photos',
  kind: 'feature',
  roles: ['dev', 'master_technician'],
  highlights: [
    'A new page can show a few of a job’s photos to someone with no sign-in, from one link.',
    'The page shows only those photos and their words. It leaves out the address and who took each photo.',
    'A link ends after 30 days and can be turned off sooner. A site under secrecy gives out no link.',
    'The press that makes a link comes next. Nothing changes in the Job photos window yet.',
  ],
}

export default note
