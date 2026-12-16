import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9229',
  date: '2026-12-02',
  title: 'Release of record: the county’s stamp no longer overwrites other facts',
  kind: 'fix',
  highlights: [
    'Keeping a release’s instrument number wrote back every fact the window had read when it opened.',
    'A fact kept on another screen in the meantime could be lost: the notary’s day, the day the copies went out, or the mark of a check that came back.',
    'The stamp now reads the release fresh and changes its own value alone.',
  ],
}

export default note
