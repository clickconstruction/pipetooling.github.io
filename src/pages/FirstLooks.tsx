/**
 * First looks, the desk (punch list #319, the spike, v2.6981): where the owner or a developer makes a look's link and
 * sees what came in on it. A look is one ask for photos or a video of a problem; its link opens the customer's page
 * with no sign-in (`ShowUs.tsx`). This page makes the link, hands it over as a link, a QR and the text to send, and
 * draws each look with its photos, its video in a player, and what the spike measures of each upload: its size,
 * whether it went in pieces, how often it picked up after a drop, how long it took and which phone sent it.
 *
 * While this is a spike nothing texts anyone from here: the office copies the ask and sends it from the thread.
 * The `first-look` function is the only thing that reads or writes a look, and it lets in the owner and the
 * developers alone.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { useAuth } from '../hooks/useAuth'
import { pageGate } from '../lib/roleGate'
import { EmptyState } from '../components/EmptyState'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'
import { formatErrorMessage } from '../utils/errorHandling'
import { formatDenverDateTimeShort } from '../utils/dateUtils'
import {
  canOpenFirstLooks,
  firstLookAskLine,
  firstLookDeskName,
  firstLookDeskStanding,
  firstLookFileFacts,
  showUsPath,
  type FirstLookDeskFile,
  type FirstLookDeskRow,
} from '../lib/firstLook/look'
import { firstLookDeskIo, type FirstLookDeskIo } from '../lib/firstLook/deskIo'

const REFRESH_MS = 15_000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const cardStyle: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: 14, marginTop: 12 }
const eyebrow: CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const pressStyle: CSSProperties = { minHeight: 38, padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer' }
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: 13 }

const when = (iso: string | null): string => (iso ? formatDenverDateTimeShort(Date.parse(iso)) : '')

type Fresh = { code: string; lookId: string; label: string }

function FileTile({ file }: { file: FirstLookDeskFile }) {
  const facts = firstLookFileFacts(file)
  return (
    <li style={{ minWidth: 0 }}>
      {!file.finished_at || !file.url ? (
        <div style={{ aspectRatio: '4 / 3', borderRadius: 8, border: '1px dashed var(--border-strong)', display: 'grid', placeItems: 'center', ...muted }}>{file.kind === 'video' ? 'A video' : 'A photo'} started, not in yet</div>
      ) : file.kind === 'video' ? (
        <video controls preload="metadata" playsInline src={file.url} style={{ width: '100%', aspectRatio: '4 / 3', borderRadius: 8, background: 'var(--bg-muted)' }} />
      ) : (
        <a href={file.url} target="_blank" rel="noreferrer" aria-label="Open the photo">
          <img src={file.url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)', display: 'block' }} />
        </a>
      )}
      <div style={{ ...muted, marginTop: 4, overflowWrap: 'anywhere' }}>{facts || (file.kind === 'video' ? 'Video' : 'Photo')}</div>
    </li>
  )
}

type CopyKind = 'link' | 'message'
type CopyResult = { kind: CopyKind; ok: true } | { kind: CopyKind; ok: false; text: string }

/** One page owns both operations. Guard synchronously, before React paints the disabled controls. */
function useLinkAction() {
  const [result, setResult] = useState<CopyResult | null>(null)
  const locked = useRef(false)
  const [pending, setPending] = useState<'copy' | 'mint' | null>(null)

  // A → B → A is a new visit. Ignore the first visit’s replies, but keep the
  // lock until its write finishes because a browser clipboard write cannot be cancelled.
  const visit = useRef(0)
  const resetContact = useCallback(() => {
    visit.current++
    setResult(null)
  }, [])

  async function run(action: 'copy' | 'mint', work: (isCurrent: () => boolean) => Promise<void>) {
    if (locked.current || pending) return
    const started = visit.current
    locked.current = true
    setPending(action)
    try {
      await work(() => visit.current === started)
    } finally {
      locked.current = false
      setPending(null)
    }
  }

  return { pending, run, result, setResult, resetContact }
}

