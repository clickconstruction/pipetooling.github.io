import {QuickRfi} from './QuickRfi'
import {questionBody, questionAdvice} from '../../lib/bids/answerAdvice'
import { PriorityLabel, usePlanPriorities } from './AstraPriorities'
import { useRef, useState, useImperativeHandle, type Ref, type ReactNode } from 'react'
import { ClipboardCopy, FileSearch, Plus, ChevronDown, type LucideIcon, ClipboardList, Files, MessageCircleQuestion, Receipt, FilePenLine, ListChecks } from 'lucide-react'
import { planFindings } from '../../lib/bids/astraBid'
import { feeAsk, noteAsk, quoteLine, roomLabels, type Review, type ReviewNote } from '../../lib/bids/robotReview'
import type { ReviewJournal } from '../../hooks/useReviewJournal'
import { WorksheetChoices, WorksheetLinks, type WorksheetLink } from './ReviewWorksheet'
import { SaveEntry } from './ReviewJournal'
import { Money } from '../Money'
import { AstraNote, AstraSource } from './AstraSource'
import { CitedQuestion } from './CitedQuestion'
import { AstraCountSources } from './AstraCountSources'
import { WorkedOutValue as Value } from '../valuesInPlace/ValuesInPlace'
import './RobotReview.css'

type Audience = 'RFI' | 'Supplier'
const intros = {
  RFI: 'Please confirm the following in writing before we finalize our plumbing scope.',
  Supplier:
    'Please quote the following items. Include manufacturer, model, availability, lead time, freight and quote expiration. Identify substitutions separately.',
}

function SavedField({journal, subject, placeholder, line}: {
  journal: ReviewJournal; subject: string; placeholder: string; line?: boolean
}) {
  const [draft,setDraft] = useState<string>()
  const current = journal.active(subject)
  const value = draft ?? (current?.choice === 'reopen' ? '' : current?.detail ?? '')
  return (
    <>
      <label>
        {line ? 'Correction and source' : subject}
        <textarea rows={2} value={value} maxLength={3000} placeholder={placeholder}
          disabled={!journal.visit || journal.busy} onChange={e=>setDraft(e.target.value)} />
      </label>
      <SaveEntry journal={journal} subject={subject} choice={line ? 'corrected' : 'fee'} detail={value}
        label={line ? 'Save correction' : 'Save fee note'} onSaved={()=>setDraft(undefined)} />
    </>
  )
}

function LineCall({journal,subject}:{journal:ReviewJournal;subject:string}) {
  const [reply,change] = useState<string>()
  const current = journal.active(subject)
  const value = reply ?? (current?.choice === 'call' ? current.detail : '')
  return <>
    <label>Who replied, when and what did you decide?
      <textarea rows={2} value={value} maxLength={3000} onChange={e=>change(e.target.value)} />
    </label>
    <SaveEntry journal={journal} subject={subject} choice="call" detail={value}
      label="Save line response" onSaved={()=>change(undefined)} />
  </>
}

export type ReviewJump = (target: 'conflicts' | 'flags') => void

function Fold({ title, icon: Icon, info, children, panel }: {
  title: string; icon: LucideIcon; info: ReactNode; children: ReactNode; panel?: Ref<HTMLDetailsElement>
}) {
  return (
    <details className="rr-fold" ref={panel}>
      <summary>
        <Icon size={18} aria-hidden /><strong>{title}</strong>
        <small>{info}</small><ChevronDown size={16} aria-hidden />
      </summary>
      {children}
    </details>
  )
}

