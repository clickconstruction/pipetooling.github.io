import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9035',
  date: '2026-11-29',
  title: 'Paper reminders: an outside company is reminded to sign too',
  kind: 'feature',
  highlights: [
    'With Paper reminders by email turned on in Settings, a paper you email to an outside company is reminded by itself: up to 3 reminders, 3 days apart. Before, only staff and sub papers were.',
    'The paper’s line on Documents → Agreements shows the count and the next day, with Turn reminders off.',
    'A paper whose email did not go is not reminded, so a link you handed over yourself keeps working.',
    'Nothing changes until the owner turns the Settings switch on.',
  ],
}

export default note
