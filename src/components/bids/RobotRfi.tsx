import { QuickBid } from './QuickRfi'
import { questionBody } from '../../lib/bids/answerAdvice'
import { ReviewSteps, type StepProps } from './AnswerAdvice'
import { useContext, useCallback, useEffect, useId, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { robotRfiFields, type RobotRfiFields, type RobotRfiSnapshot } from '../../lib/bids/robotRfi'
import { BidRfiQueue } from './BidRfiQueue'
import { BTN, BTN_PRIMARY } from './twinConsoleStyles'
import './RobotRfi.css'

type Props = {
  bidId: string
  kind: 'astra' | 'twin'
  source: string
  question: string
  steps?:StepProps
  onUse: (answer: string) => void
}
const db = supabase as unknown as SupabaseClient
export function RobotRfi(props: Props) {
  return <Question key={props.bidId + props.kind + props.source} {...props} />
}

function Question({ bidId, kind, source, question, onUse, steps }: Props) {
  const access = useContext(QuickBid)
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const [data, setData] = useState<RobotRfiSnapshot | null>(null)
  const [mode, setMode] = useState<'closed' | 'edit' | 'review' | 'discard'>('closed')
  const [fields, setFields] = useState(() => robotRfiFields(questionBody(question)))
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const generation = useRef(0)
  const row = data?.row
  const call = useCallback(
    async (draft: object | null) => {
      const result: unknown = await withSupabaseRetry(
        () =>
          db.rpc('robot_question_rfi', {
            p_bid: bidId,
            p_kind: kind,
            p_source: source,
            p_draft: draft,
          }),
        'check robot RFI',
      )
      return result as RobotRfiSnapshot | null
    },
    [bidId, kind, source],
  )

  const load = useCallback(async () => {
    const n = ++generation.current
    try {
      const next = await call(null)
      if (generation.current === n) {
        setData(next)
        if (!next) setMode('closed')
        setProblem('')
      }
    } catch (error) {
      if (generation.current === n) setProblem(formatErrorMessage(error, 'Could not check the RFI.'))
    }
  }, [call])
  useEffect(() => {
    if (mode !== 'closed') return
    void load()
    const refresh = () => {
      if (!document.hidden) void load()
    }
    window.addEventListener('focus', refresh)
    const timer = window.setInterval(refresh, 60000)
    return () => {
      ++generation.current
      window.removeEventListener('focus', refresh)
      window.clearInterval(timer)
    }
  }, [load, mode])

  const open = mode !== 'closed' && data != null
  useEffect(() => {
    const host = dialog.current
    if (!host || !open) return
    host.showModal()
    return () => host.close()
  }, [open]) // A status refresh must not close a dialog in use.

  function close() {
    if (busy) return
    if (mode === 'discard') return setMode('edit')
    if (mode === 'edit' && JSON.stringify(fields) !== JSON.stringify(robotRfiFields(questionBody(question), row)))
      return setMode('discard')
    setMode('closed')
  }
  function edit() {
    setFields(robotRfiFields(questionBody(question), row))
    setMode('edit')
  }
  async function save() {
    if (!data || busy) return
    setBusy(true)
    setProblem('')
    ++generation.current
    try {
      const next = await call({ ...fields, revision: data.revision, id: row?.id, updated_at: row?.updated_at })
      if (!next?.row) throw new Error('The question changed. Reopen the bid before saving.')
      setData(next)
      setSaved(true)
      setMode('closed')
    } catch (error) {
      setProblem(formatErrorMessage(error, 'Could not save the RFI. Check the bid and try again.'))
    } finally {
      setBusy(false)
    }
  }
  const change = (key: keyof RobotRfiFields, value: string) => setFields((prev) => ({ ...prev, [key]: value }))
  if (!data)
    return problem ? (
      <button type="button" style={BTN} onClick={() => void load()}>
        Retry RFI check
      </button>
    ) : null
  const label = row ? 'RFI-' + row.rfi_number : 'an RFI'
  const reply = row?.status === 'answered' && !data.stale && row.answer
  return (
    <div className="robot-rfi">
      <button
        type="button"
        style={BTN}
        aria-haspopup="dialog"
        onClick={() => {
          setSaved(false)
          if (row) {
            setMode('review')
            void load()
          } else edit()
        }}
      >
        {row ? 'Open ' + label : 'Draft an RFI'}
      </button>
      {row && (
        <span role="status">
          {saved && row.status === 'draft'
            ? 'Draft saved. Nothing sent.'
            : data.stale
              ? 'Check the revised plans.'
              : row.status === 'sent'
                ? 'Waiting for GC'
                : row.status === 'answered'
                  ? 'Reply received'
                  : row.status}
        </span>
      )}
      {!open && reply && (
        <button
          type="button"
          style={BTN}
          onClick={() => {
            onUse(reply)
            setMode('closed')
          }}
        >
          Use reply for review
        </button>
      )}
      {problem && !open && <span role="alert">{problem}</span>}
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className={'robot-rfi-dialog'+(steps&&mode==='edit'?' aa-wide':'')}
        onKeyDown={(e) => e.stopPropagation()}
        onCancel={(e) => {
          e.preventDefault()
          close()
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rr-head">
          <div>
            <h3 id={title}>
              {mode === 'discard' ? 'Discard changes?' : mode === 'edit' ? (row ? 'Edit ' : 'Draft ') + label : label}
            </h3>
            <small>{data.label}</small>
          </div>
          <button type="button" aria-label="Close RFI" disabled={busy} style={BTN} onClick={close}>
            ×
          </button>
        </div>
        {mode === 'discard' && (
          <div className="rr-actions">
            <button type="button" style={BTN} onClick={() => setMode('closed')}>
              Discard changes
            </button>
            <button type="button" style={BTN_PRIMARY} onClick={() => setMode('edit')}>
              Keep editing
            </button>
          </div>
        )}
        {mode === 'edit' && (
          <>
            <div className="rr-body">
              {steps&&<aside className="aa-left"><ReviewSteps {...steps}/><small>Close to finish your answer. Answer and resume saves it for review. Astra continues independently.</small></aside>}
              <div className="aa-outgoing">
              <label>
                Drawing and location
                <input
                  maxLength={300}
                  value={fields.sheet_ref}
                  placeholder="Check the sheet and location"
                  onChange={(e) => change('sheet_ref', e.target.value)}
                />
              </label>
              <label>
                Question for the GC
                <textarea
                  rows={4}
                  maxLength={2000}
                  placeholder="Describe what the plans leave unclear"
                  value={fields.question}
                  onChange={(e) => change('question', e.target.value)}
                />
              </label>
              <label>
                Why it matters
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={fields.robot_impact}
                  onChange={(e) => change('robot_impact', e.target.value)}
                />
              </label>
              <small>Check the wording and remove any internal details. Saving sends nothing.</small>
              {steps && access?.bid.id === bidId && access.user === data.user && (
                <BidRfiQueue bid={access.bid} authUser={{ id: access.user }} inspect={{exclude:row?.id}} />
              )}
              </div>
            </div>
            <div className="rr-actions">
              <button type="button" style={BTN} disabled={busy} onClick={close}>
                Cancel
              </button>
              <button
                type="button"
                style={BTN_PRIMARY}
                disabled={busy || fields.question.trim().length < 3}
                onClick={() => void save()}
              >
                {busy ? 'Saving…' : 'Save draft'}
              </button>
            </div>
          </>
        )}
        {mode === 'review' && row && (
          <div className="rr-body">
            {data.stale ? (
              <p>Check the new plan set before using this RFI.</p>
            ) : (
              <>
                <small>Send the approved request separately. Mark sent only after delivery.</small>
                <BidRfiQueue
                  bid={data.bid}
                  authUser={{ id: data.user }}
                  linked={{ id: row.id, edit, onChange: () => void load() }}
                />
                {reply && (
                  <button
                    type="button"
                    style={BTN_PRIMARY}
                    onClick={() => {
                      onUse(reply)
                      setMode('closed')
                    }}
                  >
                    Use reply for review
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {problem && <div role="alert">{problem}</div>}
      </dialog>
    </div>
  )
}
