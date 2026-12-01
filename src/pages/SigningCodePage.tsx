import { useEffect, useId, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import AuthPublicLandingLayout from '../components/AuthPublicLandingLayout'
import { PortalFailureNote } from '../components/portal/PortalFailureNote'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'
import { portalFailure, portalFailureCause, portalFailureKind, type PortalFailureCause } from '../lib/portal/portalFailure'
import {
  CODE_PAGE_WORDS,
  codeAnswer,
  codeAskLine,
  codeBoxIsMarked,
  codeInPersonFromSearch,
  codeInPersonLine,
  codeLoad,
  codeMarkAfterTyping,
  codePaperName,
  codeTokenFromSearch,
  walkUpEntry,
  type CodeLang,
  type CodeLoad,
  type WalkUpBox,
} from '../lib/contracts/signingCodePage'
import { keepNextPerson } from '../lib/contracts/codeNextPerson'
import { openSigningCode, readSigningCode } from '../lib/contracts/signingCodePageIo'

/**
 * The page a signing code opens (punch list #458, step 5). A Leader shows one code, and whoever scans it lands here
 * with no login. The page says who is showing the code and what they ask, takes a full name, a company that may stay
 * empty and an email or a mobile number, and hands on to `/contract/accept`, the signing page every paper uses.
 *
 * It names no site, no job and no customer: the function tells it only our company, who shows the code and the paper's
 * name. A code that does not work says *This code has ended* and nothing else. Opened on our own phone to hand over
 * (`&inperson=1`), it says whose device it is, carries the mark on to the signing page, and keeps where it came from so
 * the thank-you there can offer the next person this page again (finding 726).
 *
 * Each box has a label of its own, tied to it by id, so a screen reader says *Your full name* and not the hint and
 * the refusal with it (finding 721). The hint and a refusal are what the box is described by.
 *
 * The words and the handling of each answer are `lib/contracts/signingCodePage.ts`.
 */

const TITLE = 'Click Plumbing and Electrical'
const TITLE_ARIA = 'Visit Click Plumbing and Electrical (opens in new tab)'

const label: CSSProperties = { display: 'grid', gap: '0.25rem', fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-strong)' }
const box: CSSProperties = { width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '0.5rem 0.65rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-base)', fontFamily: 'inherit', fontSize: '1rem', fontWeight: 400 }
const boxWrong: CSSProperties = { ...box, border: '2px solid var(--text-red-700)' }
const hint: CSSProperties = { margin: 0, fontSize: '0.8125rem', fontWeight: 400, color: 'var(--text-muted)' }
const wrong: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-red-700)' }
const go: CSSProperties = { minHeight: 48, padding: '0.6rem 1rem', border: '1px solid #2563eb', borderRadius: 8, background: '#2563eb', color: 'white', fontFamily: 'inherit', fontSize: '1rem', fontWeight: 700, cursor: 'pointer' }
const goDead: CSSProperties = { ...go, border: '1px solid var(--border)', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }
const langPress: CSSProperties = { minHeight: 44, minWidth: 44, padding: '0 0.75rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-link)', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer' }

/** The ids of what says more about a box, for `aria-describedby`: the ones that are drawn, in reading order. */
const described = (...ids: Array<string | null>): string | undefined => ids.filter(Boolean).join(' ') || undefined

/** A refusal the page words itself, in the page's language. */
type Said = 'signed' | 'full' | 'notReady' | 'slow'

export default function SigningCodePage() {
  const { search } = useLocation()
  const navigate = useNavigate()
  const token = codeTokenFromSearch(search)
  const inPerson = codeInPersonFromSearch(search)
  const [lang, setLang] = useState<CodeLang>('en')
  const words = CODE_PAGE_WORDS[lang]
  /** Each box is named by a label of its own, so a screen reader says the box's name and nothing else (finding 721). */
  const ids = useId()

  /** Where the first read landed. Null while it is under way. */
  const [load, setLoad] = useState<CodeLoad | null>(null)
  const [loadFailure, setLoadFailure] = useState<PortalFailureCause | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [title, setTitle] = useState('')
  const [email, setEmail] = useState('')
  const [mobile, setMobile] = useState('')
  const [marked, setMarked] = useState<WalkUpBox | null>(null)
  const [said, setSaid] = useState<Said | null>(null)
  const [sendFailure, setSendFailure] = useState<PortalFailureCause | null>(null)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!token) {
      setLoad({ kind: 'ended' })
      return
    }
    const ac = new AbortController()
    setLoad(null)
    setLoadFailure(null)
    void (async () => {
      try {
        const answer = await readSigningCode(token, ac.signal)
        if (ac.signal.aborted) return
        const next = codeLoad(answer.status, answer.json)
        if (next.kind === 'failed') setLoadFailure(portalFailureCause(answer.status, answer.json, 'open'))
        setLoad(next)
      } catch (e) {
        if (ac.signal.aborted) return
        setLoadFailure(portalFailureKind(e))
        setLoad({ kind: 'failed', status: 0 })
      }
    })()
    return () => ac.abort()
  }, [token, reloadKey])

  async function send(e: FormEvent) {
    e.preventDefault()
    if (sending) return
    setSaid(null)
    setSendFailure(null)
    const asksTitle = load?.kind === 'facts' && load.facts.asksTitle
    const entry = { name, company, email, mobile, ...(title.trim() ? { title } : {}) }
    // The function's own rule, asked here first: a box that reads wrong is marked with no call made.
    const read = walkUpEntry(entry)
    if (!read.ok) {
      setMarked(read.box)
      return
    }
    // A paper that prints the signer's title needs one: the function would ask for it too.
    if (asksTitle && !read.entry.title) {
      setMarked('title')
      return
    }
    setMarked(null)
    setSending(true)
    try {
      const res = await openSigningCode(token, entry)
      const answer = codeAnswer(res.status, res.json, inPerson)
      if (answer.kind === 'go') {
        // On our own device the thank-you offers the next person this page again (finding 726).
        if (inPerson) keepNextPerson(answer.path, token)
        navigate(answer.path)
        return
      }
      if (answer.kind === 'ended') setLoad({ kind: 'ended' })
      else if (answer.kind === 'box') setMarked(answer.box)
      else if (answer.kind === 'failed') setSendFailure(portalFailureCause(res.status, res.json, 'send'))
      else setSaid(answer.kind)
    } catch (err) {
      setSendFailure(portalFailureKind(err))
    } finally {
      setSending(false)
    }
  }

  /** A box takes what was typed, and a mark on that box goes: it is mended, or at least being mended (finding 737). */
  const typed = (box: 'name' | 'title' | 'email' | 'mobile', set: (value: string) => void, value: string) => {
    set(value)
    setMarked((was) => codeMarkAfterTyping(was, box))
  }

  const frame = (children: ReactNode) => (
    <AuthPublicLandingLayout titleLinkText={TITLE} titleLinkAriaLabel={TITLE_ARIA} compact>
      <div className="auth-public-landing__signin-stack auth-public-landing__signin-stack--wide">
        <div className="auth-public-landing__signin-box" data-testid="signing-code-page" lang={lang}>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" style={langPress} lang={lang === 'en' ? 'es' : 'en'} onClick={() => setLang(lang === 'en' ? 'es' : 'en')} data-testid="signing-code-lang">
              {words.other}
            </button>
          </div>
          {children}
        </div>
      </div>
    </AuthPublicLandingLayout>
  )

  if (!load) return frame(<p role="status">{words.loading}</p>)

  if (load.kind === 'ended') {
    return frame(
      <div role="alert" data-testid="signing-code-ended" style={{ display: 'grid', gap: '0.35rem' }}>
        <h1 style={{ margin: 0, fontSize: '1.25rem' }}>{words.ended}</h1>
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>{words.endedHint}</p>
      </div>,
    )
  }

  if (load.kind === 'notReady' || load.kind === 'slow') {
    return frame(
      <p role="alert" data-testid="signing-code-note" style={{ margin: 0, color: 'var(--text-red-700)' }}>
        {load.kind === 'notReady' ? words.notReady : words.slow}
      </p>,
    )
  }

  if (load.kind === 'failed') {
    const failed = portalFailure(loadFailure ?? 'refused', 'open', lang)
    return frame(
      <div data-testid="signing-code-failed" style={{ display: 'grid', gap: '0.5rem' }}>
        <p style={{ margin: 0, color: 'var(--text-red-700)' }}>{failed.message}</p>
        <PortalFailureNote failure={failed} lang={lang} doorsOnly onTryAgain={() => setReloadKey((n) => n + 1)} />
      </div>,
    )
  }

  const facts = load.facts
  // On our own phone, handed from one person to the next, the boxes take nothing the browser remembers: the next
  // person starts clean and is never offered the name before theirs (the owner's answer to call 12).
  const fill = (kind: string): string => (inPerson ? 'off' : kind)
  const sendFailed = sendFailure ? portalFailure(sendFailure, 'send', lang) : null
  const saidWords = said === 'signed' ? words.alreadySigned : said === 'full' ? words.full : said === 'notReady' ? words.notReady : said === 'slow' ? words.slow : null
  return frame(
    <form onSubmit={(e) => void send(e)} noValidate data-testid="signing-code-form" style={{ display: 'grid', gap: '0.85rem' }}>
      {inPerson ? (
        <p data-testid="signing-code-in-person" style={{ margin: 0, padding: '0.55rem 0.7rem', borderRadius: 8, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', border: '1px solid var(--border-amber)', fontSize: '0.9rem', fontWeight: 600 }}>
          {codeInPersonLine(facts, lang)}
        </p>
      ) : null}
      <div style={{ display: 'grid', gap: '0.2rem' }}>
        <p style={{ margin: 0, color: 'var(--text-700)' }}>{codeAskLine(facts, lang)}</p>
        <h1 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-strong)' }}>{codePaperName(facts, lang)}</h1>
      </div>
      <p style={{ margin: 0, color: 'var(--text-700)' }}>{words.first}</p>

      <div style={label}>
        <label htmlFor={`${ids}-name`}>{words.name}</label>
        <input id={`${ids}-name`} value={name} onChange={(e) => typed('name', setName, e.target.value)} autoComplete={fill('name')} autoCapitalize="words" maxLength={200} aria-invalid={codeBoxIsMarked(marked, 'name')} aria-describedby={marked === 'name' ? `${ids}-name-wrong` : undefined} style={codeBoxIsMarked(marked, 'name') ? boxWrong : box} />
        {marked === 'name' ? (
          <span id={`${ids}-name-wrong`} role="alert" style={wrong}>
            {words.box.name}
          </span>
        ) : null}
      </div>

      <div style={label}>
        <label htmlFor={`${ids}-company`}>{words.company}</label>
        <input id={`${ids}-company`} value={company} onChange={(e) => setCompany(e.target.value)} autoComplete={fill('organization')} maxLength={200} aria-describedby={`${ids}-company-hint`} style={box} />
        <span id={`${ids}-company-hint`} style={hint}>
          {words.companyHint}
        </span>
      </div>

      {facts.asksTitle || marked === 'title' ? (
        <div style={label}>
          <label htmlFor={`${ids}-title`}>{words.title}</label>
          <input id={`${ids}-title`} value={title} onChange={(e) => typed('title', setTitle, e.target.value)} autoComplete={fill('organization-title')} maxLength={200} aria-invalid={codeBoxIsMarked(marked, 'title')} aria-describedby={marked === 'title' ? `${ids}-title-wrong` : undefined} style={codeBoxIsMarked(marked, 'title') ? boxWrong : box} />
          {marked === 'title' ? (
            <span id={`${ids}-title-wrong`} role="alert" style={wrong}>
              {words.box.title}
            </span>
          ) : null}
        </div>
      ) : null}

      <div style={label}>
        <label htmlFor={`${ids}-email`}>{words.email}</label>
        <input id={`${ids}-email`} value={email} onChange={(e) => typed('email', setEmail, e.target.value)} type="email" inputMode="email" autoComplete={fill('email')} autoCapitalize="none" maxLength={320} aria-invalid={codeBoxIsMarked(marked, 'email')} aria-describedby={described(marked === 'email' ? `${ids}-email-wrong` : null, marked === 'reach' ? `${ids}-reach-wrong` : null, `${ids}-reach-hint`)} style={codeBoxIsMarked(marked, 'email') ? boxWrong : box} />
        {marked === 'email' ? (
          <span id={`${ids}-email-wrong`} role="alert" style={wrong}>
            {words.box.email}
          </span>
        ) : null}
      </div>

      <div style={label}>
        <label htmlFor={`${ids}-mobile`}>{words.mobile}</label>
        <input id={`${ids}-mobile`} value={mobile} onChange={(e) => typed('mobile', setMobile, e.target.value)} type="tel" inputMode="tel" autoComplete={fill('tel')} maxLength={40} aria-invalid={codeBoxIsMarked(marked, 'mobile')} aria-describedby={described(marked === 'mobile' ? `${ids}-mobile-wrong` : null, marked === 'reach' ? `${ids}-reach-wrong` : null, `${ids}-reach-hint`)} style={codeBoxIsMarked(marked, 'mobile') ? boxWrong : box} />
        {marked === 'mobile' ? (
          <span id={`${ids}-mobile-wrong`} role="alert" style={wrong}>
            {words.box.mobile}
          </span>
        ) : null}
        {marked === 'reach' ? (
          <span id={`${ids}-reach-wrong`} role="alert" style={wrong}>
            {words.box.reach}
          </span>
        ) : null}
        <span id={`${ids}-reach-hint`} style={hint}>
          {words.reachHint}
        </span>
      </div>

      {saidWords ? (
        <p role="alert" data-testid="signing-code-note" style={wrong}>
          {saidWords}
        </p>
      ) : null}
      {sendFailed ? (
        <div data-testid="signing-code-send-failed" style={{ display: 'grid', gap: '0.4rem' }}>
          <p role="alert" style={wrong}>
            {sendFailed.message}
          </p>
        </div>
      ) : null}

      <button type="submit" disabled={sending} style={sending ? goDead : go} data-testid="signing-code-go">
        {sending ? words.going : words.go}
      </button>
    </form>,
  )
}
