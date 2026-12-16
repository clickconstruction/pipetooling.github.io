import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import type { PaperSite } from '../../lib/addresses/paperSite'
import { endSigningCode, makeSigningCode, readCodePaperFacts, readSigningCode, readTextsOn, tellSigningCode, witnessSigningCode, type CodePaperFacts, type CodeRowRead } from '../../lib/contracts/signingCodeIo'
import {
  CODE_TELL_START,
  CODE_TELL_WORDS,
  SIGNING_CODE_READ_MS,
  SIGNING_CODE_WINDOW_WORDS as W,
  codeCountsWords,
  codeEndsWords,
  codeHasEnded,
  codeInPersonUrl,
  codeIsFullWords,
  codeLineSignedAsWords,
  codeLineWords,
  codeLines,
  codePaperChoices,
  codePaperStart,
  codeSiteLabel,
  codeTakeBackConfirm,
  codeTellChoices,
  codeTellKey,
  codeTellOfKey,
  lineAwaitsWitness,
  witnessLineName,
  witnessListPress,
  witnessNoteIsStale,
  witnessedWords,
  type CodeLine,
  type CodePaperChoice,
  type CodePaperRow,
  type CodeTell,
  type ShownCode,
} from '../../lib/contracts/signingCodeWindow'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { canTakeBackPapers, takeBackOutcomeWords, type TakeBackOutcome } from '../../lib/documents/paperTakeBack'
import { takeBackPartyPaper } from '../../lib/documents/paperTakeBackIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ChangeableValue, ValueLine, ValueLines, ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { SigningLinkCode } from './SigningLinkCode'

/**
 * The window that shows a signing code (punch list #458, step 6). One press on a job puts a code on the screen for
 * everyone at the table: each person scans it, says who they are on their own phone and signs there. The window works
 * out the paper and the site with no pick before the code, and each is a value on its own line. Under the code a list
 * fills in by itself, read every few seconds: who typed in, who is reading, who signed.
 *
 * A code lives only while this window shows: closing it ends the code, and so does **End the code**, a tab that
 * closes, and one hour. Everyone who already typed in keeps a signing link of their own, so ending a code strands
 * nobody. The token is kept nowhere but here, so a closed window cannot be opened again: the press makes a new code.
 *
 * A press outside the window does not close it, as the Signing link window's does not: a slip of the thumb would end
 * the code for the whole table.
 */

/** What the window calls, so a test can stand in for the functions and the tables. */
export interface SigningCodeWindowIo {
  readFacts(site: PaperSite | null, userId: string | null | undefined): Promise<CodePaperFacts>
  make(input: { bookDocumentId: string; site: PaperSite | null; body?: string | null; format?: string | null }): Promise<ShownCode>
  end(codeId: string, leaving?: boolean): Promise<void>
  /** With `documentIds`, only those papers; with none, every signed paper off the code with no witness. */
  witness(codeId: string, documentIds?: ReadonlyArray<string>): Promise<number>
  read(codeId: string): Promise<{ code: CodeRowRead | null; papers: CodePaperRow[] }>
  takeBack(documentId: string): Promise<TakeBackOutcome>
  /** Keep how whoever shows the code is told of a signature. */
  tell(codeId: string, tell: CodeTell): Promise<void>
  /** Whether the company's texts are on, for the reason beside the text pick. Left out: off. */
  textsOn?(): Promise<boolean>
}

const liveIo: SigningCodeWindowIo = { readFacts: readCodePaperFacts, make: makeSigningCode, end: endSigningCode, witness: witnessSigningCode, read: readSigningCode, takeBack: takeBackPartyPaper, tell: tellSigningCode, textsOn: readTextsOn }

export type SigningCodeWindowProps = {
  /** The site every paper off the code names. Null names none. */
  site: PaperSite | null
  role: string | null | undefined
  userId: string | null | undefined
  onClose: () => void
  /** Told when a paper off the code was signed or taken back, so a list behind can read again. */
  onChanged?: () => void
  /** The layer the window stands on. A window opened over a job's own window stands above it. */
  zIndex?: number
  io?: SigningCodeWindowIo
}

