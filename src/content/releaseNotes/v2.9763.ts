import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9763',
  date: '2026-12-14',
  title: 'See what goes into each unit cost',
  kind: 'fix',
  highlights: [
    'Takeoffs labels the part price and line total before tax.',
    'Pricing shows material, tax and labor under Cost/unit when they apply. Select the cost to see each amount.',
    'Search for a pipe size to see matching sizes first. Check size flags a difference between a run and a part.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'superintendent'],
}

export default note
