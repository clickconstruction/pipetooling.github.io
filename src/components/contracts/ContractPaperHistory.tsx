/**
 * A Contract library paper's own page: **Every version** it has had and **Every copy sent** (the contract editor's
 * design of 2026-11-29, change 5). Drawn by `ContractBookModal.tsx` in place of the list when a row's **History** is
 * pressed. It reads and writes nothing: the rules and the words are `src/lib/contracts/paperHistory.ts`, the reads
 * `paperHistoryIo.ts`.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { formatErrorMessage } from '@/utils/errorHandling'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { COPY_FROM_VERSION_PRESS } from '../../lib/contracts/libraryCopy'
import { WORDING_CHANGE_WORDS, wordingChange, wordingChangeCounts, wordingChangeShown, wordingChangeSummary } from '../../lib/contracts/wordingChange'
import { PAPER_HISTORY_WORDS, paperCopyCounts, paperCopyLines, paperEarlierSigners, paperNoWordsNote, paperTodayNotKept, paperVersionLines, paperVersionSigning, type PaperToday } from '../../lib/contracts/paperHistory'
import { readPaperHistory, type PaperHistoryRead } from '../../lib/contracts/paperHistoryIo'
import { handPaperCopyPdf, readPaperCopyPdf } from '../../lib/contracts/paperCopyPdfIo'
import { PDF_WINDOW_WORDS, holdPdfWindow } from '../../lib/contracts/pdfWindow'
import { EmptyState } from '../EmptyState'
import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { ContractBodyDisplay } from './ContractBodyDisplay'

const quietPress: CSSProperties = {
  padding: '0.25rem 0.55rem',
  fontSize: '0.8125rem',
  fontWeight: 600,
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'inherit',
  cursor: 'pointer',
}
const chip: CSSProperties = { fontSize: '0.7rem', padding: '0.15rem 0.4rem', borderRadius: 4, fontWeight: 600 }
const card: CSSProperties = { border: '1px solid var(--border)', borderRadius: 6, padding: '0.65rem 0.75rem', background: 'var(--surface)' }
const heading: CSSProperties = { margin: '1.1rem 0 0.5rem', fontSize: '0.95rem' }
const muted: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }

/**
 * What one save changed, a paragraph at a time: the ones taken out and the ones added, each said in words as well as
 * tinted, with the long runs between them folded.
 */
