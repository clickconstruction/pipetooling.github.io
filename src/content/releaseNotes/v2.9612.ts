import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9612',
  date: '2026-12-09',
  title: 'Permits: the skim says how many lots the robot read at the county',
  kind: 'feature',
  highlights: [
    'The line under the three bands now ends with the lots: 38 lots read at the county. 402 lots wait.',
    'When the county did not answer for every lot, the line says so, as 38 of 40. Those lots are asked again the next morning.',
    'The numbers appear after the first morning the robot asks the county. Until then the line reads as before.',
  ],
}

export default note
