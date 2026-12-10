import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9691',
  date: '2026-12-10',
  title: 'GC Projects: a refused email says why, and a change order’s words read right',
  kind: 'fix',
  highlights: [
    'When the email service refuses an email to a customer, the page now shows the service’s own reason. Before, it read “The email service said no. Try again in a minute.” for every refusal.',
    '“Try again in a minute” is now said only when the service was busy, the one case a second press can cure.',
    'The words to send a change order from your own email read “It adds no days to the job.” Before, a change order that adds no days read “It no days added.”',
  ],
}

export default note
