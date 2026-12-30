import { useCallback, useEffect, useState } from 'react'
import { EmptyState } from '../../EmptyState'
import type { ActionOwner } from '../../../lib/legal/legalActions'
import { legalRpc, legalRpcData } from '../../../lib/legal/legalRpc'
import { calendarYmdInAppTzFromIso } from '../../../utils/dateUtils'
import { btn, btnPrimary, sheetInput } from './legalDeskShared'
import { QuestionCitations, SourcePicker } from './DiscoverySources'
import { sourceRef, type QuestionSource, type SavedSource } from '../../../lib/legal/discoverySources'
import './DiscoveryQuestions.css'

export type DiscoveryQuestion = {
  id: string; matter_id: string; payer_name: string; active: boolean; revision: number
  body: string; notes: string; origin: 'ai' | 'office'; author_name: string | null; created_at: string
  sources?: SavedSource[]
  answer_sources?: SavedSource[]
  owner_id: string | null; owner_name: string | null
  responded_at: string | null; responder_name: string | null; response: string | null
}

type Props = { matterId?: string; owners: readonly ActionOwner[]; canAsk?: boolean }
type View = 'open' | 'ai' | 'office' | 'unassigned' | 'answered'
const label = { open: 'Open', ai: 'AI', office: 'Office', unassigned: 'Unassigned', answered: 'Answered' }
const views: View[] = ['open', 'ai', 'office', 'unassigned', 'answered']
const input = { ...sheetInput, minWidth: 0, maxWidth: '100%', boxSizing: 'border-box' as const }
const hasOwner = (q: DiscoveryQuestion) => Boolean(q.owner_id && q.owner_name)

function sourceCount(sources: SavedSource[] | undefined, role: 'question' | 'answer') {
  if (!sources?.length) return ''
  return ' · ' + sources.length + ' ' + role + (sources.length === 1 ? ' source' : ' sources')
}

