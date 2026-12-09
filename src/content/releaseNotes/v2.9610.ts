import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9610',
  date: '2026-12-09',
  title: 'Job photos: a picked photo that did not read says a link can still send it',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'primary', 'superintendent', 'subcontractor', 'helpers'],
  highlights: [
    'In the Job photos window with Select on, a picked photo whose picture did not read was said to be "left out of the share". The link press beside those words still counted it, and the link did carry it.',
    'The bar now reads "1 photo did not read here, so only a link can send it. It is on the job." The share or download press still leaves that photo out, since its picture is not in hand.',
    'At a site where no link is offered, the bar reads "1 photo did not read here, so it is left out."',
  ],
}

export default note
