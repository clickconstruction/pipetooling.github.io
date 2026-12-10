import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9689',
  date: '2026-12-10',
  title: 'Needs you: the office reads the loads that need a call',
  kind: 'feature',
  highlights: [
    'The office’s Needs you card has a new line, “A load needs a call”. It counts every load whose day passed and every load due today that holds work about to start.',
    'The line turns red when a load holds work that starts by the next working day.',
    'Open Deliveries takes you to Materials → Deliveries, where Needs a call is the first section. The line calls nobody by itself.',
    'A load arriving still sends no push to any phone.',
  ],
}

export default note
