import { recapOf } from '../../lib/bids/reviewRecap'
import { QuestionPlan } from './QuestionPlan'
import { EmptyState } from '../EmptyState'
import { useRef, useState } from 'react'
import type { ReviewJournal } from '../../hooks/useReviewJournal'
import {
  changesSince,
  countDecision,
  decisionNames,
  type Choice,
  type Decision,
  type Visit,
} from '../../lib/bids/reviewJournal'
import { formatCompactNoteDateTime as when } from '../../utils/dateUtils'
import { MoneyText } from '../Money'
import './ReviewJournal.css'

function Comparison({ visit }: { visit: Visit }) {
  const previous = visit.previous
  if (!previous || !visit.previousAt) return null
  const changes = changesSince(previous, visit.current)
  if (!changes.length)
    return (
      <p>The worker updated this run. No comparable line changes were found.</p>
    )
  return (
    <details open={visit.changed}>
      <summary>
        {visit.changed ? 'What changed' : 'Last comparison'} · {changes.length}{' '}
        {changes.length === 1 ? 'change' : 'changes'}
      </summary>
      <small>
        Compared with {when(visit.previousAt)}. Check the current sheets before
        using earlier work.
      </small>
      <div className="rr-changes">
        {changes.map((row, i) => (
          <article key={row.label + i}>
            <b>{row.label}</b>
            <div>
              <span>
                <small>Before</small>
                <MoneyText text={row.before} />
              </span>
              <span>
                <small>Now</small>
                <MoneyText text={row.after} />
              </span>
            </div>
          </article>
        ))}
      </div>
    </details>
  )
}

function topic(d: Decision) {
  return d.subject.startsWith('Bid note · ') ? 'Bid note' : d.subject
}

function RecordCard({
  decision,
  journal,
}: {
  decision: Decision
  journal: ReviewJournal
}) {
  const last = journal.latest.get(decision.subject)?.id === decision.id
  const current = journal.active(decision.subject)
  return (
    <article className="rr-note">
      <small>
        {when(decision.at)} · {decisionNames[decision.choice]}
        {!last ? ' · Superseded' : !current ? ' · Earlier revision' : ''}
      </small>
      <p>
        <strong>{topic(decision)}</strong>
      </p>
      {decision.detail && <p>{decision.detail}</p>}
      {last && !current && decision.choice !== 'reopen' && (
        <p>Check this against the new source before using it again.</p>
      )}
      {last && current && decision.choice !== 'reopen' && (
        <button
          type="button"
          disabled={journal.disabled}
          onClick={() => void journal.save(decision.subject, 'reopen')}
        >
          Reopen for review
        </button>
      )}
    </article>
  )
}

