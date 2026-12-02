import { useEffect, useId, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import AuthPublicLandingLayout from '../components/AuthPublicLandingLayout'
import { PortalFailureNote } from '../components/portal/PortalFailureNote'
import { LockMark, SignerSteps } from '../components/contracts/SignerPagePieces'
import { SIGNER_BOX, SIGNER_FIELD, SIGNER_HINT } from '../components/contracts/signerFieldStyles'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'
import { portalFailure, portalFailureCause, portalFailureKind, type PortalFailureCause } from '../lib/portal/portalFailure'
import {
  CODE_PAGE_WORDS,
  codeAnswer,
  codeAskedLine,
  codeBoxIsMarked,
  codeHandOver,
  codeInPersonFromSearch,
  codeInPersonLine,
  codeLoad,
  codeMarkAfterTyping,
  codePaperCardLine,
  codePaperName,
  codeReachOfMark,
  codeTokenFromAddress,
  walkUpEntry,
  type CodeLang,
  type CodeLoad,
  type CodeReach,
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

const label = SIGNER_FIELD
const box = SIGNER_BOX
const boxWrong: CSSProperties = { ...box, border: '2px solid var(--text-red-700)' }
const hint = SIGNER_HINT
/** The paper's card: its name and one line under it. */
const card: CSSProperties = { display: 'grid', gap: '0.2rem', padding: '0.7rem 0.8rem', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-subtle)' }
/** The quiet line that opens the company's box: words to press, a fingertip tall. */
const quiet: CSSProperties = { justifySelf: 'start', minHeight: 44, padding: 0, border: 'none', background: 'transparent', color: 'var(--text-link)', fontFamily: 'inherit', fontSize: '0.9rem', fontWeight: 600, textAlign: 'left', textDecoration: 'underline', cursor: 'pointer' }
/** One side of the Email or Mobile switch. */
const side = (on: boolean): CSSProperties => ({ minHeight: 44, padding: '0 0.75rem', border: on ? '1px solid #2563eb' : '1px solid var(--border-strong)', borderRadius: 8, background: on ? '#2563eb' : 'var(--surface)', color: on ? 'white' : 'var(--text-700)', fontFamily: 'inherit', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' })
const wrong: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-red-700)' }
const go: CSSProperties = { minHeight: 48, padding: '0.6rem 1rem', border: '1px solid #2563eb', borderRadius: 8, background: '#2563eb', color: 'white', fontFamily: 'inherit', fontSize: '1rem', fontWeight: 700, cursor: 'pointer' }
const goDead: CSSProperties = { ...go, border: '1px solid var(--border)', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }
const langPress: CSSProperties = { minHeight: 44, minWidth: 44, padding: '0 0.75rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-link)', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer' }

/** The ids of what says more about a box, for `aria-describedby`: the ones that are drawn, in reading order. */
const described = (...ids: Array<string | null>): string | undefined => ids.filter(Boolean).join(' ') || undefined

/** A refusal the page words itself, in the page's language. */
type Said = 'signed' | 'full' | 'notReady' | 'slow'

export default function SigningCodePage() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const token = codeTokenFromAddress(pathname, search)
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
  /** Which of the two the one box asks for. What was typed in the other is kept, and is not sent. */
  const [reach, setReach] = useState<CodeReach>('email')
  /** The company's box, behind its quiet line until it is asked for. */
  const [companyOpen, setCompanyOpen] = useState(false)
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
    // The one box sends the email or the mobile, and the other empty: the same two values as before, one of them.
    const entry = { name, company, email: reach === 'email' ? email : '', mobile: reach === 'mobile' ? mobile : '', ...(title.trim() ? { title } : {}) }
    // The function's own rule, asked here first: a box that reads wrong is marked with no call made.
    const read = walkUpEntry(entry)
    if (!read.ok) {
      setMarked(read.box)
      setReach((was) => codeReachOfMark(read.box, was))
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
        // The signing page lights its third step and may say the name as it was given here. It never fills it in.
        navigate(answer.path, { state: codeHandOver(name) })
        return
      }
      if (answer.kind === 'ended') setLoad({ kind: 'ended' })
      else if (answer.kind === 'box') {
        setMarked(answer.box)
        setReach((was) => codeReachOfMark(answer.box, was))
      }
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

  // The head of every state: the company's mark and name on the left, the other language on the right. The mark is
  // the app's own icon, the one a browser draws on the tab.
  const frame = (children: ReactNode, company?: string) => (
    <AuthPublicLandingLayout titleLinkText={TITLE} titleLinkAriaLabel={TITLE_ARIA} compact>
      <div className="auth-public-landing__signin-stack auth-public-landing__signin-stack--wide">
        <div className="auth-public-landing__signin-box" data-testid="signing-code-page" lang={lang}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div data-testid="signing-code-company" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, textAlign: 'left' }}>
              <img src="/favicon.svg" alt="" width={28} height={28} style={{ flex: '0 0 auto' }} />
              <b style={{ minWidth: 0, color: 'var(--text-strong)', fontSize: '0.95rem', overflowWrap: 'anywhere' }}>{company || TITLE}</b>
            </div>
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
  const reachMarked = codeBoxIsMarked(marked, reach)
  const companyShown = companyOpen || company.trim() !== ''
  return frame(
    <form onSubmit={(e) => void send(e)} noValidate data-testid="signing-code-form" style={{ display: 'grid', gap: '0.85rem', textAlign: 'left' }}>
      <p data-testid="signing-code-asked" style={{ margin: 0, color: 'var(--text-700)' }}>
        {codeAskedLine(facts, lang)}
      </p>
      {inPerson ? (
        <p data-testid="signing-code-in-person" style={{ margin: 0, padding: '0.55rem 0.7rem', borderRadius: 8, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', border: '1px solid var(--border-amber)', fontSize: '0.9rem', fontWeight: 600 }}>
          {codeInPersonLine(facts, lang)}
        </p>
      ) : null}
      <div style={card} data-testid="signing-code-paper">
        <h1 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-strong)' }}>{codePaperName(facts, lang)}</h1>
        {/* The first page holds the paper's name and not its words, so it says no minutes: it never guesses. */}
        <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-700)' }}>{codePaperCardLine(null, lang)}</p>
      </div>
      <SignerSteps steps={words.steps} current={0} label={words.stepsLabel} />

      <div style={label}>
        <label htmlFor={`${ids}-name`}>{words.name}</label>
        <input id={`${ids}-name`} value={name} onChange={(e) => typed('name', setName, e.target.value)} autoComplete={fill('name')} autoCapitalize="words" maxLength={200} aria-invalid={codeBoxIsMarked(marked, 'name')} aria-describedby={marked === 'name' ? `${ids}-name-wrong` : undefined} style={codeBoxIsMarked(marked, 'name') ? boxWrong : box} />
        {marked === 'name' ? (
          <span id={`${ids}-name-wrong`} role="alert" style={wrong}>
            {words.box.name}
          </span>
        ) : null}
      </div>

      {companyShown ? (
        <div style={label}>
          <label htmlFor={`${ids}-company`}>{words.company}</label>
          <input id={`${ids}-company`} value={company} onChange={(e) => setCompany(e.target.value)} autoComplete={fill('organization')} maxLength={200} aria-describedby={`${ids}-company-hint`} style={box} autoFocus={companyOpen && company === ''} />
          <span id={`${ids}-company-hint`} style={hint}>
            {words.companyHint}
          </span>
        </div>
      ) : (
        <button type="button" style={quiet} onClick={() => setCompanyOpen(true)} data-testid="signing-code-company-add">
          {words.companyAdd}
        </button>
      )}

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

      <div style={{ display: 'grid', gap: '0.4rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span id={`${ids}-copy-ask`} style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-strong)' }}>
            {words.copyAsk}
          </span>
          <div role="radiogroup" aria-labelledby={`${ids}-copy-ask`} data-testid="signing-code-reach" style={{ display: 'flex', gap: '0.35rem' }}>
            {(['email', 'mobile'] as const).map((way) => (
              <button key={way} type="button" role="radio" aria-checked={reach === way} style={side(reach === way)} onClick={() => setReach(way)}>
                {way === 'email' ? words.byEmail : words.byMobile}
              </button>
            ))}
          </div>
        </div>
        {reach === 'email' ? (
          <div style={label}>
            <label htmlFor={`${ids}-email`}>{words.email}</label>
            <input id={`${ids}-email`} value={email} onChange={(e) => typed('email', setEmail, e.target.value)} type="email" inputMode="email" autoComplete={fill('email')} autoCapitalize="none" maxLength={320} aria-invalid={reachMarked} aria-describedby={described(marked === 'email' ? `${ids}-email-wrong` : null, marked === 'reach' ? `${ids}-reach-wrong` : null, `${ids}-lock`)} style={reachMarked ? boxWrong : box} />
            {marked === 'email' ? (
              <span id={`${ids}-email-wrong`} role="alert" style={wrong}>
                {words.box.email}
              </span>
            ) : null}
          </div>
        ) : (
          <div style={label}>
            <label htmlFor={`${ids}-mobile`}>{words.mobile}</label>
            <input id={`${ids}-mobile`} value={mobile} onChange={(e) => typed('mobile', setMobile, e.target.value)} type="tel" inputMode="tel" autoComplete={fill('tel')} maxLength={40} aria-invalid={reachMarked} aria-describedby={described(marked === 'mobile' ? `${ids}-mobile-wrong` : null, marked === 'reach' ? `${ids}-reach-wrong` : null, `${ids}-mobile-hint`, `${ids}-lock`)} style={reachMarked ? boxWrong : box} />
            {marked === 'mobile' ? (
              <span id={`${ids}-mobile-wrong`} role="alert" style={wrong}>
                {words.box.mobile}
              </span>
            ) : null}
            <span id={`${ids}-mobile-hint`} style={hint}>
              {words.mobileHint}
            </span>
          </div>
        )}
        {marked === 'reach' ? (
          <span id={`${ids}-reach-wrong`} role="alert" style={wrong}>
            {words.box.reach}
          </span>
        ) : null}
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

      <p id={`${ids}-lock`} data-testid="signing-code-lock" style={{ ...hint, display: 'flex', alignItems: 'flex-start', gap: '0.35rem' }}>
        <LockMark />
        <span>{words.lock}</span>
      </p>
      <button type="submit" disabled={sending} style={sending ? goDead : go} data-testid="signing-code-go">
        {sending ? words.going : words.go}
      </button>
    </form>,
    facts.company,
  )
}
