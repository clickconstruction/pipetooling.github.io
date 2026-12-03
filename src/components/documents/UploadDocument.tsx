import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { useToastContext } from '../../contexts/ToastContext'
import { paperPressFloor, partyPickerClosePress } from '../../lib/documents/agreementsPhonePress'
import { UPLOAD_ACCEPT, UPLOAD_A_DOCUMENT_LABEL, UPLOAD_HINT, UPLOADED_DOC_TYPE, documentNameFromFile, keepFailureWords, megabytes, ownFieldsLabel, uploadReadWords } from '../../lib/documents/uploadFile'
import { readBookForForms, readUpload, type UploadRead } from '../../lib/documents/uploadFileIo'
import { emptyFormSchema, hasOfficeBoxes, schemaForParty, type FormValues } from '../../lib/forms/formSchema'
import { partyRegions } from '../../lib/forms/formParties'
import type { FillLang } from '../../lib/forms/formFillState'
import { BACK_TO_MARKING_LABEL, CHECK_IT_LABEL, KEEP_AND_SEND_LABEL, LOOK_NOTE, SEE_AS_THEY_WILL_LABEL, UPLOAD_STEPS, documentCheck, otherBookNames, uploadMarkOf, uploadStepIndex, withUploadMark, type CheckLine, type UploadStep } from '../../lib/documents/uploadedDocument'
import { keepUploadedDocument, readUploadedPdfFile } from '../../lib/documents/uploadedDocumentIo'
import { APP_CALENDAR_TZ } from '../../utils/dateUtils'
import { mergeDraftedFields } from '../../lib/forms/formStudioState'
import { createFormTemplate, type BookEntryLite, type FormTemplateRow } from '../../lib/forms/formTemplateRepo'
import type { ContractBookTemplate } from '../../lib/contracts/contractsLibraryIo'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ValueLine, ValueLines, ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { IconPress, type IconPressSize } from '../IconPress'
import { UploadDocumentIcon } from '../icons/AgreementsHeaderIcons'

/**
 * Documents → Agreements, **Upload a document** (punch list #453): someone in the office brings a document of their
 * own to mark the places a recipient fills in. The press opens a window that takes a PDF or a photo of a page, says
 * what it read or why it cannot take the file, and asks for nothing but a name. **Mark the places** keeps the file as
 * a draft form and opens the Form Studio's editor on it, in place: the page, the kinds of field and a field's
 * settings, as People → Contracts → Contract library → Forms opens them.
 *
 * From there it is one window with four steps on a strip: *Upload · Mark the places · Check · Send*. **Check it**
 * saves the marking and reads it back (`documentCheck`): the pages, the places, what the other side must fill, whether
 * a signature is placed, and anything that holds the send. **See it as they will** draws the signer's own page over
 * the document with nothing sent or kept. **Keep it and send…** keeps the document as a paper in the packet *Uploaded
 * documents* and hands its name to the tab's Send a paper, at *Who is it with?*.
 *
 * The app writes nothing until **Mark the places** is pressed. A file the upload turns away keeps nothing.
 */

const ContractFormFill = lazy(() => import('../contracts/formFill/ContractFormFill').then((m) => ({ default: m.ContractFormFill })))
const FormStudioEditor = lazy(() => import('../contracts/formStudio/FormStudioEditor').then((m) => ({ default: m.FormStudioEditor })))

