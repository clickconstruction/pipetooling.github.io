import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9428',
  date: '2026-12-07',
  title: 'Agreements: a picked site stays through a page loaded again',
  kind: 'fix',
  highlights: [
    'With a site picked in Find by site, loading the page again dropped the pick and listed every site.',
    'The site now stays picked, so Retry after a lost signal lands on the same list.',
    'The pick is kept in the browser tab alone and is dropped when you leave the tab. No address goes into a link.',
  ],
}

export default note
