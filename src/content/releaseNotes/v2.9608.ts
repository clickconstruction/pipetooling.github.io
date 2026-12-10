import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9608',
  date: '2026-12-09',
  title: 'Job photos: an email carries a photo added a moment ago',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'Send 2 photos to a contact… now puts every photo on an email right after the add. A photo no longer waits about five minutes to be filed in Drive first.',
    'Each photo still goes under a plain name, by the job and a number. The name never says who took it, and no second copy is filed in Drive.',
    'The email is held where it should be. It carries only photos of the job it is sent on, and a job at a secret site sends none.',
    'For a few minutes after this update an email of photos may say it could not take them just now. A text carries them by the link meanwhile.',
  ],
}

export default note
