import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9600',
  date: '2026-12-09',
  title: 'Job photos: the link shows as a card in a text',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'primary', 'superintendent', 'helpers', 'subcontractor'],
  highlights: [
    'A link to a job’s photos now starts with my.clickplumbing.com, the company’s own address. Share the link and Copy the link both hand it out.',
    'In a text the link shows as a small card, with the company’s picture and the words Job photos. The card names no job and shows no photo.',
    'The link opens the same small page as before. A link handed out before this change still opens.',
  ],
}

export default note
