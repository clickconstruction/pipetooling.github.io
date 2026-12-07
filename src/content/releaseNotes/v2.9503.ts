import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9503',
  date: '2026-12-07',
  title: 'Bids: a change order with cost lines, a contract summary and terms',
  kind: 'feature',
  highlights: [
    'The Change Order form on Bids now takes cost lines: an item, a quantity and a unit price each. A credit is a negative price, and the form adds the net for you.',
    'A line with no price yet reads To be priced. It stays out of the net, and the paper says it is priced in writing before that work starts.',
    'A contract summary shows the original price, earlier signed change orders, this change and the revised price. Days added or removed and a revised completion date have their own boxes.',
    'The paper copy now carries Change Order No., the date issued, standard terms and a signature block for both parties. The form is kept on your device as you type.',
  ],
}

export default note
