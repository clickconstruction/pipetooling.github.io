import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9322',
  date: '2026-12-04',
  title: 'Builders: see the people who file the permits',
  kind: 'feature',
  highlights: [
    'Builders has a switch over the list: Companies or People. People shows the same permits by the person who filed them.',
    'Each person has the same two bars as a company. Files for names the company, or counts them when a person files for several.',
    'Press a person\'s name to open their page: every company they file for, with its permits, its open jobs and its newest permit.',
    'A person\'s page holds only what the permits say. The side and the page are part of the address, so either can be sent as a link.',
  ],
}

export default note
