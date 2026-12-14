import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9750',
  date: '2026-12-14',
  title: 'See which change orders still need billing on large jobs',
  kind: 'fix',
  highlights: [
    'A change order stays under Needs you when a line past the first 1,000 still needs a bill.',
    'If billing cannot load, use Retry billing to check again without sending a bill.',
    'Bids, jobs and developments now include the full list of change orders you can see.',
  ],
}

export default note
