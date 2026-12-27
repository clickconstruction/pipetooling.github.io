import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ADD_CONTRACT_WORDS, startingPacket } from '../../../lib/contracts/libraryAddContract'
import type { ContractBookTemplate } from '../ContractBookModal'
import { PdfPageCanvas } from './PdfPageCanvas'
import { FormBoxLayer } from './FormBoxLayer'
import { FormBoxInspector } from './FormBoxInspector'
import { FormKindRail } from './FormKindRail'
import {
  buildFillPlan,
  sampleValues,
  validateFormSchema,
  type FormParty,
  type FormRect,
  type FormSchema,
} from '../../../lib/forms/formSchema'
import { OWNER_COLOR, ownerCounts } from '../../../lib/forms/formDetails'
import { fieldKind, placeKind, type FieldKindId } from '../../../lib/forms/formKinds'
import { withoutPaperWords } from '../../../lib/forms/paperToForm'
import { fillFormPdf, readPdfFields, type FormPdfLibLike } from '../../../lib/forms/fillFormPdf'
import {
  duplicateBox,
  mergeDraftedFields,
  moveOrder,
  moveRect,
  parseSchemaJson,
  promoteToDigits,
  removeBox,
  renameBoxKey,
  schemaSummary,
  setRect,
  updateBox,
} from '../../../lib/forms/formStudioState'
import { publishAudienceOptions, publishStartOf } from '../../../lib/forms/formPublishStart'
import { publishFormTemplate, replaceFormTemplatePdf, saveFormTemplate, type BookEntryLite, type FormTemplateRow } from '../../../lib/forms/formTemplateRepo'
import { useHoldsUnsavedWork } from '../../../hooks/useHoldsUnsavedWork'
import { useReloadDraft } from '../../../hooks/useReloadDraft'
import { useNarrowViewport640 } from '../../../hooks/useNarrowViewport640'
import { useConfirmDialog } from '../../../contexts/ConfirmDialogContext'
import { CLOSE_UNSAVED_MARKS } from '../../../lib/documents/uploadedDocument'
import { DRAFT_RESTORED_TOAST, draftStorageKey } from '../../../lib/reloadDraft'
import { formatErrorMessage } from '../../../utils/errorHandling'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../../lib/deadPress'

/**
 * The Form Studio editor (Contract Forms PR 2): the rendered page with the
 * boxes over it, an inspector for the selected box, and a toolbar for adding,
 * importing, previewing, saving, and publishing. Every schema change goes
 * through `formStudioState.ts`, so this file is wiring and layout.
 */

/** Half size is for a phone (punch list #453): a letter page then stands inside a 375 px screen. */
const ZOOMS = [0.5, 0.75, 0.9, 1.1, 1.3, 1.6, 2]
/** The zoom a page opens at when it fits, and the largest the fit picks by itself. */
const OPEN_ZOOM = ZOOMS.indexOf(1.3)
const DOC_TYPES = ['agreement', 'coi', 'w9', 'license', 'other'] as const

