import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9699',
  date: '2026-12-10',
  title: 'Under the hood: the database can land an arrived order’s parts in Unsorted',
  kind: 'infra',
  highlights: [
    'Groundwork for Deliveries. When a load’s typed order number is the name of exactly one Materials purchase order, the database can now put that order’s parts on the job as delivered, in its Unsorted place.',
    'It lands once, by the person who said All of it is here. A load with no number, or a number that fits no order or two, lands nothing, and the office lands it from the bill as today.',
    'Nothing changes on any screen yet. The phone’s press comes next.',
  ],
}

export default note
