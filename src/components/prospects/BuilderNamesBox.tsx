import { useMemo, useState, type CSSProperties } from 'react'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { useToastContext } from '../../contexts/ToastContext'
import {
  FOLD_WORDS,
  findNames,
  foldConfirmWords,
  foldedByWords,
  foldedCountWords,
  leavesWith,
  likelyNames,
  takeBackConfirmWords,
  tiesOfName,
  type NamesBook,
} from '../../lib/research/builderNames'
import { recordBuilderNameAnswers } from '../../lib/research/builderNamesIo'
import { FILED_UNDER_MISSING, filedCountsWords, filedOnWords, filedUnderWords, type FiledName } from '../../lib/research/builderProfile'
import { builderName, type BuilderRow, type FoldedName } from '../../lib/research/permitBuilders'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

/**
 * A company's profile, the box Filed under (punch list #465, step 6): every spelling on the page's permits
 * with its count, the names a person folded in with who and when and **Take back** on each, and the press
 * that folds in a name the page missed. The press offers the names on the list that look like this one, and a
 * search of the list for any other. Each answer is one row appended to `builder_name_answers`; the rules and
 * the words are `builderNames.ts`.
 */
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.78rem' }
const line: CSSProperties = { display: 'flex', gap: 10, justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', padding: '5px 0', borderTop: '1px solid var(--border)' }
const press: CSSProperties = { background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 8, padding: '4px 10px', fontSize: '0.78rem', cursor: 'pointer', fontFamily: 'inherit' }
const card: CSSProperties = { border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', padding: '12px 14px' }
const heading: CSSProperties = { margin: '0 0 6px', fontSize: '0.875rem', fontWeight: 600 }

type Offered = Pick<FoldedName, 'key' | 'name' | 'permits' | 'open'>

export function BuilderNamesBox({
  row,
  rows,
  spellings,
  names,
  people,
  todayYmd,
  isMobile,
  onChanged,
}: {
  row: BuilderRow
  /** The Builders list as read, one row a company: where another name is looked for. */
  rows: readonly BuilderRow[]
  /** Every spelling on the page's permits. */
  spellings: readonly FiledName[]
  /** The names a person folded together. `ready` is false before the table is read, and the press stays off. */
  names: { book: NamesBook; ready: boolean; reload: () => void }
  /** The people who answer, by id. Null before they are read. */
  people: ReadonlyMap<string, string> | null
  todayYmd: string
  isMobile: boolean
  /** An answer was saved: the list reads its names again. */
  onChanged?: () => void
}) {
  const confirmDialog = useConfirmDialog()
  const { showToast } = useToastContext()
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const name = builderName(row)
  const spellingsWords = filedUnderWords(spellings)
  // What the counts below are counts of, and the list's own count when it is more (finding 1032).
  const countsWords = filedCountsWords(spellings, row.permits)
  const folded = row.folded ?? []
  const likely = useMemo(() => (adding ? likelyNames(row, rows, names.book) : []), [adding, row, rows, names.book])
  const found = useMemo(() => (adding ? findNames(query, row, rows).filter((f) => !likely.some((l) => l.key === f.key)) : []), [adding, query, row, rows, likely])
  const who = people ?? new Map<string, string>()
  const tall = isMobile ? 44 : 30

  // Nothing to list and no press to offer: the box is not drawn.
  if (!spellingsWords && folded.length === 0 && !names.ready) return null

  const write = async (key: string, said: string, inputs: Parameters<typeof recordBuilderNameAnswers>[0]) => {
    setBusy(key)
    try {
      await recordBuilderNameAnswers(inputs)
      showToast(said, 'success')
      names.reload()
      onChanged?.()
    } catch (e) {
      showToast(formatErrorMessage(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  const foldIn = async (other: Offered) => {
    const words = foldConfirmWords(name, other)
    if (!(await confirmDialog({ title: words.title, message: words.body, confirmLabel: words.confirmLabel }))) return
    await write(other.key, FOLD_WORDS.folded(other.name), [{ builderKey: row.key, otherKey: other.key, answer: 'same', name, otherName: other.name }])
  }

  const keepApart = (other: Offered) => write(other.key, FOLD_WORDS.apart(other.name), [{ builderKey: row.key, otherKey: other.key, answer: 'not_same', name, otherName: other.name }])

  const takeBack = async (f: FoldedName) => {
    const others = leavesWith(names.book, row.key, f.key)
      .filter((k) => k !== f.key)
      .map((k) => folded.find((x) => x.key === k)?.name ?? names.book.names.get(k) ?? k)
    const words = takeBackConfirmWords(name, f.name, others)
    if (!(await confirmDialog({ title: words.title, message: words.body, confirmLabel: words.confirmLabel }))) return
    // Every tie of the name that stands is undone, each on its own pair.
    await write(
      f.key,
      FOLD_WORDS.tookBack(f.name),
      tiesOfName(names.book, f.key).map((t) => {
        const otherKey = t.a === f.key ? t.b : t.a
        return { builderKey: otherKey, otherKey: f.key, answer: 'taken_back' as const, name: names.book.names.get(otherKey) ?? (otherKey === row.key ? name : otherKey), otherName: f.name }
      }),
    )
  }

  const offer = (o: Offered, why: string | null, withNo: boolean) => (
    <div key={o.key} data-fold-offer={o.key} style={line}>
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        {o.name}
        <span style={muted}>
          {' · '}
          <ValueSentence text={foldedCountWords(o)} />
          {why ? ` · ${why}` : ''}
        </span>
      </span>
      <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" disabled={busy != null} onClick={() => void foldIn(o)} style={{ ...press, minHeight: tall }}>
          {FOLD_WORDS.same}
        </button>
        {withNo && (
          <button type="button" disabled={busy != null} onClick={() => void keepApart(o)} style={{ ...press, minHeight: tall }}>
            {FOLD_WORDS.notThem}
          </button>
        )}
      </span>
    </div>
  )

  return (
    <section aria-label="Filed under" style={card}>
      <h3 style={heading}>Filed under</h3>
      {spellingsWords && (
        <>
          <div style={{ ...muted, marginBottom: 6 }}>
            <ValueSentence text={spellingsWords} />
            {countsWords && (
              <div data-profile-filed-counts>
                <ValueSentence text={countsWords} />
              </div>
            )}
          </div>
          <div style={{ fontSize: '0.8125rem' }}>
            {spellings.map((f) => (
              <div key={f.name} data-profile-filed-under={f.name} style={{ ...line, flexWrap: 'nowrap' }}>
                <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  {f.name}
                  {f.own && <span style={muted}> · this page’s name</span>}
                </span>
                {/* The counts sit in a column at the right, so the eye can run down them. */}
                <span style={{ whiteSpace: 'nowrap' }}>
                  <ValueSentence text={filedOnWords(f.permits)} />
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {folded.length > 0 && (
        <div style={{ fontSize: '0.8125rem', marginTop: spellingsWords ? 10 : 0 }}>
          <div style={{ ...muted, marginBottom: 4 }}>{FOLD_WORDS.byWord}</div>
          {folded.map((f) => {
            const by = foldedByWords(names.book, f.key, todayYmd, who)
            return (
              <div key={f.key} data-profile-folded-name={f.key} style={line}>
                <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  {f.name}
                  <span style={muted}>
                    {' · '}
                    <ValueSentence text={foldedCountWords(f)} />
                    {by && (
                      <>
                        {' · '}
                        <ValueSentence text={by} />
                      </>
                    )}
                  </span>
                </span>
                {names.ready && (
                  <button type="button" disabled={busy != null} onClick={() => void takeBack(f)} aria-label={`${FOLD_WORDS.takeBack} ${f.name}`} style={{ ...press, minHeight: tall }}>
                    {FOLD_WORDS.takeBack}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      <div style={{ ...muted, marginTop: 6 }}>{names.ready ? FOLD_WORDS.hint : FILED_UNDER_MISSING}</div>

      {names.ready && !adding && (
        <button type="button" onClick={() => setAdding(true)} style={{ ...press, minHeight: tall, marginTop: 8 }}>
          {FOLD_WORDS.press}
        </button>
      )}

      {names.ready && adding && (
        <div data-fold-panel style={{ marginTop: 8, fontSize: '0.8125rem' }}>
          {likely.length > 0 && (
            <>
              <div style={{ ...muted, marginBottom: 4 }}>{FOLD_WORDS.likely}</div>
              {likely.map((l) => offer(l, l.likeness.words, true))}
            </>
          )}
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={FOLD_WORDS.search}
            aria-label={FOLD_WORDS.search}
            style={{ width: '100%', boxSizing: 'border-box', marginTop: 8, padding: '6px 10px', minHeight: tall, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)', fontSize: '0.8125rem', fontFamily: 'inherit' }}
          />
          {found.map((f) => offer(f, null, false))}
          {query.trim() !== '' && found.length === 0 && <div style={{ ...muted, marginTop: 6 }}>{FOLD_WORDS.none}</div>}
          <button
            type="button"
            onClick={() => {
              setAdding(false)
              setQuery('')
            }}
            style={{ ...press, minHeight: tall, marginTop: 8 }}
          >
            {FOLD_WORDS.done}
          </button>
        </div>
      )}
    </section>
  )
}