const TONE: Record<'waiting' | 'opened' | 'signed', CSSProperties> = {
  waiting: { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', border: '1px solid var(--border-amber)' },
  opened: { background: 'var(--bg-blue-tint)', color: 'var(--text-link)', border: '1px solid var(--border-blue)' },
  signed: { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)', border: '1px solid var(--border-green)' },
}

const press: CSSProperties = { minHeight: 44, padding: '0.5rem 0.9rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-strong)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9375rem', fontWeight: 600, textAlign: 'center', textDecoration: 'none', boxSizing: 'border-box' }
const pressBlue: CSSProperties = { ...press, background: '#2563eb', border: '1px solid #2563eb', color: 'white' }
const pressDead: CSSProperties = { ...press, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, border: '1px solid var(--border)', cursor: 'default' }
const quietRed: CSSProperties = { minHeight: 44, padding: '0 0.6rem', border: 'none', background: 'transparent', color: 'var(--text-red-700)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.8125rem', fontWeight: 600 }
const quiet: CSSProperties = { ...quietRed, color: 'var(--text-link)' }
const quietDead: CSSProperties = { ...quiet, color: DEAD_PRESS_TEXT, cursor: 'default' }
/** A line's own witness press carries the person's name (finding 785), so a long name wraps inside the press and never pushes the line's own name off a phone. */
const witnessLineWords: CSSProperties = { maxWidth: '11rem', overflowWrap: 'anywhere', textAlign: 'right', lineHeight: 1.25 }
const muted: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }
const note: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-700)' }
const wrong: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-red-700)' }

type Phase = 'reading' | 'pick' | 'making' | 'shown' | 'ended' | 'failed'

