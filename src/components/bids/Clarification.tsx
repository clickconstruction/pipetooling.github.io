import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import {
  formatErrorMessage,
  withSupabaseRetry,
} from '../../utils/errorHandling'

const verdicts = {
  explained: 'Astra explains',
  corrected: 'Astra corrected its reading',
  withdrawn: 'Astra withdrew its concern',
  uncertain: 'Astra couldn’t verify this',
  queued: 'Waiting for Astra',
  working: 'Astra is checking the plans…',
  failed: 'Astra couldn’t finish. Try asking again.',
}
type Message = {
  state: keyof typeof verdicts
  sheet: string
  request: string
  prompt: string
  reply: string | null
}
type Thread = { event: string; messages: Message[] }
type Source = { bid: string; question: string; digest: string }
type Ask = { request: string; prompt: string; sheet: string }

async function exchange(
  { bid, question, digest }: Source,
  event?: string,
  ask?: Ask,
) {
  const result = await withSupabaseRetry(
    () =>
      supabase.rpc('astra_bid', {
        p_action: ask ? 'clarify' : 'clarifications',
        p_bid: bid,
        p_event: event,
        p_answer: JSON.stringify({ kind: 'open', question, digest, ...ask }),
      }),
    'Check Astra clarification',
    { maxRetries: 0 },
  )
  if (
    !result ||
    typeof result !== 'object' ||
    !('event' in result) ||
    typeof result.event !== 'string' ||
    !('messages' in result) ||
    !Array.isArray(result.messages)
  )
    throw new Error(
      'Couldn’t confirm this open question. Refresh Robot Review and check access.',
    )
  return result as unknown as Thread
}

export function Clarification({
  bid,
  question,
  digest,
  sheet,
}: Source & { sheet: string }) {
  const [thread, setThread] = useState<Thread>()
  const [draft, edit] = useState('')
  const [sending, start] = useState(false)
  const [error, fail] = useState('')
  const [retry, check] = useState(0)
  const [pending, remember] = useState<Ask>()
  const messages = thread?.messages
  const last = messages?.[messages.length - 1]
  const busy = last?.state === 'working' || last?.state === 'queued'
  const event = thread?.event
  useEffect(() => {
    let gone = false
    let timer: number
    async function read() {
      try {
        const current = await exchange({ bid, question, digest }, event)
        if (gone) return
        setThread(current)
        const confirmed =
          pending && current.messages.some((m) => m.request === pending.request)
        if (!pending || confirmed) fail('')
        if (confirmed) {
          remember(undefined)
          edit('')
        }
        const state = current.messages[current.messages.length - 1]?.state
        if (state === 'queued' || state === 'working')
          timer = window.setTimeout(read, 15000)
      } catch (e) {
        if (!gone) fail(formatErrorMessage(e))
      }
    }
    if (!sending && (!event || busy || pending || retry)) void read()
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
  }, [bid, digest, question, event, retry, sending, pending, busy])

  async function send() {
    if (!event || busy || sending || !draft.trim()) return
    const ask = pending ?? {
      request: crypto.randomUUID(),
      sheet,
      prompt: draft.trim(),
    }
    start(true)
    remember(ask)
    fail('')
    try {
      const saved = await exchange({ bid, question, digest }, event, ask)
      if (!saved.messages.some((m) => m.request === ask.request))
        throw new Error('Couldn’t confirm your question.')
      setThread(saved)
      remember(undefined)
      edit('')
    } catch (e) {
      fail(formatErrorMessage(e))
    } finally {
      start(false)
    }
  }

  return (
    <section className="rq-clarify" aria-label="Clarify with Astra">
      <strong>Ask Astra to double-check</strong>
      <small>
        This separate plan check receives your message. It cannot change the sealed estimate. Keep prices and other bids out of your question.
      </small>
      <div role="status">
        {messages && messages.length > 1 && (
          <details>
            <summary>Previous questions ({messages.length - 1})</summary>
            {messages.slice(0, -1).map((m) => (
              <Exchange key={m.request} message={m} />
            ))}
          </details>
        )}
        {last && <Exchange message={last} />}
        {busy && (
          <small>
            You can close this window. Reopen the question to see the reply.
          </small>
        )}
      </div>
      {error && (
        <div role="alert">
          {error}{' '}
          <button
            className="rq-switch"
            type="button"
            onClick={() => check((n) => n + 1)}
          >
            Check again
          </button>
        </div>
      )}
      {!busy && (
        <>
          <label>
            Clarifying question · {pending?.sheet ?? sheet}
            <textarea
              rows={3}
              maxLength={800}
              placeholder="Which part of the drawing supports that?"
              value={draft}
              disabled={sending}
              onChange={(e) => {
                edit(e.target.value)
                remember(undefined)
              }}
            />
          </label>
          <button
            type="button"
            className="rq-switch"
            disabled={!event || sending || !draft.trim()}
            onClick={() => void send()}
          >
            {sending
              ? 'Sending to Astra…'
              : 'Send back to robot with clarifying question'}
          </button>
        </>
      )}
    </section>
  )
}
function Exchange({ message: m }: { message: Message }) {
  return (
    <div className="rq-reply">
      <small>You · {m.sheet}</small>
      {m.prompt}
      <strong>{verdicts[m.state]}</strong>
      {m.reply && <div>{m.reply}</div>}
    </div>
  )
}