const primary: CSSProperties = { padding: '0.5rem 0.9rem', borderRadius: 6, border: '1px solid #2563eb', background: '#2563eb', color: 'white', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer' }
const deadPress: CSSProperties = { ...primary, background: DEAD_PRESS_FILL, border: '1px solid var(--border-strong)', color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
const quiet: CSSProperties = { padding: '0.45rem 0.8rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer' }
const said: CSSProperties = { margin: 0, padding: '0.5rem 0.65rem', borderRadius: 6, fontSize: '0.8125rem', lineHeight: 1.45, overflowWrap: 'anywhere' }
const small: CSSProperties = { margin: 0, color: 'var(--text-muted)', fontSize: '0.8125rem' }

type Kept = { row: FormTemplateRow; pdf: ArrayBuffer; packets: ContractBookTemplate[]; bookEntries: BookEntryLite[]; photo: boolean }

const TONE: Record<CheckLine['tone'], { mark: string; ink: string; fill: string; said: string }> = {
  ok: { mark: '✓', ink: 'var(--text-green-700)', fill: 'var(--bg-green-tint)', said: 'Right' },
  warn: { mark: '!', ink: 'var(--text-amber-800)', fill: 'var(--bg-amber-tint)', said: 'To know' },
  hold: { mark: '✕', ink: 'var(--text-red-700)', fill: 'var(--bg-red-tint)', said: 'Holds the send' },
}

export function UploadDocument({
  pressStyle,
  iconPress,
  onChanged,
  onSend,
  reopen = null,
  noPress = false,
  openAsk = null,
}: {
  /** The look of the tab's own quiet presses, so this one stands with them. */
  pressStyle?: CSSProperties
  /**
   * The press is the shared icon press at this size, with its name on hover and on keyboard focus (v2.9296):
   * the Agreements bar at a desk.
   */
  iconPress?: IconPressSize
  /** A document was kept or changed: the tab may read again. */
  onChanged?: () => void
  /** A document was kept as a paper: the tab's Send a paper starts on its name, at who it is with. */
  onSend?: (documentName: string) => void
  /** A document the tab's list asked to open again. A new object opens it at the marking. */
  reopen?: { row: FormTemplateRow } | null
  /**
   * Draws no press of its own: a phone's **More** sheet draws the press and closes before the window opens (finding
   * 772). Drawn inside the sheet, this window opened over it and the sheet was still open after.
   */
  noPress?: boolean
  /** With `noPress`: a new object opens the upload window, as this component's own press does. */
  openAsk?: object | null
}) {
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
  const [step, setStep] = useState<UploadStep>('mark')
  const [sending, setSending] = useState(false)
  const [sendFailed, setSendFailed] = useState<string | null>(null)
  /** What is typed on the look at the signer's page. It goes nowhere. */
  const [lookValues, setLookValues] = useState<FormValues>({})
  const [lookLang, setLookLang] = useState<FillLang>('en')
  /** The document's own bytes as an address the signer's page can read. */
  const lookUrl = useMemo(() => (kept && step === 'look' ? URL.createObjectURL(new Blob([kept.pdf], { type: 'application/pdf' })) : null), [kept, step])
  useEffect(() => () => {
    if (lookUrl) URL.revokeObjectURL(lookUrl)
  }, [lookUrl])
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
      // The mark says the form came through this door, so the tab's list holds it, and whether its page is a photo.
      schema = withUploadMark(schema, { file: read.fileName, kind: read.kind })
      const row = await createFormTemplate({ name, revisionLabel: '', docType: UPLOADED_DOC_TYPE, pdf: read.pdf, schema, createdBy: user?.id ?? null })
      setStep('mark')
      setSendFailed(null)
      setLookValues({})
      setKept({ row, pdf: read.pdf, ...book, photo: read.kind === 'photo' })
      close()
      onChanged?.()
    } catch (e) {
      setFailed(keepFailureWords(formatErrorMessage(e, 'The document was not kept.')))
    } finally {
      setKeeping(false)
    }
  }

  // Another press asked for the upload window (`noPress`). Only a new ask opens it: one already there as this is
  // drawn was answered before, by the copy of this window a phone turned on its side put away.
  const askSeen = useRef(openAsk)
  useEffect(() => {
    if (openAsk && openAsk !== askSeen.current) setOpen(true)
    askSeen.current = openAsk
  }, [openAsk])

  // The tab's list asked for a document again: read its file and the Book, and open it at the marking.
  useEffect(() => {
    if (!reopen) return
    let live = true
    Promise.all([readUploadedPdfFile(reopen.row), readBookForForms()]).then(
      ([pdf, book]) => {
        if (!live) return
        setStep('mark')
        setSendFailed(null)
        setLookValues({})
        setKept({ row: reopen.row, pdf, ...book, photo: uploadMarkOf(reopen.row.schema)?.kind === 'photo' })
      },
      (e: unknown) => {
        if (live) showToast(formatErrorMessage(e, 'The document did not open.'), 'error')
      },
    )
    return () => {
      live = false
    }
  }, [reopen, showToast])

  const ready = read?.ok === true && name.trim() !== ''
  const check = useMemo(() => (kept ? documentCheck({ schema: kept.row.schema, name: kept.row.name, photo: kept.photo, bookNames: otherBookNames(kept.bookEntries, kept.row.id) }) : null), [kept])

  function leave(row: FormTemplateRow) {
    setKept(null)
    showToast(`${row.name} is kept. Open it again from Documents you uploaded.`, 'success')
    onChanged?.()
  }

  async function keepAndSend() {
    if (!kept || !check?.canSend || sending) return
    setSending(true)
    setSendFailed(null)
    try {
      const out = await keepUploadedDocument({ row: kept.row, packets: kept.packets, bookEntries: kept.bookEntries })
      setKept(null)
      onChanged?.()
      if (onSend) onSend(out.documentName)
      else showToast(`${out.documentName} is kept. Send it from Send a paper.`, 'success')
    } catch (e) {
      setSendFailed(keepFailureWords(formatErrorMessage(e, 'The document was not kept.')))
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      {noPress ? null : iconPress ? (
        <IconPress icon={<UploadDocumentIcon />} label={UPLOAD_A_DOCUMENT_LABEL} size={iconPress} onClick={() => setOpen(true)} />
      ) : (
        <button type="button" style={{ ...(pressStyle ?? quiet), ...floor }} onClick={() => setOpen(true)}>
          {UPLOAD_A_DOCUMENT_LABEL}
        </button>
      )}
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
        <div role="dialog" aria-modal="true" aria-label={`${kept.row.name}: ${UPLOAD_STEPS[uploadStepIndex(step)]}`} style={{ position: 'fixed', inset: 0, zIndex: 716, background: 'var(--surface)', color: 'var(--text-strong)', overflow: 'auto', boxSizing: 'border-box', padding: 'calc(0.75rem + var(--app-top-chrome, 0px)) 1rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
          <ol aria-label="Steps" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
            {UPLOAD_STEPS.map((label, i) => {
              const at = uploadStepIndex(step)
              const done = i < at
              return (
                <li key={label} aria-current={i === at ? 'step' : undefined} style={{ fontSize: '0.75rem', fontWeight: 700, paddingTop: 5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', borderTop: `3px solid ${done ? '#15803d' : i === at ? '#2563eb' : 'var(--border)'}`, color: done ? 'var(--text-green-700)' : i === at ? 'var(--text-strong)' : 'var(--text-muted)' }}>
                  {done ? '✓ ' : `${i + 1} `}
                  {label}
                </li>
              )
            })}
          </ol>
          {step === 'mark' ? (
            <Suspense fallback={<p style={small}>Opening the page…</p>}>
              <FormStudioEditor
                row={kept.row}
                pdf={kept.pdf}
                packets={kept.packets}
                bookEntries={kept.bookEntries}
                backLabel="‹ Close"
                plain={{
                  doneLabel: CHECK_IT_LABEL,
                  onDone: (row) => {
                    setKept((cur) => (cur ? { ...cur, row } : cur))
                    setSendFailed(null)
                    setStep('check')
                  },
                }}
                onBack={() => leave(kept.row)}
                onSaved={(row) => {
                  setKept((cur) => (cur ? { ...cur, row } : cur))
                  onChanged?.()
                }}
                onPdfReplaced={(row, pdf) => setKept((cur) => (cur ? { ...cur, row, pdf } : cur))}
              />
            </Suspense>
          ) : null}
          {step === 'check' && check ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxWidth: 640, width: '100%', margin: '0 auto' }}>
              <h3 style={{ margin: 0, fontSize: '1.0625rem', overflowWrap: 'anywhere' }}>{kept.row.name}</h3>
              <ul aria-label="The check" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {check.lines.map((line) => (
                  <li key={line.text} data-tone={line.tone} style={{ ...said, display: 'flex', gap: '0.5rem', background: TONE[line.tone].fill, color: TONE[line.tone].ink }}>
                    <span aria-hidden="true" style={{ fontWeight: 700, flex: 'none', width: '1rem', textAlign: 'center' }}>
                      {TONE[line.tone].mark}
                    </span>
                    <span>
                      <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{TONE[line.tone].said}: </span>
                      <ValueSentence text={line.text} />
                    </span>
                  </li>
                ))}
              </ul>
              {sendFailed ? (
                <p role="alert" style={{ ...said, background: 'var(--bg-red-tint)', color: 'var(--text-red-700)' }}>
                  {sendFailed}
                </p>
              ) : null}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="button" style={{ ...quiet, ...floor }} disabled={sending} onClick={() => setStep('mark')}>
                  {BACK_TO_MARKING_LABEL}
                </button>
                <button type="button" style={{ ...quiet, ...floor }} disabled={sending || check.places === 0} onClick={() => setStep('look')}>
                  {SEE_AS_THEY_WILL_LABEL}
                </button>
                <button type="button" style={{ ...(check.canSend && !sending ? primary : deadPress), ...floor }} disabled={!check.canSend || sending} onClick={() => void keepAndSend()}>
                  {sending ? 'Keeping it…' : KEEP_AND_SEND_LABEL}
                </button>
              </div>
              <p style={small}>{check.canSend ? 'Next you pick who it is with. The app sends nothing until you press Send email there.' : 'Mend what holds the send, then check it again.'}</p>
            </div>
          ) : null}
          {step === 'look' && lookUrl ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxWidth: 900, width: '100%', margin: '0 auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <button type="button" style={{ ...quiet, ...floor }} onClick={() => setStep('check')}>
                  ‹ Back to the check
                </button>
                <span style={small}>{LOOK_NOTE}</span>
              </div>
              {/* The signer's page stays light, as it is drawn for them. */}
              <div data-theme="light" style={{ background: 'var(--bg-page, var(--surface))', color: 'var(--text-strong)', borderRadius: 8, padding: '0.75rem' }}>
                <Suspense fallback={<p style={small}>Opening their page…</p>}>
                  <ContractFormFill
                    schema={schemaForParty(kept.row.schema, 'signer')}
                    shadedRegions={hasOfficeBoxes(kept.row.schema) ? partyRegions(kept.row.schema, 'office') : []}
                    templateUrl={lookUrl}
                    values={lookValues}
                    onValuesChange={setLookValues}
                    lang={lookLang}
                    onLangChange={setLookLang}
                    errors={{}}
                    todayLabel={new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: APP_CALENDAR_TZ }).format(new Date())}
                    signature={{ mode: 'type', text: 'Their signature' }}
                  />
                </Suspense>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