export function RobotReview({ jump, review, bidId, project, journal, worksheets, activeQuestion }: {
  jump: Ref<ReviewJump>
  activeQuestion?: string
  worksheets?: WorksheetLink
  review: Review; bidId: string; project: string; journal?: ReviewJournal
}) {
  const { lines, notes, sheets, conflicts, fees, utility, digest, flagged } = review
  const { controls, matches, clearPriority } = usePlanPriorities(lines.map(line => line.census))
  const [filter, setFilter] = useState(false)
  const [room, selectRoom] = useState('')
  const rooms = [...new Set(lines.flatMap(l=>roomLabels(l.source)))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))
  const [query, setQuery] = useState('')
  const evidencePanel = useRef<HTMLDetailsElement>(null)
  const conflictPanel = useRef<HTMLDetailsElement>(null)
  const draftPanel = useRef<HTMLDetailsElement>(null)
  useImperativeHandle(jump, () => target => {
    const panel = target === 'flags' ? evidencePanel.current : conflictPanel.current
    if (!panel) return
    if (target === 'flags') {
      setFilter(true)
      selectRoom('')
      setQuery('')
      clearPriority()
    }
    panel.open = true
    panel.querySelector('summary')?.focus({preventScroll:true})
    panel.scrollIntoView({block:'start'})
  })
  const [audience, choose] = useState<Audience>('RFI')
  const [drafts, edit] = useState({ RFI: '', Supplier: '' })
  const [feedback, say] = useState('')
  const brief = useRef<HTMLElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  const [checked, mark] = useState<string[]>([])
  const [calls, setCalls] = useState<ReviewNote[]>([])
  const [superseded, setSuperseded] = useState(new Map<string, string>())
  const [responses, setResponses] = useState(new Map<string, string>())
  const currentCall = (n: ReviewNote) => calls.some(item => item.text === n.text)
  function toggleCall(n: ReviewNote) {
    setCalls(currentCall(n) ? calls.filter(item => item.text !== n.text) : [...calls, n])
  }
  function changeSource(n: ReviewNote, value?: string) {
    const next = new Map(superseded)
    if (value == null) next.delete(n.text)
    else {
      next.set(n.text, value)
      if (currentCall(n)) toggleCall(n)
    }
    setSuperseded(next)
  }
  const text = drafts[audience]
  const draftKey = audience + ' · Saved wording'
  const previousDraft = journal?.active(draftKey)
  const savedText = previousDraft?.choice === 'followup' ? previousDraft.detail : ''
  function add(to: Audience, detail: string) {
    if (draftPanel.current) draftPanel.current.open = true
    const previous = drafts[to]
    choose(to)
    const already = previous.split('\n').includes(detail)
    if (!already)
      edit({ ...drafts, [to]: (previous || project + '\n\n' + intros[to] + '\n') + '\n' + detail })
    say(already ? 'Already in the draft.' : 'Added to ' + to + ' draft.')
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      say('Copied. Nothing sent.')
    } catch {
      editor.current?.select()
      say('Select the draft and copy it with your device.')
    }
  }
  const subject = (n: ReviewNote) => n.label + ' · ' + n.text
  const decision = (n: ReviewNote) => journal?.active(subject(n))
  const resolved = (n: ReviewNote) => decision(n)?.choice === 'answered'
  const marker = journal?.active('Return to this note')
  const pinned = marker?.choice === 'followup' ? marker.detail : undefined
  const pinTarget = useRef<HTMLElement>(null)
  const noteText = (n: ReviewNote) => {
    const prose = (text: string) => <AstraNote text={text} bid={bidId} digest={digest} lines={lines} />
    return n.text === activeQuestion ?
      <CitedQuestion bid={bidId} question={n.text} kind="open" prose={prose} /> : prose(n.text)
  }
  const note = (n: ReviewNote) => (
    <article className="rr-note" key={n.label + n.text} tabIndex={-1}
      ref={pinned === subject(n) ? pinTarget : undefined} style={{ scrollMarginTop: '5rem' }}>
      <div className="rr-row">
        <strong>{n.label}</strong>
        <PriorityLabel priority={n.priority} />
        <label>
          <input
            type="checkbox"
            disabled={journal && (journal.disabled || resolved(n))}
            checked={journal ? decision(n)?.choice === 'checked' || resolved(n) : checked.includes(n.text)}
            onChange={(e) => {
              if (journal) void journal.save(subject(n), e.target.checked ? 'checked' : 'reopen')
              else mark(e.target.checked ? [...checked, n.text] : checked.filter((t) => t !== n.text))
            }}
          />{' '}
          I read this note
        </label>
      </div>
      <p>
        {noteText(n)}
      </p>
      {/\b(?:code|violation|ipc|upc|ordinance)\b/i.test(n.text) && (
        <p><strong>Needs code review</strong> · Verify the sheet, local edition, amendments and section with a qualified reviewer.</p>
      )}
      <div className="rr-note-actions">
        {journal && subject(n).length <= 3000 && (
          <button type="button" disabled={journal.disabled} onClick={()=>void (
            pinned === subject(n) ? journal.save('Return to this note','reopen') :
              journal.save('Return to this note','followup',subject(n))
          )}>{pinned === subject(n) ? 'Remove bookmark' : 'Bookmark this note'}</button>
        )}
        {journal && resolved(n) ? (
          <>
            <p><b>Answered</b> · {decision(n)?.detail}</p>
            <button type="button" disabled={journal.disabled} onClick={() => void journal.save(subject(n),'reopen')}>Reopen question</button>
          </>
        ) : superseded.has(n.text) ? (
          <>
            <label>
              {journal ? 'Superseding source' : 'Superseding source for this view'}
              <textarea rows={2} placeholder="Which addendum or written reply answered this?"
                value={superseded.get(n.text)}
                onChange={e => changeSource(n, e.target.value)} />
            </label>
            <p>Check existing drafts and update any open RFI separately. If Astra is waiting, answer it separately to resume.</p>
            {journal && <SaveEntry journal={journal} subject={subject(n)} choice="answered"
              detail={superseded.get(n.text) ?? ''} label="Save source" onSaved={()=>changeSource(n)} />}
            <button type="button" onClick={() => changeSource(n)}>{journal ? 'Cancel' : 'Reopen question'}</button>
          </>
        ) : (
          <div className="rr-row">
            {n.text!==activeQuestion&&<QuickRfi bidId={bidId} question={questionBody(n.text)} advice={questionAdvice(n.text)} seed={noteAsk(n)}/>}
            <button type="button" onClick={() => add('RFI', noteAsk(n))}>
              <Plus size={15} /> Add to RFI draft
            </button>
            <button type="button" aria-pressed={currentCall(n)} disabled={calls.length >= 3 && !currentCall(n)}
              onClick={() => toggleCall(n)}>{currentCall(n) ? 'Remove from call notes' : 'Add to call notes'}</button>
            <button type="button" onClick={() => changeSource(n, '')}>Already answered</button>
          </div>
        )}
      </div>
    </article>
  )
  const indexed = new Set([...fees, ...conflicts].map((n) => n.text))
  const rest = notes.filter((n) => !indexed.has(n.text))
  const questions = rest.filter((n) => n.label.endsWith('question'))
  const scope = rest.filter((n) => !questions.includes(n))
  const results = lines.filter(
    (l) =>
      matches(l.census) && (!room || roomLabels(l.source).includes(room)) &&
      (!filter || l.flag) && [l.name, l.source, l.census?.source, l.census?.planCheck?.comparison,
        ...planFindings(l.census).map(f => f.title + ' ' + f.text), ...(l.census?.links ?? []).map(link => link.source)].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <div className="rr-grid">
      <div className="rr-list">
        <h3>Plans and scope</h3>
        {worksheets && journal && <WorksheetLinks journal={journal} link={worksheets} lines={lines}/>}
        {pinned && [...questions,...conflicts,...fees,...scope].some(n=>subject(n) === pinned) && (
          <button type="button" onClick={()=>{
            const group = pinTarget.current?.closest('details')
            if (group) group.open = true
            pinTarget.current?.scrollIntoView({block:'start'})
            pinTarget.current?.focus({preventScroll:true})
          }}>Go to my bookmarked note</button>
        )}
        {calls.length > 0 && (
          <button type="button" className="rr-jump" onClick={() => brief.current?.scrollIntoView({ block: 'start' })}>
            {drafts.RFI || drafts.Supplier ? 'Review call and draft ↓' : 'Review call brief ↓'}
          </button>
        )}
        {!calls.length && (drafts.RFI || drafts.Supplier) && (
          <button type="button" className="rr-jump" onClick={() => {
            if (draftPanel.current) draftPanel.current.open = true
            editor.current?.focus()
          }}>
            Review {audience} draft ↓
          </button>
        )}
        {questions.length > 0 && (
          <Fold title="Question notes" icon={MessageCircleQuestion} info={<Value>{questions.length}</Value>}>
            {questions.map(note)}
          </Fold>
        )}
        <Fold title="Plan conflicts" panel={conflictPanel} icon={Files}
          info={conflicts.length ? <>References · <Value>{conflicts.length}</Value></> : 'None flagged in notes'}>
          {conflicts.length ? (
            <>
              <small>Check flagged counts and notes against the latest sheets before deciding.</small>
              {conflicts.map(note)}
            </>
          ) : (
            <p>
              The notes don’t flag a conflict by name. Compare the latest addenda, schedules and plans for
              different sizes and counts.
            </p>
          )}
        </Fold>
        <Fold title="Impact fees" icon={Receipt}
          info={<>{fees.length > 0 && <>References · <Value>{fees.length}</Value> · </>}Check whether fees apply and who pays.</>}>
          {fees.length ? (
            <>
              <small>Fee references in the review. An exclusion alone does not decide who pays.</small>
              {fees.filter((n) => !conflicts.includes(n)).map(note)}
              {fees.some((n) => conflicts.includes(n)) && <p>See the fee reference under Plan conflicts.</p>}
            </>
          ) : (
            <p>
              These notes do not establish whether fees apply. Check new taps, larger meters and added service
              capacity.
            </p>
          )}
          {utility.length > 0 && (
            <details>
              <summary>
                Service items to check · <Value>{utility.length}</Value>
              </summary>
              <small>A service item alone does not establish a fee.</small>
              {utility.map((line, i) => (
                <p key={i}>
                  <b>{line.name}</b> ·{' '}
                  {digest ? (
                    line.census ? <AstraCountSources bid={bidId} digest={digest} line={line.census} />
                      : <AstraSource bid={bidId} digest={digest} line={line} />
                  ) : (
                    <>
                      PDF page {line.page} · {line.source}
                    </>
                  )}
                </p>
              ))}
            </details>
          )}
          <p>
            Compare the civil utility plan and bid instructions. Ask for the utility schedule, credits and
            written scope split.
          </p>
          <button type="button" onClick={() => add('RFI', feeAsk)}>
            <Plus size={15} /> Ask who pays
          </button>
          <details className="rr-fees">
            <summary>Record my fee check</summary>
            {journal ? (
              <>
                <small>Save each decision separately. Your notes stay out of both drafts.</small>
                <SavedField journal={journal} subject="Fee applicability and credits" placeholder="Service size, utility and supporting document" />
                <SavedField journal={journal} subject="Fee amount or allowance" placeholder="Schedule, date and any amount already included" />
                <SavedField journal={journal} subject="Who pays the fee?" placeholder="Owner, GC, our scope or unresolved. Cite the clause." />
              </>
            ) : <>
            <small>Private to this view. These notes clear on refresh and stay out of both drafts.</small>
            <label>
              Does a fee apply?
              <textarea
                rows={2}
                placeholder="Water and sewer separately. Note size, credits and the supporting document."
              />
            </label>
            <label>
              Amount or allowance
              <textarea rows={2} placeholder="Record the schedule, date and any amount already included." />
            </label>
            <label>
              Who pays?
              <textarea
                rows={2}
                placeholder="Owner, GC, our scope or unresolved. Cite the clause or clarification."
              />
            </label>
            </>}
          </details>
        </Fold>
        {scope.length > 0 && (
          <Fold title="Scope notes" icon={ClipboardList}
            info={<>Checked · <Value>{scope.filter(n => journal ? resolved(n) || decision(n)?.choice === 'checked' : checked.includes(n.text)).length}</Value> of <Value>{scope.length}</Value></>}>
            {scope.map(note)}
          </Fold>
        )}
        {sheets.length > 0 && (
          <Fold title="Sheets reviewed" icon={ListChecks} info={<Value>{sheets.length}</Value>}>
            {sheets.map((line) => (
              <p key={line.page}>
                {digest ? (
                  <AstraSource bid={bidId} digest={digest} line={line} />
                ) : (
                  <>
                    PDF page {line.page} · {line.source}
                  </>
                )}
              </p>
            ))}
          </Fold>
        )}
        {lines.length > 0 && (
          <Fold title="Where the counts came from" icon={FileSearch} panel={evidencePanel}
            info={<><Value>{lines.length}</Value> {lines.length === 1 ? 'line' : 'lines'}{flagged > 0 && <> · <Value>{flagged}</Value> flagged</>}</>}>
            <section aria-label="Where the counts came from">
              <div className="rr-row">
                <input
                  type="search"
                  placeholder="Find an item, room or sheet"
                  aria-label="Find evidence"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <label>
                  <input type="checkbox" checked={filter} onChange={(e) => setFilter(e.target.checked)} />{' '}
                  Flagged only (<Value>{flagged}</Value>)
                </label>
              </div>
              {controls}
              {rooms.length > 0 && <label>
                Filter by room cited in the plans
                <select value={room} onChange={e=>selectRoom(e.target.value)}>
                  <option value="">All items</option>
                  {rooms.map(r=><option key={r} value={r}>Room {r}</option>)}
                </select>
                {room && <small>Shows full lines mentioning this room. Quantities may cover other rooms too.</small>}
              </label>}
              {!results.length && <p>Clear the filters to see more items.</p>}
              {results.map((l, i) => (
                <article key={JSON.stringify([l.page,l.name,l.source,l.count,l.unit,i])} className="rr-note">
                  <div className="rr-row">
                    <strong>{l.name}</strong>
                    <Value>
                      {l.count} {l.unit}
                    </Value>
                  </div>
                  {worksheets && journal && <WorksheetChoices journal={journal} link={worksheets} line={l} lines={lines}/>}
                  {l.flag && <strong className="rr-caution">{l.flag}</strong>}
                  <p>{l.source}</p>
                  <details>
                    <summary>Check quantity, price and scope</summary>
                    <p><b>Quantity</b> · {l.quantityBasis ?? 'Check the drawing'}</p>
                    <p><b>Price</b> · {l.priceBasis ?? 'Check the book'}
                      {l.exposure != null && <> · <Money amount={l.exposure} /> on this line</>}
                    </p>
                    {journal && <SavedField journal={journal} line
                      subject={l.name+' · PDF '+l.page+' · '+l.source+' · '+l.count+' '+l.unit}
                      placeholder="Missed work, double count, unit, revision or trade split. Cite the source." />}
                    {journal && <details>
                      <summary>Record a call about this line</summary>
                      <LineCall key={JSON.stringify(l)} journal={journal}
                        subject={'Call · '+l.name+' · PDF '+l.page+' · '+l.source+' · '+l.count+' '+l.unit}/>
                    </details>}
                    <p><b>Responsibility</b> · Verify the trade split against the latest instructions. A count alone cannot settle it.</p>
                  </details>
                  <div className="rr-row">
                    {digest ? l.census ? <AstraCountSources bid={bidId} digest={digest} line={l.census} />
                        : <AstraSource bid={bidId} digest={digest} line={l} /> : <b>PDF page {l.page}</b>}
                    <button type="button" onClick={() => add('Supplier', quoteLine(l))}>
                      <Plus size={15} /> Add to supplier draft
                    </button>
                  </div>
                </article>
              ))}
            </section>
          </Fold>
        )}
      </div>
      <aside style={calls.length ? { position: 'static' } : undefined}>
        <h3>Draft a question</h3>
        {calls.length > 0 && (
          <section aria-label="Call brief" ref={brief} style={{ scrollMarginTop: '4rem' }}>
            <h3>Call brief · {calls.length} of 3</h3>
            <small>{journal ? 'Save replies to your history. The call list clears on exit.' : 'Private to this view.'} Check addenda and record confirmed answers in the RFI.</small>
            {calls.map(n => (
              <article className="rr-note" key={n.text}>
                <small>{n.label}</small>
                <p>{noteText(n)}</p>
                <p><strong>Ask</strong> · {noteAsk(n)}</p>
                <label>
                  Who replied, when and what needs written confirmation?
                  <textarea rows={2} value={responses.get(n.text) ?? journal?.active('Call · '+subject(n))?.detail ?? ''}
                    onChange={e => setResponses(new Map(responses).set(n.text, e.target.value))} />
                </label>
                {journal && <SaveEntry journal={journal} subject={'Call · '+subject(n)} choice="call"
                  detail={responses.get(n.text) ?? journal.active('Call · '+subject(n))?.detail ?? ''} label="Save response" />}
                <button type="button" onClick={() => toggleCall(n)}>Remove point</button>
              </article>
            ))}
          </section>
        )}
        <Fold title="Draft a request" icon={FilePenLine} panel={draftPanel}
          info={drafts.RFI || drafts.Supplier ? 'In progress' : 'RFI or supplier'}>
          <small>Private drafts. Nothing is sent.</small>
          <div className="rr-row">
            {(['RFI', 'Supplier'] as const).map((to) => (
              <button
                type="button"
                key={to}
                aria-pressed={to === audience}
                onClick={() => {
                  choose(to)
                  say('')
                }}
              >
                {to === 'RFI' ? 'Question for the GC (RFI)' : 'Request supplier prices'}
                {drafts[to] && ' •'}
              </button>
            ))}
          </div>
          {savedText && savedText !== text.trim() && (
            <details>
              <summary>Saved {audience} wording</summary>
              <p style={{whiteSpace:'pre-wrap'}}>{savedText}</p>
              <small>Check current decisions, quantities and addenda before reuse.</small>
              {!text.trim() ? <button type="button" onClick={()=>{
                edit({...drafts,[audience]:savedText})
                say('Loaded. Check for any changes before copying.')
              }}>Load saved wording</button> : <p>Clear the editor first to load this copy.</p>}
            </details>
          )}
          <textarea
            aria-label={audience + ' draft'}
            ref={editor}
            rows={11}
            value={text}
            placeholder={
              audience === 'RFI'
                ? 'Add a question or type a clarification here.'
                : 'Choose items under “Where the counts came from” or type a quote request.'
            }
            onChange={(e) => {
              edit({ ...drafts, [audience]: e.target.value })
              say('')
            }}
          />
          {(superseded.size > 0 || notes.some(resolved)) && drafts.RFI && <p>Review any wording you added before marking questions answered.</p>}
          <small>
            Review the wording and replace any brackets. {journal ? 'Save wording to your private history to use it later. Unsaved edits clear on exit.' : 'Checks and drafts clear when you leave or refresh.'}
          </small>
          <div className="rr-row">
            {journal && text.trim() && (
              <SaveEntry journal={journal} subject={draftKey} choice="followup" detail={text}
                label={'Save '+audience+' wording'}/>
            )}
            {text.trim() && !text.includes('[scope item]') && !text.includes('[confirm item]') && (
              <button type="button" className="rr-copy" onClick={copy}>
                <ClipboardCopy size={16} /> Copy draft
              </button>
            )}
            <small role="status">{feedback}</small>
          </div>
        </Fold>
      </aside>
    </div>
  )
}