/** Keyed by the new link. A desk refresh must not dismiss text the user is copying by hand. */
function CopyChoices({ url, me, action }: { url: string; me: string; action: ReturnType<typeof useLinkAction> }) {
  const { result, setResult } = action
  const copying = action.pending === 'copy'
  const feedback = useRef<HTMLDivElement>(null)

  const copy = (kind: CopyKind) => action.run('copy', async (isCurrent) => {
    setResult(null)
    const text = kind === 'link' ? url : firstLookAskLine({ customerFirst: null, me, url })
    try {
      await navigator.clipboard.writeText(text)
      if (isCurrent()) setResult({ kind, ok: true })
    } catch {
      if (isCurrent()) setResult({ kind, ok: false, text })
    }
  })

  useEffect(() => {
    feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [copying, result])

  useEffect(() => {
    if (!result?.ok) return
    const timer = window.setTimeout(() => setResult((shown) => shown === result ? null : shown), 2000)
    return () => window.clearTimeout(timer)
  }, [result, setResult])

  // Keep keyboard focus on the pressed button while the browser decides.
  const buttonStyle = action.pending ? { ...pressStyle, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' } : pressStyle
  const shown = action.pending ?? result
  return (
    <>
      <button type="button" style={buttonStyle} aria-disabled={!!action.pending} onClick={() => void copy('link')}>Copy the link</button>
      <button type="button" style={buttonStyle} aria-disabled={!!action.pending} onClick={() => void copy('message')}>Copy message with link</button>
      {shown && shown !== 'mint' && (
        <div ref={feedback} style={{ flexBasis: '100%', minWidth: 0, scrollMarginBlock: 12 }}>
          {shown === 'copy' ? (
            <div role="status">Copying…</div>
          ) : shown.ok ? (
            <div role="status">{shown.kind === 'link' ? 'Copied the link' : 'Copied message with link'}</div>
          ) : (
            <>
              <div role="alert" style={{ color: 'var(--text-red-700)' }}>
                {shown.kind === 'link' ? 'Link not copied.' : 'Message not copied.'} Select the text below and copy it by hand.
              </div>
              <textarea
                readOnly
                aria-label={shown.kind === 'link' ? 'Link to copy manually' : 'Message with link to copy manually'}
                value={shown.text}
                rows={shown.kind === 'link' ? 2 : 7}
                onFocus={({ currentTarget }) => {
                  // WebKit can reset a selection made during the focus event.
                  window.requestAnimationFrame(() => {
                    if (document.activeElement === currentTarget) currentTarget.select()
                  })
                }}
                style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 6, padding: 8, fontFamily: 'inherit', fontSize: 16, color: 'var(--text-strong)', background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 8, resize: 'vertical' }}
              />
            </>
          )}
        </div>
      )}
    </>
  )
}