export function FormStudioEditor({
  row,
  pdf,
  packets,
  bookEntries,
  onBack,
  onSaved,
  onPdfReplaced,
  backLabel = '‹ Forms',
  plain,
}: {
  row: FormTemplateRow
  pdf: ArrayBuffer
  packets: ContractBookTemplate[]
  bookEntries: BookEntryLite[]
  onBack: () => void
  onSaved: (row: FormTemplateRow) => void
  onPdfReplaced: (row: FormTemplateRow, pdf: ArrayBuffer) => void
  /** The way out, in the words of the door that opened the editor: Documents → Agreements' Upload a document closes it (punch list #453). */
  backLabel?: string
  /**
   * The plain mode (punch list #453): the editor as one step of Documents → Agreements' Upload a document. The
   * revision, the paperwork type and Publish… are left out, the builder's extras wait under **More**, **Save for
   * later** saves and leaves, and the press named here saves and hands the form on to the next step.
   */
  plain?: { doneLabel: string; onDone: (saved: FormTemplateRow) => void }
}) {
  const narrow = useNarrowViewport640()
  const [moreOpen, setMoreOpen] = useState(false)
  const [schema, setSchema] = useState<FormSchema>(row.schema)
  const [name, setName] = useState(row.name)
  const [revision, setRevision] = useState(row.revision_label)
  const [docType, setDocType] = useState(row.doc_type)
  const [dirty, setDirty] = useState(false)
  const confirmDialog = useConfirmDialog()
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [pageNo, setPageNo] = useState(1)
  const [zoomIdx, setZoomIdx] = useState(OPEN_ZOOM)
  const [showSamples, setShowSamples] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // v2.3742: unsaved edits live in a per-tab draft keyed by the template, so the auto-reload
  // may land over them; the gate only waits while something (save, preview, import) runs.
  useHoldsUnsavedWork(busy != null, 'Form Studio editor')
  const draft = useReloadDraft<{ schema: FormSchema; name: string; revision: string; docType: string }>(draftStorageKey('form-studio', row.id))
  useEffect(() => {
    if (dirty) draft.write({ schema, name, revision, docType })
  }, [dirty, schema, name, revision, docType, draft])
  useEffect(() => {
    const d = draft.read()
    if (!d) return
    setSchema(d.schema)
    setName(d.name)
    setRevision(d.revision)
    setDocType(d.docType)
    setDirty(true)
    setNotice(DRAFT_RESTORED_TOAST)
  }, [draft])
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewBoxes, setPreviewBoxes] = useState(true)
  const [jsonOpen, setJsonOpen] = useState<'import' | 'export' | null>(null)
  const [jsonText, setJsonText] = useState('')
  const [publishOpen, setPublishOpen] = useState(false)
  // Finding 518: with more than one packet the pick opens on none, so a form is not published into a packet nobody picked.
  const [publishPacket, setPublishPacket] = useState(startingPacket(packets))
  const [publishDocName, setPublishDocName] = useState(row.name)
  const [publishAudience, setPublishAudience] = useState('sub')
  const [publishVersionDate, setPublishVersionDate] = useState('')
  const [mergeOpen, setMergeOpen] = useState(false)
  const [mergeMask, setMergeMask] = useState('###-##-####')
  const [mergeKey, setMergeKey] = useState('ssn')
  const [mergeLabel, setMergeLabel] = useState('Social Security number')
  // Punch list #452: the rail's state. A pressed kind is armed, and the next press on the page places it there.
  const [placeParty, setPlaceParty] = useState<FormParty>('signer')
  const [armed, setArmed] = useState<FieldKindId | null>(null)
  const replaceInputRef = useRef<HTMLInputElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)

  const scale = ZOOMS[zoomIdx] ?? 1.3
  const firstPageWidth = row.schema.pages[0]?.width ?? 612
  const page = schema.pages[pageNo - 1] ?? { width: 612, height: 792 }
  const values = useMemo(() => sampleValues(schema), [schema])
  const problems = useMemo(() => validateFormSchema(schema), [schema])
  const summary = useMemo(() => schemaSummary(schema), [schema])
  const owners = useMemo(() => ownerCounts(schema), [schema])
  const primaryKey = selectedKeys[selectedKeys.length - 1] ?? null
  const primary = primaryKey ? schema.boxes.find((b) => b.key === primaryKey) ?? null : null
  const myEntry = bookEntries.find((d) => d.form_template_id === row.id) ?? null

  useEffect(() => {
    if (myEntry) {
      // Every value of the library entry is read back (finding 998): the window used to open on sub with no date.
      const start = publishStartOf(myEntry)
      setPublishPacket(start.packet)
      setPublishDocName(start.name)
      if (start.audience) setPublishAudience(start.audience)
      setPublishVersionDate(start.versionDate)
    }
  }, [myEntry])

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  // The rail took a column (punch list #452), so the page opens at the largest zoom that shows its whole width.
  useEffect(() => {
    const room = (stageRef.current?.clientWidth ?? 0) - 26
    if (room <= 0) return
    const fits = ZOOMS.map((z, i) => (firstPageWidth * z <= room ? i : -1)).filter((i) => i >= 0)
    setZoomIdx(fits.length > 0 ? Math.min(OPEN_ZOOM, fits[fits.length - 1]!) : 0)
  }, [firstPageWidth])

  const change = useCallback((next: FormSchema) => {
    setSchema(next)
    setDirty(true)
  }, [])

  // Keyboard: nudge / delete when focus is on the stage (not an input).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      if (armed && e.key === 'Escape') {
        setArmed(null)
        return
      }
      if (selectedKeys.length === 0) return
      const step = e.shiftKey ? 5 : 0.5
      const nudge = (dx: number, dy: number) => {
        e.preventDefault()
        change(selectedKeys.reduce((s, k) => moveRect(s, k, dx, dy), schema))
      }
      if (e.key === 'ArrowLeft') nudge(-step, 0)
      else if (e.key === 'ArrowRight') nudge(step, 0)
      else if (e.key === 'ArrowUp') nudge(0, step)
      else if (e.key === 'ArrowDown') nudge(0, -step)
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        change(selectedKeys.reduce((s, k) => removeBox(s, k), schema))
        setSelectedKeys([])
      } else if (e.key === 'Escape') setSelectedKeys([])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedKeys, schema, change, armed])

  function select(key: string, additive: boolean) {
    setSelectedKeys((prev) => (additive ? (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]) : [key]))
  }

  /** Place the armed kind: at the spot pressed on the page, or in the middle of it. */
  function place(at?: { x: number; y: number }) {
    if (!armed) return
    const r = placeKind(schema, armed, pageNo, placeParty, at)
    change(r.schema)
    setSelectedKeys(r.keys.slice(0, 1))
    setArmed(null)
  }

  async function importPdfFields() {
    setBusy('Reading the PDF…')
    setError(null)
    try {
      const lib = (await import('pdf-lib')) as unknown as FormPdfLibLike
      const info = await readPdfFields(lib, pdf)
      const r = mergeDraftedFields(schema, info.fields, info.pages)
      change(r.schema)
      setNotice(`${r.added} field${r.added === 1 ? '' : 's'} imported as boxes${r.skipped ? `, ${r.skipped} already placed` : ''}.`)
    } catch (e) {
      setError(formatErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function preview() {
    setBusy('Filling the PDF…')
    setError(null)
    try {
      const lib = (await import('pdf-lib')) as unknown as FormPdfLibLike
      const fontkit = (await import('@pdf-lib/fontkit')).default
      let cursive: Uint8Array | null = null
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}fonts/GreatVibes-Regular.ttf`)
        if (res.ok) cursive = new Uint8Array(await res.arrayBuffer())
      } catch {
        cursive = null
      }
      const todayLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date())
      const plan = buildFillPlan(schema, values, { todayLabel, signature: { mode: 'type', text: 'Sample Signer' } })
      const out = await fillFormPdf(lib, pdf, plan, { cursiveFontBytes: cursive, fontkit, debugBoxes: previewBoxes })
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreviewUrl(URL.createObjectURL(new Blob([out.bytes as BlobPart], { type: 'application/pdf' })))
      if (out.skipped.length > 0) setNotice(`Preview skipped ${out.skipped.length} bind(s) the PDF does not have: ${out.skipped.slice(0, 4).join(', ')}${out.skipped.length > 4 ? '…' : ''}`)
    } catch (e) {
      setError(formatErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function save(): Promise<FormTemplateRow | null> {
    setBusy('Saving…')
    setError(null)
    try {
      const saved = await saveFormTemplate(row.id, { name: name.trim() || row.name, revision_label: revision.trim(), doc_type: docType, schema })
      setDirty(false)
      draft.clear()
      onSaved(saved)
      setNotice('Saved.')
      return saved
    } catch (e) {
      setError(formatErrorMessage(e))
      return null
    } finally {
      setBusy(null)
    }
  }

  async function publish() {
    if (problems.length > 0 || !publishPacket || !publishDocName.trim()) return
    const saved = dirty ? await save() : row
    if (!saved) return
    setBusy('Publishing…')
    try {
      const r = await publishFormTemplate({ row: { ...saved, name: name.trim() || saved.name }, packetTemplateId: publishPacket, documentName: publishDocName, audience: publishAudience, versionDate: publishVersionDate.trim() || null, existingEntries: bookEntries })
      onSaved(r.template)
      setPublishOpen(false)
      setNotice(`Published. "${publishDocName.trim()}" is now in the Contract library, in ${packets.find((p) => p.id === publishPacket)?.name ?? 'the packet'}.`)
    } catch (e) {
      setError(formatErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  async function replacePdf(file: File) {
    setBusy('Replacing the PDF…')
    setError(null)
    try {
      const bytes = await file.arrayBuffer()
      const lib = (await import('pdf-lib')) as unknown as FormPdfLibLike
      const info = await readPdfFields(lib, bytes)
      const next = await replaceFormTemplatePdf(row, bytes, info.pages.length)
      // A form drawn from a paper's words stops reading as those words once another PDF stands under its boxes.
      change({ ...withoutPaperWords(schema), pages: info.pages })
      onPdfReplaced(next, bytes)
      setNotice(`PDF replaced (${info.pages.length} page${info.pages.length === 1 ? '' : 's'}, ${info.fields.length} fields). Boxes kept; re-import fields to pick up new ones.`)
    } catch (e) {
      setError(formatErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  function applyImportJson() {
    const parsed = parseSchemaJson(jsonText)
    if (!parsed.ok) {
      setError(parsed.errors.map((e) => (e.key ? `${e.key}: ${e.message}` : e.message)).join(' · '))
      return
    }
    change({ ...parsed.schema, pages: parsed.schema.pages.length > 0 ? parsed.schema.pages : schema.pages })
    setJsonOpen(null)
    setSelectedKeys([])
    setNotice(`Imported ${parsed.schema.boxes.length} boxes.`)
  }

  function doMerge() {
    const r = promoteToDigits(schema, selectedKeys, mergeMask, mergeKey.trim(), mergeLabel.trim() || 'Number')
    if (r.error) {
      setError(r.error)
      return
    }
    change(r.schema)
    setSelectedKeys([mergeKey.trim()])
    setMergeOpen(false)
  }

  // The uploads' marking page asks before it drops marks that are not saved (card #453). The Form Studio's own
  // editor leaves as it did: its draft is kept in the tab and offered on the next open.
  async function back() {
    if (plain && dirty) {
      if (!(await confirmDialog({ ...CLOSE_UNSAVED_MARKS, danger: true }))) return
      draft.clear()
    }
    onBack()
  }

  const canMerge = selectedKeys.length >= 2 && selectedKeys.every((k) => schema.boxes.find((b) => b.key === k)?.type === 'text')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => void back()} style={btn}>
          {backLabel}
        </button>
        <input value={name} onChange={(e) => (setName(e.target.value), setDirty(true))} aria-label="Form name" style={{ ...inp, width: 220, fontWeight: 700 }} />
        {plain ? null : <input value={revision} onChange={(e) => (setRevision(e.target.value), setDirty(true))} aria-label="Revision label" placeholder="Revision, e.g. Rev. March 2024" style={{ ...inp, width: 190 }} />}
        {plain ? null : (
        <select value={docType} onChange={(e) => (setDocType(e.target.value), setDirty(true))} aria-label="Document type" style={{ ...inp, width: 130 }}>
          {DOC_TYPES.map((t) => (
            <option key={t} value={t}>
              {t === 'w9' ? 'W-9' : t === 'coi' ? 'COI' : t}
            </option>
          ))}
        </select>
        )}
        {plain ? null : <span style={{ ...chip, background: row.status === 'published' ? 'var(--bg-green-tint, #e8f3ea)' : 'var(--bg-subtle)', color: row.status === 'published' ? 'var(--text-green-700, #1f7a3a)' : 'var(--text-muted)' }}>{row.status}</span>}
        <span style={{ ...chip, textTransform: 'none', letterSpacing: 0, border: `1px solid ${OWNER_COLOR.signer}`, color: 'var(--text-strong)', background: 'var(--surface)' }} data-owner-count="signer">
          {owners.signer} for the signer
        </span>
        <span style={{ ...chip, textTransform: 'none', letterSpacing: 0, border: `1px solid ${OWNER_COLOR.office}`, color: 'var(--text-strong)', background: 'var(--surface)' }} data-owner-count="ours">
          {owners.office + owners.printed} ours
        </span>
        {dirty ? <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>unsaved changes</span> : null}
        {plain ? (
          <span style={{ marginLeft: 'auto', display: 'flex', gap: '0.4rem' }}>
            <button type="button" onClick={() => void save().then((saved) => (saved ? onBack() : undefined))} disabled={!!busy} style={{ ...btn, fontWeight: 700, ...plainFloor(narrow) }}>
              Save for later
            </button>
            <button
              type="button"
              onClick={() => void save().then((saved) => (saved ? plain.onDone(saved) : undefined))}
              disabled={!!busy || problems.length > 0}
              title={problems.length > 0 ? 'Fix the problems first' : undefined}
              style={problems.length > 0 ? { ...btn, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, fontWeight: 700, cursor: 'not-allowed', ...plainFloor(narrow) } : { ...btn, background: '#2563eb', color: 'white', borderColor: '#2563eb', fontWeight: 700, ...plainFloor(narrow) }}
            >
              {plain.doneLabel}
            </button>
          </span>
        ) : (
        <span style={{ marginLeft: 'auto', display: 'flex', gap: '0.4rem' }}>
          <button type="button" onClick={() => void save()} disabled={!!busy} style={{ ...btn, fontWeight: 700 }}>
            Save
          </button>
          <button type="button" onClick={() => setPublishOpen(true)} disabled={!!busy || problems.length > 0} title={problems.length > 0 ? 'Fix the problems first' : undefined} style={{ ...btn, background: '#1d4ed8', color: '#fff', borderColor: 'transparent', fontWeight: 700 }}>
            {row.status === 'published' ? 'Republish…' : 'Publish…'}
          </button>
        </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', fontSize: '0.8125rem' }}>
        {plain ? (
          <button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)} style={{ ...btn, ...plainFloor(narrow) }}>
            {moreOpen ? 'Less' : 'More'}
          </button>
        ) : null}
        {!plain || moreOpen ? (
        <>
        <button type="button" onClick={() => void importPdfFields()} disabled={!!busy} style={btn} title="Turn the PDF's own fillable fields into boxes (already-placed ones are skipped)">
          Import PDF fields
        </button>
        <button type="button" onClick={() => setMergeOpen(true)} disabled={!canMerge} style={btn} title="Merge the selected text boxes into one masked digits box">
          Merge → digits
        </button>
        <button type="button" onClick={() => (setJsonText(''), setJsonOpen('import'))} style={btn}>
          Import JSON
        </button>
        <button type="button" onClick={() => (setJsonText(JSON.stringify(schema, null, 2)), setJsonOpen('export'))} style={btn}>
          Export JSON
        </button>
        <button type="button" onClick={() => replaceInputRef.current?.click()} disabled={!!busy} style={btn}>
          Replace PDF…
        </button>
        <input ref={replaceInputRef} type="file" accept="application/pdf" hidden onChange={(e) => e.target.files?.[0] && void replacePdf(e.target.files[0])} />
        <span style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 0.25rem' }} />
        <label style={{ display: 'inline-flex', gap: '0.3rem', alignItems: 'center' }}>
          <input type="checkbox" checked={showSamples} onChange={(e) => setShowSamples(e.target.checked)} /> samples
        </label>
        <label style={{ display: 'inline-flex', gap: '0.3rem', alignItems: 'center' }}>
          <input type="checkbox" checked={previewBoxes} onChange={(e) => setPreviewBoxes(e.target.checked)} /> outline boxes in preview
        </label>
        <button type="button" onClick={() => void preview()} disabled={!!busy} style={{ ...btn, fontWeight: 700 }}>
          Preview filled PDF
        </button>
        </>
        ) : null}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: '0.3rem', alignItems: 'center' }}>
          <button type="button" onClick={() => setPageNo((p) => Math.max(1, p - 1))} disabled={pageNo <= 1} style={btn}>
            ‹
          </button>
          <span>
            page {pageNo} / {Math.max(1, schema.pages.length)}
          </span>
          <button type="button" onClick={() => setPageNo((p) => Math.min(schema.pages.length || 1, p + 1))} disabled={pageNo >= schema.pages.length} style={btn}>
            ›
          </button>
          <button type="button" onClick={() => setZoomIdx((z) => Math.max(0, z - 1))} disabled={zoomIdx === 0} style={btn}>
            −
          </button>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{Math.round(scale * 100)}%</span>
          <button type="button" onClick={() => setZoomIdx((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoomIdx === ZOOMS.length - 1} style={btn}>
            +
          </button>
        </span>
      </div>

      {error ? <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-red-700)' }}>{error}</p> : null}
      {notice ? (
        <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
          {notice}{' '}
          <button type="button" onClick={() => setNotice(null)} style={{ ...btn, padding: '0 0.4rem', fontSize: '0.6875rem' }}>
            ok
          </button>
        </p>
      ) : null}
      {busy ? <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{busy}</p> : null}
      {problems.length > 0 ? (
        <div style={{ fontSize: '0.75rem', color: 'var(--text-red-700)', background: 'var(--bg-red-tint, #fbe9e7)', borderRadius: 4, padding: '0.35rem 0.6rem' }}>
          {problems.slice(0, 6).map((p, i) => (
            <div key={i}>
              {p.key ? <code style={{ fontSize: '0.7rem' }}>{p.key}</code> : null} {p.message}
            </div>
          ))}
          {problems.length > 6 ? <div>…and {problems.length - 6} more</div> : null}
        </div>
      ) : null}

      {armed ? (
        <p role="status" style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-strong)', border: `1px solid ${OWNER_COLOR[placeParty === 'office' ? 'office' : 'signer']}`, borderRadius: 6, padding: '0.35rem 0.6rem', background: 'var(--surface)', display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {fieldKind(armed).label} is ready. Press a spot on the page.
          <button type="button" onClick={() => place()} style={btn}>
            Put it in the middle
          </button>
          <button type="button" onClick={() => setArmed(null)} style={btn}>
            Cancel
          </button>
        </p>
      ) : null}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-start' }}>
        <aside data-kind-rail style={{ flex: plain && narrow ? '1 1 100%' : '0 0 184px', border: '1px solid var(--border)', borderRadius: 6, padding: '0.7rem 0.8rem', background: 'var(--bg-subtle)', maxHeight: plain && narrow ? '11.5rem' : '70vh', overflow: 'auto', boxSizing: 'border-box' }}>
          <FormKindRail party={placeParty} armed={armed} onParty={setPlaceParty} onArm={setArmed} />
        </aside>
        <div ref={stageRef} style={{ flex: '1 1 460px', minWidth: 0, boxSizing: 'border-box', cursor: armed ? 'crosshair' : undefined, overflow: 'auto', maxHeight: '70vh', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--bg-subtle)', padding: '0.75rem' }}>
          <div style={{ position: 'relative', width: page.width * scale, height: page.height * scale, margin: '0 auto', boxShadow: '0 1px 4px rgba(0,0,0,.18)' }}>
            <PdfPageCanvas bytes={pdf} page={pageNo} scale={scale} />
            <FormBoxLayer
              schema={schema}
              pageNo={pageNo}
              scale={scale}
              selectedKeys={selectedKeys}
              showSamples={showSamples}
              values={values}
              onSelect={select}
              onChangeRect={(key, rect: FormRect) => change(setRect(schema, key, rect))}
              onBackgroundClick={(at) => (armed ? place(at) : setSelectedKeys([]))}
            />
          </div>
        </div>
        <aside style={{ flex: plain && narrow ? '1 1 100%' : '0 0 280px', boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, padding: '0.7rem 0.8rem', background: 'var(--surface)', maxHeight: '70vh', overflow: 'auto' }}>
          {primary ? (
            <FormBoxInspector
              schema={schema}
              box={primary}
              onPatch={(patch) => change(updateBox(schema, primary.key, patch))}
              onRename={(to) => {
                const r = renameBoxKey(schema, primary.key, to)
                if (r.error) return r.error
                change(r.schema)
                setSelectedKeys([to])
                return null
              }}
              onSchema={change}
              onDelete={() => {
                change(removeBox(schema, primary.key))
                setSelectedKeys([])
              }}
              onDuplicate={() => {
                const r = duplicateBox(schema, primary.key)
                change(r.schema)
                if (r.box) setSelectedKeys([r.box.key])
              }}
              onMoveOrder={(dir) => change(moveOrder(schema, primary.key, dir))}
            />
          ) : (
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              <p style={{ margin: '0 0 0.5rem', fontWeight: 600, color: 'var(--text-strong)' }}>
                {summary.boxes} box{summary.boxes === 1 ? '' : 'es'} · {summary.asked} asked · {summary.sensitive} sensitive · {summary.bound} fill the PDF&rsquo;s fields · {summary.drawn} drawn
              </p>
              <p style={{ margin: '0 0 0.5rem' }}>Press a kind on the left, then press a spot on the page. A box takes the colour of whose it is: orange is the signer’s, blue is ours.</p>
              <p style={{ margin: '0 0 0.5rem' }}>Click a box to inspect it. Drag to move, drag a corner to resize. Shift-click selects several; with two or more text boxes selected, Merge → digits turns them into one masked number (SSN, EIN).</p>
              <p style={{ margin: 0 }}>Import PDF fields places every fillable field the PDF already has. Boxes with a solid border fill those fields by name; dashed boxes are drawn at their position.</p>
              {selectedKeys.length > 1 ? <p style={{ margin: '0.5rem 0 0' }}>{selectedKeys.length} selected.</p> : null}
            </div>
          )}
        </aside>
      </div>

      {previewUrl ? (
        <Modal title="Preview — filled with sample values" onClose={() => setPreviewUrl(null)} wide>
          <iframe title="Filled PDF preview" src={previewUrl} style={{ width: '100%', height: '75vh', border: '1px solid var(--border)', borderRadius: 6 }} />
        </Modal>
      ) : null}

      {jsonOpen ? (
        <Modal title={jsonOpen === 'import' ? 'Import schema JSON' : 'Schema JSON'} onClose={() => setJsonOpen(null)}>
          <textarea value={jsonText} onChange={(e) => setJsonText(e.target.value)} readOnly={jsonOpen === 'export'} spellCheck={false} style={{ ...inp, width: '100%', minHeight: 320, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.75rem' }} />
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem', justifyContent: 'flex-end' }}>
            {jsonOpen === 'export' ? (
              <button type="button" style={btn} onClick={() => void navigator.clipboard?.writeText(jsonText)}>
                Copy
              </button>
            ) : (
              <button type="button" style={{ ...btn, fontWeight: 700 }} onClick={applyImportJson}>
                Replace boxes with this schema
              </button>
            )}
            <button type="button" style={btn} onClick={() => setJsonOpen(null)}>
              Close
            </button>
          </div>
        </Modal>
      ) : null}

      {mergeOpen ? (
        <Modal title="Merge into one digits box" onClose={() => setMergeOpen(false)}>
          <p style={{ margin: '0 0 0.6rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            {selectedKeys.length} boxes selected, left to right → one masked number whose segments fill each PDF field.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
            <label style={{ fontSize: '0.75rem' }}>
              Mask
              <input style={inp} value={mergeMask} onChange={(e) => setMergeMask(e.target.value)} />
            </label>
            <label style={{ fontSize: '0.75rem' }}>
              Key
              <input style={inp} value={mergeKey} onChange={(e) => setMergeKey(e.target.value)} />
            </label>
            <label style={{ fontSize: '0.75rem' }}>
              Label
              <input style={inp} value={mergeLabel} onChange={(e) => setMergeLabel(e.target.value)} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem', justifyContent: 'flex-end' }}>
            <button type="button" style={btn} onClick={() => setMergeOpen(false)}>
              Cancel
            </button>
            <button type="button" style={{ ...btn, fontWeight: 700 }} onClick={doMerge}>
              Merge
            </button>
          </div>
        </Modal>
      ) : null}

      {publishOpen ? (
        <Modal title={myEntry ? 'Republish this form' : 'Publish to the Contract library'} onClose={() => setPublishOpen(false)}>
          <p style={{ margin: '0 0 0.6rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            The form becomes a document in the Contract library. Assigning its packet, sending, and the portal&rsquo;s Sign now all work the way they do for any document; the signer fills this PDF instead of reading text.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <label style={{ fontSize: '0.75rem' }}>
              Packet
              <select style={inp} value={publishPacket} onChange={(e) => setPublishPacket(e.target.value)}>
                {publishPacket === '' ? (
                  <option value="" disabled>
                    {ADD_CONTRACT_WORDS.pickPacket}
                  </option>
                ) : null}
                {packets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ fontSize: '0.75rem' }}>
              Document name
              <input style={inp} value={publishDocName} onChange={(e) => setPublishDocName(e.target.value)} />
            </label>
            <label style={{ fontSize: '0.75rem' }}>
              Audience
              <select style={inp} aria-label="Audience" value={publishAudience} onChange={(e) => setPublishAudience(e.target.value)}>
                {publishAudienceOptions(publishAudience).map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </label>
            <label style={{ fontSize: '0.75rem' }}>
              Version date (optional)
              <input style={inp} type="date" aria-label="Version date" value={publishVersionDate} onChange={(e) => setPublishVersionDate(e.target.value)} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem', justifyContent: 'flex-end' }}>
            <button type="button" style={btn} onClick={() => setPublishOpen(false)}>
              Cancel
            </button>
            <button type="button" style={{ ...btn, fontWeight: 700 }} disabled={!publishPacket || !publishDocName.trim() || !!busy} onClick={() => void publish()}>
              {myEntry ? 'Republish' : 'Publish'}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 760, paddingTop: 'var(--app-top-chrome, 0px)' }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', color: 'var(--text-strong)', borderRadius: 8, padding: '1rem 1.1rem', width: wide ? 'min(96vw, 1000px)' : 'min(92vw, 560px)', maxHeight: 'min(92vh, 100%)', overflow: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
          <h4 style={{ margin: 0, fontSize: '1rem' }}>{title}</h4>
          <button type="button" onClick={onClose} aria-label="Close" style={btn}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** In the plain mode a phone's presses stand a thumb tall. A desk adds nothing. */
const plainFloor = (narrow: boolean): CSSProperties => (narrow ? { minHeight: 44 } : {})
const btn: CSSProperties = { padding: '0.3rem 0.6rem', fontSize: '0.75rem', fontWeight: 600, border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'var(--text-strong)', cursor: 'pointer', fontFamily: 'inherit' }
const inp: CSSProperties = { boxSizing: 'border-box', padding: '0.3rem 0.45rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.8125rem', fontFamily: 'inherit', background: 'var(--surface)', color: 'var(--text-strong)', display: 'block', width: '100%' }
const chip: CSSProperties = { fontSize: '0.6875rem', fontWeight: 700, padding: '0.1rem 0.5rem', borderRadius: 999, textTransform: 'uppercase', letterSpacing: '0.04em' }
