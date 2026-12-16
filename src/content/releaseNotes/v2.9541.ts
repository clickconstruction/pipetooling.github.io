import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9541',
  date: '2026-12-08',
  title: 'A site’s link: a helper or a subcontractor who opens one is told it is not for their login',
  kind: 'fix',
  highlights: [
    'A helper or a subcontractor who opened a link to a site’s papers landed on the Dashboard with no word.',
    'They now read *This link is not for your login*, with **Go to my day**, as every other login without the Agreements tab already did.',
    'The words are the same for a real link and a made-up one. Nothing of a site is shown, and they still have no Documents page.',
  ],
}

export default note
