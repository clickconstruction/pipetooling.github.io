import { useRef, useState } from 'react'
import { ClipboardCopy, FileSearch, Plus } from 'lucide-react'
import { feeAsk, noteAsk, quoteLine, type Review, type ReviewNote } from '../../lib/bids/robotReview'
import { AstraNote, AstraSource } from './AstraSource'
import { WorkedOutValue as Value } from '../valuesInPlace/ValuesInPlace'
import './RobotReview.css'

type Audience = 'RFI' | 'Supplier'
const intros = {
  RFI: 'Please confirm the following in writing before we finalize our plumbing scope.',
  Supplier:
    'Please quote the following items. Include manufacturer, model, availability, lead time, freight and quote expiration. Identify substitutions separately.',
}

export function RobotReview({ review, bidId, project }: { review: Review; bidId: string; project: string }) {
  const { lines, notes, sheets, conflicts, fees, utility, digest, flagged } = review
  const [filter, setFilter] = useState(false)
  const [query, setQuery] = useState('')
  const [audience, choose] = useState<Audience>('RFI')
  const [drafts, edit] = useState({ RFI: '', Supplier: '' })
  const [feedback, say] = useState('')
  const editor = useRef<HTMLTextAreaElement>(null)
  const [checked, mark] = useState<string[]>([])
  const text = drafts[audience]
  function add(to: Audience, detail: string) {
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
  const note = (n: ReviewNote) => (
    <article className="rr-note" key={n.label + n.text}>
      <div className="rr-row">
        <strong>{n.label}</strong>
        <label>
          <input
            type="checkbox"
            checked={checked.includes(n.text)}
            onChange={(e) =>
              mark(e.target.checked ? [...checked, n.text] : checked.filter((t) => t !== n.text))
            }
          />{' '}
          Checked
        </label>
      </div>
      <p>
        <AstraNote text={n.text} bid={bidId} digest={digest} lines={lines} />
      </p>
      <button type="button" onClick={() => add('RFI', noteAsk(n))}>
        <Plus size={15} /> Add to RFI
      </button>
    </article>
  )
  const indexed = new Set([...fees, ...conflicts].map((n) => n.text))
  const rest = notes.filter((n) => !indexed.has(n.text))
  const questions = rest.filter((n) => n.label.endsWith('question'))
  const scope = rest.filter((n) => !questions.includes(n))
  const results = lines.filter(
    (l) =>
      (!filter || l.flag) && (l.name + ' ' + l.source).toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <div className="rr-grid">
      <div className="rr-list">
        {(drafts.RFI || drafts.Supplier) && (
          <button type="button" className="rr-jump" onClick={() => editor.current?.focus()}>
            Review {audience} draft ↓
          </button>
        )}
        {questions.length > 0 && (
          <section>
            <h3>Open questions</h3>
            {questions.map(note)}
          </section>
        )}
        <section>
          <h3>Plan conflicts</h3>
          {conflicts.length ? (
            <>
              <small>Possible matches in the notes. Compare the cited sheets before deciding.</small>
              {conflicts.map(note)}
            </>
          ) : (
            <p>
              The notes don’t flag a conflict by name. Compare the latest addenda, schedules and plans for
              different sizes and counts.
            </p>
          )}
        </section>
        <section>
          <h3>
            Impact fees <span>Responsibility unconfirmed</span>
          </h3>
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
                    <AstraSource bid={bidId} digest={digest} line={line} />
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
            <small>Private to this view. These notes clear on refresh and stay out of both drafts.</small>
            <label>
              Does a fee apply?
              <textarea
                rows={2}
                placeholder="Water and sewer separately. Note size, credits and the supporting document."
              />
            </label>
            <label>
              Who pays?
              <textarea
                rows={2}
                placeholder="Owner, GC, our scope or unresolved. Cite the clause or clarification."
              />
            </label>
          </details>
        </section>
        {scope.length > 0 && (
          <section>
            <h3>Scope notes</h3>
            {scope.map(note)}
          </section>
        )}
        {sheets.length > 0 && (
          <details>
            <summary>
              Sheets reviewed · <Value>{sheets.length}</Value>
            </summary>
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
          </details>
        )}
        {lines.length > 0 && (
          <section>
            <h3>
              <FileSearch size={18} /> Takeoff evidence <Value>{lines.length}</Value>
            </h3>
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
            {!results.length && <p>Clear the search or turn off Flagged only to see more items.</p>}
            {results.map((l, i) => (
              <article key={l.page + l.name + i} className="rr-note">
                <div className="rr-row">
                  <strong>{l.name}</strong>
                  <Value>
                    {l.count} {l.unit}
                  </Value>
                </div>
                {l.flag && <strong className="rr-caution">{l.flag}</strong>}
                <p>{l.source}</p>
                <div className="rr-row">
                  {digest ? <AstraSource bid={bidId} line={l} digest={digest} /> : <b>PDF page {l.page}</b>}
                  <button type="button" onClick={() => add('Supplier', quoteLine(l))}>
                    <Plus size={15} /> Add to supplier draft
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
      <aside>
        <h3>Draft a request</h3>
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
              {to}
              {drafts[to] && ' •'}
            </button>
          ))}
        </div>
        <textarea
          aria-label={audience + ' draft'}
          ref={editor}
          rows={11}
          value={text}
          placeholder={
            audience === 'RFI'
              ? 'Add a question or type a clarification here.'
              : 'Add items from Takeoff evidence or type a quote request.'
          }
          onChange={(e) => {
            edit({ ...drafts, [audience]: e.target.value })
            say('')
          }}
        />
        <small>
          Review the wording and replace any brackets. Checks and drafts clear when you leave or refresh.
          Nothing is sent.
        </small>
        <div className="rr-row">
          {text.trim() && !text.includes('[scope item]') && (
            <button type="button" className="rr-copy" onClick={copy}>
              <ClipboardCopy size={16} /> Copy draft
            </button>
          )}
          <small role="status">{feedback}</small>
        </div>
      </aside>
    </div>
  )
}
