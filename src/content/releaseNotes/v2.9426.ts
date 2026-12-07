import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9426',
  date: '2026-12-07',
  title: 'Agreements: a site with no paper says so',
  kind: 'fix',
  highlights: [
    'With a site picked in Find by site and no paper on it, the list read No agreements match the filters, though no filter was set.',
    'It now reads No paper is on file for this site, with Clear the site beside it.',
    'With a chip or a search set as well, the list still offers to clear the filters.',
  ],
}

export default note
