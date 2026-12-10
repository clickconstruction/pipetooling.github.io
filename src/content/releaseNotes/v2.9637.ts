import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9637',
  date: '2026-12-09',
  title: 'Materials on site: the app can work out how many days of a part are left',
  kind: 'infra',
  highlights: [
    'The app can now read how fast a site used each part in the last two weeks and work out the days left at that pace (punch list #503).',
    'A part is low under a week left. The count to ask for covers two more weeks, so a part used three a week asks for six.',
    'A part pressed Used only once has too little use to say, and is never called low on a guess.',
    'Nothing on a screen changes yet. The Running low list on the site’s materials screen comes next.',
  ],
}

export default note
