import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useJobDetailModal } from '../../contexts/JobDetailModalContext'
import {
  FIND_DEBOUNCE_MS,
  FIND_MIN_CHARS,
  FIND_WORDS,
  emptyFindWords,
  excerptNote,
  excerptParts,
  findFailedWords,
  foundByWords,
  foundWords,
  groupByHome,
  hitMetaWords,
  homeWords,
  paperChip,
  type FindAFileRead,
} from '../../lib/documents/findAFile'
import { supabaseFindAFileIo, type FindAFileIo } from '../../lib/documents/findAFileIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import { EmptyState } from '../EmptyState'

type State =
  | { kind: 'idle' }
  | { kind: 'searching'; words: string }
  | { kind: 'done'; words: string; read: FindAFileRead; filling?: boolean }
  | { kind: 'failed'; words: string; reason: string }

const card: CSSProperties = { border: '1px solid var(--border)', borderRadius: 10, padding: '0.9rem 1rem', background: 'var(--surface)', display: 'grid', gap: '0.6rem', marginTop: '1.25rem' }
const muted: CSSProperties = { color: 'var(--text-muted)' }
const small: CSSProperties = { fontSize: '0.8125rem' }
const inputStyle: CSSProperties = { font: 'inherit', padding: '0.5rem 0.7rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-base)', width: '100%', maxWidth: '32rem' }
const quiet: CSSProperties = { padding: '0.3rem 0.7rem', fontSize: '0.8125rem', borderRadius: 4, cursor: 'pointer', border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)' }
const linkStyle: CSSProperties = { color: 'var(--text-link)', fontWeight: 600, textDecoration: 'none' }
/** The searched words inside the excerpt (v2.6306): bold on the amber token, the text's own colour. */
/** A hit that is a signed job contract's Drive copy (punch list #377): the chip beside its name. */
const paperChipStyle = (tone: 'green' | 'red'): CSSProperties => ({
  display: 'inline-block',
  marginLeft: '0.45rem',
  fontSize: '0.7rem',
  fontWeight: 600,
  padding: '1px 8px',
  borderRadius: 999,
  whiteSpace: 'nowrap',
  background: tone === 'red' ? 'var(--bg-red-100)' : 'var(--bg-green-tint)',
  color: tone === 'red' ? 'var(--text-red-700)' : 'var(--text-green-700)',
})
const markStyle: CSSProperties = { background: 'var(--bg-amber-100)', color: 'inherit', fontWeight: 700, borderRadius: 3, padding: '0 0.1em' }

/**
 * Find a file (v2.6305): the box on the Documents page's Search tab that searches every job's Drive files by their
 * words. It waits for the typing to pause, asks our own index (`search_file_index`, punch list #240, PR 1) and
 * `drive-link`'s `search` (Drive's own full-text index, which already reads the words inside PDFs and OCR'd scans, scoped
 * to the jobs Shared Drive) at once, shows the index's hits the moment they come and adds Drive's behind them when Drive
 * answers (v2.6369), and lists the hits under the job or bid whose folder holds each, with the folder, the day and the size under the name. A hit opens in Drive; a job's
 * group offers Open the job. Nothing found says so in the empty state; a refusal shows its reason with Try again.
 * Since v2.7649 (punch list #377) a hit that is a signed job contract's Drive copy wears *Signed contract* or *Voided
 * contract*, and offers Open the contract to a role the function sent the record to.
 */
