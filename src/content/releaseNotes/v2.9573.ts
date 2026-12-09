import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9573',
  date: '2026-12-08',
  title: 'Job photos: one link to the photos you just added',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'primary', 'superintendent', 'helpers', 'subcontractor'],
  highlights: [
    'After you add photos to a job, a second press makes one link to them. On a phone you share the link. At a desk you copy it.',
    'The link opens a small page with those photos and their words, with no sign-in. It works for 30 days.',
    'The Job photos window lists the links a job gave out, with how often each was opened, and a press to turn one off.',
    'A job at a secret site offers neither the share nor a link. The job’s activity says when a link was made or turned off, never the link itself.',
  ],
}

export default note
