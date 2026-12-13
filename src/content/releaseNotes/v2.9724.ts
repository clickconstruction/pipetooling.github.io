import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9724',
  date: '2026-12-13',
  title: 'Under the hood: a line of the order log can carry its purchase order',
  kind: 'infra',
  highlights: [
    'Groundwork for Deliveries. A line of a bid’s order log can now hold the Materials purchase order itself, beside the number typed on it.',
    'When that line’s load arrives whole, the picked order’s parts land in the job’s Unsorted place, whatever number is typed. With no pick, the typed number matches an order’s name as before.',
    'A load whose lines carry two different picked orders lands nothing, and the office lands it from the bill.',
    'Nothing changes on any screen yet. The pick on the Procure line comes next.',
  ],
}

export default note