function WordingChangePanel({ before, after }: { before: { title: string; body: string; format: string }; after: { title: string; body: string; format: string } }) {
  const lines = wordingChange(before, after)
  const counts = wordingChangeCounts(lines)
  const shown = wordingChangeShown(lines)
  const summary = wordingChangeSummary(counts)
  const nothing = summary.length === 0
  return (
    <div data-testid="contract-paper-history-change" style={{ marginTop: '0.6rem', paddingTop: '0.6rem', borderTop: '1px solid var(--border)', fontSize: '0.875rem', lineHeight: 1.5 }}>
      <p style={{ ...muted, margin: '0 0 0.5rem' }}>
        From <WorkedOutValue>{before.title}</WorkedOutValue> to <WorkedOutValue>{after.title}</WorkedOutValue>
        {nothing ? null : ': '}
        {summary.map((piece, at) => (
          <span key={piece.words}>
            {at > 0 ? ', ' : null}
            <WorkedOutValue>{String(piece.n)}</WorkedOutValue> {piece.words}
          </span>
        ))}
      </p>
      {/* A changed paragraph's marks are said in words, not by tint alone. */}
      {counts.changed > 0 ? <p style={{ ...muted, margin: '0 0 0.5rem' }}>{WORDING_CHANGE_WORDS.changedLegend}</p> : null}
      {nothing ? (
        <p style={{ ...muted, margin: 0 }}>{WORDING_CHANGE_WORDS.sameWords}</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', maxHeight: 360, overflow: 'auto' }}>
          {shown.map((l, at) =>
            l.kind === 'gap' ? (
              <p key={at} style={{ ...muted, margin: 0, fontStyle: 'italic' }}>
                {l.count} {l.count === 1 ? 'paragraph' : 'paragraphs'} the same
              </p>
            ) : l.kind === 'same' ? (
              <p key={at} style={{ margin: 0, color: 'var(--text-muted)' }}>
                {l.text}
              </p>
            ) : l.kind === 'changed' ? (
              // One paragraph, drawn once: the words that went are struck through and the words that came underlined,
              // so a one-word edit in a long clause is found at a glance (finding 634).
              <p key={at} data-change="changed" style={{ margin: 0, padding: '0.25rem 0.5rem', borderRadius: 4, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-strong)' }}>
                <b style={{ display: 'inline-block', marginRight: '0.4rem' }}>{WORDING_CHANGE_WORDS.changed}:</b>
                {l.parts.map((part, k) => (
                  <span key={k}>
                    {k > 0 ? ' ' : null}
                    {part.kind === 'removed' ? (
                      <del style={{ background: 'var(--bg-red-tint)', color: 'var(--text-red-700)', textDecoration: 'line-through' }}>{part.text}</del>
                    ) : part.kind === 'added' ? (
                      <ins style={{ background: 'var(--bg-green-tint)', color: 'var(--text-green-700)', textDecoration: 'underline' }}>{part.text}</ins>
                    ) : (
                      part.text
                    )}
                  </span>
                ))}
              </p>
            ) : (
              <p
                key={at}
                data-change={l.kind}
                style={{
                  margin: 0,
                  padding: '0.25rem 0.5rem',
                  borderRadius: 4,
                  ...(l.kind === 'added' ? { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' } : { background: 'var(--bg-red-tint)', color: 'var(--text-red-700)', textDecoration: 'line-through' }),
                }}
              >
                <b style={{ textDecoration: 'none', display: 'inline-block', marginRight: '0.4rem' }}>{l.kind === 'added' ? WORDING_CHANGE_WORDS.added : WORDING_CHANGE_WORDS.removed}:</b>
                {l.text}
              </p>
            ),
          )}
        </div>
      )}
    </div>
  )
}

export function ContractPaperHistory({
  paper,
  packetName,
  onBack,
  onEdit,
  onSend,
  onCopyVersion,
}: {
  paper: PaperToday
  packetName: string | null
  onBack: () => void
  /** Opens the paper's Edit form in the library. Left out, an empty history offers no press. */
  onEdit?: () => void
  /** Opens the send road on this paper. Left out, an empty list of copies offers no press. */
  onSend?: () => void
  /** Starts a new paper on one version's words, in the library. Left out for a paper that is never copied. */
  onCopyVersion?: (version: { title: string; body: string; format: string }) => void
}) {
  const [read, setRead] = useState<PaperHistoryRead | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  /** The version whose change from the one before it is open. */
  const [changeId, setChangeId] = useState<string | null>(null)
  /** The copy whose own words, as it went, are open. */
  const [openCopyId, setOpenCopyId] = useState<string | null>(null)
  /** The copy whose PDF is being asked for, and why the last ask for a copy's PDF was refused. */
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null)
  const [pdfRefusal, setPdfRefusal] = useState<{ id: string; why: string } | null>(null)
  /** What the last PDF press did, said under its copy: a press that worked said nothing (a walk of 2026-11-29). */
  const [pdfDone, setPdfDone] = useState<{ id: string; words: string; link?: string } | null>(null)
  /** Where the last PDF press was made, so its answer is said there and once: a copy's line, or a version's signers. */
  const [pdfPlace, setPdfPlace] = useState<'copies' | 'signers'>('copies')
  /** The version whose signers are open, and whether the signers of earlier versions are listed at the head. */
  const [signersId, setSignersId] = useState<string | null>(null)
  const [earlierOpen, setEarlierOpen] = useState(false)

  const openPdf = async (copyId: string, waits: boolean, place: 'copies' | 'signers' = 'copies') => {
    setPdfPlace(place)
    // A signed copy answers a link, and its tab is opened here, in the press: a browser holds back one opened after
    // the answer (finding 624). A copy that waits answers a file, which needs no tab.
    const held = waits ? null : holdPdfWindow()
    setPdfBusyId(copyId)
    setPdfRefusal(null)
    setPdfDone(null)
    try {
      const handed = handPaperCopyPdf(await readPaperCopyPdf(copyId), held)
      if (handed.kind === 'held-back') setPdfDone({ id: copyId, words: PDF_WINDOW_WORDS.heldBack, link: handed.url })
      else setPdfDone({ id: copyId, words: handed.kind === 'opened' ? PDF_WINDOW_WORDS.opened : `The PDF was saved as ${handed.fileName}.` })
    } catch (e) {
      held?.close()
      setPdfRefusal({ id: copyId, why: formatErrorMessage(e, 'Its PDF could not be opened.') })
    } finally {
      setPdfBusyId(null)
    }
  }
  const paperId = paper.id
  const paperName = paper.document_name

  const load = useCallback(async () => {
    setFailure(null)
    try {
      setRead(await readPaperHistory({ id: paperId, document_name: paperName }))
    } catch (e) {
      setFailure(formatErrorMessage(e, 'The paper’s history did not read.'))
    }
  }, [paperId, paperName])

  useEffect(() => {
    setRead(null)
    setOpenId(null)
    setChangeId(null)
    setOpenCopyId(null)
    setSignersId(null)
    setEarlierOpen(false)
    void load()
  }, [load])

  const page = useMemo(() => {
    if (!read) return null
    const versions = paperVersionLines(read.versions, paper, (id) => (id ? (read.names.get(id) ?? null) : null))
    const lines = paperCopyLines({ paper, versions, copies: read.copies, removed: read.removed })
    return { versions: lines.versions, copies: lines.copies, counts: paperCopyCounts(lines.copies), todayNotKept: paperTodayNotKept(lines.versions, paper), earlier: paperEarlierSigners(lines.versions, lines.copies) }
  }, [read, paper])

  const stands = page?.versions.find((v) => v.standsToday) ?? null
  const pageTitle = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    // The page stands where the list stood, so it opened scrolled to where the list was (finding 635). The heading
    // comes to the top, and takes the cursor without a second scroll of its own.
    pageTitle.current?.scrollIntoView?.({ block: 'start' })
    pageTitle.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div data-testid="contract-paper-history">
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.6rem' }}>
        {/* The page's own heading takes the cursor when the page opens, so a keyboard reader starts on the page (finding 608), and the page opens at its head (finding 635). */}
        <h4 ref={pageTitle} tabIndex={-1} style={{ margin: 0, fontSize: '1.05rem', overflowWrap: 'anywhere', outline: 'none' }}>
          {paper.document_name}
        </h4>
        <button type="button" onClick={onBack} style={quietPress}>
          {PAPER_HISTORY_WORDS.back}
        </button>
      </div>

      {failure ? (
        <div role="alert" style={{ marginBottom: '0.75rem' }}>
          <p style={{ color: 'var(--text-red-700)', fontSize: '0.875rem', margin: '0 0 0.5rem' }}>{failure}</p>
          <button type="button" onClick={() => void load()} style={quietPress}>
            Try again
          </button>
        </div>
      ) : null}

      {!page && !failure ? <p style={muted}>Reading the paper’s history…</p> : null}

      {page ? (
        <>
          <ValueLines>
            <ValueLine label="Kept in the packet">{packetName ? <WorkedOutValue>{packetName}</WorkedOutValue> : 'none'}</ValueLine>
            <ValueLine label="Stands at">
              {stands ? (
                <>
                  <WorkedOutValue>{stands.title}</WorkedOutValue>, saved <WorkedOutValue>{stands.savedOn}</WorkedOutValue>
                  {stands.savedBy ? (
                    <>
                      {' '}
                      by <WorkedOutValue>{stands.savedBy}</WorkedOutValue>
                    </>
                  ) : null}
                </>
              ) : (
                'no version kept yet'
              )}
            </ValueLine>
            <ValueLine label="Sent">
              <span data-testid="contract-paper-history-counts">
                <WorkedOutValue>{String(page.counts.sent)}</WorkedOutValue> {page.counts.sent === 1 ? 'copy' : 'copies'}, <WorkedOutValue>{String(page.counts.signed)}</WorkedOutValue> signed,{' '}
                <WorkedOutValue>{String(page.counts.waiting)}</WorkedOutValue> waiting, <WorkedOutValue>{String(page.counts.removed)}</WorkedOutValue> taken back or deleted
              </span>
            </ValueLine>
          </ValueLines>

          {/* The wording is newer than what some people signed (punch list #459, step 1): how many, and who, a press away. */}
          {page.earlier ? (
            <div role="note" data-testid="contract-paper-history-earlier" style={{ margin: '0.75rem 0 0', padding: '0.6rem 0.75rem', borderRadius: 6, border: '1px solid var(--bg-amber-100)', background: 'var(--bg-amber-tint)', fontSize: '0.875rem', lineHeight: 1.5 }}>
              <p style={{ margin: 0, fontWeight: 700, color: 'var(--text-amber-900)' }}>
                The wording is newer than what {page.earlier.earlier.length} {page.earlier.earlier.length === 1 ? 'signer' : 'signers'} signed.
              </p>
              <p style={{ margin: '0.2rem 0 0' }}>
                <WorkedOutValue>{String(page.earlier.current)}</WorkedOutValue> signed <WorkedOutValue>{page.earlier.stands}</WorkedOutValue>, the words that stand today. <WorkedOutValue>{String(page.earlier.earlier.length)}</WorkedOutValue> signed an earlier version.
              </p>
              <button type="button" aria-expanded={earlierOpen} onClick={() => setEarlierOpen((o) => !o)} style={{ ...quietPress, marginTop: '0.4rem' }}>
                {earlierOpen ? 'Hide who signed earlier' : 'See who signed earlier'}
              </button>
              {earlierOpen ? (
                <ul data-testid="contract-paper-history-earlier-list" style={{ listStyle: 'none', margin: '0.5rem 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  {page.earlier.earlier.map((e) => (
                    <li key={e.copyId} style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <strong style={{ overflowWrap: 'anywhere' }}>{e.who}</strong>
                      {e.signer ? <span style={muted}>{e.signer} signs</span> : null}
                      <span style={{ marginLeft: 'auto' }}>
                        {e.received ? 'received' : 'signed'} <WorkedOutValue>{e.version}</WorkedOutValue>
                        {e.signedOn ? (
                          <>
                            {' '}
                            on <WorkedOutValue>{e.signedOn}</WorkedOutValue>
                          </>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <h5 style={heading}>{PAPER_HISTORY_WORDS.versions}</h5>
          {page.todayNotKept && page.versions.length > 0 ? <p style={{ ...muted, margin: '0 0 0.5rem' }}>{PAPER_HISTORY_WORDS.todayNotKept}</p> : null}
          {page.versions.length === 0 ? (
            onEdit ? (
              <EmptyState compact {...emptyWordsWithPress(emptyWords({ kind: 'make', noun: 'versions', control: 'Edit' }), { onPress: onEdit })} />
            ) : (
              <EmptyState compact main="No versions yet." tail="A save of the paper keeps the first." />
            )
          ) : (
            <ul data-testid="contract-paper-history-versions" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {page.versions.map((v) => {
                const open = openId === v.id
                const hasWords = v.body.trim() !== ''
                const signing = paperVersionSigning(page.copies, v.id)
                const signersOpen = signersId === v.id
                return (
                  <li key={v.id} style={card}>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <strong style={{ fontSize: '0.9rem' }}>{v.title}</strong>
                      {v.standsToday ? <span style={{ ...chip, backgroundColor: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }}>{PAPER_HISTORY_WORDS.standsToday}</span> : null}
                      <span style={muted}>
                        {v.kind === 'deleted' ? 'Deleted' : 'Saved'} <WorkedOutValue>{v.savedOn}</WorkedOutValue>
                        {v.savedBy ? (
                          <>
                            {' '}
                            by <WorkedOutValue>{v.savedBy}</WorkedOutValue>
                          </>
                        ) : null}
                      </span>
                      {hasWords ? (
                        <button
                          type="button"
                          aria-expanded={open}
                          aria-label={`${open ? PAPER_HISTORY_WORDS.closeWords : PAPER_HISTORY_WORDS.openWords} of ${v.title}`}
                          onClick={() => setOpenId(open ? null : v.id)}
                          style={{ ...quietPress, marginLeft: 'auto' }}
                        >
                          {open ? PAPER_HISTORY_WORDS.closeWords : PAPER_HISTORY_WORDS.openWords}
                        </button>
                      ) : null}
                    </div>
                    {v.changed.map((line) => (
                      <p key={line} style={{ ...muted, margin: '0.25rem 0 0' }}>
                        {line}
                      </p>
                    ))}
                    {v.kind !== 'deleted' ? (
                      <p style={{ ...muted, margin: '0.25rem 0 0' }}>
                        <WorkedOutValue>{String(v.copies)}</WorkedOutValue> {v.copies === 1 ? 'copy sent carries it' : 'copies sent carry it'}
                        {/* Of them: who signed, who has yet to, and what was taken back (punch list #459, step 1). */}
                        {v.copies > 0 ? (
                          <>
                            : <WorkedOutValue>{String(signing.signed)}</WorkedOutValue> signed, <WorkedOutValue>{String(signing.waiting)}</WorkedOutValue> waiting
                            {signing.removed > 0 ? (
                              <>
                                , <WorkedOutValue>{String(signing.removed)}</WorkedOutValue> taken back or deleted
                              </>
                            ) : null}
                          </>
                        ) : null}
                      </p>
                    ) : null}
                    {/* A new paper from this wording, and what this save changed, paragraph by paragraph. */}
                    {(onCopyVersion && hasWords && v.kind !== 'deleted') || v.before || signing.signed > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.4rem' }}>
                        {signing.signed > 0 ? (
                          <button
                            type="button"
                            aria-expanded={signersOpen}
                            aria-label={`${signersOpen ? PAPER_HISTORY_WORDS.closeWhoSigned : PAPER_HISTORY_WORDS.whoSigned} ${v.title}`}
                            onClick={() => setSignersId(signersOpen ? null : v.id)}
                            style={quietPress}
                          >
                            {signersOpen ? PAPER_HISTORY_WORDS.closeWhoSigned : PAPER_HISTORY_WORDS.whoSigned}
                          </button>
                        ) : null}
                        {v.before ? (
                          <button
                            type="button"
                            aria-expanded={changeId === v.id}
                            aria-label={`${changeId === v.id ? WORDING_CHANGE_WORDS.close : WORDING_CHANGE_WORDS.press} in ${v.title}`}
                            onClick={() => setChangeId(changeId === v.id ? null : v.id)}
                            style={quietPress}
                          >
                            {changeId === v.id ? WORDING_CHANGE_WORDS.close : WORDING_CHANGE_WORDS.press}
                          </button>
                        ) : null}
                        {onCopyVersion && hasWords && v.kind !== 'deleted' ? (
                          <button type="button" aria-label={`Make a copy from ${v.title}`} onClick={() => onCopyVersion({ title: v.title, body: v.body, format: v.format })} style={quietPress}>
                            {COPY_FROM_VERSION_PRESS}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                    {/* Who signed this version, by name, with the day and each one's signed PDF. */}
                    {signersOpen && signing.signed > 0 ? (
                      <ul data-testid="contract-paper-history-signers" style={{ listStyle: 'none', margin: '0.6rem 0 0', padding: '0.5rem 0 0', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.875rem' }}>
                        {signing.signers.map((c) => (
                          <li key={c.id}>
                            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                              <strong style={{ overflowWrap: 'anywhere' }}>{c.who}</strong>
                              {c.signer ? <span style={muted}>{c.signer} signs</span> : null}
                              <span style={{ marginLeft: 'auto' }}>
                                {c.state === 'received' ? 'received' : 'signed'}
                                {c.signedOn ? (
                                  <>
                                    {' '}
                                    <WorkedOutValue>{c.signedOn}</WorkedOutValue>
                                  </>
                                ) : null}
                              </span>
                              {c.hasPdf ? (
                                <button type="button" aria-label={`${PAPER_HISTORY_WORDS.openPdf} signed by ${c.pressWho}`} onClick={() => void openPdf(c.id, false, 'signers')} disabled={pdfBusyId != null} style={{ ...quietPress, cursor: pdfBusyId != null ? 'not-allowed' : 'pointer' }}>
                                  {pdfBusyId === c.id ? 'Opening…' : PAPER_HISTORY_WORDS.openPdf}
                                </button>
                              ) : null}
                            </div>
                            {pdfPlace === 'signers' && pdfDone?.id === c.id ? (
                              <p role="status" style={{ ...muted, margin: '0.3rem 0 0' }}>
                                {pdfDone.words}
                                {pdfDone.link ? (
                                  <>
                                    {' '}
                                    <a href={pdfDone.link} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>
                                      {PDF_WINDOW_WORDS.openHere}
                                    </a>
                                  </>
                                ) : null}
                              </p>
                            ) : null}
                            {pdfPlace === 'signers' && pdfRefusal?.id === c.id ? (
                              <p role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.8125rem', margin: '0.3rem 0 0' }}>
                                {pdfRefusal.why}
                              </p>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {v.before && changeId === v.id ? <WordingChangePanel before={v.before} after={{ title: v.title, body: v.body, format: v.format }} /> : null}
                    {open && hasWords ? (
                      <div style={{ marginTop: '0.6rem', paddingTop: '0.6rem', borderTop: '1px solid var(--border)', fontSize: '0.875rem', lineHeight: 1.5 }}>
                        <ContractBodyDisplay format={v.format} bodyHtml={v.body} scrollStyles={{ maxHeight: 320 }} />
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
          {/* A form's copy carries no words, so no version counts it: said here, or the counts above read as nobody's. */}
          {paperNoWordsNote(page.copies) ? (
            <p data-testid="contract-paper-history-no-words" style={{ ...muted, margin: '0.5rem 0 0' }}>
              {paperNoWordsNote(page.copies)}
            </p>
          ) : null}

          <h5 style={heading}>{PAPER_HISTORY_WORDS.copies}</h5>
          {read?.removedFailure ? (
            <p data-testid="contract-paper-history-removed-unread" role="note" style={{ ...muted, margin: '0 0 0.5rem' }}>
              {PAPER_HISTORY_WORDS.removedUnread} {read.removedFailure}
            </p>
          ) : null}
          {page.copies.length === 0 ? (
            onSend ? (
              <EmptyState compact {...emptyWordsWithPress(emptyWords({ kind: 'make', noun: 'copies sent', control: 'Send to…' }), { onPress: onSend })} />
            ) : (
              <EmptyState compact main="No copies sent yet." tail="Send to… on the paper’s row sends the first." />
            )
          ) : (
            <ul data-testid="contract-paper-history-copies" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {page.copies.map((c) => (
                <li key={c.id} style={card}>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                    <strong style={{ fontSize: '0.9rem', overflowWrap: 'anywhere' }}>{c.who}</strong>
                    {c.signer ? <span style={muted}>{c.signer} signs</span> : null}
                    <span
                      style={{
                        ...chip,
                        marginLeft: 'auto',
                        ...(c.removed
                          ? { backgroundColor: 'var(--bg-200)', color: 'var(--text-700)' }
                          : c.state === 'waiting'
                            ? { backgroundColor: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' }
                            : { backgroundColor: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }),
                      }}
                    >
                      {c.stateWords}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.875rem', marginTop: '0.3rem' }}>
                  <ValueLines>
                    {c.sentOn ? (
                      <ValueLine label="Sent">
                        <WorkedOutValue>{c.sentOn}</WorkedOutValue>
                      </ValueLine>
                    ) : null}
                    {c.signedOn ? (
                      <ValueLine label={c.state === 'received' ? 'Received' : 'Signed'}>
                        <WorkedOutValue>{c.signedOn}</WorkedOutValue>
                      </ValueLine>
                    ) : null}
                    {c.removedOn ? (
                      <ValueLine label={c.state === 'waiting' ? 'Taken back' : 'Deleted'}>
                        <WorkedOutValue>{c.removedOn}</WorkedOutValue>
                      </ValueLine>
                    ) : null}
                    <ValueLine label="Carries">{c.versionId ? <WorkedOutValue>{c.wording}</WorkedOutValue> : c.wording}</ValueLine>
                  </ValueLines>
                  </div>
                  {/* The copy's own words, as it went: the one place a copy changed for its send can be read. */}
                  {c.body ? (
                    <div style={{ marginTop: '0.4rem' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <button
                        type="button"
                        aria-expanded={openCopyId === c.id}
                        aria-label={`${openCopyId === c.id ? PAPER_HISTORY_WORDS.closeWords : PAPER_HISTORY_WORDS.openWords} sent to ${c.pressWho}`}
                        onClick={() => setOpenCopyId(openCopyId === c.id ? null : c.id)}
                        style={quietPress}
                      >
                        {openCopyId === c.id ? PAPER_HISTORY_WORDS.closeWords : PAPER_HISTORY_WORDS.openWords}
                      </button>
                      {/* A signed copy's PDF is the one kept for it. A copy that waits is drawn as it went. */}
                      {c.hasPdf ? (
                        <button type="button" aria-label={`${PAPER_HISTORY_WORDS.openPdf} sent to ${c.pressWho}`} onClick={() => void openPdf(c.id, c.state === 'waiting')} disabled={pdfBusyId != null} style={{ ...quietPress, cursor: pdfBusyId != null ? 'not-allowed' : 'pointer' }}>
                          {pdfBusyId === c.id ? 'Opening…' : PAPER_HISTORY_WORDS.openPdf}
                        </button>
                      ) : null}
                      </div>
                      {pdfPlace === 'copies' && pdfDone?.id === c.id ? (
                        <p role="status" style={{ ...muted, margin: '0.4rem 0 0' }}>
                          {pdfDone.words}
                          {/* The link as a press of its own: a browser never holds that back. */}
                          {pdfDone.link ? (
                            <>
                              {' '}
                              <a href={pdfDone.link} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>
                                {PDF_WINDOW_WORDS.openHere}
                              </a>
                            </>
                          ) : null}
                        </p>
                      ) : null}
                      {pdfPlace === 'copies' && pdfRefusal?.id === c.id ? (
                        <p role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.8125rem', margin: '0.4rem 0 0' }}>
                          {pdfRefusal.why}
                        </p>
                      ) : null}
                      {openCopyId === c.id ? (
                        <div data-copy-words style={{ marginTop: '0.6rem', paddingTop: '0.6rem', borderTop: '1px solid var(--border)', fontSize: '0.875rem', lineHeight: 1.5 }}>
                          <ContractBodyDisplay format={c.format} bodyHtml={c.body} scrollStyles={{ maxHeight: 320 }} />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </div>
  )
}

export default ContractPaperHistory
