import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9366',
  date: '2026-12-05',
  title: 'The Scoreboard: a plumber with a few permits reads under 0.1%, never 0%',
  kind: 'fix',
  highlights: [
    'A plumber whose part of the year is too small to say at one decimal now reads under 0.1%. It read 0% beside a count of one to five permits.',
    'Over a thousand such rows each read 0%, so the shares on the page added to about 86 and not 100.',
    'Our own share under Our place reads the same words when it is that small. Builders and People already wrote it this way.',
  ],
}

export default note
