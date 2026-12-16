import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9145',
  date: '2026-12-01',
  title: 'Lien desk Board: the next suit day says its year',
  kind: 'fix',
  highlights: [
    'The line under Lien in place now says the year when the next suit day is not in this year, like Next suit day Dec 15, 2027.',
    'It read Dec 15 alone, so a day a year off looked two weeks off.',
  ],
}

export default note
