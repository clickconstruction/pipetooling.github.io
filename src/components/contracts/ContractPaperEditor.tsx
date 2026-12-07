/**
 * A library paper's editor (punch list #459, step 7): its words, **As the signer reads it** beside them, the paper's
 * facts, what a save changes and the presses that save or leave. Cut whole from `ContractBookModal.tsx`, which still
 * holds every box's value, the save and the words kept on this computer, and hands them in under their own names.
 */
import type { MutableRefObject, RefObject } from 'react'
import { effectiveBookVersionPlainDate } from '../../lib/contractBookVersionDate'
import { type ContractBodyFormat, parseContractBodyFormat } from '../../lib/contractBodyFormat'
import type { ContractBookTemplate, ContractBookTemplateDocument } from '../../lib/contracts/contractsLibraryIo'
import { HELD_SAVE_WORDS, SAVE_NOT_SENT_WORDS } from '../../lib/contracts/heldSave'
import { BODY_FORMAT_HINT, PAPER_FACTS_WORDS, editPacketWords, paperFactsSummary, parseCommaTags } from '../../lib/contracts/libraryAddContract'
import { copyRefusal } from '../../lib/contracts/libraryCopy'
import { LIBRARY_DELETE_PRESS } from '../../lib/contracts/libraryPressName'
import { libraryFormChanges, libraryFormMark, type LibraryFormStart } from '../../lib/contracts/libraryUnsaved'
import { SECRECY_TICK_WORDS, canBeSecrecyPaper, type SecrecyWho } from '../../lib/contracts/secrecyTag'
import { paperFormFields, type TypedPaperWords } from '../../lib/contracts/typedWords'
import type { OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { todayPlainDateInAppTz } from '../../lib/personContractAppliedDate'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { AddABlank } from './AddABlank'
import { BookBodyFormatToggle } from './BookBodyFormatToggle'
import { TemplateTick } from './ContractBookShelfParts'
import { HeldSavePanel } from './LibraryHeldSave'
import { TypedWordsAsideLine, TypedWordsBack, TypedWordsQuietLine } from './LibraryTypedWords'
import { PaperWordsBox } from './PaperWordsBox'
import { PaperWordsWithRead } from './PaperWordsWithRead'
import { SaveChangesNote } from './SaveChangesNote'
import { SecrecyWhoPick } from './SecrecyWhoPick'

/**
 * The lines the words box stands on a phone (finding 704). At a desk's 16 and 18 the box filled the screen there, so
 * **As the signer reads it**, which sits under the box at that width, was a whole screen's scroll below. The box
 * still grows by its corner.
 */
export const PHONE_BOX_ROWS = 8

type Audience = 'staff' | 'customer' | 'sub'

export type ContractPaperEditorProps = {
  /** The paper the form is open on, as the library holds it. */
  row: ContractBookTemplateDocument
  templateById: ReadonlyMap<string, ContractBookTemplate>
  /** A press's name with its paper, and its packet where two papers share a name. */
  pressName: (press: string, row: { document_name: string; template_id: string }) => string
  /** The form itself takes the cursor as it opens. */
  editForm: RefObject<HTMLDivElement>
  narrowViewport: boolean
  canDeleteLibraryEntries: boolean
  saving: boolean
  deleting: boolean
  /** Every box of the form, and what sets it. */
  editDocumentName: string
  setEditDocumentName: (v: string) => void
  editBody: string
  setEditBody: (v: string) => void
  editBookFormat: ContractBodyFormat
  setEditBookFormat: (v: ContractBodyFormat) => void
  editTagsStr: string
  setEditTagsStr: (v: string) => void
  editAudience: Audience
  setEditAudience: (v: Audience) => void
  editSecrecy: boolean
  setEditSecrecy: (v: boolean) => void
  editSecrecyWho: SecrecyWho | null
  setEditSecrecyWho: (v: SecrecyWho | null) => void
  editTemplate: boolean
  setEditTemplate: (v: boolean) => void
  editCanonicalUrl: string
  setEditCanonicalUrl: (v: string) => void
  editVersionDate: string
  setEditVersionDate: (v: string) => void
  editFactsOpen: boolean
  setEditFactsOpen: (v: boolean) => void
  /** What the form opened with and what it holds now, each as one mark, and whether the two differ. */
  formStart: LibraryFormStart | null
  formMark: string | null
  unsaved: boolean
  /** Words kept on this computer: whether this form's may be, what is kept for this paper, and the panel that says a form opened on them. */
  mayKeepWords: boolean
  typedHere: TypedPaperWords | undefined
  typedWords: { signedIn: boolean; refused: boolean }
  broughtBack: { paperId: string; keptAt: string; savedSince: boolean } | null
  setBroughtBack: (v: null) => void
  putTypedWordsAside: () => void
  bringTypedWordsBack: () => void
  /** A save held because the paper was saved again, and a save that did not land. */
  heldSave: ContractBookTemplateDocument | null
  wordsPredatePaper: boolean
  saveFailure: OfflineRecoveryLastError | null
  lastOver: MutableRefObject<string | null>
  /** Whoever is signed in, when a sign-in stands around the form: the retry panel reads it. */
  auth: unknown
  saveEdit: (over?: string | null) => Promise<void>
  keepMineAsCopy: () => void
  setBookEntryDeleteConfirmOpen: (v: boolean) => void
  /** Asks first when the form holds unsaved words, then acts. */
  beforeReplacing: (act: () => void) => void
  leaveEdit: () => void
}

export function ContractPaperEditor({
  row,
  templateById,
  pressName,
  editForm,
  narrowViewport,
  canDeleteLibraryEntries,
  saving,
  deleting,
  editDocumentName,
  setEditDocumentName,
  editBody,
  setEditBody,
  editBookFormat,
  setEditBookFormat,
  editTagsStr,
  setEditTagsStr,
  editAudience,
  setEditAudience,
  editSecrecy,
  setEditSecrecy,
  editSecrecyWho,
  setEditSecrecyWho,
  editTemplate,
  setEditTemplate,
  editCanonicalUrl,
  setEditCanonicalUrl,
  editVersionDate,
  setEditVersionDate,
  editFactsOpen,
  setEditFactsOpen,
  formStart,
  formMark,
  unsaved,
  mayKeepWords,
  typedHere,
  typedWords,
  broughtBack,
  setBroughtBack,
  putTypedWordsAside,
  bringTypedWordsBack,
  heldSave,
  wordsPredatePaper,
  saveFailure,
  lastOver,
  auth,
  saveEdit,
  keepMineAsCopy,
  setBookEntryDeleteConfirmOpen,
  beforeReplacing,
  leaveEdit,
}: ContractPaperEditorProps) {
  return (
    <div ref={editForm} tabIndex={-1} role="group" aria-label={pressName('Edit', row)} data-testid="contract-book-edit-form" style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', outline: 'none' }}>
      {/* The packet is named, never moved, here: the Packets tab sets which packets hold a paper (finding 621f). */}
      <p data-testid="contract-book-edit-packet" style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
        {editPacketWords(templateById.get(row.template_id)?.name).packet ? (
          <>
            Kept in the packet <WorkedOutValue>{editPacketWords(templateById.get(row.template_id)?.name).packet}</WorkedOutValue>.{' '}
          </>
        ) : null}
        {editPacketWords(templateById.get(row.template_id)?.name).where}
      </p>
      {/* The form opened on words kept on this computer: said on top, with the way back to the saved paper. A form ticked as a secrecy paper since keeps nothing, so it offers no putting aside. */}
      {broughtBack?.paperId === row.id && unsaved && mayKeepWords ? (
        <TypedWordsBack
          keptAt={broughtBack.keptAt}
          savedSince={broughtBack.savedSince}
          changes={() => (formStart && formMark != null ? libraryFormChanges(formStart.mark, formMark) : [])}
          onCarryOn={() => {
            setBroughtBack(null)
            document.getElementById('contract-book-edit-library-body')?.focus()
          }}
          onPutAside={putTypedWordsAside}
          disabled={saving || deleting}
        />
      ) : null}
      {mayKeepWords && typedHere?.aside ? <TypedWordsAsideLine aside={typedHere.aside} formUnsaved={unsaved} onBringBack={bringTypedWordsBack} disabled={saving || deleting} /> : null}
      <div>
        <label htmlFor="contract-book-edit-document-name" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>Document name</label>
        <input id="contract-book-edit-document-name"
          type="text"
          value={editDocumentName}
          onChange={(e) => setEditDocumentName(e.target.value)}
          disabled={saving}
          placeholder="e.g. Non-disclosure agreement"
          style={{
            width: '100%',
            padding: '0.5rem',
            border: '1px solid var(--border-strong)',
            borderRadius: 4,
            boxSizing: 'border-box',
          }}
        />
      </div>
      <div>
        <label htmlFor="contract-book-edit-library-body" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>
          Library body
        </label>
        <PaperWordsWithRead body={editBody} format={editBookFormat} name="edit">
          <PaperWordsBox id="contract-book-edit-library-body" value={editBody} onChange={setEditBody} format={editBookFormat} rows={narrowViewport ? PHONE_BOX_ROWS : 18} />
          <AddABlank boxId="contract-book-edit-library-body" body={editBody} format={editBookFormat} onChange={setEditBody} disabled={saving} />
        </PaperWordsWithRead>
      </div>
      <details data-testid="contract-book-edit-facts" open={editFactsOpen} onToggle={(e) => setEditFactsOpen(e.currentTarget.open)} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '0.5rem 0.65rem', background: 'var(--surface)' }}>
        <summary style={{ cursor: 'pointer', fontSize: '0.875rem' }}>
          <span style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{PAPER_FACTS_WORDS.heading}</span>{' '}
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>{paperFactsSummary({ audience: editAudience, tags: parseCommaTags(editTagsStr).length, secrecy: editSecrecy, format: editBookFormat, hasLink: editCanonicalUrl.trim() !== '', hasVersionDate: editVersionDate.trim() !== '', template: editTemplate })}</span>
        </summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '0.65rem' }}>
      <div>
        <label htmlFor="contract-book-edit-canonical-document-url" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>
          Canonical document URL (optional)
        </label>
        <input id="contract-book-edit-canonical-document-url"
          type="url"
          value={editCanonicalUrl}
          onChange={(e) => setEditCanonicalUrl(e.target.value)}
          disabled={saving}
          placeholder="https://… (Doc or PDF)"
          autoComplete="off"
          style={{
            width: '100%',
            padding: '0.5rem',
            border: '1px solid var(--border-strong)',
            borderRadius: 4,
            boxSizing: 'border-box',
            fontSize: '0.875rem',
          }}
        />
      </div>
      <div>
        <label htmlFor="contract-book-edit-tags" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>Tags (comma-separated)</label>
        <input id="contract-book-edit-tags"
          type="text"
          value={editTagsStr}
          onChange={(e) => setEditTagsStr(e.target.value)}
          placeholder="e.g. employment, NDA"
          style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box' }}
        />
      </div>
      <div>
        <label htmlFor="contract-book-edit-audience" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>Audience</label>
        <select id="contract-book-edit-audience" value={editAudience} onChange={(e) => setEditAudience(e.target.value === 'customer' ? 'customer' : e.target.value === 'sub' ? 'sub' : 'staff')} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box', background: 'var(--surface)', color: 'inherit' }}>
          <option value="staff">Staff — packets for people (default)</option>
          <option value="customer">Customer — job-contract terms (Contract Desk)</option>
          <option value="sub">Subs — General Conditions and exhibits every work order references</option>
        </select>
      </div>
      {/* Which papers a secret site can ask for: the office says so here (punch list #439). Never on a customer's contract. */}
      {canBeSecrecyPaper(editAudience) ? (
        <div data-secrecy-tick="edit">
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.875rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={editSecrecy} onChange={(e) => setEditSecrecy(e.target.checked)} aria-label={SECRECY_TICK_WORDS.label} aria-describedby="contract-book-edit-secrecy-hint" style={{ marginTop: '0.2rem' }} />
            <span>
              <span style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{SECRECY_TICK_WORDS.label}</span>
              <span id="contract-book-edit-secrecy-hint" style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{SECRECY_TICK_WORDS.hint}</span>
            </span>
          </label>
          {editSecrecy ? <SecrecyWhoPick form="edit" value={editSecrecyWho} onChange={setEditSecrecyWho} /> : null}
        </div>
      ) : null}
      {/* The shelf holds papers a new one can start from: a form or a paper built from settings is never copied, so it has no tick. */}
      {copyRefusal(row) == null ? <TemplateTick form="edit" checked={editTemplate} onChange={setEditTemplate} /> : null}
      <div>
        <label style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>Version date</label>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div
            role="group"
            aria-label="Version date source"
            style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 6, overflow: 'hidden' }}
          >
            <button
              type="button"
              aria-pressed={!editVersionDate}
              disabled={saving}
              onClick={() => setEditVersionDate('')}
              style={{
                padding: '0.35rem 0.65rem',
                fontSize: '0.75rem',
                border: 'none',
                borderRadius: 0,
                cursor: saving ? 'not-allowed' : 'pointer',
                background: !editVersionDate ? 'var(--bg-blue-tint)' : 'transparent',
                color: !editVersionDate ? 'var(--text-blue-700)' : 'var(--text-muted)',
              }}
            >
              From last edit
            </button>
            <button
              type="button"
              aria-pressed={!!editVersionDate}
              disabled={saving}
              onClick={() => {
                if (editVersionDate) return
                setEditVersionDate(
                  effectiveBookVersionPlainDate({ updated_at: row.updated_at ?? null }) ??
                    todayPlainDateInAppTz(),
                )
              }}
              style={{
                padding: '0.35rem 0.65rem',
                fontSize: '0.75rem',
                border: 'none',
                borderRadius: 0,
                borderLeft: '1px solid var(--border-strong)',
                cursor: saving ? 'not-allowed' : 'pointer',
                background: editVersionDate ? 'var(--bg-blue-tint)' : 'transparent',
                color: editVersionDate ? 'var(--text-blue-700)' : 'var(--text-muted)',
              }}
            >
              Custom date
            </button>
          </div>
          <input
            type="date"
            value={editVersionDate}
            onChange={(e) => setEditVersionDate(e.target.value)}
            disabled={saving || !editVersionDate}
            aria-label="Custom version date"
            style={{ padding: '0.375rem 0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.8125rem' }}
          />
        </div>
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0.35rem 0 0', lineHeight: 1.45 }}>
          {editVersionDate
            ? 'Becomes this document’s official version date everywhere — the People → Contracts pickers and Applied version column. Editing the text won’t move it.'
            : 'The version date follows the last edit to this library entry.'}
        </p>
      </div>
      <div>
        <BookBodyFormatToggle value={editBookFormat} onChange={setEditBookFormat} disabled={saving} />
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>{BODY_FORMAT_HINT}</p>
      </div>
        </div>
      </details>
      {/* What this save changes, before Save: the paragraphs that differ, and who signed the old words (punch list #459, step 4). */}
      {/* After a held save the note reads against the paper as the other save left it: that is what a save over it changes. */}
      <SaveChangesNote paper={{ id: row.id, document_name: row.document_name, book_body_html: (heldSave?.id === row.id ? heldSave : row).book_body_html ?? null, book_body_format: parseContractBodyFormat((heldSave?.id === row.id ? heldSave : row).book_body_format) }} typedBody={editBody} typedFormat={editBookFormat} />
      {/* A save held because the paper was saved again since the form opened: both sets of changes, and what to do. */}
      {heldSave && heldSave.id === row.id ? (
        <HeldSavePanel
          savedAt={heldSave.updated_at ?? null}
          theirs={wordsPredatePaper ? null : () => (formStart ? libraryFormChanges(formStart.mark, libraryFormMark(paperFormFields(heldSave))) : [])}
          mine={() => (formStart && formMark != null ? libraryFormChanges(formStart.mark, formMark) : [])}
          onSaveOver={() => void saveEdit(heldSave.updated_at ?? null)}
          onKeepCopy={copyRefusal(row) == null ? () => keepMineAsCopy() : undefined}
          busy={saving || deleting}
        />
      ) : null}
      {/* A save that did not land: a lost signal offers the press. It is never tried by itself, which would save and close the form under a typist. */}
      {saveFailure && auth ? <OfflineRetryPanel failure={saveFailure} onRetry={() => saveEdit(lastOver.current)} surface="contract-library-save" busy={saving} offlineMessage={SAVE_NOT_SENT_WORDS.offline} /> : null}
      {/* The panel reads who is signed in. Drawn with no sign-in around it, the form still says why. */}
      {saveFailure && !auth ? (
        <p role="alert" style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-red-700)' }}>
          {saveFailure.message}
        </p>
      ) : null}
      {/* The paper is gone (finding 907): the way on is a new paper on these words. */}
      {saveFailure?.message === SAVE_NOT_SENT_WORDS.gone && copyRefusal(row) == null ? (
        <p data-paper-gone style={{ margin: 0, fontSize: '0.875rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
          <span>{SAVE_NOT_SENT_WORDS.goneCopy}</span>
          <button type="button" onClick={() => keepMineAsCopy()} disabled={saving || deleting} style={{ minHeight: 44 }}>
            {HELD_SAVE_WORDS.keepCopy}
          </button>
        </p>
      ) : null}
      {/* Unsaved words are kept on this computer as they are typed: the line says so, and when. */}
      {unsaved && typedWords.signedIn ? <TypedWordsQuietLine keptAt={typedHere?.live?.keptAt ?? null} mayKeep={mayKeepWords} refused={typedWords.refused} /> : null}
      {/* Delete… asks first and stands apart on the left. Cancel and Save, the two that leave the form, stand together (finding 420). */}
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', width: '100%', gap: '0.5rem' }}>
        <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-start' }}>
          {canDeleteLibraryEntries ? (
            <button
              type="button"
              onClick={() => setBookEntryDeleteConfirmOpen(true)}
              disabled={saving || deleting}
              aria-label={pressName(LIBRARY_DELETE_PRESS, row)}
              style={{
                padding: '0.4rem 0.85rem',
                fontWeight: 600,
                border: '1px solid #fecaca',
                borderRadius: 6,
                background: 'var(--bg-red-tint)',
                color: 'var(--text-red-700)',
                cursor: saving || deleting ? 'not-allowed' : 'pointer',
              }}
            >
              {LIBRARY_DELETE_PRESS}
            </button>
          ) : null}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => beforeReplacing(leaveEdit)}
            disabled={saving || deleting}
            style={{
              padding: '0.4rem 0.85rem',
              border: '1px solid var(--border-strong)',
              borderRadius: 6,
              background: 'var(--surface)',
              cursor: saving || deleting ? 'not-allowed' : 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void saveEdit()}
            disabled={saving || deleting}
            style={{
              padding: '0.4rem 0.85rem',
              fontWeight: 600,
              border: 'none',
              borderRadius: 6,
              background: '#2563eb',
              color: '#fff',
              cursor: saving || deleting ? 'not-allowed' : 'pointer',
            }}
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ContractPaperEditor
