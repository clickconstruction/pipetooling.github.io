import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9233',
  date: '2026-12-02',
  title: 'Dev seat: a command line that reads',
  kind: 'feature',
  highlights: [
    'The dev seat can now be asked from a shell, with no connector. A script can list its verbs, print one verb\'s arguments and run a read.',
    'A read can go to a file and print one line, or print a count alone. A long reply no longer has to be read whole to be used.',
    'It only reads. A plan and a write still go through the connector, and a key typed on the command line is refused.',
  ],
}

export default note
