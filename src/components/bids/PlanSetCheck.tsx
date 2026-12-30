import { useEffect, useRef, useState } from 'react'
import { checkPlanCopy, planCandidates, planSizeLimit } from '../../lib/bids/planSetCheck'
import { PlanExtract } from './PlanExtract'
import './PlanSetCheck.css'

// A user-picked local copy never changes the linked source or a running lease.
export function PlanSetCheck({ digest }: { digest?: string | null }) {
  const [candidates, setCandidates] = useState<ReturnType<typeof planCandidates> | null>(null)
  const [source,select] = useState<{file:File;key:number}>()
  const [message, say] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])

  async function check(file: File) {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    select(old=>({file,key:(old?.key ?? 0)+1}))
    say('Opening ' + file.name + '…')
    try {
      const text = await checkPlanCopy(file, digest, controller.signal)
      if (!controller.signal.aborted) say((file.webkitRelativePath || file.name) + ' · ' + text)
    } catch {
      if (!controller.signal.aborted) say('Could not read this copy. Check for a password, damage or missing pages.')
    }
  }

  function choose(input: HTMLInputElement) {
    active.current?.abort()
    const next = planCandidates(Array.from(input.files ?? []))
    input.value = ''
    select(undefined)
    setCandidates(next)
    say('')
    if (next.length === 1) void check(next[0]!.file)
  }

  return (
    <details className="rr-plan-check">
      <summary>Check a plan copy on this device</summary>
      <p>Choose one PDF or look for PDFs in a folder. Nothing uploads, changes the bid or starts Astra.</p>
      <div className="rr-plan-buttons">
        <label>Choose PDFs<input type="file" accept=".pdf" multiple onChange={e => choose(e.currentTarget)} /></label>
        <label>Look in a folder<input type="file" multiple ref={node => node?.setAttribute('webkitdirectory', '')}
          onChange={e => choose(e.currentTarget)} /></label>
      </div>
      {candidates?.length === 0 && <p>No PDFs here. Check one folder up for the current plumbing sheets.</p>}
      {!!candidates?.length && candidates.length > 1 && (
        <>
          <p>Found {candidates.length} PDFs. Astra needs one. Check the job, area and revision before choosing a copy.</p>
          <ul>
            {candidates.map(({ file, path, duplicate }, i) => (
              <li key={i}>
                <button type="button" onClick={() => void check(file)}>{path}</button>
                {duplicate && ' · Same name, check the path'}
                {file.size > planSizeLimit && ' · Over 12 MB'}
              </li>
            ))}
          </ul>
        </>
      )}
      <p role="status">{message}</p>
      {source && <PlanExtract file={source.file} key={source.key}/>}
      <small>Check site, mileage, addenda and omitted sheets against the original. This cannot verify shared access or drawing quality.</small>
    </details>
  )
}
