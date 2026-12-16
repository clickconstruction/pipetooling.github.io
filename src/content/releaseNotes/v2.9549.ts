import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9549',
  date: '2026-12-08',
  title: 'Development page: the change orders on a site, in one list',
  kind: 'feature',
  highlights: [
    'A site with a change order now has a look named *Change orders*, after Jobs & bids. It lists every change order on the site’s bids and jobs, and what needs you comes first (punch list #491).',
    'Each row starts with its job and keeps its five bars and its one next press. The top adds up what the customer signed on the site, and the amber line is the work signed that is not on a job yet.',
    'A count named *Change orders* shows at the top while one needs you or waits on the customer. Each job under Jobs & bids carries a small tag such as *2 CO · 1 needs you*, and History says when one is written, sent or signed.',
    'The window that opens from a bid’s or a job’s house line shows the same list to read. The amounts show to the people who read the site’s costs.',
  ],
}

export default note
