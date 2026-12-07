import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import type { PaperSite } from '../../lib/addresses/paperSite'
import {
  PRINT_CODE_WORDS as W,
  SIGNING_CODE_PRINT_MAX_PAPERS,
  SIGNING_CODE_PRINT_PAPERS_START,
  printCodeAlreadyWords,
  printCodeDayBounds,
  printCodeDayWords,
  printCodeLifeHold,
  printCodeMadeWords,
  printCodeSheet,
  type MadePrintCode,
} from '../../lib/contracts/printCode'
import { makePrintCode } from '../../lib/contracts/printCodeIo'
import { readCodePaperFacts, type CodePaperFacts } from '../../lib/contracts/signingCodeIo'
import { SIGNING_CODE_WINDOW_WORDS as CODE_WORDS, codePaperChoices, codePapersHeldHint, codePaperStart, codeSiteLabel, type CodePaperChoice } from '../../lib/contracts/signingCodeWindow'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { printRootCss } from '../../lib/printRoot'
import { formatErrorMessage } from '../../utils/errorHandling'
import { PORTAL_COMPANY } from '../../../supabase/functions/_shared/portalCompany'
import { ChangeableValue, ValueLine, ValueLines, ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { SigningLinkCode } from './SigningLinkCode'

/**
 * The window that makes a signing code to print (punch list #458, step 8). A window's code lives while its window
 * shows. This one is made to hang on a wall: its maker sets the last day it works and how many papers it may make,
 * and the sheet says the day (the owner's answers of 2026-11-30 to calls 3 and 9).
 *
 * The paper and the site start on what the app already knows, as the Signing code window's do. The day and the limit
 * are values on their own lines, each changed in place. Nothing is made until **Make the code**: a printed code
 * outlives this window, so it is never made by opening one.
 *
 * Once the code is made the window shows the sheet as it prints: our company, the paper, the code, the day it works
 * through and who to ask. **Print the sheet** prints that sheet alone, on one Letter page. The token in the code is
 * kept nowhere but here, so the sheet cannot be drawn again once the window closes, and the window says so. Closing
 * it does not end the code: the list of printed codes has **End**.
 *
 * The window is portalled to `<body>` so it can print alone (`lib/printRoot.ts`). The sheet is paper: light whatever
 * the theme.
 */

/** What the window calls, so a test can stand in for the function and the tables. */
export interface PrintCodeWindowIo {
  readFacts(site: PaperSite | null, userId: string | null | undefined): Promise<CodePaperFacts>
  make(input: { bookDocumentId: string; site: PaperSite | null; body?: string | null; format?: string | null; ymd: string; papers: string | number }): Promise<MadePrintCode>
}

const liveIo: PrintCodeWindowIo = { readFacts: readCodePaperFacts, make: makePrintCode }

export type PrintCodeWindowProps = {
  /** The site every paper off the code names. Null names none. */
  site: PaperSite | null
  userId: string | null | undefined
  /** The maker's name as the app has it, for the sheet's *Questions? Ask …* line. */
  userName?: string | null
  /** How many printed codes already work for this site, said before another is made. */
  already?: number
  onClose: () => void
  /** Told once a code is made, so the list behind reads again. */
  onMade?: () => void
  /** The layer the window stands on. A window opened over a job's own window stands above it. */
  zIndex?: number
  io?: PrintCodeWindowIo
  /** The moment the window opens, for a test. */
  nowMs?: number
}

const ROOT = 'print-code-root'
/** The sheet's own print rules: the window's chrome leaves, and the sheet fills one Letter page with a code a phone reads from across a room. */
const PRINT_CSS = [
  printRootCss(ROOT),
  '@media print {',
  '.print-code-chrome { display: none !important; }',
  '.print-code-dialog { display: block !important; width: auto !important; max-height: none !important; overflow: visible !important; padding: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: white !important; }',
  '.print-code-sheet { display: grid !important; justify-items: center !important; gap: 0.32in !important; width: auto !important; max-width: none !important; margin: 0 !important; padding: 0.9in 0.4in 0 !important; border: none !important; border-radius: 0 !important; text-align: center !important; }',
  '.print-code-sheet svg { width: 4.6in !important; height: 4.6in !important; }',
  '.print-code-sheet-company { font-size: 18pt !important; }',
  '.print-code-sheet-paper { font-size: 30pt !important; }',
  '.print-code-sheet-scan { font-size: 22pt !important; }',
  '.print-code-sheet-through { font-size: 16pt !important; }',
  '.print-code-sheet-ask { font-size: 13pt !important; }',
  '}',
].join(' ')

const press: CSSProperties = { minHeight: 44, padding: '0.5rem 0.9rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-strong)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9375rem', fontWeight: 600, textAlign: 'center', boxSizing: 'border-box' }
const pressBlue: CSSProperties = { ...press, background: '#2563eb', border: '1px solid #2563eb', color: 'white' }
const pressDead: CSSProperties = { ...press, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, border: '1px solid var(--border)', cursor: 'default' }
const muted: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }
const note: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-700)' }
const wrong: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-red-700)' }

