import { Suspense, lazy, useCallback, useEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { useToastContext } from '../../contexts/ToastContext'
import { paperPressFloor, partyPickerClosePress } from '../../lib/documents/agreementsPhonePress'
import { UPLOAD_ACCEPT, UPLOAD_A_DOCUMENT_LABEL, UPLOAD_HINT, UPLOADED_DOC_TYPE, documentNameFromFile, megabytes, ownFieldsLabel, uploadReadWords } from '../../lib/documents/uploadFile'
import { readBookForForms, readUpload, type UploadRead } from '../../lib/documents/uploadFileIo'
import { emptyFormSchema } from '../../lib/forms/formSchema'
import { mergeDraftedFields } from '../../lib/forms/formStudioState'
import { createFormTemplate, type BookEntryLite, type FormTemplateRow } from '../../lib/forms/formTemplateRepo'
import type { ContractBookTemplate } from '../../lib/contracts/contractsLibraryIo'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

/**
 * Documents → Agreements, **Upload a document** (punch list #453): someone in the office brings a document of their
 * own to mark the places a recipient fills in. The press opens a window that takes a PDF or a photo of a page, says
 * what it read or why it cannot take the file, and asks for nothing but a name. **Mark the places** keeps the file as
 * a draft form and opens the Form Studio's editor on it, in place: the page, the kinds of field and a field's
 * settings, as People → Contracts → Contract library → Forms opens them.
 *
 * The app writes nothing until **Mark the places** is pressed. A file the upload turns away keeps nothing.
 */

const FormStudioEditor = lazy(() => import('../contracts/formStudio/FormStudioEditor').then((m) => ({ default: m.FormStudioEditor })))

const primary: CSSProperties = { padding: '0.5rem 0.9rem', borderRadius: 6, border: '1px solid #2563eb', background: '#2563eb', color: 'white', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer' }
const deadPress: CSSProperties = { ...primary, background: DEAD_PRESS_FILL, border: '1px solid var(--border-strong)', color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
const quiet: CSSProperties = { padding: '0.45rem 0.8rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer' }
const said: CSSProperties = { margin: 0, padding: '0.5rem 0.65rem', borderRadius: 6, fontSize: '0.8125rem', lineHeight: 1.45, overflowWrap: 'anywhere' }
const small: CSSProperties = { margin: 0, color: 'var(--text-muted)', fontSize: '0.8125rem' }

type Kept = { row: FormTemplateRow; pdf: ArrayBuffer; packets: ContractBookTemplate[]; bookEntries: BookEntryLite[] }

export function UploadDocument({ pressStyle, onChanged }: { /** The look of the tab's own quiet presses, so this one stands with them. */ pressStyle?: CSSProperties; /** A document was kept or changed: the tab may read again. */ onChanged?: () => void }) {
  const { user } = useAuth()
  const narrow = useNarrowViewport640()
  const floor = paperPressFloor(narrow)
  const { showToast } = useToastContext()
  const [open, setOpen] = useState(false)
  const [reading, setReading] = useState(false)
  const [read, setRead] = useState<UploadRead | null>(null)
  const [name, setName] = useState('')
  const [ownFields, setOwnFields] = useState(true)
  const [over, setOver] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [kept, setKept] = useState<Kept | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  /** The newest pick wins: a slow read of an earlier file never lands over a later one. */
  const pick = useRef(0)
  const isTopmost = useModalStackEntry(open || kept != null)

  const close = useCallback(() => {
    pick.current++
    setOpen(false)
    setRead(null)
    setName('')
    setReading(false)
    setFailed(null)
    setOver(false)
  }, [])

  // Escape closes the upload window. The editor keeps its own Escape, which lets go of an armed kind or a picked box.
  useEffect(() => {
    if (!open || kept) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopmost() && !keeping) close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, kept, keeping, isTopmost, close])

  async function take(file: File | null | undefined) {
    if (!file) return
    const mine = ++pick.current
    setReading(true)
    setFailed(null)
    setRead(null)
    const next = await readUpload(file)
    if (mine !== pick.current) return
    setReading(false)
    setRead(next)
    if (next.ok) {
      setName(documentNameFromFile(next.fileName))
      setOwnFields(true)
    }
  }

  function drop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setOver(false)
    void take(e.dataTransfer.files?.[0])
  }

  async function keep() {
    if (!read?.ok || !name.trim() || keeping) return
    setKeeping(true)
    setFailed(null)
    try {
      let schema = emptyFormSchema(read.pages)
      if (ownFields && read.fields.length > 0) schema = mergeDraftedFields(schema, read.fields, read.pages).schema
      const book = await readBookForForms()
      const row = await createFormTemplate({ name, revisionLabel: '', docType: UPLOADED_DOC_TYPE, pdf: read.pdf, schema, createdBy: user?.id ?? null })
      setKept({ row, pdf: read.pdf, ...book })
      close()
      onChanged?.()
    } catch (e) {
      setFailed(formatErrorMessage(e, 'The document was not kept.'))
    } finally {
      setKeeping(false)
    }
  }

  const ready = read?.ok === true && name.trim() !== ''

  return (
    <>
      <button type="button" style={{ ...(pressStyle ?? quiet), ...floor }} onClick={() => setOpen(true)}>
        {UPLOAD_A_DOCUMENT_LABEL}
      </button>
      {open ? (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 714, paddingTop: 'var(--app-top-chrome, 0px)' }} onClick={() => (keeping ? undefined : close())}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={UPLOAD_A_DOCUMENT_LABEL}
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--surface)', color: 'var(--text-strong)', borderRadius: 8, padding: '1rem 1.1rem', width: 'min(92vw, 460px)', maxHeight: 'min(86vh, 100%)', overflow: 'auto', boxSizing: 'border-box', boxShadow: '0 10px 30px rgba(0,0,0,0.18)', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', lineHeight: 1.35 }}>{UPLOAD_A_DOCUMENT_LABEL}</h3>
              <button type="button" onClick={close} disabled={keeping} aria-label="Close" style={{ padding: '0.1rem 0.3rem', border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.15rem', lineHeight: 1, color: 'var(--text-muted)', flexShrink: 0, ...partyPickerClosePress(narrow) }}>
                ×
              </button>
            </div>
            <p style={small}>Bring a document of your own. Next you mark the places someone else fills in.</p>
            <div
              data-testid="upload-drop"
              onDragOver={(e) => {
                e.preventDefault()
                setOver(true)
              }}
              onDragLeave={() => setOver(false)}
              onDrop={drop}
              style={{ border: `2px dashed ${over ? '#2563eb' : 'var(--border-strong)'}`, borderRadius: 10, padding: '1.1rem 0.8rem', background: 'var(--bg-subtle)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem', textAlign: 'center' }}
            >
              <strong style={{ fontSize: '0.9375rem' }}>Drop a file here</strong>
              <span style={small}>{UPLOAD_HINT}</span>
              <button type="button" style={{ ...quiet, ...floor }} disabled={keeping} onClick={() => fileRef.current?.click()}>
                Choose a file
              </button>
              <input
                ref={fileRef}
                type="file"
                accept={UPLOAD_ACCEPT}
                hidden
                aria-label="Choose a file"
                onChange={(e) => {
                  void take(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
            {reading ? (
              <p role="status" style={small}>
                Reading the file…
              </p>
            ) : null}
            {read && !read.ok ? (
              <p role="alert" style={{ ...said, background: 'var(--bg-red-tint)', color: 'var(--text-red-700)' }}>
                <strong>{read.fileName}</strong>
                <br />
                {read.words} The app kept nothing.
              </p>
            ) : null}
            {read?.ok ? (
              <>
                <p role="status" style={{ ...said, background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }}>
                  <strong>{read.fileName}</strong>
                  <br />
                  {uploadReadWords({ kind: read.kind, pages: read.pages.length, fields: read.fields.length })}
                </p>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                  Name
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={80}
                    placeholder="What you call this document"
                    style={{ boxSizing: 'border-box', width: '100%', padding: '0.5rem 0.6rem', border: '1px solid var(--border-strong)', borderRadius: 6, fontFamily: 'inherit', fontSize: '1rem', background: 'var(--surface)', color: 'var(--text-strong)', ...floor }}
                  />
                </label>
                <ValueLines>
                  <ValueLine label="Pages">
                    <WorkedOutValue>{read.pages.length}</WorkedOutValue>
                  </ValueLine>
                  <ValueLine label="Size">
                    <WorkedOutValue>{megabytes(read.pdf.byteLength)}</WorkedOutValue>
                  </ValueLine>
                </ValueLines>
                {read.fields.length > 0 ? (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', ...floor }}>
                    <input type="checkbox" checked={ownFields} onChange={(e) => setOwnFields(e.target.checked)} />
                    {ownFieldsLabel(read.fields.length)}
                  </label>
                ) : null}
              </>
            ) : null}
            {failed ? (
              <p role="alert" style={{ ...said, background: 'var(--bg-red-tint)', color: 'var(--text-red-700)' }}>
                {failed}
              </p>
            ) : null}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button type="button" style={{ ...(ready && !keeping ? primary : deadPress), ...floor }} disabled={!ready || keeping} onClick={() => void keep()}>
                {keeping ? 'Keeping it…' : 'Mark the places'}
              </button>
              {read?.ok && !name.trim() ? <span style={small}>Type a name for it first.</span> : null}
              {!read?.ok && !reading ? <span style={small}>The app keeps nothing until you press this.</span> : null}
            </div>
          </div>
        </div>
      ) : null}
      {kept ? (
        <div role="dialog" aria-modal="true" aria-label={`Mark the places on ${kept.row.name}`} style={{ position: 'fixed', inset: 0, zIndex: 716, background: 'var(--surface)', color: 'var(--text-strong)', overflow: 'auto', boxSizing: 'border-box', padding: 'calc(0.75rem + var(--app-top-chrome, 0px)) 1rem 1rem' }}>
          <Suspense fallback={<p style={small}>Opening the page…</p>}>
            <FormStudioEditor
              row={kept.row}
              pdf={kept.pdf}
              packets={kept.packets}
              bookEntries={kept.bookEntries}
              backLabel="‹ Close"
              onBack={() => {
                setKept(null)
                showToast(`${kept.row.name} is kept as a draft. Open it again from Contract library, then Forms.`, 'success')
                onChanged?.()
              }}
              onSaved={(row) => {
                setKept((cur) => (cur ? { ...cur, row } : cur))
                // A publish makes the form's Book entry: read the Book again so the editor knows its own entry.
                void readBookForForms()
                  .then((book) => setKept((cur) => (cur ? { ...cur, ...book } : cur)))
                  .catch(() => undefined)
                onChanged?.()
              }}
              onPdfReplaced={(row, pdf) => setKept((cur) => (cur ? { ...cur, row, pdf } : cur))}
            />
          </Suspense>
        </div>
      ) : null}
    </>
  )
}
