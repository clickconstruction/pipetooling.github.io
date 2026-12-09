import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9595',
  date: '2026-12-09',
  title: 'Pricing: the margin kept on the bid follows a History Undo',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'After Undo or Put back in a bid\'s History, the line under the margin on the Pricing tab now reads the prices that came back. It used to keep the margin of the price that was undone.',
    'The margin is kept again once the page has read the bid, so there is nothing to press.',
    'Opening a bid still changes nothing, and a sent bid keeps the margin it went out at.',
  ],
}

export default note