export function FindAFile({
  io = supabaseFindAFileIo,
  debounceMs = FIND_DEBOUNCE_MS,
  onOpenContract,
}: {
  io?: FindAFileIo
  debounceMs?: number
  /** Opens the Contract window on a hit's record (#377). Left out, a hit offers Drive alone. */
  onOpenContract?: (jobId: string, contractId: string) => void
}) {
  const jobModal = useJobDetailModal()
  const [words, setWords] = useState('')
  const [state, setState] = useState<State>({ kind: 'idle' })
  const seq = useRef(0)
  const searchBox = useRef<HTMLInputElement>(null)

  const run = (w: string) => {
    const mine = ++seq.current
    setState({ kind: 'searching', words: w })
    const first = (read: FindAFileRead) => {
      if (seq.current === mine) setState({ kind: 'done', words: w, read, filling: true })
    }
    io.search(w, first).then(
      (read) => {
        if (seq.current === mine) setState({ kind: 'done', words: w, read })
      },
      (e: unknown) => {
        if (seq.current === mine) setState({ kind: 'failed', words: w, reason: formatErrorMessage(e, FIND_WORDS.failed) })
      },
    )
  }

  const edit = (value: string) => {
    // Invalidate both callbacks immediately, including during the next debounce.
    seq.current += 1
    setState({ kind: 'idle' })
    setWords(value)
  }

  useEffect(() => {
    const w = words.trim()
    if (w.length < FIND_MIN_CHARS) return
    const t = setTimeout(() => run(w), debounceMs)
    return () => clearTimeout(t)
    // `run` reads io from props; the effect re-arms on the words alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, debounceMs])

  return (
    <section aria-labelledby="find-a-file-heading" data-find-a-file="" style={card}>
      <h2 id="find-a-file-heading" style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-strong)' }}>
        {FIND_WORDS.title}
      </h2>
      <p style={{ margin: 0, ...small, ...muted }}>{FIND_WORDS.hint}</p>
      <input ref={searchBox} type="search" aria-label={FIND_WORDS.label} placeholder={FIND_WORDS.placeholder} value={words} onChange={(e) => edit(e.target.value)} style={inputStyle} />

      {state.kind === 'searching' ? <p style={{ margin: 0, ...small, ...muted }}>{FIND_WORDS.searching}</p> : null}

      {state.kind === 'failed' ? (
        <p style={{ margin: 0, ...small, color: 'var(--text-red-700)', display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{findFailedWords(state.reason)}</span>
          <button type="button" style={quiet} onClick={() => run(state.words)}>
            {FIND_WORDS.tryAgain}
          </button>
        </p>
      ) : null}

      {state.kind === 'done' && state.read.noRoot ? <p style={{ margin: 0, ...small, color: 'var(--text-amber-800)' }}>{FIND_WORDS.noRoot}</p> : null}

      {state.kind === 'done' && state.read.driveIncomplete ? (
        <p role="status" style={{ margin: 0, ...small, color: 'var(--text-amber-800)' }}>
          {FIND_WORDS.incomplete}{' '}
          <button
            type="button"
            style={quiet}
            onClick={(event) => {
              // Retry disappears. Keep keyboard focus in the search without opening the keyboard on a tap.
              if (event.detail === 0) searchBox.current?.focus()
              run(state.words)
            }}
          >
            {FIND_WORDS.retry}
          </button>
        </p>
      ) : null}

      {state.kind === 'done' && !state.read.noRoot && !state.read.driveIncomplete && state.read.hits.length === 0 ? <EmptyState compact {...emptyFindWords(state.words)} /> : null}

      {state.kind === 'done' && state.read.hits.length > 0 ? (
        <>
          <p data-find-source={state.read.source} style={{ margin: 0, ...small, ...muted }}>
            {foundWords(state.read, state.words)}
          </p>
          {state.filling ? (
            <p data-find-filling="" style={{ margin: 0, ...small, ...muted }}>
              {FIND_WORDS.filling}
            </p>
          ) : null}
          {groupByHome(state.read.hits).map((g) => (
            <div key={g.key} data-find-group={g.key} style={{ display: 'grid', gap: '0.35rem' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-strong)' }}>{homeWords(g.home)}</h3>
                {g.home?.kind === 'job' ? (
                  jobModal ? (
                    <button type="button" style={{ ...linkStyle, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: 'inherit', ...small }} onClick={() => jobModal.openJobDetail({ jobId: g.home!.id })}>
                      {FIND_WORDS.openJob}
                    </button>
                  ) : (
                    <Link to={`/jobs?edit=${g.home.id}`} style={{ ...linkStyle, ...small }}>
                      {FIND_WORDS.openJob}
                    </Link>
                  )
                ) : null}
              </div>
              <ul style={{ margin: 0, padding: '0 0 0 0.85rem', listStyle: 'none', display: 'grid', gap: '0.35rem', borderLeft: '2px solid var(--border)' }}>
                {g.files.map((f) => (
                  <li key={f.id} data-found-file={f.id} style={{ display: 'grid', gap: '0.1rem' }}>
                    <span style={{ overflowWrap: 'anywhere' }}>
                      <a href={f.url} target="_blank" rel="noopener noreferrer" title={FIND_WORDS.openInDrive} style={{ ...linkStyle, fontSize: '0.875rem', fontWeight: 500, overflowWrap: 'anywhere' }}>
                        {f.name}
                      </a>
                      {paperChip(f.paper) ? (
                        <span data-found-paper={f.paper} style={paperChipStyle(paperChip(f.paper)!.tone)}>
                          {paperChip(f.paper)!.words}
                        </span>
                      ) : null}
                    </span>
                    {hitMetaWords(f) ? <span style={{ ...small, ...muted }}>{hitMetaWords(f)}</span> : null}
                    {foundByWords(f.by) ? (
                      <span data-found-by={f.by} style={{ ...small, ...muted, fontStyle: 'italic' }}>
                        {foundByWords(f.by)}
                      </span>
                    ) : null}
                    {f.excerpt ? (
                      <span data-excerpt="" style={{ ...small, color: 'var(--text-700)' }}>
                        {excerptParts(f.excerpt).map((p, i) =>
                          p.mark ? (
                            <mark key={i} style={markStyle}>
                              {p.text}
                            </mark>
                          ) : (
                            <Fragment key={i}>{p.text}</Fragment>
                          ),
                        )}
                      </span>
                    ) : excerptNote(f.excerptWhy) ? (
                      <span style={{ ...small, ...muted, fontStyle: 'italic' }}>{excerptNote(f.excerptWhy)}</span>
                    ) : null}
                    {f.contract && onOpenContract ? (
                      <button
                        type="button"
                        data-open-contract={f.contract.id}
                        style={{ ...linkStyle, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: 'inherit', ...small, justifySelf: 'start' }}
                        onClick={() => onOpenContract(f.contract!.jobId, f.contract!.id)}
                      >
                        {FIND_WORDS.openContract}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      ) : null}
    </section>
  )
}
