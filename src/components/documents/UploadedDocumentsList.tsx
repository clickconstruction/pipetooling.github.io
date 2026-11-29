import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { paperPressFloor } from '../../lib/documents/agreementsPhonePress'
import { DELETE_DRAFT_LABEL, SEND_TO_LABEL, UPLOADED_LIST_TITLE, deleteDraftConfirm, uploadedLines, uploadedListOpens, type UploadedChip, type UploadedCopy } from '../../lib/documents/uploadedDocument'
import { deleteUploadedDraft, keepUploadedDocument, readUploadedDocuments } from '../../lib/documents/uploadedDocumentIo'
import type { BookEntryLite, FormTemplateRow } from '../../lib/forms/formTemplateRepo'
import type { ContractBookTemplate } from '../../lib/contracts/contractsLibraryIo'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { calendarYmdInAppTzFromIso, formatWorkDateYmdMonthDayShort } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

/**
 * Documents → Agreements, **Documents you uploaded** (punch list #453): what the office brought in through Upload a
 * document, newest first, with where each one stands. A draft reads *Draft* with what holds it, or *Ready to send*. A
 * kept document counts its copies, *Out with 2* and *Signed by 3*. **Open** goes back to the marking, **Send to…**
 * starts Send a paper on the document, keeping a draft as a paper on the way, and a draft nobody was sent can be
 * deleted. Each copy that goes out is a line on the ledger under this list, as any paper is.
 *
 * The list draws nothing while it holds nothing: the press above it is how the first document comes in.
 */

const quiet: CSSProperties = { padding: '0.35rem 0.7rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer' }
const dead: CSSProperties = { ...quiet, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
const CHIP: Record<UploadedChip['tone'], CSSProperties> = {
  green: { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' },
  amber: { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' },
  grey: { background: 'var(--bg-subtle)', color: 'var(--text-muted)' },
}

type Read = { rows: FormTemplateRow[]; copies: UploadedCopy[]; packets: ContractBookTemplate[]; bookEntries: BookEntryLite[] }

export function UploadedDocumentsList({
  version,
  onOpen,
  onSend,
  onChanged,
}: {
  /** A new number reads the list again: the tab bumps it when a document is kept or changed. */
  version: number
  /** Open a document at the marking. */
  onOpen: (row: FormTemplateRow) => void
  /** Start Send a paper on a kept document's name. */
  onSend: (documentName: string) => void
  /** A document was kept or deleted here: the tab's own list may read again. */
  onChanged?: () => void
}) {
  const narrow = useNarrowViewport640()
  const floor = paperPressFloor(narrow)
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const [read, setRead] = useState<Read | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  /** Null until the person folds or unfolds it: until then the list opens while a document still needs the office. */
  const [folded, setFolded] = useState<boolean | null>(null)
  const [again, setAgain] = useState(0)
  const live = useRef(0)

  const load = useCallback(async () => {
    const mine = ++live.current
    try {
      const next = await readUploadedDocuments()
      if (mine !== live.current) return
      setRead(next)
      setFailed(null)
    } catch (e) {
      if (mine === live.current) setFailed(formatErrorMessage(e, 'The documents you uploaded did not read.'))
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load, version, again])

  const lines = useMemo(
    () => (read ? uploadedLines({ rows: read.rows, copies: read.copies, bookEntries: read.bookEntries, dayOf: (iso) => formatWorkDateYmdMonthDayShort(calendarYmdInAppTzFromIso(iso)) }) : []),
    [read],
  )
  const rowOf = (id: string) => read?.rows.find((r) => r.id === id) ?? null

  async function send(id: string) {
    const row = rowOf(id)
    const line = lines.find((l) => l.id === id)
    if (!row || !line?.canSend || !read || busy) return
    if (line.kept) return onSend(row.name.trim())
    setBusy(id)
    try {
      const out = await keepUploadedDocument({ row, packets: read.packets, bookEntries: read.bookEntries })
      onChanged?.()
      setAgain((n) => n + 1)
      onSend(out.documentName)
    } catch (e) {
      showToast(formatErrorMessage(e, 'The document was not kept.'), 'error')
    } finally {
      setBusy(null)
    }
  }

  async function remove(id: string) {
    const row = rowOf(id)
    if (!row || busy) return
    const ok = await confirmDialog({ ...deleteDraftConfirm(row.name), danger: true })
    if (!ok) return
    setBusy(id)
    try {
      await deleteUploadedDraft(row)
      showToast(`${row.name} is deleted.`, 'success')
      onChanged?.()
      setAgain((n) => n + 1)
    } catch (e) {
      showToast(formatErrorMessage(e, 'The document was not deleted.'), 'error')
    } finally {
      setBusy(null)
    }
  }

  if (failed) {
    return (
      <p role="alert" style={{ margin: '0 0 0.75rem', fontSize: '0.8125rem', color: 'var(--text-red-700)', display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
        {failed}
        <button type="button" style={{ ...quiet, ...floor }} onClick={() => setAgain((n) => n + 1)}>
          Retry
        </button>
      </p>
    )
  }
  if (lines.length === 0) return null
  const open = folded == null ? uploadedListOpens(lines) : !folded

  return (
    <section aria-label={UPLOADED_LIST_TITLE} data-testid="uploaded-documents" style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', margin: '0 0 0.9rem' }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setFolded(open)}
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '100%', padding: '0.55rem 0.75rem', border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-strong)', textAlign: 'left', ...floor }}
      >
        <span aria-hidden="true" style={{ color: 'var(--text-muted)', width: '0.8rem' }}>
          {open ? '▾' : '▸'}
        </span>
        {UPLOADED_LIST_TITLE}
        <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{lines.length}</span>
      </button>
      {open ? (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {lines.map((line) => {
            const row = rowOf(line.id)
            const mine = busy === line.id
            return (
              <li key={line.id} data-uploaded={line.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem 0.6rem', flexWrap: 'wrap', padding: '0.55rem 0.75rem', borderTop: '1px solid var(--border)', fontSize: '0.8125rem' }}>
                <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                  <div style={{ fontWeight: 700, color: 'var(--text-strong)', fontSize: '0.875rem', overflowWrap: 'anywhere' }}>{line.name}</div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    <ValueSentence text={line.facts} />
                  </div>
                  {line.sendHold ? (
                    <div data-hold style={{ color: 'var(--text-muted)', marginTop: 2 }}>
                      <ValueSentence text={line.sendHold} />
                    </div>
                  ) : null}
                </div>
                {line.chips.map((chip) => (
                  <span key={chip.text} data-chip={chip.tone} style={{ ...CHIP[chip.tone], fontSize: '0.6875rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: 999, whiteSpace: 'nowrap' }}>
                    {chip.text}
                  </span>
                ))}
                <button type="button" style={{ ...quiet, ...floor }} disabled={!row || busy != null} onClick={() => row && onOpen(row)}>
                  Open
                </button>
                <button type="button" style={{ ...(line.canSend && !mine ? quiet : dead), ...floor }} disabled={!line.canSend || busy != null} title={line.canSend ? undefined : 'Open it and mend what holds the send'} onClick={() => void send(line.id)}>
                  {mine ? 'Keeping it…' : SEND_TO_LABEL}
                </button>
                {line.canDelete ? (
                  <button type="button" style={{ ...quiet, color: 'var(--text-red-700)', ...floor }} disabled={busy != null} onClick={() => void remove(line.id)}>
                    {DELETE_DRAFT_LABEL}
                  </button>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}
