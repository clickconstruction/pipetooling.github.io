import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9482',
  date: '2026-12-07',
  title: 'Builders: a company’s page says whether we ever called them',
  kind: 'feature',
  highlights: [
    'On Prospects → Permits → Builders, a company’s page now says Never called under Us and them when no call is logged.',
    'A company we called shows the day of the last call, who made it and whether they answered, with the count of calls.',
    'A lead that holds no call yet is said too, so nobody makes a second lead for the same company.',
    'The line reads again after you save a call from the page.',
  ],
}

export default note
