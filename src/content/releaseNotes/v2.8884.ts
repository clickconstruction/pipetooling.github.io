import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8884',
  date: '2026-11-29',
  title: 'Document builder: a link\u2019s card tells one visitor from another',
  kind: 'feature',
  roles: ['dev'],
  highlights: [
    'Who opened it now lists visitors, not single opens. Each row says how many times they opened the link, and the first and the last day.',
    'Same browser means the same browser came back. Looks like the same device means the browser, language, time zone and screen all match.',
    'Show each open on a row lists that visitor\u2019s opens. A browser that also opened another job\u2019s sheet says so.',
    'The card says how often an old link was tried. The page a link opens says that opens are noted.',
  ],
}

export default note
