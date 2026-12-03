import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9291',
  date: '2026-12-03',
  title: 'Permits: a link pressed inside the tab is followed',
  kind: 'fix',
  highlights: [
    'Everything they are working on now opens the company\'s page from the card of who pulled a permit and from the builder\'s sheet on Market. Before, the press closed its card and opened nothing.',
    'The browser\'s Back from a company\'s page returns to the view it was opened from, the skim or Market.',
    'Any link to a view of Permits pressed while Permits is open now opens that view. That includes Permits in the menu and the Identify step, which open the skim.',
  ],
}

export default note