// This list has no date or portal semantics. Never turn an AI question into a firm request.
export function DiscoveryQuestions({ matterId, owners, canAsk }: Props) {
  const [view, setView] = useState<View>('open')
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<DiscoveryQuestion[] | null>(null)
  const [problem, setProblem] = useState('')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [question, setQuestion] = useState('')
  const [answers, setAnswers] = useState<Record<string,string>>({})
  const [pending, setPending] = useState<Record<string,QuestionSource[]>>({})
  const [answerRefs, setAnswerRefs] = useState<Record<string,QuestionSource[]>>({})
  const [notice, setNotice] = useState('')
  const answered = view === 'answered'
  const reload = useCallback(() => setRevision(n => n + 1), [])
  useEffect(() => {
    let current = true
    setItems(null)
    setProblem('')
    void legalRpcData('legal_discovery_questions', { p_matter_id: matterId ?? null, p_answered: answered })
      .then(({ data, error }) => {
        if (!current) return
        if (error || !Array.isArray(data?.items)) setProblem(error || 'Unable to load questions. Try refreshing.')
        else setItems(data.items as DiscoveryQuestion[])
      }).catch(() => { if (current) setProblem('Could not load questions. Try refreshing.') })
    return () => { current = false }
  }, [matterId, answered, revision])

  async function change(action: 'ask' | 'answer' | 'assign' | 'cite', item?: DiscoveryQuestion, owner?: string) {
    if (busy || (action === 'answer' && item && pending[item.id]?.length)) return
    setBusy(true)
    setNotice('')
    setProblem('')
    try {
      const key = item?.id ?? 'new'
      const target = { p_matter_id: item?.matter_id ?? matterId, p_revision: item?.revision ?? null, p_id: item?.id ?? null }
      const refs = (action === 'answer' ? answerRefs[key] : pending[key]) ?? []
      let error: string | null
      if (action === 'answer' && refs.length) {
        error = await legalRpc('legal_discovery_answer', {
          ...target, p_text: answers[key]?.trim(), p_sources: refs.map(sourceRef),
        })
      } else if (action === 'cite' || (action === 'ask' && refs.length)) {
        error = await legalRpc('legal_discovery_cite', {
          ...target, p_text: item ? null : question.trim(), p_sources: refs.map(sourceRef),
        })
      } else {
        error = await legalRpc('legal_discovery_update', {
          ...target, p_action: action, p_owner: owner || null,
          p_text: action === 'assign' ? null : item ? answers[key]?.trim() : question.trim(),
        })
      }
      if (error) { setProblem(error); return }
      if (action === 'ask') {
        setAsking(false)
        setQuestion('')
        setView('open')
        setQuery('')
      }
      if (action === 'answer') {
        setAnswers(prev => ({ ...prev, [key]: '' }))
        setAnswerRefs(prev => ({ ...prev, [key]: [] }))
      }
      if (action === 'ask' || action === 'cite') setPending(prev => ({ ...prev, [key]: [] }))
      setNotice(action === 'cite' ? 'Sources added.' : action === 'answer' ? 'Answer saved. Find it in Answered.' : action === 'assign' ? 'Owner updated.' : 'Question added.')
      reload()
    } catch {
      setProblem('Could not confirm the change. Refresh before retrying.')
    } finally { setBusy(false) }
  }
  const words = query.trim().toLowerCase()
  const visible = (items ?? []).filter(q => Boolean(q.responded_at) === answered &&
    (view === 'open' || answered || (view === 'unassigned' ? !hasOwner(q) : q.origin === view)) &&
    [q.payer_name,q.body,q.notes,q.owner_name,q.response].join(' ').toLowerCase().includes(words))
  return <section className="ld-questions" aria-label="Discovery questions">
    <header><h4>Discovery questions</h4>
      {matterId && canAsk && <button type="button" style={btn} disabled={busy} aria-expanded={asking}
        onClick={() => setAsking(!asking)}>{asking ? 'Close form' : '+ Ask a question'}</button>}
      <button type="button" style={btn} disabled={busy} onClick={reload}>Refresh questions</button>
    </header>
    <p>Office only · No deadlines or reminders. AI marks questions an agent added.</p>
    {asking && <form onSubmit={event => { event.preventDefault(); void change('ask') }}>
      <label>Question<textarea required maxLength={500} style={input} value={question} onChange={e => setQuestion(e.target.value)} /></label>
      {matterId && <SourcePicker matter={matterId} disabled={busy} selected={pending.new ?? []}
        onSelect={items => setPending(prev => ({ ...prev, new:items }))} />}
      <button style={btnPrimary} disabled={busy || !question.trim()}>Add question</button>
    </form>}
    <div className="ld-question-filters" role="group" aria-label="Show questions">
      {views.map(v => <button type="button" key={v} disabled={busy} aria-pressed={view === v}
        onClick={() => { setView(v); setNotice('') }}>{label[v]}</button>)}
      {(!matterId || (items?.length ?? 0) > 5 || query) && <input style={input} type="search" aria-label="Search questions"
        value={query} placeholder="Search questions" onChange={e => setQuery(e.target.value)} />}
    </div>
    {problem && <p role="alert">{problem}</p>}
    {notice && <p role="status">{notice}</p>}
    {!items && !problem && <p>Checking questions…</p>}
    {items && !visible.length && !problem && (view === 'open' && !query
      ? <EmptyState compact main="No open questions." next={matterId && canAsk && !asking
          ? { label: 'Ask the first question', onPress: () => setAsking(true) }
          : !matterId ? { label: 'View answered questions', onPress: () => setView('answered') } : undefined} />
      : <EmptyState compact main="No questions match this view." next={{ label: 'Show all open questions',
          onPress: () => { setQuery(''); setView('open') } }} />)}
    {visible.map(q => <details key={q.id}>
      <summary>
        <span className="ld-question-title">{q.origin === 'ai'
          ? <strong className="ld-ai" aria-label="AI-generated question">AI</strong>
          : <small>Office</small>}{q.body}</span>
        <small>{!matterId && q.payer_name + ' · '}{q.responded_at ? 'Answered' : hasOwner(q) ? q.owner_name : 'Unassigned'}
          {sourceCount(q.sources, 'question')}{sourceCount(q.answer_sources, 'answer')}</small>
      </summary>
      <p>{q.origin === 'ai' ? 'Added by AI' : 'Asked by ' + (q.author_name || 'office staff')} · {calendarYmdInAppTzFromIso(q.created_at)}</p>
      {q.notes && <div className="ld-question-note">{q.notes}</div>}
      <QuestionCitations role="question" matter={q.matter_id} sources={q.sources ?? []} />
      {!q.responded_at && q.active && <SourcePicker matter={q.matter_id} disabled={busy} existing={q.sources}
        selected={pending[q.id] ?? []} onSelect={items => setPending(prev => ({ ...prev, [q.id]:items }))}
        save={() => void change('cite',q)} />}
      {q.responded_at ? <section className="ld-answer" aria-label="Saved answer">
        <strong>Answer</strong><small> · {q.responder_name || 'Office'} · {calendarYmdInAppTzFromIso(q.responded_at)}</small>
        <div className="ld-question-note">{q.response}</div>
        <QuestionCitations role="answer" matter={q.matter_id} sources={q.answer_sources ?? []} />
        {!q.answer_sources?.length && <EmptyState compact main="No sources linked to this answer." />}
      </section> : q.active && <form onSubmit={e => { e.preventDefault(); void change('answer', q) }}>
        <label>Owner <select style={input} disabled={busy} value={hasOwner(q) ? q.owner_id ?? '' : ''} onChange={e => void change('assign',q,e.target.value)}>
          <option value="">Unassigned</option>
          {owners.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select></label>
        <label>Your answer<textarea disabled={busy} required style={input} maxLength={4000} value={answers[q.id] ?? ''}
          onChange={e => setAnswers({ ...answers, [q.id]: e.target.value })} /></label>
        <SourcePicker matter={q.matter_id} disabled={busy} forAnswer={q.sources ?? []}
          selected={answerRefs[q.id] ?? []} onSelect={items => setAnswerRefs(prev => ({ ...prev, [q.id]:items }))} />
        {!!pending[q.id]?.length && <small>Save or remove the pending question sources above before closing.</small>}
        <small>Once saved, the answer and its sources are final.</small>
        <button style={btnPrimary} disabled={busy || !!pending[q.id]?.length || !answers[q.id]?.trim()}>Save answer and close</button>
      </form>}
    </details>)}
  </section>
}
