import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9913',
  date: '2026-12-27',
  title: 'Boxes and materials: the database checks who may open a job once per list',
  kind: 'fix',
  highlights: [
    'Materials on site was slow to open. The database checked who may open the job again for every box and every line.',
    'It now checks once per list. On the live data that check takes 5 to 13 milliseconds, where a list took 0.2 to 2.3 seconds.',
    'The change to job lists in v2.9912 had made these lists about four times slower for a helper. This takes that back.',
    'Who can see which box, sticker and material is exactly as before. It takes effect once the database change is pushed.',
  ],
}

export default note
