import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8921',
  date: '2026-11-29',
  title: 'Send for signature: an email that did not go says so, and stays on the screen',
  kind: 'fix',
  highlights: [
    'When the mail service refuses an address, the Send for signature window now stays open and says the email did not go, to whom, and the reason it was given.',
    'The signing link sits in a box with Copy the signing link, so you can send it yourself. Copying it makes no new link.',
    'Fix the address and press Send email again to send the same paper. Before, a short notice named a link and the paper read as sent.',
  ],
}

export default note
