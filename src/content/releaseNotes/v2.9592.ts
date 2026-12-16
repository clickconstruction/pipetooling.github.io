import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9592',
  date: '2026-12-09',
  title: 'A signed change order now reaches the people on its job',
  kind: 'feature',
  highlights: [
    'When a customer signs a change order that is on a job, the job’s team and whoever is on its schedule this week get a push within the minute (punch list #494).',
    'The push says what changed, that the customer signed, the change order’s own words on the schedule, and the day you are next on that job.',
    'Nothing arrives between 8 pm and 6 am unless your own *Push me* hours say otherwise. A change that waited shows under *While you were off* on the Dashboard as a change on a job.',
    'Still to come: the change held at the top of the job until you press *I saw it*, and a line for the office that says who has seen it.',
  ],
}

export default note