export function ReviewHistory({ journal, bid }: { journal: ReviewJournal; bid: string }) {
  const { visit, error, notice } = journal
  const editor = useRef<HTMLDetailsElement>(null)
  const [search, setSearch] = useState('')
  const [reason, setReason] = useState('')
  const [kind, setKind] = useState<Choice>('basis')
  if (!visit)
    return (
      <p role={error ? 'alert' : 'status'}>
        {error
          ? error + ' Check for updates to try again.'
          : 'Checking your last visit…'}
      </p>
    )
  const q = search.trim().toLowerCase()
  const history = visit.history.filter((d) =>
    [d.subject, d.detail, decisionNames[d.choice]]
      .join(' ')
      .toLowerCase()
      .includes(q),
  )
  const answers = [...visit.current.decisions, ...visit.oldAnswers].filter(
    (d) => (d.question.question + ' ' + d.answer).toLowerCase().includes(q),
  )
  const choices = (visit.current.counts ?? []).filter((d) =>
    ((d.item ?? '') + ' ' + countDecision(d)).toLowerCase().includes(q),
  )
  const count =
    (visit.current.counts?.length ?? 0) +
    visit.history.length +
    visit.oldAnswers.length +
    visit.current.decisions.length
  const latest = recapOf({
    id: bid, seen: visit.seen, revision: visit.current.revision,
    notes: visit.history, counts: visit.current.counts,
    answers: [...visit.current.decisions, ...visit.oldAnswers].map(d => ({
      question: d.question.question, answer: d.answer, at: d.at, earlier: visit.oldAnswers.includes(d),
    })),
  }).decisions[0]
  const additions = visit.seen
    ? visit.history.filter((d) => Date.parse(d.at) > Date.parse(visit.seen!))
    : []
  const reviewAgain = [...journal.latest.values()].filter(
    (d) => d.choice !== 'reopen' && d.revision !== visit.current.revision,
  )
  return (
    <section className="rr-head rr-history" aria-label="Your review history">
      <div className="rr-row">
        <h3>
          {visit.seen ? 'Since your last visit' : 'Your first saved review'}
        </h3>
        {visit.seen && <small>{when(visit.seen)}</small>}
      </div>
      {!visit.seen && (
        <p>
          Next time you open this bid, you’ll see what changed in Astra’s work.
        </p>
      )}
      {visit.seen && !visit.changed && (
        <p>
          Astra’s work, dates and mileage are unchanged.
        </p>
      )}
      {additions.length > 0 && (
        <p>Decisions recorded since then · {additions.length}</p>
      )}
      <Comparison visit={visit} />
      {reviewAgain.length > 0 && (
        <p className="rr-caution">
          Check earlier decisions against this revision · {reviewAgain.length}
        </p>
      )}
      {latest && (
        <p>
          <b>{latest.label === 'Your answer' ? 'You decided' : 'Last entry · ' + latest.label}</b>
          {latest.earlier && <strong> · Earlier revision</strong>}
          <span className="rr-excerpt">{latest.subject}</span>
          {latest.detail && <span className="rr-excerpt">{latest.detail}</span>}
        </p>
      )}
      <details>
        <summary>Your decisions and answers · {count}</summary>
        <p>
          Saved for you on this bid. Nothing here changes your worksheet or
          sends a message.
        </p>
        {count > 0 && (
          <input
            type="search"
            aria-label="Find a decision"
            placeholder="Find a sheet, room or answer"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        )}
        {!history.length && !answers.length && !choices.length && (
          <EmptyState compact main={q ? 'No matches.' : 'No decisions recorded yet.'}
            next={q ? {label:'Clear search',onPress:()=>setSearch('')} : {
              label:'Record a bid decision',onPress:()=>{
                if (!editor.current) return
                editor.current.open = true
                editor.current.querySelector('textarea')?.focus()
              },
            }} />
        )}
        <div className="rr-changes">
          {history.map((d) => (
            <RecordCard key={d.id} decision={d} journal={journal} />
          ))}
          {choices.map((d) => (
            <article key={d.id} className="rr-note">
              <small>{when(d.at)} · Counts</small>
              <p>
                <strong>{d.item ?? 'Fixture'}</strong>
              </p>
              <p>
                {countDecision(d)} · Before {d.before ?? 'No row'}
              </p>
            </article>
          ))}
          {answers.map((d) => (
            <article key={d.event} className="rr-note">
              <small>
                {when(d.at)} · Answer to Astra
                {visit.oldAnswers.includes(d) && ' · Earlier run'}
              </small>
              {visit.oldAnswers.includes(d) ? <><p><strong>{d.question.question}</strong></p><p>{d.answer}</p></> :
                <QuestionPlan bid={bid} question={d.question.question} kind="answer"
                  lead={text => <><p><strong>{text}</strong></p><p>{d.answer}</p></>} />}
            </article>
          ))}
        </div>
      </details>
      <details ref={editor}>
        <summary>Record a bid decision</summary>
        <label>
          Type
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as Choice)}
          >
            <option value="basis">Basis for the bid</option>
            <option value="corrected">Correction</option>
            <option value="followup">Follow up</option>
          </select>
        </label>
        <label>
          Decision and source
          <textarea
            rows={3}
            value={reason}
            maxLength={3000}
            onChange={(e) => setReason(e.target.value)}
            placeholder="What did you decide? Include the sheet, revision or reply."
          />
        </label>
        <button
          type="button"
          disabled={journal.disabled || !reason.trim()}
          onClick={async () => {
            if (
              await journal.save(
                'Bid note · ' + crypto.randomUUID(),
                kind,
                reason,
              )
            )
              setReason('')
          }}
        >
          Save decision
        </button>
      </details>
      {notice && <small role="status">{notice}</small>}
      {error && (
        <p role="alert">
          {error} Keep a copy of your entry, then refresh review.
        </p>
      )}
    </section>
  )
}

export function SaveEntry({
  journal,
  subject,
  choice,
  detail,
  label,
  onSaved,
}: {
  journal: ReviewJournal
  subject: string
  choice: Choice
  detail: string
  label: string
  onSaved?: () => void
}) {
  const current = journal.active(subject)
  const same = current?.choice === choice && current.detail === detail.trim()
  return (
    <div className="rr-entry">
      <button
        type="button"
        disabled={
          journal.disabled || same || !detail.trim() || detail.length > 3000
        }
        onClick={async () => {
          if (await journal.save(subject, choice, detail)) onSaved?.()
        }}
      >
        {same ? 'Saved' : label}
      </button>
      {current && (
        <small>
          {decisionNames[current.choice]} · {when(current.at)}
        </small>
      )}
      {detail.length > 3000 && (
        <small>Shorten the note to 3,000 characters.</small>
      )}
    </div>
  )
}
