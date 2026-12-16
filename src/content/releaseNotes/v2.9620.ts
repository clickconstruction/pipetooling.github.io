import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9620',
  date: '2026-12-09',
  title: 'Development page: a site finds its change orders by the job they name',
  kind: 'infra',
  highlights: [
    'Nothing on the screen changes today. The look *Change orders* lists the same change orders as before (punch list #511).',
    'The Development page reads a change order’s job from the one place every change order names it, in two reads where it made three.',
    'A change order written on a bid shows on the site of the job it is for, as that job’s own window shows it.',
    'A change order for a job on another site leads with its bid here, and no longer with a different job of that bid.',
  ],
}

export default note