export default function FirstLooks({ io = firstLookDeskIo }: { io?: FirstLookDeskIo }) {
  const { user, role, profileName, loading: authLoading } = useAuth()
  const [params] = useSearchParams()
  const contactParam = params.get('contact')
  const contactId = contactParam && UUID_RE.test(contactParam) ? contactParam : null

  const [looks, setLooks] = useState<FirstLookDeskRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const linkAction = useLinkAction()
  const [mintError, setMintError] = useState<{ message: string } | null>(null)
  const linkForm = useRef<HTMLDivElement>(null)
  const [fresh, setFresh] = useState<Fresh | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const lookedRef = useRef<Set<string>>(new Set())

  const { resetContact } = linkAction
  useLayoutEffect(() => {
    resetContact()
    setFresh(null)
    setMintError(null)
    setLabel('')
  }, [contactId, resetContact])

  const gate = pageGate({ loading: authLoading, user, role }, (r) => canOpenFirstLooks(r))
  const open = gate === 'open'

  const load = useCallback(async () => {
    const answer = await io.list()
    if (!answer.ok) {
      setError(answer.error.message)
      return
    }
    setError(null)
    setLooks(answer.value)
    // A missing row says nothing about the one-time link. Only a matching terminal state retires it.
    setFresh((current) => {
      const match = current && answer.value.find((look) => look.id === current.lookId)
      return match?.state === 'closed' || match?.state === 'expired' ? null : current
    })
    // The first time this desk draws a look whose files were sent, someone is looking at it.
    if (document.visibilityState === 'visible') {
      for (const l of answer.value) {
        if (l.sentAt && !lookedRef.current.has(l.id)) {
          lookedRef.current.add(l.id)
          void io.looked(l.id)
        }
      }
    }
  }, [io])

  useEffect(() => {
    if (!open) return
    void load()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [open, load])

  useEffect(() => {
    // The empty-list shortcut can start a request from below the current link.
    if (mintError) linkForm.current?.scrollIntoView({ block: 'nearest' })
  }, [mintError])

  if (gate === 'wait') return null
  if (gate === 'away') return <Navigate to="/dashboard" replace />

  const origin = window.location.origin
  const linkOf = (code: string): string => `${origin}${showUsPath(code)}`
  const me = profileName ?? ''

  const mint = () => linkAction.run('mint', async (isCurrent) => {
    setMintError(null)
    // Even an immediate refusal retires the old success. Keep manual text until the link changes.
    linkAction.setResult((previous) => previous?.ok ? null : previous)
    let answer
    try {
      answer = await io.mint({ contactId, label: label.trim() })
    } catch (cause) {
      if (isCurrent()) setMintError({ message: formatErrorMessage(cause) })
      return
    }
    if (!isCurrent()) return
    if (!answer.ok) {
      setMintError({ message: answer.error.message })
      return
    }
    linkAction.setResult(null)
    setFresh({ code: answer.value.code, lookId: answer.value.lookId, label: label.trim() })
    setLabel('')
    void load()
  })

  const retire = async (action: 'close' | 'remove', lookId: string) => {
    const key = `${action}:${lookId}`
    setBusy(key)
    const answer = await io[action](lookId)
    setBusy((current) => current === key ? null : current)
    if (!answer.ok) setError(answer.error.message)
    else {
      setError(null)
      // A replacement may have arrived while this request was in flight.
      setFresh((current) => current?.lookId === lookId ? null : current)
    }
    // A different look may now be waiting for its own removal confirmation.
    setRemoving((current) => current === lookId ? null : current)
    void load()
  }

  const makeDead = linkAction.pending !== null

  return (
    <div style={{ maxWidth: 980, margin: '0 auto', padding: '16px 16px 60px' }}>
      <div style={eyebrow}>Punch list 319 · a spike · the owner and the developers</div>
      <h1 style={{ margin: '4px 0 6px', fontSize: 24 }}>First looks</h1>
      <p style={{ margin: 0, maxWidth: '70ch', color: 'var(--text-700)' }}>
        Make a link to collect photos and a short video. Check each upload here. Choose “Copy message with link” for the full request or “Copy the link” for the URL alone. This page sends nothing.{' '}
        {contactId ? "Paste the result into the person's text thread. Check it before sending." : "This link is for testing. It isn't tied to a person."}
      </p>

      <div ref={linkForm} style={cardStyle}>
        <div style={eyebrow}>{contactId ? 'A link for this person' : 'A link to try'}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8, alignItems: 'center' }}>
          <label htmlFor="first-look-label" style={{ position: 'absolute', left: -9999 }}>
            What to call this look
          </label>
          <input
            id="first-look-label"
            value={label}
            maxLength={120}
            placeholder="What to call it, such as My phone"
            onChange={(e) => setLabel(e.target.value)}
            style={{ flex: '1 1 220px', minWidth: 0, minHeight: 38, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-base)', font: 'inherit' }}
          />
          <button
            type="button"
            disabled={makeDead}
            onClick={() => void mint()}
            style={{ ...pressStyle, border: 'none', background: makeDead ? DEAD_PRESS_FILL : '#2563eb', color: makeDead ? DEAD_PRESS_TEXT : 'white', cursor: makeDead ? 'default' : 'pointer' }}
          >
            {linkAction.pending === 'mint' ? 'Making the link…' : 'Make a link'}
          </button>
        </div>
        {mintError && (
          <div style={{ marginTop: 8, overflowWrap: 'anywhere' }}>
            <div role="alert" style={{ color: 'var(--text-red-700)' }}>
              <strong>{fresh ? 'Couldn’t make a new link. The previous link is still shown.' : 'Couldn’t make a link.'}</strong>
              <div>{mintError.message}</div>
            </div>
            <button type="button" style={{ ...pressStyle, marginTop: 6 }} onClick={() => setMintError(null)}>Dismiss</button>
          </div>
        )}
        {contactId ? <p style={{ ...muted, margin: '8px 0 0' }}>Tied to the person whose thread you came from. When their files are sent, a line lands on that thread.</p> : <p style={{ ...muted, margin: '8px 0 0' }}>Tied to nobody. Good for trying it on your own phone.</p>}
      </div>

      {fresh ? (
        <div style={{ ...cardStyle, borderColor: 'var(--text-link)' }} data-testid="first-look-fresh">
          <div style={eyebrow}>{mintError ? 'Previous link' : 'Current link'}{fresh.label ? ` · ${fresh.label}` : ''}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 8, alignItems: 'flex-start' }}>
            <div data-theme="light" style={{ background: 'var(--surface)', padding: 8, borderRadius: 8, lineHeight: 0 }}>
              <QRCodeSVG value={linkOf(fresh.code)} size={132} />
            </div>
            <div style={{ flex: '1 1 260px', minWidth: 0 }}>
              <div style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 14, overflowWrap: 'anywhere', color: 'var(--text-strong)' }}>{linkOf(fresh.code)}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                <CopyChoices key={fresh.code} url={linkOf(fresh.code)} me={me} action={linkAction} />
                <a href={showUsPath(fresh.code)} target="_blank" rel="noreferrer" style={{ ...pressStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>
                  Open the page ↗
                </a>
              </div>
              <p style={{ ...muted, margin: '10px 0 0' }}>Point a phone's camera at the square to open the link. The link is shown this once. It takes files for 7 days.</p>
            </div>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" style={{ ...cardStyle, borderColor: 'var(--border-red)', color: 'var(--text-red-700)' }}>
          {error}
        </p>
      ) : null}

      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 24, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>What came in</h2>
        <button type="button" style={{ ...pressStyle, minHeight: 32, fontSize: 13 }} onClick={() => void load()}>
          Read again
        </button>
        <span style={muted}>It reads again by itself every 15 seconds.</span>
      </div>

      {looks == null ? (
        error ? null : (
          <p style={muted} role="status">
            Reading…
          </p>
        )
      ) : looks.length === 0 ? (
        <div style={cardStyle}>
          <EmptyState
            main="A look shows here once it has a link."
            next={makeDead ? undefined : { label: 'Make a link', onPress: () => void mint() }}
            tail={makeDead ? undefined : 'makes the first.'}
          />
        </div>
      ) : (
        looks.map((look) => {
          const closing = busy === `close:${look.id}`
          const dropping = busy === `remove:${look.id}`
          return (
            <section key={look.id} style={cardStyle} aria-label={firstLookDeskName(look)}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'baseline' }}>
                <strong style={{ fontSize: 16, color: 'var(--text-strong)' }}>{firstLookDeskName(look)}</strong>
                <span style={{ fontSize: 13, fontWeight: 700, color: look.sentAt ? 'var(--text-green-700)' : 'var(--text-700)' }}>{firstLookDeskStanding(look)}</span>
              </div>
              <div style={{ ...muted, marginTop: 2 }}>
                {[
                  `Asked ${when(look.madeAt)}${look.askedBy ? ` by ${look.askedBy}` : ''}`,
                  look.openedAt ? `opened ${when(look.openedAt)}` : '',
                  look.sentAt ? `sent ${when(look.sentAt)}` : '',
                  look.state === 'open' ? `takes files until ${when(look.expiresAt)}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              {look.place || look.words ? (
                <p style={{ margin: '8px 0 0', padding: '6px 10px', borderLeft: '3px solid var(--border-strong)', background: 'var(--bg-subtle)', borderRadius: '0 6px 6px 0', fontSize: 14 }}>
                  {look.place ? <strong>{look.place}. </strong> : null}
                  {look.words}
                </p>
              ) : null}
              {look.files.length > 0 ? (
                <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12 }}>
                  {look.files.map((f) => (
                    <FileTile key={f.id} file={f} />
                  ))}
                </ul>
              ) : null}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                {look.state === 'open' ? (
                  <button type="button" disabled={closing} style={pressStyle} onClick={() => void retire('close', look.id)}>
                    {closing ? 'Closing…' : 'Close the link'}
                  </button>
                ) : null}
                {removing === look.id ? (
                  <>
                    <button type="button" disabled={dropping} style={{ ...pressStyle, borderColor: 'var(--border-red)', color: 'var(--text-red-700)' }} onClick={() => void retire('remove', look.id)}>
                      {dropping ? 'Removing…' : look.files.length === 0 ? 'Remove it' : `Remove it and its ${look.files.length} ${look.files.length === 1 ? 'file' : 'files'}`}
                    </button>
                    <button type="button" style={pressStyle} onClick={() => setRemoving(null)}>
                      Keep it
                    </button>
                  </>
                ) : (
                  <button type="button" style={pressStyle} onClick={() => setRemoving(look.id)}>
                    Remove this look…
                  </button>
                )}
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}
