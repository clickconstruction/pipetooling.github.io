import { useState } from 'react'
import { FileSearch } from 'lucide-react'
import { sourceReferences, linkedReferences, type EvidenceLine, type SourceTarget } from '../../lib/bids/astraSource'
import { AstraSheetPreview } from './AstraSheetPreview'
import './AstraSource.css'

export function AstraSource({ bid, line, digest, label }: {
  label?: string
  bid: string
  line: EvidenceLine
  digest: string
}) {
  const [preview, open] = useState<{ target: SourceTarget | null } | null>(null)
  const refs = sourceReferences(line.source)
  const heading = line.count == null ? line.name : label && label !== 'Quantity' ? line.source : refs.heading
  const targets = refs.targets
  const detail = targets.find(t => t.kind === 'detail' && heading.toLowerCase().includes(t.label.toLowerCase()))
  return (
    <span className="astra-links">
      <button type="button" className="as-sheet" aria-haspopup="dialog" title={'Preview · ' + line.source}
        onClick={() => open({ target: detail ?? null })}>
        <FileSearch size={15} /><span>{label && label + ' · '}PDF page {line.page}{heading && ' · ' + heading}</span>
      </button>
      {targets.filter(t => t !== detail).map(t =>
        <button type="button" key={t.label} aria-haspopup="dialog" onClick={() => open({ target: t })}>{t.label}</button>)}
      {preview && <AstraSheetPreview bid={bid} digest={digest} line={line} target={preview.target} close={() => open(null)} />}
    </span>
  )
}

// Only link a note to a page when its room or detail occurs on exactly one cited page.
export function AstraNote({ text, lines, digest, bid }: {
  text: string; lines: EvidenceLine[]; bid?: string | null; digest?: string | null
}) {
  const [preview, open] = useState<{ target: SourceTarget; line: EvidenceLine } | null>(null)
  if (!bid || !digest) return <>{text}</>
  const refs = lines.map(line => ({ line, targets: sourceReferences(line.source).targets }))
  return <>
    {linkedReferences(text).map(({ part, target }, i) => {
      if (!target) return part
      const found = refs.filter(r => r.targets.some(t => t.label === target.label))
      const line = found[0]?.line
      if (!line || found.some(r => r.line.page !== line.page)) return part
      return <button type="button" key={i} className="ap-reference" aria-haspopup="dialog"
        onClick={() => open({ line, target })}>{part}</button>
    })}
    {preview && <AstraSheetPreview bid={bid} digest={digest} line={preview.line} target={preview.target} close={() => open(null)} />}
  </>
}
