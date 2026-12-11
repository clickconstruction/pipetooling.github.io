import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9712',
  date: '2026-12-11',
  title: 'Materials on site: Running low lists a part at the office’s own mark',
  kind: 'feature',
  highlights: [
    'A part with a count in “Low on site at” is now listed under Running low when a site holds that count or fewer, whatever the pace (punch list #503).',
    'Its row reads “at the office’s mark of 10” where the days left sit. A part low by its pace reads its days left, as before.',
    'The site’s materials screen, the Tally’s On site tab and the Job Mode card all count it. The Tally lists it even on a job where nobody has pressed Used.',
    'If the marks cannot be read, the list goes by the pace alone and says so.',
  ],
}

export default note