type Phase = 'reading' | 'set' | 'making' | 'made' | 'failed'

export function PrintCodeWindow({ site, userId, userName = null, already = 0, onClose, onMade, zIndex = 716, io = liveIo, nowMs }: PrintCodeWindowProps) {
  const isTopmost = useModalStackEntry(true)
  const [phase, setPhase] = useState<Phase>('reading')
  const [facts, setFacts] = useState<CodePaperFacts | null>(null)
  const [choice, setChoice] = useState<CodePaperChoice | null>(null)
  const [code, setCode] = useState<MadePrintCode | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [readKey, setReadKey] = useState(0)
  /** The days offered, worked out once when the window opens. */
  const bounds = useMemo(() => printCodeDayBounds(nowMs ?? Date.now()), [nowMs])
  const [ymd, setYmd] = useState(bounds.start)
  const [papers, setPapers] = useState(String(SIGNING_CODE_PRINT_PAPERS_START))
  const mounted = useRef(true)
  const making = useRef(false)

  const picks = useMemo(() => (facts ? codePaperChoices(facts.book) : { usable: [], held: [] }), [facts])
  // The papers a code cannot carry are said where a paper is picked, never at the foot of a code that is ready (finding 1014).
  const heldHint = useMemo(() => codePapersHeldHint(picks.held), [picks])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // The first read: the library, the paper the site asks and the one this person showed last. It picks the paper the
  // window opens on and makes nothing.
  useEffect(() => {
    let live = true
    setPhase('reading')
    setFailure(null)
    io.readFacts(site, userId).then(
      (read) => {
        if (!live) return
        setFacts(read)
        const { usable } = codePaperChoices(read.book)
        setChoice(codePaperStart({ book: read.book, usable, siteAsksId: read.siteAsksId, lastShownId: read.lastShownId })?.choice ?? null)
        setPhase('set')
      },
      (e: unknown) => {
        if (!live) return
        setFailure(formatErrorMessage(e, 'The app could not read the Contract library.'))
        setPhase('failed')
      },
    )
    return () => {
      live = false
    }
    // The site and the person are the window's own for its whole life: a new site is a new window.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readKey])

  const make = useCallback(async () => {
    if (!choice || making.current) return
    making.current = true
    setPhase('making')
    setFailure(null)
    try {
      // The paper's words go with it, so a blank with no value for this site is said before any code is made.
      const words = facts?.book.find((r) => r.id === choice.id)
      const made = await io.make({ bookDocumentId: choice.id, site, body: words?.book_body_html ?? null, format: words?.book_body_format ?? null, ymd, papers })
      onMade?.()
      if (!mounted.current) return
      setCode(made)
      setPhase('made')
    } catch (e) {
      if (!mounted.current) return
      setFailure(formatErrorMessage(e, 'The app could not make the code.'))
      setPhase('set')
    } finally {
      making.current = false
    }
  }, [choice, facts, io, onMade, papers, site, ymd])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && isTopmost()) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isTopmost, onClose])

  let body: ReactNode
  if (phase === 'reading') {
    body = (
      <p role="status" style={note}>
        Reading the Contract library…
      </p>
    )
  } else if (phase === 'failed') {
    body = (
      <div style={{ display: 'grid', gap: '0.6rem' }} data-testid="print-code-failed">
        <p role="alert" style={wrong}>
          {failure}
        </p>
        <button type="button" style={pressBlue} onClick={() => setReadKey((n) => n + 1)}>
          Try again
        </button>
      </div>
    )
  } else if (phase === 'made' && code) {
    const sheet = printCodeSheet({ company: PORTAL_COMPANY.name, paperName: code.paperName, endsAt: code.endsAt, shownBy: userName })
    body = (
      <div style={{ display: 'grid', gap: '0.75rem' }} data-testid="print-code-made">
        <p role="status" className="print-code-chrome" style={note}>
          {W.made}
        </p>
        <div className="print-code-sheet" data-theme="light" data-testid="print-code-sheet" style={{ display: 'grid', gap: '0.5rem', justifyItems: 'center', textAlign: 'center', padding: '1rem 0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-strong)' }}>
          <span className="print-code-sheet-company" style={{ fontSize: '0.875rem', fontWeight: 700 }}>
            {sheet.company}
          </span>
          <b className="print-code-sheet-paper" style={{ fontSize: '1.25rem', lineHeight: 1.2, overflowWrap: 'anywhere' }}>
            {sheet.paper}
          </b>
          <SigningLinkCode url={code.url} label={`Signing code for ${code.paperName}`} />
          <b className="print-code-sheet-scan" style={{ fontSize: '1.05rem' }}>
            {sheet.scan}
          </b>
          <span className="print-code-sheet-through" style={{ fontSize: '0.875rem' }}>
            {sheet.through}
          </span>
          {sheet.ask ? (
            <span className="print-code-sheet-ask" style={{ fontSize: '0.8125rem', color: 'var(--text-700)' }}>
              {sheet.ask}
            </span>
          ) : null}
        </div>
        <div className="print-code-chrome" style={{ display: 'grid', gap: '0.5rem' }}>
          <p style={note} data-testid="print-code-made-words">
            <ValueSentence text={printCodeMadeWords(code)} />
          </p>
          <p style={muted}>{W.once}</p>
          <button type="button" style={pressBlue} onClick={() => window.print()} data-testid="print-code-print">
            {W.print}
          </button>
          <button type="button" style={press} onClick={onClose}>
            {W.close}
          </button>
        </div>
      </div>
    )
  } else if (picks.usable.length === 0) {
    body = <p style={note}>{CODE_WORDS.noPaper}</p>
  } else if (!choice) {
    body = (
      <div style={{ display: 'grid', gap: '0.6rem' }} data-testid="print-code-pick">
        <b style={{ color: 'var(--text-strong)' }}>{CODE_WORDS.whichPaper}</b>
        <p style={muted}>{CODE_WORDS.whichPaperLead}</p>
        <div style={{ display: 'grid', gap: '0.4rem' }}>
          {picks.usable.map((c) => (
            <button key={c.id} type="button" style={{ ...press, textAlign: 'left' }} onClick={() => setChoice(c)}>
              {c.name}
            </button>
          ))}
        </div>
        {picks.held.length > 0 ? (
          <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.2rem' }} data-testid="print-code-held">
            {picks.held.map((h) => (
              <li key={h.name} style={muted}>
                <b>{h.name}</b>: {h.why}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    )
  } else {
    const busy = phase === 'making'
    const hold = printCodeLifeHold({ ymd, papers, nowMs: nowMs ?? Date.now() })
    const alreadyWords = printCodeAlreadyWords(already)
    body = (
      <div style={{ display: 'grid', gap: '0.75rem' }} data-testid="print-code-set">
        <ValueLines>
          <ValueLine label={W.paper}>
            {picks.usable.length > 1 && !busy ? (
              <ChangeableValue
                text={choice.name}
                label="the paper this code asks for"
                type="choice"
                value={choice.id}
                choices={picks.usable.map((c) => ({ value: c.id, label: c.name }))}
                {...(heldHint ? { hint: heldHint } : {})}
                onKeep={(id) => {
                  const picked = picks.usable.find((c) => c.id === id)
                  if (picked) setChoice(picked)
                }}
              />
            ) : (
              <WorkedOutValue>{choice.name}</WorkedOutValue>
            )}
          </ValueLine>
          <ValueLine label={W.site}>
            <WorkedOutValue>{codeSiteLabel(site)}</WorkedOutValue>
          </ValueLine>
          <ValueLine label={W.ends}>
            <ChangeableValue text={printCodeDayWords(ymd)} label={W.endsLabel} type="date" value={ymd} min={bounds.min} max={bounds.max} off={busy} hint={W.endsHint} onKeep={(next) => setYmd(next)} />
          </ValueLine>
          <ValueLine label={W.limit}>
            <ChangeableValue text={papers} label={W.limitLabel} type="number" whole value={papers} min="1" max={String(SIGNING_CODE_PRINT_MAX_PAPERS)} off={busy} hint={W.limitHint} onKeep={(next) => setPapers(next)} />
          </ValueLine>
        </ValueLines>
        {heldHint && picks.usable.length === 1 ? (
          // One paper to carry, so no pick to open: why the others are not offered is said under the lines, as the others' fact.
          <p style={muted} data-testid="print-code-held">
            {heldHint}
          </p>
        ) : null}
        {alreadyWords ? (
          <p style={note} data-testid="print-code-already">
            <ValueSentence text={alreadyWords} />
          </p>
        ) : null}
        {failure ? (
          <p role="alert" style={wrong} data-testid="print-code-failure">
            {failure}
          </p>
        ) : null}
        <button type="button" style={hold || busy ? pressDead : pressBlue} disabled={!!hold || busy} onClick={() => void make()} data-testid="print-code-make">
          {busy ? W.making : W.makeNow}
        </button>
        {hold ? <p style={muted}>{hold}</p> : null}
        <p style={muted}>{W.setNote}</p>
      </div>
    )
  }

  return createPortal(
    <div className={ROOT} role="presentation" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex, padding: 'calc(0.75rem + var(--app-top-chrome, 0px)) 0.75rem 0.75rem' }}>
      <style>{PRINT_CSS}</style>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="print-code-title"
        className="print-code-dialog"
        data-testid="print-code-window"
        data-phase={phase}
        style={{ background: 'var(--surface)', color: 'var(--text-base)', borderRadius: 10, width: 'min(460px, 100%)', maxHeight: '100%', overflow: 'auto', boxSizing: 'border-box', display: 'grid', gap: '0.75rem', padding: '0.9rem 1rem 1rem', boxShadow: '0 10px 40px rgba(0,0,0,0.2)' }}
      >
        <div className="print-code-chrome" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <h2 id="print-code-title" style={{ margin: 0, flex: 1, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-strong)' }}>
            {W.title}
          </h2>
          <button type="button" aria-label={W.closeX} onClick={onClose} style={{ border: 'none', background: 'transparent', color: 'var(--text-muted)', fontSize: '1.4rem', lineHeight: 1, cursor: 'pointer', minWidth: 44, minHeight: 44, fontFamily: 'inherit' }}>
            ×
          </button>
        </div>
        {body}
      </div>
    </div>,
    document.body,
  )
}

export default PrintCodeWindow
