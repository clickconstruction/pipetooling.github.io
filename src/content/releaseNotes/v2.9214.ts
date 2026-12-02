import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9214',
  date: '2026-12-02',
  title: 'A change that breaks the build is turned back before it merges',
  kind: 'infra',
  highlights: [
    'Until now the app was built only after a change merged. A change that broke the build stopped every release behind it, as one did for two hours on 2026-12-02.',
    'Every change is now built and its built page checked on its way in. A change that breaks the build is turned back and the ones behind it go on.',
    'It runs beside the tests and is shorter than they are, so a merge waits no longer than before.',
  ],
}

export default note
