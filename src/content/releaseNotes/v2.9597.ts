import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9597',
  date: '2026-12-09',
  title: 'Job photos: the short link’s card, written and waiting to go live',
  kind: 'infra',
  roles: ['dev'],
  highlights: [
    'The short address the company texts from can now answer a link to a job’s photos with a preview card. Nothing changes in the app yet.',
    'The card shows the company’s own picture and the words Job photos. It names no job and shows no photo, since a forwarded text shows its card to anyone.',
    'It goes live when the short address is updated by hand. Until then the app keeps handing out the link it hands out today.',
  ],
}

export default note
