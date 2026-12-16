import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9312',
  date: '2026-12-04',
  title: 'Search: a company on a permit, typed by name, opens its page',
  kind: 'feature',
  highlights: [
    'Type a builder\'s name in the app\'s search. The company is a row under Builders on permits, with how many permits it has and in which cities.',
    'Press the row and its page opens: everything the company is working on, across every city it files in.',
    'The office and estimators see the group. The names are read once, the first time the box opens.',
  ],
}

export default note
