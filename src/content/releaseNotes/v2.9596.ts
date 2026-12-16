import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9596',
  date: '2026-12-09',
  title: 'Job photos: pick photos already on the job and share them',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'primary', 'superintendent', 'helpers', 'subcontractor'],
  highlights: [
    'The Job photos window has a Select press beside its search box. It turns ticks on, and a press on a photo picks it.',
    'The bar at the bottom counts the picked photos and carries both presses: Share or Download, and Make a link. Ten go at once.',
    'A photo from a report, a text, a bid or the Drive folder takes no tick, and a line over the photos says why.',
    'An open photo has Share this photo, which turns the ticks on with that photo picked.',
  ],
}

export default note
