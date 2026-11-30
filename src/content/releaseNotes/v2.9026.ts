import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9026',
  date: '2026-11-29',
  title: 'Ask every outside company on this site: nobody who signed is asked again, and everyone bound is listed',
  kind: 'fix',
  highlights: [
    'A paper sent to a person on file at a company now counts as the company’s. Before, a supply house whose rep had signed read as not asked, and the press would have sent it a second paper.',
    'A trade company’s papers count too, whichever of its people signed.',
    'Under the list, Others with this paper for the site shows any company that signed or was sent the paper and is on no job or bid there. The window sends them nothing.',
  ],
}

export default note