export function SigningCodeWindow({ site, role, userId, onClose, onChanged, zIndex = 716, io = liveIo }: SigningCodeWindowProps) {
  const narrow = useNarrowViewport640()
  const isTopmost = useModalStackEntry(true)
  const confirmDialog = useConfirmDialog()
  const [phase, setPhase] = useState<Phase>('reading')
  const [facts, setFacts] = useState<CodePaperFacts | null>(null)
  const [choice, setChoice] = useState<CodePaperChoice | null>(null)
  const [code, setCode] = useState<ShownCode | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [rows, setRows] = useState<CodePaperRow[]>([])
  const [codeRow, setCodeRow] = useState<CodeRowRead | null>(null)
  /** How this person is told of a signature: the code's own pick, as the function answered it and as changed here. */
  const [tell, setTell] = useState<CodeTell>(CODE_TELL_START)
  const [textsOn, setTextsOn] = useState(false)
  const [live, setLive] = useState(true)
  const [said, setSaid] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [readKey, setReadKey] = useState(0)

  /** The code this window holds, for the presses and the listeners that outlive a render. */
  const codeRef = useRef<ShownCode | null>(null)
  const endedRef = useRef(false)
  const making = useRef(false)
  /** The library as last read, for the press that makes a code before the next draw. */
  const factsRef = useRef<CodePaperFacts | null>(null)
  const mounted = useRef(true)
  /** True while the note under the list is a witness press's own, which a later signer makes stale (finding 744). */
  const witnessNote = useRef(false)
  /** The window's own box, and the note under the list: where the cursor goes when a witness press leaves the list (finding 786). */
  const windowRef = useRef<HTMLDivElement>(null)
  const saidRef = useRef<HTMLParagraphElement>(null)
  const endedNoteRef = useRef<HTMLDivElement>(null)
  /** True from a witness press landing until the list is drawn again without the press that was pressed. */
  const cursorOwed = useRef(false)
  /** The lines that awaited a witness at the draw before. */
  const waited = useRef<ReadonlySet<string>>(new Set())

  const picks = useMemo(() => (facts ? codePaperChoices(facts.book) : { usable: [], held: [] }), [facts])
  const lines = useMemo(() => codeLines(rows), [rows])
  const mayTakeBack = canTakeBackPapers(role)

  /** End the code this window holds, once. `leaving` sends it so it outlives a tab that closes. */
  const endNow = useCallback(
    (leaving = false) => {
      const held = codeRef.current
      if (!held || endedRef.current) return
      endedRef.current = true
      void io.end(held.codeId, leaving)
    },
    [io],
  )

  const make = useCallback(
    async (picked: CodePaperChoice) => {
      if (making.current) return
      making.current = true
      setPhase('making')
      setFailure(null)
      setSaid(null)
      try {
        // A paper changed in place: the code shown for the paper before ends, and a new one is made.
        endNow()
        // The paper's words go with it, so a blank with no value for this site is said before any code is made.
        const words = factsRef.current?.book.find((r) => r.id === picked.id)
        const next = await io.make({ bookDocumentId: picked.id, site, body: words?.book_body_html ?? null, format: words?.book_body_format ?? null })
        if (!mounted.current) {
          void io.end(next.codeId)
          return
        }
        codeRef.current = next
        endedRef.current = false
        setChoice(picked)
        setCode(next)
        // A new code opens on the pick of the one this person showed last; the function says which.
        setTell(next.tell ?? CODE_TELL_START)
        setRows([])
        setCodeRow(null)
        setPhase('shown')
      } catch (e) {
        setChoice(picked)
        setFailure(formatErrorMessage(e, 'The app could not make the code.'))
        setPhase('failed')
      } finally {
        making.current = false
      }
    },
    [endNow, io, site],
  )

  // The first read: the library, the paper the site asks and the one shown last. Then the code, with no pick, when
  // the app knows the paper. It runs once for the window, and again only on Try again: the double mount a development
  // build makes must not make two codes.
  const firstRead = useRef(-1)
  useEffect(() => {
    if (firstRead.current === readKey) return
    firstRead.current = readKey
    setPhase('reading')
    setFailure(null)
    void (async () => {
      try {
        const read = await io.readFacts(site, userId)
        if (!mounted.current) return
        factsRef.current = read
        setFacts(read)
        const { usable } = codePaperChoices(read.book)
        const start = codePaperStart({ book: read.book, usable, siteAsksId: read.siteAsksId, lastShownId: read.lastShownId })
        if (start) await make(start.choice)
        else setPhase('pick')
      } catch (e) {
        if (!mounted.current) return
        setFailure(formatErrorMessage(e, 'The app could not read the Contract library.'))
        setPhase('failed')
      }
    })()
    // The site and the person are the window's own for its whole life: a new site is a new window.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readKey])

  // Whether the company's texts are on, read once: it only words why a text is not a pick.
  useEffect(() => {
    let alive = true
    void io.textsOn?.().then(
      (on) => {
        if (alive) setTextsOn(on)
      },
      () => {},
    )
    return () => {
      alive = false
    }
  }, [io])

  // A code lives only while its window shows. A tab that closes ends it, and so does the window going away for any
  // reason. The timer tells a real unmount from the double mount a development build makes.
  useEffect(() => {
    mounted.current = true
    const onHide = () => endNow(true)
    window.addEventListener('pagehide', onHide)
    return () => {
      mounted.current = false
      window.removeEventListener('pagehide', onHide)
      window.setTimeout(() => {
        if (!mounted.current) endNow()
      }, 0)
    }
  }, [endNow])

  // The list reads itself while the window shows and the tab is in front. It keeps reading after the code has ended:
  // everyone who typed in still holds a link, and their line still moves.
  const codeId = code?.codeId ?? null
  const endsAt = code?.endsAt ?? ''
  useEffect(() => {
    if (!codeId || (phase !== 'shown' && phase !== 'ended')) return
    let stopped = false
    let reading = false
    const read = async () => {
      if (stopped || reading || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return
      reading = true
      try {
        const next = await io.read(codeId)
        if (stopped) return
        setRows(next.papers)
        setCodeRow(next.code)
        setLive(true)
        if (codeHasEnded(next.code, endsAt, Date.now())) {
          endedRef.current = true
          setPhase((p) => (p === 'shown' ? 'ended' : p))
        }
      } catch {
        if (stopped) return
        setLive(false)
        if (codeHasEnded(null, endsAt, Date.now())) setPhase((p) => (p === 'shown' ? 'ended' : p))
      } finally {
        reading = false
      }
    }
    void read()
    const timer = window.setInterval(() => void read(), SIGNING_CODE_READ_MS)
    const onVisible = () => void read()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [codeId, endsAt, io, phase, readKey])

  // A line that reads signed tells the list behind, once for each count it reaches.
  const signedCount = lines.filter((l) => l.state === 'signed').length
  const toldSigned = useRef(0)
  useEffect(() => {
    if (signedCount > toldSigned.current) onChanged?.()
    toldSigned.current = signedCount
  }, [signedCount, onChanged])

  // *Kept. You saw 1 person sign.* is true of the lines that were there when it was said. Once someone else signs it
  // would stand beside a press for a person the Leader has not marked, so it goes (finding 744).
  useEffect(() => {
    if (witnessNote.current && witnessNoteIsStale(waited.current, lines)) {
      witnessNote.current = false
      // The note may hold the cursor (finding 786): it goes to the window's own box, never behind the window.
      if (saidRef.current && document.activeElement === saidRef.current) windowRef.current?.focus()
      setSaid(null)
    }
    waited.current = new Set(lines.filter(lineAwaitsWitness).map((l) => l.id))
  }, [lines])

  const close = useCallback(() => {
    endNow()
    onClose()
  }, [endNow, onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && isTopmost()) close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isTopmost, close])

  /** The whole list at one press, or one line's own press (finding 734): `line` is the one person the Leader saw. */
  async function witness(line?: CodeLine) {
    if (!code || busy) return
    setBusy(line ? `witness:${line.id}` : 'witness')
    witnessNote.current = false
    setSaid(null)
    try {
      const n = line ? await io.witness(code.codeId, [line.id]) : await io.witness(code.codeId)
      witnessNote.current = true
      setSaid(n > 0 ? witnessedWords(n) : W.seen)
      const next = await io.read(code.codeId)
      setRows(next.papers)
      setCodeRow(next.code)
      cursorOwed.current = true
    } catch (e) {
      setSaid(formatErrorMessage(e, 'The app could not keep that.'))
    } finally {
      setBusy(null)
    }
  }

  /**
   * After a witness press the pressed press leaves the list, and the cursor fell behind the window (finding 786). It
   * goes to the note that says what was kept, or to the window's own box when no note stands. It never lands on a
   * press: the next press in the list marks another person, and a stray Enter there would say the Leader saw someone
   * they did not. Tab from the note reaches the window's next press. A cursor still inside the window is left alone.
   */
  useEffect(() => {
    if (!cursorOwed.current || busy != null) return
    cursorOwed.current = false
    const box = windowRef.current
    if (!box || box.contains(document.activeElement)) return
    ;(saidRef.current ?? box).focus()
  }, [busy, said, rows])

  async function takeBack(line: CodeLine) {
    if (!code || busy || !mayTakeBack) return
    if (!(await confirmDialog(codeTakeBackConfirm(line, code.paperName)))) return
    setBusy(line.id)
    witnessNote.current = false
    setSaid(null)
    try {
      const outcome = await io.takeBack(line.id)
      setSaid(takeBackOutcomeWords(outcome, { paper_name: code.paperName, with_name: line.name }, true).words)
      const next = await io.read(code.codeId)
      setRows(next.papers)
      setCodeRow(next.code)
      onChanged?.()
    } catch (e) {
      setSaid(formatErrorMessage(e, 'The app could not take the paper back.'))
    } finally {
      setBusy(null)
    }
  }

  function end() {
    endNow()
    setPhase('ended')
  }

  /**
   * When a code ends, **End the code** and the press that opens it here leave the screen. A cursor on either fell to
   * the page behind the window (finding 838). It goes to the note that says the code has ended, as it does after a
   * witness press (finding 786), and never to a press: **Show a new code** makes a code at one Enter. Tab from the
   * note reaches the window's next press. A cursor still inside the window is left alone.
   */
  useEffect(() => {
    if (phase !== 'ended') return
    const box = windowRef.current
    if (!box || box.contains(document.activeElement)) return
    ;(endedNoteRef.current ?? box).focus()
  }, [phase])

  const paperLine = (
    <ValueLine label={W.paper}>
      {choice && picks.usable.length > 1 && (phase === 'shown' || phase === 'ended' || phase === 'failed') ? (
        <ChangeableValue
          text={choice.name}
          label="the paper this code asks for"
          type="choice"
          value={choice.id}
          choices={picks.usable.map((c) => ({ value: c.id, label: c.name }))}
          hint="A new code is made for the paper you pick. The one showing now ends."
          onKeep={async (id) => {
            const picked = picks.usable.find((c) => c.id === id)
            if (picked) await make(picked)
          }}
        />
      ) : (
        <WorkedOutValue>{choice?.name ?? '…'}</WorkedOutValue>
      )}
    </ValueLine>
  )

  const facts3 = (
    <ValueLines>
      {paperLine}
      <ValueLine label={W.site}>
        <WorkedOutValue>{codeSiteLabel(site)}</WorkedOutValue>
      </ValueLine>
      <ValueLine label={W.tell}>
        {code && (phase === 'shown' || phase === 'ended') ? (
          <ChangeableValue
            text={CODE_TELL_WORDS[codeTellKey(tell)]}
            label={W.tellLabel}
            type="choice"
            value={codeTellKey(tell)}
            choices={codeTellChoices(textsOn)}
            hint={W.tellHint}
            onKeep={async (key) => {
              const picked = codeTellOfKey(key)
              if (!picked) return
              try {
                await io.tell(code.codeId, picked)
              } catch (e) {
                throw new Error(formatErrorMessage(e, W.tellFailed))
              }
              if (mounted.current) setTell(picked)
            }}
          />
        ) : (
          <WorkedOutValue>{CODE_TELL_WORDS[codeTellKey(tell)]}</WorkedOutValue>
        )}
      </ValueLine>
    </ValueLines>
  )

  // One press for every signed line nobody has seen signed. It names the person when there is one (finding 720).
  const seen = witnessListPress(lines)
  const counts = codeCountsWords(lines)
  const full = codeIsFullWords(codeRow?.papers_made)
  const list = code ? (
    <div style={{ display: 'grid', gap: '0.5rem' }} data-testid="signing-code-list">
      {lines.length === 0 ? (
        phase === 'shown' ? (
          <p style={muted} data-testid="signing-code-empty">
            {W.empty}
          </p>
        ) : null
      ) : (
        <>
          <p role="status" aria-live="polite" style={note} data-testid="signing-code-counts">
            <ValueSentence text={counts} />
          </p>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.4rem' }}>
            {lines.map((line) => {
              const words = codeLineWords(line)
              return (
                <li key={line.id} data-testid="signing-code-line" data-state={line.state} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.1rem 0.5rem', alignItems: 'center', padding: '0.5rem 0.65rem', border: '1px solid var(--border)', borderRadius: 8 }}>
                  <div style={{ display: 'grid', gap: '0.15rem', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span style={{ padding: '0.1rem 0.5rem', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700, ...TONE[words.tone] }}>{words.chip}</span>
                      <b style={{ color: 'var(--text-strong)', overflowWrap: 'anywhere' }}>{line.name}</b>
                      {line.signedAs ? (
                        // The name typed as the signature, when it is not the name typed on the code's page (finding 743).
                        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }} data-testid="signing-code-signed-as">
                          <ValueSentence text={codeLineSignedAsWords(line)} />
                        </span>
                      ) : null}
                    </div>
                    {line.company ? <span style={{ fontSize: '0.8125rem', color: 'var(--text-700)', overflowWrap: 'anywhere' }}>{line.company}</span> : null}
                    <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                      <ValueSentence text={words.detail} />
                    </span>
                  </div>
                  {lineAwaitsWitness(line) ? (
                    // The line's own press: the Leader saw this one person sign, whoever else is on the list (finding 734).
                    <button type="button" style={{ ...(busy === `witness:${line.id}` ? quietDead : quiet), ...witnessLineWords }} disabled={busy != null} onClick={() => void witness(line)} data-testid="signing-code-witness-line">
                      {witnessLineName(line)}
                    </button>
                  ) : null}
                  {line.state !== 'signed' && mayTakeBack ? (
                    <button type="button" style={quietRed} disabled={busy != null} onClick={() => void takeBack(line)}>
                      {busy === line.id ? W.takingBack : W.takeBack}
                    </button>
                  ) : null}
                </li>
              )
            })}
          </ul>
          {!mayTakeBack && lines.some((l) => l.state !== 'signed') ? <p style={muted}>{W.takeBackWho}</p> : null}
          {seen ? (
            <div style={{ display: 'grid', gap: '0.25rem' }}>
              <button type="button" style={{ ...(busy === 'witness' ? pressDead : press), overflowWrap: 'anywhere' }} disabled={busy != null} onClick={() => void witness()} data-testid="signing-code-witness">
                {seen.label}
              </button>
              {seen.hint ? (
                <span style={muted} data-testid="signing-code-witness-hint">
                  {seen.hint}
                </span>
              ) : null}
            </div>
          ) : null}
        </>
      )}
      {full ? <p style={note}>{full}</p> : null}
      {!live ? <p style={muted}>{W.notLive}</p> : null}
      {said ? (
        <p role="status" tabIndex={-1} ref={saidRef} style={note} data-testid="signing-code-said">
          {said}
        </p>
      ) : null}
    </div>
  ) : null

  let body: ReactNode
  if (phase === 'reading' || phase === 'making') {
    body = (
      <p role="status" style={note}>
        {W.making}
      </p>
    )
  } else if (phase === 'failed') {
    body = (
      <div style={{ display: 'grid', gap: '0.6rem' }} data-testid="signing-code-failed">
        {choice ? facts3 : null}
        <p role="alert" style={wrong}>
          {failure}
        </p>
        <button type="button" style={pressBlue} onClick={() => (choice ? void make(choice) : setReadKey((n) => n + 1))}>
          Try again
        </button>
      </div>
    )
  } else if (phase === 'pick') {
    body = (
      <div style={{ display: 'grid', gap: '0.6rem' }} data-testid="signing-code-pick">
        <b style={{ color: 'var(--text-strong)' }}>{W.whichPaper}</b>
        {picks.usable.length === 0 ? (
          <p style={note}>{W.noPaper}</p>
        ) : (
          <>
            <p style={muted}>{W.whichPaperLead}</p>
            <div style={{ display: 'grid', gap: '0.4rem' }}>
              {picks.usable.map((c) => (
                <button key={c.id} type="button" style={{ ...press, textAlign: 'left' }} onClick={() => void make(c)}>
                  {c.name}
                </button>
              ))}
            </div>
          </>
        )}
        {picks.held.length > 0 ? (
          <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.2rem' }}>
            {picks.held.map((h) => (
              <li key={h.name} style={muted}>
                <b>{h.name}</b>: {h.why}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    )
  } else if (code) {
    const codeSide =
      phase === 'shown' ? (
        <div style={{ display: 'grid', gap: '0.5rem', justifyItems: 'center', alignContent: 'start' }}>
          <SigningLinkCode url={code.url} label={`Signing code for ${code.paperName}`} />
          <p style={{ ...muted, textAlign: 'center', maxWidth: 260 }} data-testid="signing-code-ends">
            <ValueSentence text={codeEndsWords(code.endsAt)} />
          </p>
        </div>
      ) : (
        <div role="status" tabIndex={-1} ref={endedNoteRef} data-testid="signing-code-ended" style={{ display: 'grid', gap: '0.4rem', alignContent: 'start', padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-muted)' }}>
          <b style={{ color: 'var(--text-strong)' }}>{W.ended}</b>
          <span style={muted}>{W.endedLead}</span>
          {choice ? (
            <button type="button" style={pressBlue} onClick={() => void make(choice)}>
              {W.again}
            </button>
          ) : null}
        </div>
      )
    body = (
      <div style={{ display: 'grid', gap: '0.85rem', gridTemplateColumns: narrow ? '1fr' : '264px minmax(0, 1fr)', alignItems: 'start' }}>
        {narrow ? facts3 : null}
        {codeSide}
        <div style={{ display: 'grid', gap: '0.75rem', minWidth: 0 }}>
          {narrow ? null : facts3}
          {list}
          {phase === 'shown' ? (
            <div style={{ display: 'grid', gap: '0.4rem' }}>
              <span style={muted}>{W.onThisPhoneLead}</span>
              <a href={codeInPersonUrl(code.url)} target="_blank" rel="noopener noreferrer" style={press} data-testid="signing-code-in-person">
                {narrow ? W.onThisPhone : W.onThisComputer}
              </a>
              <button type="button" style={press} onClick={end} data-testid="signing-code-end">
                {W.end}
              </button>
            </div>
          ) : (
            <button type="button" style={press} onClick={close}>
              {W.close}
            </button>
          )}
        </div>
      </div>
    )
  } else {
    body = <p style={note}>{W.making}</p>
  }

  return (
    <div role="presentation" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex, padding: 'calc(0.75rem + var(--app-top-chrome, 0px)) 0.75rem 0.75rem' }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="signing-code-title"
        data-testid="signing-code-window"
        ref={windowRef}
        tabIndex={-1}
        data-phase={phase}
        style={{ background: 'var(--surface)', color: 'var(--text-base)', borderRadius: 10, width: narrow ? 'min(440px, 100%)' : 'min(760px, 100%)', maxHeight: '100%', overflow: 'auto', boxSizing: 'border-box', display: 'grid', gap: '0.75rem', padding: '0.9rem 1rem 1rem', boxShadow: '0 10px 40px rgba(0,0,0,0.2)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <h2 id="signing-code-title" style={{ margin: 0, flex: 1, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-strong)' }}>
            {W.title}
          </h2>
          <button type="button" aria-label={W.closeX} onClick={close} style={{ border: 'none', background: 'transparent', color: 'var(--text-muted)', fontSize: '1.4rem', lineHeight: 1, cursor: 'pointer', minWidth: 44, minHeight: 44, fontFamily: 'inherit' }}>
            ×
          </button>
        </div>
        {body}
      </div>
    </div>
  )
}

export default SigningCodeWindow
