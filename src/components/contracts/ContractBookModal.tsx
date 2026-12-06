import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useNarrowViewport660 } from '../../hooks/useNarrowViewport660'
import { useWindowCursor } from '../../hooks/useWindowCursor'
import { NO_PACKETS_WORDS } from '../../lib/contracts/contractLibraryWords'
import { addABlankListIsOpen } from '../../lib/contracts/addABlank'
import { SECRECY_TICK_WORDS, SECRECY_WHO_WORDS, canBeSecrecyPaper, isSecrecyPaper, parseSecrecyWho, secrecyWho, tagsForSave, tagsWithoutSecrecy, type SecrecyWho } from '../../lib/contracts/secrecyTag'
import { SecrecyWhoPick } from './SecrecyWhoPick'
import { keptRowWords, tagsWithoutKept, withKeptTags } from '../../lib/contracts/keptPaper'
import { copiedFromId, tagsWithoutCopyOf, withCopyOfTag } from '../../lib/contracts/copyOfTag'
import { LIBRARY_DELETE_PRESS, libraryPressName, paperNameKey, repeatedPaperNames } from '../../lib/contracts/libraryPressName'
import { ADD_CONTRACT_WORDS, BODY_FORMAT_HINT, NEW_PACKET, NEW_PAPER_FORMAT, PAPER_FACTS_WORDS, addContractRefusal, editPacketWords, libraryDeleteStaysWords, librarySavedWords, paperFactsSummary, startingPacket } from '../../lib/contracts/libraryAddContract'
import { MAKE_A_COPY_PRESS, SAVE_AND_SEND_PRESS, copyDraft, copyDraftFromVersion, copyRefusal, type CopyFromVersion, libraryPapersMatching, libraryShowsFind, saveAndSendRefusal } from '../../lib/contracts/libraryCopy'
import { CopyFormLead, LibraryFindBox, LibraryFindEmpty } from './ContractBookCopyParts'
import { KEPT_THROUGH_A_START, TEMPLATE_WORDS, isTemplatePaper, madeFromWords, shelfCounts, shelfList, startedCount, tagsWithoutTemplate, withTemplateTag, type ShelfFilter } from '../../lib/contracts/templateShelf'
import { ShelfFilterPresses, ShelfHeading, StartFormLead, StartFromRow, StartFromThisPress, TemplateRowNote, TemplateTick } from './ContractBookShelfParts'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { PAPER_HISTORY_PRESS } from '../../lib/contracts/paperHistory'
import { ContractPaperHistory } from './ContractPaperHistory'
import { useToastContext } from '../../contexts/ToastContext'
import { EmptyState } from '../EmptyState'
import { IconPress } from '../IconPress'
import { EditPencilIcon, LoadIntoFormIcon, MakeACopyIcon, PaperHistoryIcon, PreviewInNewTabIcon, ViewWordsIcon } from '../icons/LibraryRowIcons'
import {
  bookVersionDateIsCustom,
  effectiveBookVersionLabel,
  effectiveBookVersionPlainDate,
} from '../../lib/contractBookVersionDate'
import { todayPlainDateInAppTz } from '../../lib/personContractAppliedDate'
import { supabase } from '../../lib/supabase'
import { withSupabaseRetry, formatErrorMessage } from '@/utils/errorHandling'
import {
  type ContractBodyFormat,
  contractBodyHasRenderableDisplay,
  normalizeContractBodyForSave,
  parseContractBodyFormat,
} from '../../lib/contractBodyFormat'
import { CONTRACT_PREVIEW_WORDS, openContractBookEntryPreview } from '../../lib/contractBookPreview'
import { ContractBodyDisplay } from './ContractBodyDisplay'
import { PaperWordsWithRead } from './PaperWordsWithRead'
import { AddABlank } from './AddABlank'
import { PaperWordsBox } from './PaperWordsBox'
import { useLibraryCloseAsk } from './LibraryCloseAsk'
import { libraryFormChangedOnly, libraryFormChanges, libraryFormMark, libraryFormUnsaved, type LibraryFormChange, type LibraryFormFields, type LibraryFormStart } from '../../lib/contracts/libraryUnsaved'
import { SaveChangesNote } from './SaveChangesNote'
import { useOptionalAuth } from '../../hooks/useAuth'
import { paperFormFields, paperSavedSince, wordsMayBeKept, wordsToOpenOn } from '../../lib/contracts/typedWords'
import { TypedWordsAsideLine, TypedWordsBack, TypedWordsQuietLine, TypedWordsRowNote } from './LibraryTypedWords'
import { useLibraryTypedWords } from './useLibraryTypedWords'
import { HELD_SAVE_WORDS, SAVE_NOT_SENT_WORDS, savePaperGone, saveVerdict } from '../../lib/contracts/heldSave'
import { HeldSavePanel } from './LibraryHeldSave'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { CONTRACT_BOOK_COLUMNS } from '../../lib/contracts/contractsLibraryIo'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { SKY_UNDER_WORDS, WORDS_ON_SKY } from '../../lib/skyUnderWords'
// On a line of its own, apart from the kept-paper import above: another change in flight adds an import right under that one.
import { tagsAfterLibraryEdit } from '../../lib/contracts/keptPaper'
import type { ContractBookTemplate, ContractBookTemplateDocument } from '../../lib/contracts/contractsLibraryIo'

/** A book's templates and their documents. The types live in `src/lib/contracts/contractsLibraryIo.ts`, beside the read that loads them (punch list #434). */
export type { ContractBookTemplate, ContractBookTemplateDocument }

type ContractBookModalProps = {
  open: boolean
  onClose: () => void
  templates: ContractBookTemplate[]
  templateDocuments: ContractBookTemplateDocument[]
  onSaved: () => void
  /** When set (e.g. from People “Add document”), rows offer “Load into form” to copy library body into the parent form. */
  onPickEntry?: (entry: ContractBookTemplateDocument) => void
  /** When false, library entry Delete is hidden (e.g. People Contracts assistants). Default true. */
  canDeleteLibraryEntries?: boolean
  /** Render only the content (no overlay/title/Close) — the Contract library modal's Documents tab (v2.1411). */
  embedded?: boolean
  /** Document name → people with a copy; renders "sent to N people" on each entry (v2.1411). */
  sentCountByDocName?: ReadonlyMap<string, number>
  /** Document name → companies with a copy (finding 620): the delete confirm counts them beside the people. */
  companyHoldersByDocName?: ReadonlyMap<string, number>
  /** Per-entry "Send to…" quick-send hook (v2.1411). */
  onQuickSend?: (documentName: string) => void
  /**
   * Opens the window's Packets tab (punch list #439). A paper is kept in a packet, so with no packet there is no
   * **Add Contract** here: the line that says so then offers the press to the tab where a packet is made.
   */
  onOpenPackets?: () => void
  /**
   * Told when a paper's own page stands in place of the list, and when the list is back, so the window around the
   * library puts away what belongs to the list (a walk of 2026-11-29: *Outside the library* drew under the page).
   */
  onPaperPage?: (open: boolean) => void
  /**
   * Told when the Add or Edit form holds words that are not saved, and when it no longer does (finding 755), so the
   * window around the library asks before it closes. `lost` reads what the form would lose, for that ask to list
   * (finding 793): it is read at the press, never kept from a draw. `forget` drops the words the form kept on this
   * computer (punch list #459, step 5): the ask calls it on **Close without saving**.
   */
  onUnsaved?: (held: boolean, lost: () => LibraryFormChange[], forget?: () => void) => void
  /**
   * The window round the library's own ask (finding 757). A press here that would replace a changed form, **Edit**
   * or **Make a copy** on another row or **Add Contract**, goes through it, so the one window asks for the tab
   * presses and for these. Opened by itself, this window asks with its own. The form's own **Cancel** goes through
   * it too (finding 793).
   */
  askBefore?: (act: () => void) => void
}

/** The Add form's heading, and its name for a screen reader when the form takes the cursor. */
const ADD_FORM_NAME = 'New library entry'
/**
 * The lines the words box stands on a phone (finding 704). At a desk's 16 and 18 the box filled the screen there, so
 * **As the signer reads it**, which sits under the box at that width, was a whole screen's scroll below. The box
 * still grows by its corner.
 */
const PHONE_BOX_ROWS = 8

const badgeStyle: CSSProperties = {
  fontSize: '0.7rem',
  padding: '0.15rem 0.4rem',
  borderRadius: 4,
  backgroundColor: 'var(--bg-200)',
  color: 'var(--text-700)',
  fontWeight: 500,
}

function parseCommaTags(tagsStr: string): string[] {
  return tagsStr
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function BookBodyFormatToggle({
  value,
  onChange,
  disabled,
}: {
  value: ContractBodyFormat
  onChange: (v: ContractBodyFormat) => void
  disabled?: boolean
}) {
  const btn = (active: boolean) =>
    ({
      padding: '0.25rem 0.55rem',
      fontSize: '0.75rem',
      fontWeight: 600,
      border: '1px solid var(--border-strong)',
      borderRadius: 6,
      background: active ? 'var(--bg-blue-tint)' : 'var(--surface)',
      color: active ? 'var(--text-blue-700)' : 'var(--text-700)',
      cursor: disabled ? 'not-allowed' : 'pointer',
    }) as const

  return (
    <div
      role="group"
      aria-label="Library body format"
      style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.35rem' }}
    >
      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Format:</span>
      <button type="button" aria-pressed={value === 'html'} style={btn(value === 'html')} disabled={disabled} onClick={() => onChange('html')}>
        HTML
      </button>
      <button type="button" aria-pressed={value === 'plain'} style={btn(value === 'plain')} disabled={disabled} onClick={() => onChange('plain')}>
        Plain text
      </button>
      <button type="button" aria-pressed={value === 'markdown'} style={btn(value === 'markdown')} disabled={disabled} onClick={() => onChange('markdown')}>
        Markdown
      </button>
    </div>
  )
}

export function ContractBookModal({
  open,
  onClose,
  templates,
  templateDocuments,
  onSaved,
  onPickEntry,
  canDeleteLibraryEntries = true,
  embedded = false,
  sentCountByDocName,
  companyHoldersByDocName,
  onQuickSend,
  onOpenPackets,
  onPaperPage,
  onUnsaved,
  askBefore,
}: ContractBookModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [editDocumentName, setEditDocumentName] = useState('')
  const [editBody, setEditBody] = useState('')
  const [editTagsStr, setEditTagsStr] = useState('')
  const [editAudience, setEditAudience] = useState<'staff' | 'customer' | 'sub'>('staff')
  const [editSecrecy, setEditSecrecy] = useState(false)
  /** **Who signs it**, beside the tick (punch list #457, call 11). Nothing while nobody has chosen. */
  const [editSecrecyWho, setEditSecrecyWho] = useState<SecrecyWho | null>(null)
  /** **Keep it on the template shelf**, the Edit form's tick (punch list #459, step 6). */
  const [editTemplate, setEditTemplate] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [addPanelOpen, setAddPanelOpen] = useState(false)
  const [addTemplateId, setAddTemplateId] = useState('')
  /** The name of a packet Add Contract makes with the paper (finding 519), typed once **New packet…** is picked. */
  const [addNewPacketName, setAddNewPacketName] = useState('')
  const { showToast } = useToastContext()
  const [addDocumentName, setAddDocumentName] = useState('')
  const [addTagsStr, setAddTagsStr] = useState('')
  const [addAudience, setAddAudience] = useState<'staff' | 'customer' | 'sub'>('staff')
  const [addSecrecy, setAddSecrecy] = useState(false)
  const [addSecrecyWho, setAddSecrecyWho] = useState<SecrecyWho | null>(null)
  const [addTemplate, setAddTemplate] = useState(false)
  /** Which half of the list shows, once the shelf holds a paper: all of it, the templates, or the papers in use. */
  const [shelfFilter, setShelfFilter] = useState<ShelfFilter>('all')
  const [addCanonicalUrl, setAddCanonicalUrl] = useState('')
  const [editCanonicalUrl, setEditCanonicalUrl] = useState('')
  const [addBody, setAddBody] = useState('')
  const [addSaving, setAddSaving] = useState(false)
  const [editBookFormat, setEditBookFormat] = useState<ContractBodyFormat>('html')
  const [addBookFormat, setAddBookFormat] = useState<ContractBodyFormat>(NEW_PAPER_FORMAT)
  /** Whether each form's fold of facts is open. It opens itself when a refusal names something inside it. */
  const [addFactsOpen, setAddFactsOpen] = useState(false)
  const [editFactsOpen, setEditFactsOpen] = useState(false)
  /** Empty string = version date follows the last edit; 'YYYY-MM-DD' = custom stored date. */
  const [editVersionDate, setEditVersionDate] = useState('')
  const [addVersionDate, setAddVersionDate] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [bookEntryDeleteConfirmOpen, setBookEntryDeleteConfirmOpen] = useState(false)
  /** The paper **Make a copy** opened the new-paper form on, with what the copy left behind. Null for an empty form. */
  const [copySource, setCopySource] = useState<{ id: string; name: string; leftBehind: string[]; version?: string; fromTemplate?: boolean } | null>(null)
  /** The paper whose own page is open in place of the list: every version and every copy sent. */
  const [historyId, setHistoryId] = useState<string | null>(null)
  /** What the last Preview press did when no tab opened, said under that paper's row (finding 667). */
  const [previewSaid, setPreviewSaid] = useState<{ id: string; words: string; link?: string } | null>(null)
  /** Where the copy form was opened from: a row's **Make a copy**, or a version on that paper's own page. */
  const copyOpenedFrom = useRef<{ id: string; page: boolean } | null>(null)
  /**
   * The press that takes the cursor back once it is drawn again (finding 608): after **Back to the library** the
   * **History** press that opened the page, and after the copy form's **Cancel** the **Make a copy** it came from. The
   * cursor fell to the page itself, so a keyboard reader started over from the top.
   */
  const returnFocusTo = useRef<string | null>(null)
  /** How many draws the press above has been looked for. A press the find box has hidden is let go, never met later. */
  const returnFocusLooks = useRef(0)
  /** The non-embedded window's heading, an open Edit form, and each delete confirm's **Cancel**: what takes the cursor (findings 651, 655, 656). */
  const bookTitle = useRef<HTMLHeadingElement>(null)
  const editForm = useRef<HTMLDivElement>(null)
  const deleteCancel = useRef<HTMLButtonElement>(null)
  /** The Add form and its new-packet box: each takes the cursor when it is drawn (findings 621 and 703). */
  const addForm = useRef<HTMLDivElement>(null)
  const addNewPacketBox = useRef<HTMLInputElement>(null)
  // Add Contract opened with the cursor on no box (finding 621), and then on the packet pick, which on a phone opens
  // the pick's menu over a form nobody has read yet (finding 703). The form itself takes it, as the Edit form does.
  useEffect(() => {
    if (addPanelOpen) addForm.current?.focus()
  }, [addPanelOpen])
  // New packet… left the cursor on the pick. It goes to the box that asks the new packet's name.
  useEffect(() => {
    if (addPanelOpen && addTemplateId === NEW_PACKET) addNewPacketBox.current?.focus()
  }, [addPanelOpen, addTemplateId])
  useEffect(() => {
    const selector = returnFocusTo.current
    if (!selector) return
    const press = document.querySelector<HTMLElement>(selector)
    if (!press) {
      returnFocusLooks.current += 1
      if (returnFocusLooks.current >= 3) {
        returnFocusTo.current = null
        returnFocusLooks.current = 0
      }
      return
    }
    returnFocusTo.current = null
    returnFocusLooks.current = 0
    // A tall form that closes leaves the list at its foot, the row out of sight (finding 655, at a phone's width).
    press.scrollIntoView?.({ block: 'center' })
    press.focus({ preventScroll: true })
  })
  // An Edit form takes the cursor as it opens (finding 655). The form itself, named for its paper, and not a box:
  // a box would raise a phone's keyboard over a form nobody has read yet.
  useEffect(() => {
    if (editingId) editForm.current?.focus()
  }, [editingId])
  // The window, when it is its own, and the paper's delete confirm each take the cursor and hand it back.
  useWindowCursor(open && !embedded, bookTitle)
  useWindowCursor(open && bookEntryDeleteConfirmOpen && editingId != null && canDeleteLibraryEntries, deleteCancel, () =>
    document.querySelector<HTMLElement>('[data-add-contract-press]'),
  )
  /** What is typed in the find box above the list. */
  const [findTyped, setFindTyped] = useState('')
  /** The paper **Save and send…** just saved. It is handed to Send a paper once the list holds it. */
  const [sendAfterSave, setSendAfterSave] = useState<{ id: string; name: string } | null>(null)
  /** Counts each time a form is opened, so a form opened again on the same paper reads as a new form (finding 755). */
  const [formTurn, setFormTurn] = useState(0)
  const [formStart, setFormStart] = useState<LibraryFormStart | null>(null)
  // Words typed into an Edit form are kept on this computer until they are saved (punch list #459, step 5), so a
  // tab closed or a page read again, which never reach the ask, lose nothing. The next **Edit** opens on them.
  const auth = useOptionalAuth()
  const typedWords = useLibraryTypedWords(auth?.user?.id ?? null, open)
  /** The saved paper's own mark, for an Edit form that opened on kept words: the form starts from the paper, so the kept words are its change. */
  const startMarkFor = useRef<{ paperId: string; mark: string } | null>(null)
  /** The paper's last save as the words in the form first read it. Kept words carry theirs, so a save in between shows, and holds the form's own save. */
  const formPaperStamp = useRef<string | null>(null)
  /** The audience of the paper the form opened on: a save whose second call did not land still reads it. */
  const formOpenedAudience = useRef<string | null>(null)
  /** True when the form holds words typed before the paper's last save: what that save changed cannot be listed. */
  const [wordsPredatePaper, setWordsPredatePaper] = useState(false)
  /** The Add form's opening mark, when it is not what the form first draws: a copy opened on another form's words starts from the copy. */
  const addStartMark = useRef<string | null>(null)
  /** The other save the last **Save** agreed to write over, so **Retry** after a lost signal tries the same save. */
  const lastOver = useRef<string | null>(null)
  /** The Edit form that opened on kept words, for the panel that says so. */
  const [broughtBack, setBroughtBack] = useState<{ paperId: string; keptAt: string; savedSince: boolean } | null>(null)
  /** The paper as another save left it, when this form's save was held because of it (punch list #459, step 5). */
  const [heldSave, setHeldSave] = useState<ContractBookTemplateDocument | null>(null)
  /** Why the Edit form's save did not land, by its kind: a lost signal offers **Try again**, a refusal says its reason. */
  const [saveFailure, setSaveFailure] = useState<OfflineRecoveryLastError | null>(null)
  /** Phones (v2.1413): title on its own line, chips under it, centered action row — the inline header wraps raggedly there. */
  const narrowViewport = useNarrowViewport660()

  const templateById = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates])

  const editingRow = useMemo(
    () => (editingId ? templateDocuments.find((d) => d.id === editingId) : undefined),
    [editingId, templateDocuments],
  )

  const sortedTemplates = useMemo(() => {
    return [...templates].sort((a, b) => {
      const o = a.sequence_order - b.sequence_order
      if (o !== 0) return o
      return a.name.localeCompare(b.name)
    })
  }, [templates])

  const sortedRows = useMemo(() => {
    return [...templateDocuments].sort((a, b) => {
      const ta = templateById.get(a.template_id)
      const tb = templateById.get(b.template_id)
      const order = (ta?.sequence_order ?? 0) - (tb?.sequence_order ?? 0)
      if (order !== 0) return order
      return a.sequence_order - b.sequence_order
    })
  }, [templateDocuments, templateById])

  // A paper the list draws once a packet: its presses say the packet too, so no two read alike (finding 461).
  const repeatedNames = useMemo(() => repeatedPaperNames(sortedRows.map((r) => r.document_name)), [sortedRows])
  const pressName = (press: string, row: { document_name: string; template_id: string }): string =>
    libraryPressName(press, row.document_name, repeatedNames.has(paperNameKey(row.document_name)) ? templateById.get(row.template_id)?.name : null)

  // The find box: drawn once the list is longer than a glance. The paper being edited stays whatever is typed.
  const showFind = libraryShowsFind(sortedRows.length)
  const finding = showFind ? findTyped.trim() : ''
  const foundRows = useMemo(
    () =>
      libraryPapersMatching(
        sortedRows,
        finding,
        (id) => templateById.get(id)?.name,
        // A copy's row reads *Copy of …*, so those words find it too (finding 638).
        (row) => (copiedFromId(row.tags) ? madeFromWords(templateDocuments.find((d) => d.id === copiedFromId(row.tags)) ?? null) : null),
      ),
    [sortedRows, finding, templateById, templateDocuments],
  )
  const shownRows = useMemo(() => {
    if (!finding || !editingId) return foundRows
    const found = new Set(foundRows.map((r) => r.id))
    return sortedRows.filter((r) => found.has(r.id) || r.id === editingId)
  }, [finding, editingId, foundRows, sortedRows])

  // The template shelf (punch list #459, step 6): **Templates** stand above **Papers in use**, each under its
  // heading, once a paper is ticked onto the shelf. A library with no template draws its list as it always did.
  const hasShelf = useMemo(() => sortedRows.some((r) => isTemplatePaper(r.tags)), [sortedRows])
  const shelfListed = useMemo(() => shelfList(shownRows, hasShelf ? shelfFilter : 'all', editingId), [shownRows, hasShelf, shelfFilter, editingId])
  // What **Start from** offers a new paper: the shelf, and a copy of any paper the library can copy.
  const startFromChoices = useMemo(() => {
    const choice = (r: ContractBookTemplateDocument) => ({ id: r.id, label: repeatedNames.has(paperNameKey(r.document_name)) ? `${r.document_name}, ${templateById.get(r.template_id)?.name ?? ''}` : r.document_name })
    const able = sortedRows.filter((r) => copyRefusal(r) == null)
    return { templates: able.filter((r) => isTemplatePaper(r.tags)).map(choice), papers: able.filter((r) => !isTemplatePaper(r.tags)).map(choice) }
  }, [sortedRows, repeatedNames, templateById])

  // **Save and send…**: the save's own read brings the new paper into the list, and only then is it handed on, so
  // Send a paper never opens on a paper it cannot find.
  useEffect(() => {
    if (!sendAfterSave || !onQuickSend) return
    if (!templateDocuments.some((d) => d.id === sendAfterSave.id)) return
    const name = sendAfterSave.name
    setSendAfterSave(null)
    onQuickSend(name)
  }, [sendAfterSave, templateDocuments, onQuickSend])

  const paperPageOpen = open && historyId != null && templateDocuments.some((d) => d.id === historyId)
  useEffect(() => {
    onPaperPage?.(paperPageOpen)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the window's handler is its own to keep steady
  }, [paperPageOpen])

  // A copy's form opens above the list, which may be a long way up from the row that was pressed.
  useEffect(() => {
    if (!copySource) return
    const box = document.getElementById('contract-book-add-document-name')
    box?.scrollIntoView?.({ block: 'center' })
    box?.focus()
  }, [copySource])

  useEffect(() => {
    if (!open) {
      setEditingId(null)
      setViewingId(null)
      setEditDocumentName('')
      setEditBody('')
      setEditTagsStr('')
      setEditSecrecy(false)
      setEditSecrecyWho(null)
      setEditTemplate(false)
      setError(null)
      setSaving(false)
      setAddPanelOpen(false)
      setAddTemplateId('')
      setAddNewPacketName('')
      setAddDocumentName('')
      setAddTagsStr('')
      setAddSecrecy(false)
      setAddSecrecyWho(null)
      setAddTemplate(false)
      setAddCanonicalUrl('')
      setEditCanonicalUrl('')
      setAddBody('')
      setAddSaving(false)
      setEditBookFormat('html')
      setAddBookFormat(NEW_PAPER_FORMAT)
      setDeleting(false)
      setBookEntryDeleteConfirmOpen(false)
      setCopySource(null)
      setFindTyped('')
      setSendAfterSave(null)
      setHistoryId(null)
      setBroughtBack(null)
      setHeldSave(null)
      setSaveFailure(null)
    }
  }, [open])

  // What the open form holds, and whether that is what it opened with (finding 755). The opening mark is read from
  // the first draw of a form, after the press that opened it has set every box, so a copy's words and a paper's own
  // are where a form starts and neither is a change.
  const formKey = addPanelOpen ? `add:${formTurn}` : editingId ? `edit:${editingId}:${formTurn}` : null
  /** Every box of the Edit form as it stands. */
  const editFields: LibraryFormFields = { name: editDocumentName, body: editBody, format: editBookFormat, tags: editTagsStr, audience: editAudience, secrecy: editSecrecy, link: editCanonicalUrl, versionDate: editVersionDate, template: editTemplate, secrecyWho: editSecrecy && canBeSecrecyPaper(editAudience) ? (editSecrecyWho ?? '') : '' }
  const formMark = addPanelOpen
    ? libraryFormMark({ name: addDocumentName, body: addBody, format: addBookFormat, tags: addTagsStr, audience: addAudience, secrecy: addSecrecy, link: addCanonicalUrl, versionDate: addVersionDate, packet: addTemplateId, newPacket: addNewPacketName, template: addTemplate, secrecyWho: addSecrecy && canBeSecrecyPaper(addAudience) ? (addSecrecyWho ?? '') : '' })
    : editingId
      ? libraryFormMark(editFields)
      : null
  useEffect(() => {
    // An Edit form opened on kept words starts from the saved paper, so the kept words read as its change.
    // A copy opened on another form's words starts from the copy, so those words read as its change too.
    const from = addPanelOpen ? addStartMark.current : editingId != null && startMarkFor.current?.paperId === editingId ? startMarkFor.current.mark : null
    setFormStart(formKey != null && formMark != null ? { key: formKey, mark: from ?? formMark } : null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once as a form opens: what it holds later is the change
  }, [formKey])
  const unsaved = open && libraryFormUnsaved(formStart, formKey, formMark)
  // **Start from** fills every box but the name and the packet, so it is offered only while no other box was changed.
  const startFromOffered =
    !copySource && addBody.trim() === '' && !onPickEntry && (formStart == null || formStart.key !== formKey || formMark == null || libraryFormChangedOnly(formStart.mark, formMark, KEPT_THROUGH_A_START))
  // What the form would lose, for the ask to list (finding 793). Worked out at the press, from what the last draw
  // held, so no letter typed pays for reading a whole paper back out of its mark.
  const lostNow = useRef<() => LibraryFormChange[]>(() => [])
  useLayoutEffect(() => {
    const start = unsaved ? formStart?.mark : null
    lostNow.current = () => (start != null && formMark != null ? libraryFormChanges(start, formMark, { packetName: (id) => templateById.get(id)?.name }) : [])
  })
  const readLost = useCallback(() => lostNow.current(), [])
  // Told as the draw lands, not after it (finding 771): a close pressed right after a letter reads this answer, so
  // it has to be the one the letter made. A layout effect runs inside the draw's own commit.
  const unsavedNow = useRef(false)
  // The words an Edit form kept on this computer are dropped by **Close without saving**: the ask calls this at the
  // press, whichever window asks. The paper is read at the press, as the answer above is.
  const editingNow = useRef<string | null>(null)
  useLayoutEffect(() => {
    editingNow.current = addPanelOpen ? null : editingId
  }, [addPanelOpen, editingId])
  const forgetTypedWords = typedWords.forgetLive
  const forgetOpenForm = useCallback(() => {
    if (editingNow.current) forgetTypedWords(editingNow.current)
  }, [forgetTypedWords])
  useLayoutEffect(() => {
    unsavedNow.current = unsaved
    onUnsaved?.(unsaved, readLost, forgetOpenForm)
    return () => {
      unsavedNow.current = false
      onUnsaved?.(false, readLost)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the window's handler is its own to keep steady
  }, [unsaved])
  const readUnsaved = useCallback(() => unsavedNow.current, [])
  // Opened by itself, this window asks before it closes on a changed form. Inside the library the window round it asks.
  const closeAsk = useLibraryCloseAsk(open && !embedded, readUnsaved, onClose, readLost, forgetOpenForm)

  // Kept as the words change, and dropped once the form reads as the saved paper again. A secrecy paper's words
  // are never kept on a computer, and ticking the box drops what was.
  const editIsOpen = open && !addPanelOpen && editingId != null
  const formStarted = formStart != null && formStart.key === formKey
  const mayKeepWords = editIsOpen && wordsMayBeKept(editingRow?.tags, editFields)
  const keepTypedWordsSoon = typedWords.keepSoon
  useEffect(() => {
    if (!editIsOpen || !editingId || !formStarted) return
    if (!unsaved || !mayKeepWords) {
      forgetTypedWords(editingId)
      return
    }
    keepTypedWordsSoon(editingId, { fields: editFields, paperStamp: formPaperStamp.current })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `formMark` is every box of `editFields` as one word
  }, [editIsOpen, editingId, formStarted, unsaved, mayKeepWords, formMark, forgetTypedWords, keepTypedWordsSoon])
  // A form left by a road that never asked, the window closed from outside or the page gone, keeps what it held.
  const flushTypedWords = typedWords.flush
  useEffect(() => () => flushTypedWords(), [editingId, open, flushTypedWords])
  // A press that opens another form over a changed one asks first (finding 757), through the library's ask when
  // this list stands inside it. With nothing changed the press acts at once.
  const beforeReplacing = embedded && askBefore ? askBefore : closeAsk.askBefore

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // An open Add a blank list takes the key and shuts alone (finding 730): this window and its words stay.
      if (addABlankListIsOpen(document)) return
      // The ask about unsaved words takes the key itself and keeps editing (finding 755).
      if (closeAsk.asking) return
      if (bookEntryDeleteConfirmOpen) {
        // The confirm takes the key, so the window around it stays (finding 595's kind: inside the library, Escape
        // on the delete confirm closed the whole library).
        e.preventDefault()
        if (!deleting) setBookEntryDeleteConfirmOpen(false)
        return
      }
      // Inside the library the window around this list owns the key.
      if (embedded) return
      if (!saving && !addSaving && !deleting) closeAsk.askClose()
    }
    // On the way down, so the confirm answers before the library's own listener hears the key, whichever was added last.
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `closeAsk` is a new object each draw; its two parts are named
  }, [open, embedded, closeAsk.askClose, closeAsk.asking, saving, addSaving, deleting, bookEntryDeleteConfirmOpen])

  function nextSequenceOrder(templateId: string): number {
    let max = -1
    for (const d of templateDocuments) {
      if (d.template_id === templateId && d.sequence_order > max) {
        max = d.sequence_order
      }
    }
    return max + 1
  }

  function cancelAdd() {
    setBookEntryDeleteConfirmOpen(false)
    setAddPanelOpen(false)
    setAddTemplateId('')
    setAddNewPacketName('')
    setAddDocumentName('')
    setAddTagsStr('')
    setAddSecrecy(false)
    setAddSecrecyWho(null)
    setAddTemplate(false)
    setAddCanonicalUrl('')
    setAddBody('')
    setAddBookFormat(NEW_PAPER_FORMAT)
    setAddVersionDate('')
    setCopySource(null)
    copyOpenedFrom.current = null
    setError(null)
  }

  /**
   * The form's own **Cancel**, once the ask has passed it (finding 793): back where it was opened from. A copy made from a version goes back to that paper's
   * page, which it was pressed from (finding 609: it landed on the library's list). A copy made from a row hands the
   * cursor back to that row's press (finding 608).
   */
  function cancelAddForm() {
    const from = copyOpenedFrom.current
    cancelAdd()
    if (!from) {
      // An empty form goes back to the press that opened it (finding 655).
      returnFocusTo.current = '[data-add-contract-press]'
      return
    }
    if (from.page) setHistoryId(from.id)
    else returnFocusTo.current = `[data-make-a-copy-press="${from.id}"]`
  }

  function openAddPanel() {
    setBookEntryDeleteConfirmOpen(false)
    addStartMark.current = null
    setFormTurn((n) => n + 1)
    setAddPanelOpen(true)
    setAddFactsOpen(false)
    setError(null)
    // Finding 518: the pick opened on the first packet in the list, so a paper landed in a packet nobody picked.
    setAddTemplateId(startingPacket(sortedTemplates))
    setAddNewPacketName('')
    setAddDocumentName('')
    setAddTagsStr('')
    setAddSecrecy(false)
    setAddSecrecyWho(null)
    setAddTemplate(false)
    setAddCanonicalUrl('')
    setAddBody('')
    setAddBookFormat(NEW_PAPER_FORMAT)
    setAddVersionDate('')
    setCopySource(null)
    copyOpenedFrom.current = null
    setEditingId(null)
    setViewingId(null)
  }

  /**
   * **Make a copy**: the new-paper form, opened on the first paper's words. Nothing is written until the form's own
   * Save, and the first paper is never touched. What a copy carries and leaves behind is `copyDraft`'s to say.
   * It answers with the mark of the form as the copy opens it.
   */
  function openCopyPanel(row: ContractBookTemplateDocument, version?: CopyFromVersion): string {
    const names = templateDocuments.filter((d) => d.template_id === row.template_id).map((d) => d.document_name)
    // From a version of the paper's own page, the copy starts on that version's words. All else is the paper's copy.
    const draft = version ? copyDraftFromVersion(row, names, version) : copyDraft(row, names)
    openAddPanel()
    setAddTemplateId(draft.templateId)
    setAddDocumentName(draft.documentName)
    setAddBody(draft.body)
    setAddBookFormat(parseContractBodyFormat(draft.format))
    setAddAudience(draft.audience)
    setAddTagsStr(draft.tags.join(', '))
    setAddSecrecy(draft.secrecy)
    setAddSecrecyWho(null)
    setAddCanonicalUrl(draft.canonicalUrl)
    setAddVersionDate(draft.versionDate)
    setCopySource({ id: draft.copiedFrom.id, name: draft.copiedFrom.name, leftBehind: draft.leftBehind, ...(version ? { version: version.title } : {}), ...(isTemplatePaper(row.tags) ? { fromTemplate: true } : {}) })
    copyOpenedFrom.current = { id: row.id, page: Boolean(version) }
    return libraryFormMark({ name: draft.documentName, body: draft.body, format: parseContractBodyFormat(draft.format), tags: draft.tags.join(', '), audience: draft.audience, secrecy: draft.secrecy, link: draft.canonicalUrl, versionDate: draft.versionDate, packet: draft.templateId, newPacket: '' })
  }

  /**
   * **Start from**, picked in a new paper's own form (punch list #459, step 6): the form takes the picked paper's
   * words as a copy does. A name already typed and a packet already picked stay the person's own.
   */
  function startFromPaper(paperId: string) {
    const row = templateDocuments.find((d) => d.id === paperId)
    if (!row || copyRefusal(row) != null) return
    const typedName = addDocumentName
    const pickedPacket = addTemplateId
    const typedPacketName = addNewPacketName
    // The form starts from the copy as it opens, so a name or a packet kept from before the pick reads as its change.
    addStartMark.current = openCopyPanel(row)
    if (typedName.trim()) setAddDocumentName(typedName)
    if (pickedPacket) {
      setAddTemplateId(pickedPacket)
      setAddNewPacketName(typedPacketName)
    }
    // The form was opened by **Add Contract**, so its Cancel goes back there, not to the picked paper's row.
    copyOpenedFrom.current = null
  }

  /** Sets every box of the Edit form. */
  function applyEditFields(f: LibraryFormFields) {
    setEditDocumentName(f.name)
    setEditBody(f.body)
    setEditBookFormat(parseContractBodyFormat(f.format))
    // The Tags box holds every tag but the tick's own, which the tick shows, and a kept paper's own, which its row says in words.
    setEditTagsStr(f.tags)
    setEditSecrecy(f.secrecy)
    setEditSecrecyWho(f.secrecy ? parseSecrecyWho(f.secrecyWho) : null)
    setEditTemplate(f.template === true)
    setEditAudience(f.audience === 'customer' ? 'customer' : f.audience === 'sub' ? 'sub' : 'staff')
    setEditCanonicalUrl(f.link)
    setEditVersionDate(f.versionDate)
  }

  function startEdit(row: ContractBookTemplateDocument) {
    setBookEntryDeleteConfirmOpen(false)
    setFormTurn((n) => n + 1)
    setEditingId(row.id)
    setViewingId(null)
    // Words typed here before and never saved are what the form opens on (punch list #459, step 5). The form still
    // starts from the saved paper, so they read as its change: Save keeps them and the ask lists them.
    const opening = wordsToOpenOn(typedWords.read(), row)
    if (opening.stale) typedWords.forgetLive(row.id)
    applyEditFields(opening.kept?.fields ?? opening.own)
    startMarkFor.current = opening.kept ? { paperId: row.id, mark: libraryFormMark(opening.own) } : null
    // Kept words carry the stamp of the paper they were typed over: a save since then holds this form's save.
    const predates = opening.kept != null && opening.paperSavedSince
    formPaperStamp.current = opening.kept?.paperStamp ?? row.updated_at ?? null
    // The audience the paper held when the words were typed is known only while no save came since.
    formOpenedAudience.current = predates ? null : opening.own.audience
    setWordsPredatePaper(predates)
    lastOver.current = null
    setBroughtBack(opening.kept ? { paperId: row.id, keptAt: opening.kept.keptAt, savedSince: opening.paperSavedSince } : null)
    setHeldSave(null)
    setSaveFailure(null)
    setEditFactsOpen(false)
    setError(null)
    setAddPanelOpen(false)
  }

  /** **Put my words aside**: the form opens on the saved paper, and the words stay one press away. */
  function putTypedWordsAside() {
    if (!editingId || !editingRow) return
    typedWords.putAside(editingId, { fields: editFields, paperStamp: formPaperStamp.current })
    applyEditFields(paperFormFields(editingRow))
    startMarkFor.current = null
    formPaperStamp.current = editingRow.updated_at ?? null
    formOpenedAudience.current = paperFormFields(editingRow).audience
    setWordsPredatePaper(false)
    // The form holds the saved paper now: a hold or a failed save was about the words just put aside.
    lastOver.current = null
    setHeldSave(null)
    setSaveFailure(null)
    setBroughtBack(null)
    setFormTurn((n) => n + 1)
    editForm.current?.focus()
  }

  /** **Bring my words back**: the set put aside goes to the form. Unsaved words the form holds are put aside in its place. */
  function bringTypedWordsBack() {
    if (!editingId || !editingRow) return
    const words = typedWords.bringBack(editingId, unsaved && mayKeepWords ? { fields: editFields, paperStamp: formPaperStamp.current } : null)
    if (!words) return
    applyEditFields(words.fields)
    startMarkFor.current = { paperId: editingId, mark: libraryFormMark(paperFormFields(editingRow)) }
    // The words keep the stamp of the paper they were typed over, so a save since then holds this form's save.
    const predates = paperSavedSince(words, editingRow)
    formPaperStamp.current = words.paperStamp ?? editingRow.updated_at ?? null
    formOpenedAudience.current = predates ? null : paperFormFields(editingRow).audience
    setWordsPredatePaper(predates)
    // Another set of words: a hold, a failed save and a save agreed to were about the set that left the form.
    lastOver.current = null
    setHeldSave(null)
    setSaveFailure(null)
    setBroughtBack(null)
    setFormTurn((n) => n + 1)
    editForm.current?.focus()
  }

  function cancelEdit() {
    setBookEntryDeleteConfirmOpen(false)
    setBroughtBack(null)
    setHeldSave(null)
    setSaveFailure(null)
    setEditingId(null)
    setEditDocumentName('')
    setEditBody('')
    setEditTagsStr('')
    setEditSecrecy(false)
    setEditSecrecyWho(null)
    setEditTemplate(false)
    setEditCanonicalUrl('')
    setEditBookFormat('html')
    setEditVersionDate('')
    setError(null)
  }

  /** The Edit form's **Cancel**, once the ask has passed it (finding 793), and its save: the cursor goes back to the **Edit** of the row it was (finding 655). */
  function leaveEdit() {
    if (editingId) returnFocusTo.current = `[data-edit-press="${editingId}"]`
    cancelEdit()
  }

  async function deleteBookEntry() {
    if (!canDeleteLibraryEntries) return
    if (!editingId) return
    setDeleting(true)
    setError(null)
    try {
      await withSupabaseRetry(
        async () => supabase.from('contract_template_documents').delete().eq('id', editingId),
        'delete contract book entry',
      )
      setBookEntryDeleteConfirmOpen(false)
      setViewingId((v) => (v === editingId ? null : v))
      // The paper is gone, and so are the words this computer kept for it.
      typedWords.forgetPaper(editingId)
      onSaved()
      showToast(librarySavedWords('deleted', editingRow?.document_name ?? ''), 'success')
      cancelEdit()
    } catch (e) {
      setError(formatErrorMessage(e, 'Delete failed'))
    } finally {
      setDeleting(false)
    }
  }

  /**
   * **Keep mine as a copy**, on a held save: a new paper's form opens on this form's words, and this paper stays as
   * the other save left it. The words are also put aside under this paper, so a page read again before the copy
   * is saved loses nothing. The new form starts from the copy as **Make a copy** would open it, so the words
   * brought over are its change: it asks before it closes on them.
   */
  function keepMineAsCopy() {
    if (!editingId || !editingRow) return
    const mine = editFields
    if (mayKeepWords) typedWords.putAside(editingId, { fields: mine, paperStamp: formPaperStamp.current })
    addStartMark.current = openCopyPanel(heldSave ?? editingRow)
    setAddBody(mine.body)
    setAddBookFormat(parseContractBodyFormat(mine.format))
    setAddAudience(mine.audience === 'customer' ? 'customer' : mine.audience === 'sub' ? 'sub' : 'staff')
    setAddTagsStr(mine.tags)
    setAddSecrecy(mine.secrecy)
    setAddSecrecyWho(mine.secrecy ? parseSecrecyWho(mine.secrecyWho) : null)
    setAddTemplate(mine.template === true)
    // The copy holds this form's words, not a template's: its heading is a copy's.
    setCopySource((c) => (c ? { ...c, fromTemplate: false } : c))
    setAddCanonicalUrl(mine.link)
    setAddVersionDate(mine.versionDate)
    setHeldSave(null)
    setSaveFailure(null)
  }

  /**
   * The Edit form's save. It reads the paper just before it writes (punch list #459, step 5): a paper saved again
   * since the form opened holds the save and shows both. `over` is that other save's own stamp, handed in by
   * **Save mine over that save**, so only the save the person was shown is written over.
   */
  async function saveEdit(over: string | null = null) {
    if (!editingId || !editingRow) return
    const trimmedName = editDocumentName.trim()
    if (!trimmedName) {
      setError('Enter a document name.')
      return
    }
    const dup = templateDocuments.some(
      (d) =>
        d.id !== editingId &&
        d.template_id === editingRow.template_id &&
        d.document_name.trim().toLowerCase() === trimmedName.toLowerCase(),
    )
    if (dup) {
      setError('A document with this name already exists for that packet.')
      return
    }
    setSaving(true)
    setError(null)
    setSaveFailure(null)
    lastOver.current = over
    try {
      const bodyStored = normalizeContractBodyForSave(editBody, editBookFormat)
      // Every box as the paper would hold it after this save: a paper that reads so already has nothing to lose.
      const mine: LibraryFormFields = {
        name: trimmedName,
        body: bodyStored ?? '',
        format: editBookFormat,
        tags: tagsWithoutTemplate(tagsWithoutCopyOf(tagsWithoutKept(tagsWithoutSecrecy(parseCommaTags(editTagsStr))))).join(', '),
        audience: editAudience,
        secrecy: editSecrecy && canBeSecrecyPaper(editAudience),
        secrecyWho: editSecrecy && canBeSecrecyPaper(editAudience) ? (editSecrecyWho ?? '') : '',
        link: editCanonicalUrl.trim(),
        versionDate: editVersionDate.trim(),
        template: editTemplate && copyRefusal(editingRow) == null,
      }
      const read = await withSupabaseRetry<ContractBookTemplateDocument[] | null>(
        async () => supabase.from('contract_template_documents').select(CONTRACT_BOOK_COLUMNS).eq('id', editingId),
        'read the contract book entry before its save',
      )
      const verdict = saveVerdict({ fresh: read?.[0] ?? null, openedStamp: formPaperStamp.current, agreedStamp: over, mine, openedAudience: formOpenedAudience.current })
      if (verdict.kind === 'held') {
        setHeldSave(verdict.theirs)
        return
      }
      setHeldSave(null)
      // The paper this save writes over is the one just read. If the save lands without its audience, the next try
      // finds every other box as the form holds them, and the audience as this read found it.
      if (verdict.fresh) formOpenedAudience.current = paperFormFields(verdict.fresh).audience
      // A kept paper keeps the tags that say where its words came from: the Tags box never held them.
      // A copy keeps the tag that says which paper it was copied from: the Tags box never held it either.
      // Read from the paper as it stands now, so a save written over another keeps the tags that one set.
      const tagsBefore = verdict.fresh?.tags ?? templateDocuments.find((d) => d.id === editingId)?.tags
      /** The words this save replaces: the paper as just read, so a save over another's is marked against that one. */
      const wordsBefore = verdict.fresh ?? editingRow
      const tags = withCopyOfTag(withKeptTags(withTemplateTag(tagsForSave(parseCommaTags(editTagsStr), editSecrecy, editAudience, editSecrecyWho), editTemplate && copyRefusal(editingRow) == null), tagsBefore), copiedFromId(tagsBefore))
      await withSupabaseRetry(
        () =>
          supabase.rpc('update_contract_book_entry', {
            p_contract_template_document_id: editingId,
            p_document_name: trimmedName,
            p_book_body_html: bodyStored ?? '',
            p_book_body_format: editBookFormat,
            // A kept paper whose words this save changes is marked, so it stops reading as read by an attorney (punch list #451).
            // The entry's words go through the same clean-up as the typed ones, so a save that leaves them alone marks nothing.
            p_tags: tagsAfterLibraryEdit(tags, { html: normalizeContractBodyForSave(wordsBefore.book_body_html ?? '', parseContractBodyFormat(wordsBefore.book_body_format)), format: parseContractBodyFormat(wordsBefore.book_body_format) }, { html: bodyStored, format: editBookFormat }),
            p_canonical_document_url: editCanonicalUrl.trim(),
            // null clears the date (omission hits the keep-current sentinel); the generated Args type drops `| null`.
            p_book_version_date: (editVersionDate.trim() || null) as unknown as string,
          }),
        'update contract book entry',
      )
      // Audience (Contract Desk): staff packets vs customer job-contract templates — a plain column, not part of the RPC.
      await withSupabaseRetry(
        () => supabase.from('contract_template_documents').update({ audience: editAudience }).eq('id', editingId!),
        'update contract book entry audience',
      )
      // Saved: the library holds the words now, so this computer lets its own go.
      typedWords.forgetLive(editingId)
      onSaved()
      // Finding 521: the form closes on a save, so the save says it is done.
      showToast(librarySavedWords('saved', trimmedName), 'success')
      leaveEdit()
    } catch (e) {
      // The form and its words stay. A lost signal offers **Try again**, and a refusal says its reason.
      // A paper deleted since the form opened (finding 907): the reason in plain words, and the held panel goes,
      // since there is no save left to write over. **Keep mine as a copy** is drawn below the reason.
      if (savePaperGone(e)) {
        setHeldSave(null)
        setSaveFailure(recoveryFailureFromError(e, SAVE_NOT_SENT_WORDS.fallback, SAVE_NOT_SENT_WORDS.gone))
      } else setSaveFailure(recoveryFailureFromError(e, SAVE_NOT_SENT_WORDS.fallback))
    } finally {
      setSaving(false)
    }
  }

  /** `thenSend` is **Save and send…**: the same save, then the paper's name goes to Send a paper's own road. */
  async function saveNew(thenSend = false) {
    const picked = addTemplateId.trim()
    const docName = addDocumentName.trim()
    const refusal =
      addContractRefusal({
        packet: picked,
        newPacketName: addNewPacketName,
        documentName: docName,
        packetNames: templates.map((t) => t.name),
        namesInPacket: templateDocuments.filter((d) => d.template_id === picked).map((d) => d.document_name),
      }) ?? (thenSend ? saveAndSendRefusal({ body: addBody, canonicalUrl: addCanonicalUrl }) : null)
    if (refusal) {
      setError(refusal)
      // Save and send… can ask for a link, which is kept in the fold: it opens, so the box it names is on the screen.
      if (thenSend && refusal === saveAndSendRefusal({ body: addBody, canonicalUrl: addCanonicalUrl })) setAddFactsOpen(true)
      return
    }
    setAddSaving(true)
    setError(null)
    try {
      // Finding 519: a paper is kept in a packet, and this form can make the packet it needs. The packet is made first
      // and picked at once, so a paper's save that then fails is pressed again on the packet that now stands.
      let templateId = picked
      let packetName = templateById.get(picked)?.name ?? ''
      if (picked === NEW_PACKET) {
        packetName = addNewPacketName.trim()
        const made = await withSupabaseRetry<{ id: string } | null>(
          async () => supabase.from('contract_templates').insert({ name: packetName, sequence_order: templates.length }).select('id').single(),
          'create contract packet',
        )
        if (!made?.id) {
          setError('Could not create the packet.')
          return
        }
        templateId = made.id
        setAddTemplateId(made.id)
        setAddNewPacketName('')
        onSaved()
      }
      const bodyStored = normalizeContractBodyForSave(addBody, addBookFormat)
      // A paper written by hand was kept from nothing: a kept tag typed into the box is not saved.
      // A paper opened by Make a copy remembers the paper it was copied from, in one tag of the app's own.
      const tags = withCopyOfTag(withKeptTags(withTemplateTag(tagsForSave(parseCommaTags(addTagsStr), addSecrecy, addAudience, addSecrecyWho), addTemplate), null), copySource?.id ?? null)
      const seq = nextSequenceOrder(templateId)
      const canonStored = addCanonicalUrl.trim() || null
      const inserted = await withSupabaseRetry<ContractBookTemplateDocument | null>(
        async () =>
          supabase
            .from('contract_template_documents')
            .insert({
              template_id: templateId,
              document_name: docName,
              sequence_order: seq,
              book_body_html: bodyStored,
              book_body_format: addBookFormat,
              tags,
              canonical_document_url: canonStored,
              audience: addAudience,
              book_version_date: addVersionDate.trim() || null,
            })
            .select(
              'id, template_id, document_name, sequence_order, book_body_html, book_body_format, tags, canonical_document_url, updated_at, book_version_date, audience',
            )
            .single(),
        'add contract book entry',
      )
      if (!inserted) {
        setError('Could not create entry.')
        return
      }
      onSaved()
      // Finding 521: the save says it is done and the form closes. It opened the new paper's Edit form before, which
      // read as a form that had not saved.
      showToast(librarySavedWords('added', docName, packetName), 'success')
      if (thenSend && onQuickSend) setSendAfterSave({ id: inserted.id, name: docName })
      // Save and send… opens Send a paper next, which takes the cursor itself.
      else returnFocusTo.current = '[data-add-contract-press]'
      cancelAdd()
    } catch (e) {
      setError(formatErrorMessage(e, 'Save failed'))
    } finally {
      setAddSaving(false)
    }
  }

  if (!open) return null

  const busy = saving || addSaving || deleting

  const addContractButton =
    templates.length > 0 && !addPanelOpen ? (
      <button
        type="button"
        data-add-contract-press=""
        onClick={() => beforeReplacing(openAddPanel)}
        disabled={busy}
        style={{
          padding: '0.45rem 0.9rem',
          fontWeight: 600,
          fontSize: '0.875rem',
          border: 'none',
          borderRadius: 6,
          background: '#059669',
          color: '#fff',
          cursor: busy ? 'not-allowed' : 'pointer',
        }}
      >
        Add Contract
      </button>
    ) : null

  const historyRow = historyId ? templateDocuments.find((d) => d.id === historyId) : undefined

  const listBody = (
    <>
        {embedded ? (
          addContractButton ? (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.75rem' }}>{addContractButton}</div>
          ) : null
        ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
            alignItems: 'center',
            marginBottom: '1rem',
            gap: '0.5rem',
          }}
        >
          <h3 id="contract-book-title" ref={bookTitle} tabIndex={-1} style={{ margin: 0, fontSize: '1.125rem', justifySelf: 'start', outline: 'none' }}>
            Contract Book
          </h3>
          <div style={{ justifySelf: 'center' }}>{addContractButton}</div>
          <button
            type="button"
            onClick={() => {
              if (bookEntryDeleteConfirmOpen) setBookEntryDeleteConfirmOpen(false)
              else closeAsk.askClose()
            }}
            disabled={busy}
            style={{
              justifySelf: 'end',
              padding: '0.35rem 0.65rem',
              fontSize: '0.875rem',
              border: '1px solid var(--border-strong)',
              borderRadius: 6,
              background: 'var(--surface)',
              cursor: busy ? 'not-allowed' : 'pointer',
            }}
          >
            Close
          </button>
        </div>
        )}
        {/* Said to a screen reader as it is drawn: a refusal that only showed was not heard (finding 621). */}
        {error ? (
          <p role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.875rem', marginBottom: '0.75rem' }}>
            {error}
          </p>
        ) : null}

        {onPickEntry ? (
          <p
            style={{
              fontSize: '0.8125rem',
              color: 'var(--text-600)',
              marginTop: 0,
              marginBottom: '0.75rem',
              lineHeight: 1.45,
            }}
          >
            Select a library entry and use <strong>Load into form</strong> to fill the document you were editing.
          </p>
        ) : null}

        {templates.length === 0 ? (
          onOpenPackets ? (
            // The first paper's one detour, said where the person meets it, with its press (punch list #439).
            <div data-testid="contract-book-no-packets" style={{ marginBottom: '0.75rem' }}>
              <EmptyState compact finger {...NO_PACKETS_WORDS} next={{ label: NO_PACKETS_WORDS.next, onPress: onOpenPackets }} />
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '0.75rem' }}>
              No packets yet. Create one on the <strong>Packets</strong> tab first, then you can add library documents here.
            </p>
          )
        ) : null}

        {templates.length > 0 && addPanelOpen ? (
          <div
            ref={addForm}
            tabIndex={-1}
            role="group"
            aria-label={copySource ? (copySource.fromTemplate ? `A paper started from ${copySource.name}` : `${MAKE_A_COPY_PRESS} of ${copySource.name}`) : ADD_FORM_NAME}
            data-testid="contract-book-add-form"
            style={{
              border: '1px solid var(--border-strong)',
              borderRadius: 8,
              padding: '0.85rem',
              marginBottom: '1rem',
              background: 'var(--bg-subtle)',
              outline: 'none',
            }}
          >
            {copySource?.fromTemplate ? (
              <StartFormLead templateName={copySource.name} leftBehind={copySource.leftBehind} />
            ) : copySource ? (
              <CopyFormLead sourceName={copySource.name} leftBehind={copySource.leftBehind} versionTitle={copySource.version} />
            ) : (
              <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.65rem' }}>{ADD_FORM_NAME}</div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {/* **Start from**, above the empty page: a blank page, the shelf, or a copy of any paper. It goes at the first typed word, and at the first change to one of the paper's facts (punch list #459, step 6). */}
              {startFromOffered ? <StartFromRow templates={startFromChoices.templates} papers={startFromChoices.papers} onPick={startFromPaper} disabled={addSaving} /> : null}
              <div>
                <label htmlFor="contract-book-add-packet" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>Packet</label>
                <select id="contract-book-add-packet"
                  value={addTemplateId}
                  onChange={(e) => {
                    setAddTemplateId(e.target.value)
                    setError(null)
                  }}
                  disabled={addSaving}
                  style={{
                    width: '100%',
                    padding: '0.5rem',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 4,
                    boxSizing: 'border-box',
                    fontSize: '0.875rem',
                  }}
                >
                  {/* Nothing is picked until the office picks: the first packet in the list is nobody's default (finding 518). */}
                  {addTemplateId === '' ? (
                    <option value="" disabled>
                      {ADD_CONTRACT_WORDS.pickPacket}
                    </option>
                  ) : null}
                  {sortedTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                  <option value={NEW_PACKET}>{ADD_CONTRACT_WORDS.newPacket}</option>
                </select>
              </div>
              {addTemplateId === NEW_PACKET ? (
                <div data-testid="contract-book-new-packet">
                  <label htmlFor="contract-book-add-new-packet" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>
                    {ADD_CONTRACT_WORDS.newPacketName}
                  </label>
                  <input
                    id="contract-book-add-new-packet"
                    ref={addNewPacketBox}
                    type="text"
                    value={addNewPacketName}
                    onChange={(e) => setAddNewPacketName(e.target.value)}
                    disabled={addSaving}
                    aria-describedby="contract-book-add-new-packet-hint"
                    style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box' }}
                  />
                  <p id="contract-book-add-new-packet-hint" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0.25rem 0 0' }}>
                    {ADD_CONTRACT_WORDS.newPacketHint}
                  </p>
                </div>
              ) : null}
              <div>
                <label htmlFor="contract-book-add-document-name" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>Document name</label>
                <input id="contract-book-add-document-name"
                  type="text"
                  value={addDocumentName}
                  onChange={(e) => setAddDocumentName(e.target.value)}
                  disabled={addSaving}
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
                <label htmlFor="contract-book-add-library-body" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>
                  Library body (optional)
                </label>
                <PaperWordsWithRead body={addBody} format={addBookFormat} name="add">
                  {/* The plain text box, with each blank coloured where it is typed (v2.9285). */}
                  <PaperWordsBox id="contract-book-add-library-body" value={addBody} onChange={setAddBody} format={addBookFormat} disabled={addSaving} rows={narrowViewport ? PHONE_BOX_ROWS : 16} />
                  {/* A blank goes in with a press, where the cursor stood. Nobody types a key (punch list #459). */}
                  <AddABlank boxId="contract-book-add-library-body" body={addBody} format={addBookFormat} onChange={setAddBody} disabled={addSaving} />
                </PaperWordsWithRead>
              </div>
              {/* The words come first. What the paper is kept under folds below them, and the fold's own line says what is in it (punch list #459, step 2). */}
              <details data-testid="contract-book-add-facts" open={addFactsOpen} onToggle={(e) => setAddFactsOpen(e.currentTarget.open)} style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '0.5rem 0.65rem', background: 'var(--surface)' }}>
                <summary style={{ cursor: 'pointer', fontSize: '0.875rem' }}>
                  <span style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{PAPER_FACTS_WORDS.heading}</span>{' '}
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>{paperFactsSummary({ audience: addAudience, tags: parseCommaTags(addTagsStr).length, secrecy: addSecrecy, format: addBookFormat, hasLink: addCanonicalUrl.trim() !== '', hasVersionDate: addVersionDate.trim() !== '', template: addTemplate })}</span>
                </summary>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '0.65rem' }}>
              <div>
                <label htmlFor="contract-book-add-canonical-document-url" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>
                  Canonical document URL (optional)
                </label>
                <input id="contract-book-add-canonical-document-url"
                  type="url"
                  value={addCanonicalUrl}
                  onChange={(e) => setAddCanonicalUrl(e.target.value)}
                  disabled={addSaving}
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
                <label htmlFor="contract-book-add-tags" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>Tags (comma-separated)</label>
                <input id="contract-book-add-tags"
                  type="text"
                  value={addTagsStr}
                  onChange={(e) => setAddTagsStr(e.target.value)}
                  disabled={addSaving}
                  placeholder="e.g. employment, NDA"
                  style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label htmlFor="contract-book-add-audience" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>Audience</label>
                <select id="contract-book-add-audience" value={addAudience} onChange={(e) => setAddAudience(e.target.value === 'customer' ? 'customer' : e.target.value === 'sub' ? 'sub' : 'staff')} disabled={addSaving} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box', background: 'var(--surface)', color: 'inherit' }}>
                  <option value="staff">Staff — packets for people (default)</option>
                  <option value="customer">Customer — job-contract terms (Contract Desk)</option>
                  <option value="sub">Subs — General Conditions and exhibits every work order references</option>
                </select>
              </div>
              {/* Which papers a secret site can ask for: the office says so here (punch list #439). Never on a customer's contract. */}
              {canBeSecrecyPaper(addAudience) ? (
                <div data-secrecy-tick="add">
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.875rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={addSecrecy} onChange={(e) => setAddSecrecy(e.target.checked)} disabled={addSaving} aria-label={SECRECY_TICK_WORDS.label} aria-describedby="contract-book-add-secrecy-hint" style={{ marginTop: '0.2rem' }} />
                    <span>
                      <span style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{SECRECY_TICK_WORDS.label}</span>
                      <span id="contract-book-add-secrecy-hint" style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{SECRECY_TICK_WORDS.hint}</span>
                    </span>
                  </label>
                  {addSecrecy ? <SecrecyWhoPick form="add" value={addSecrecyWho} onChange={setAddSecrecyWho} disabled={addSaving} /> : null}
                </div>
              ) : null}
              {/* A paper kept on the template shelf is started from, never sent from the library (punch list #459, step 6). */}
              <TemplateTick form="add" checked={addTemplate} onChange={setAddTemplate} disabled={addSaving} />
              <div>
                <label htmlFor="contract-book-add-version-date" style={{ display: 'block', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>
                  Version date (optional — otherwise follows the last edit)
                </label>
                <input id="contract-book-add-version-date"
                  type="date"
                  value={addVersionDate}
                  onChange={(e) => setAddVersionDate(e.target.value)}
                  disabled={addSaving}
                  style={{ padding: '0.375rem 0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.8125rem' }}
                />
              </div>
              <div>
                <BookBodyFormatToggle value={addBookFormat} onChange={setAddBookFormat} disabled={addSaving} />
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>{BODY_FORMAT_HINT}</p>
              </div>
                </div>
              </details>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', width: '100%', gap: '0.5rem' }}>
                <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-start' }}>
                  <button
                    type="button"
                    onClick={() => beforeReplacing(cancelAddForm)}
                    disabled={addSaving}
                    style={{
                      padding: '0.4rem 0.85rem',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 6,
                      background: 'var(--surface)',
                      cursor: addSaving ? 'not-allowed' : 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '0.5rem' }}>
                  {/* The one press from a new paper to its send: the same save, then Send a paper's own road. A template is not sent. */}
                  {onQuickSend && !addTemplate ? (
                    <button
                      type="button"
                      onClick={() => void saveNew(true)}
                      disabled={addSaving}
                      aria-label={SAVE_AND_SEND_PRESS}
                      title="Save this paper, then pick who it goes to"
                      style={{
                        padding: '0.4rem 0.85rem',
                        fontWeight: 600,
                        border: 'none',
                        borderRadius: 6,
                        background: addSaving ? DEAD_PRESS_FILL : SKY_UNDER_WORDS,
                        color: addSaving ? DEAD_PRESS_TEXT : WORDS_ON_SKY,
                        cursor: addSaving ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {SAVE_AND_SEND_PRESS}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void saveNew()}
                    disabled={addSaving}
                    style={{
                      padding: '0.4rem 0.85rem',
                      fontWeight: 600,
                      border: 'none',
                      borderRadius: 6,
                      background: '#2563eb',
                      color: '#fff',
                      cursor: addSaving ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {addSaving ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {templates.length > 0 && sortedRows.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '0.75rem' }}>
            No library documents yet. Use <strong>Add Contract</strong> above.
          </p>
        ) : null}

        {showFind ? <LibraryFindBox value={findTyped} onChange={setFindTyped} kept={foundRows.length} all={sortedRows.length} /> : null}
        {finding && shownRows.length === 0 ? <LibraryFindEmpty
            typed={finding}
            onClear={() => {
              setFindTyped('')
              // The press goes with the line it stood on: the cursor returns to the box it cleared.
              document.querySelector<HTMLInputElement>('[data-testid="contract-book-find"] input')?.focus()
            }}
          /> : null}

        {hasShelf && shownRows.length > 0 ? <ShelfFilterPresses value={shelfFilter} onChange={setShelfFilter} counts={shelfCounts(shownRows)} phone={narrowViewport} /> : null}
        {hasShelf && shownRows.length > 0 && shelfListed.length === 0 ? (
          <p role="status" data-testid="contract-book-shelf-empty" style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: '0 0 0.75rem' }}>
            {TEMPLATE_WORDS.halfEmpty}
          </p>
        ) : null}
        {shelfListed.length === 0 ? null : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {shelfListed.flatMap(({ row, half, first }) => {
              const isTemplate = half === 'templates'
              const rowWho = secrecyWho(row.tags)
              const tname = templateById.get(row.template_id)?.name ?? '—'
              const isEditing = editingId === row.id
              const hasLibraryBody = Boolean(row.book_body_html?.trim())
              const hasCanonicalUrl = Boolean(row.canonical_document_url?.trim())
              const hasLoadableContent = hasLibraryBody || hasCanonicalUrl
              const canPreview = contractBodyHasRenderableDisplay(row.book_body_html, row.book_body_format)
              const keptWords = keptRowWords(row, templateDocuments)
              /** What this computer keeps of words typed into this paper's form. */
              const typedHere = typedWords.store[row.id]
              const entryChips = (
                <>
                    <span style={badgeStyle}>{tname}</span>
                    {row.audience === 'customer' ? (
                      <span style={{ ...badgeStyle, backgroundColor: 'var(--bg-orange-tint)', color: 'var(--text-orange-800)' }}>Customer contract</span>
                    ) : row.audience === 'sub' ? (
                      <span style={{ ...badgeStyle, backgroundColor: 'var(--bg-violet-100)', color: 'var(--text-violet-700)' }}>For subs</span>
                    ) : null}
                    {isTemplate ? <TemplateRowNote started={startedCount(row.id, templateDocuments)} /> : null}
                    {isSecrecyPaper(row.tags) ? (
                      <span data-secrecy-chip style={{ ...badgeStyle, backgroundColor: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }}>
                        {SECRECY_TICK_WORDS.chip}
                      </span>
                    ) : null}
                    {rowWho ? (
                      <span data-secrecy-who-chip={rowWho} style={{ ...badgeStyle, backgroundColor: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }}>
                        {SECRECY_WHO_WORDS.chip[rowWho]}
                      </span>
                    ) : null}
                    {tagsWithoutTemplate(tagsWithoutCopyOf(tagsWithoutKept(tagsWithoutSecrecy(row.tags)))).map((tag) => (
                      <span key={tag} style={{ ...badgeStyle, backgroundColor: 'var(--bg-blue-200)', color: 'var(--text-blue-800)' }}>
                        {tag}
                      </span>
                    ))}
                    {/* A kept paper: where its words came from, in words, in place of its three tags. */}
                    {keptWords ? (
                      <span data-kept-words style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {keptWords}
                      </span>
                    ) : null}
                    {/* Words typed into this paper's form and never saved, or put aside, on this computer (punch list #459, step 5). */}
                    {isEditing ? null : <TypedWordsRowNote paper={typedHere} />}
                    {/* A copy says which paper it was made from, by that paper's name today. */}
                    {copiedFromId(row.tags) ? (
                      <span data-copy-of style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {madeFromWords(templateDocuments.find((d) => d.id === copiedFromId(row.tags)) ?? null)}
                      </span>
                    ) : null}
                    {hasCanonicalUrl ? (
                      <span
                        style={{
                          fontSize: '0.65rem',
                          padding: '0.1rem 0.35rem',
                          borderRadius: 4,
                          backgroundColor: 'var(--bg-amber-100)',
                          color: 'var(--text-amber-800)',
                          fontWeight: 600,
                        }}
                      >
                        Link
                      </span>
                    ) : null}
                </>
              )
              // The row's presses (v2.9294): **Send to…** keeps its words, and every other press is an icon with its
              // name on hover and on keyboard focus. On a phone **Send to…** takes the row's width and each icon
              // stands over its word, in one row of equal columns.
              // A template is not sent from here: where a paper has **Send to…**, its row starts a new paper (punch list #459, step 6).
              const sendPress = isTemplate ? (
                !onPickEntry && copyRefusal(row) == null ? (
                  <StartFromThisPress paperId={row.id} label={pressName(`${TEMPLATE_WORDS.start}:`, row)} onClick={() => beforeReplacing(() => openCopyPanel(row))} phone={narrowViewport} disabled={busy} />
                ) : null
              ) : onQuickSend && hasLoadableContent ? (
                  <button
                    type="button"
                    aria-label={pressName('Send to…', row)}
                    onClick={() => onQuickSend(row.document_name)}
                    title={`Send ${row.document_name} to a person`}
                    style={{
                      padding: narrowViewport ? '0.5rem 0.75rem' : '0.25rem 0.55rem',
                      fontSize: narrowViewport ? '0.9375rem' : '0.8125rem',
                      fontWeight: 600,
                      border: 'none',
                      borderRadius: 6,
                      background: SKY_UNDER_WORDS,
                      color: WORDS_ON_SKY,
                      cursor: 'pointer',
                      ...(narrowViewport ? { display: 'block', width: '100%', minHeight: 44 } : { minHeight: 30 }),
                    }}
                  >
                    Send to…
                  </button>
                ) : null
              const tipSide = narrowViewport ? 'center' : 'end'
              const iconPresses = (
                <>
                  {onPickEntry ? (
                    <IconPress
                      icon={<LoadIntoFormIcon />}
                      label="Load into form"
                      hint={hasLoadableContent ? undefined : 'Add library body or canonical document URL to load into the form'}
                      filled="#7c3aed"
                      stacked={narrowViewport}
                      tipSide={tipSide}
                      disabled={!hasLoadableContent}
                      onClick={() => onPickEntry(row)}
                    />
                  ) : null}
                  <IconPress
                    icon={<PreviewInNewTabIcon />}
                    label="Preview"
                    hint={canPreview ? 'Open a full-page preview in a new tab' : 'Add a library body to enable preview'}
                    stacked={narrowViewport}
                    tipSide={tipSide}
                    disabled={!canPreview}
                    aria-label={pressName('Preview', row)}
                    onClick={() => {
                      // A tab the browser held back drew nothing and said nothing (finding 667): the row now says so, with the link.
                      const opened = openContractBookEntryPreview(row)
                      setPreviewSaid(opened.kind === 'opened' ? null : { id: row.id, words: opened.kind === 'held-back' ? CONTRACT_PREVIEW_WORDS.heldBack : CONTRACT_PREVIEW_WORDS.noStorage, link: opened.kind === 'held-back' ? opened.url : undefined })
                    }}
                  />
                  <IconPress
                    icon={<ViewWordsIcon />}
                    label="View"
                    stacked={narrowViewport}
                    tipSide={tipSide}
                    id={`contract-book-view-trigger-${row.id}`}
                    aria-expanded={viewingId === row.id}
                    aria-controls={`contract-book-view-${row.id}`}
                    aria-label={pressName('View', row)}
                    onClick={() => setViewingId((v) => (v === row.id ? null : row.id))}
                  />
                  <IconPress
                    icon={<EditPencilIcon />}
                    label="Edit"
                    stacked={narrowViewport}
                    tipSide={tipSide}
                    aria-label={pressName('Edit', row)}
                    data-edit-press={row.id}
                    onClick={() => beforeReplacing(() => startEdit(row))}
                  />
                  {/* A new paper from this one, with this one left as it is. Never on a form or a built paper, and
                      not in the window that loads a paper into another form. */}
                  {!onPickEntry && !isTemplate && copyRefusal(row) == null ? (
                    <IconPress
                      icon={<MakeACopyIcon />}
                      label={MAKE_A_COPY_PRESS}
                      hint="Start a new paper with these words. This paper stays as it is."
                      word="Copy"
                      stacked={narrowViewport}
                      tipSide={tipSide}
                      aria-label={pressName(`${MAKE_A_COPY_PRESS} of`, row)}
                      data-make-a-copy-press={row.id}
                      onClick={() => beforeReplacing(() => openCopyPanel(row))}
                      disabled={busy}
                    />
                  ) : null}
                  {/* The paper's own page: every version it has had and every copy sent. */}
                  {!onPickEntry ? (
                    <IconPress
                      icon={<PaperHistoryIcon />}
                      label={PAPER_HISTORY_PRESS}
                      hint="Every version of this paper and every copy sent"
                      stacked={narrowViewport}
                      tipSide={tipSide}
                      aria-label={pressName(PAPER_HISTORY_PRESS, row)}
                      data-paper-history-press={row.id}
                      onClick={() => setHistoryId(row.id)}
                      disabled={busy}
                    />
                  ) : null}
                </>
              )
              // What Preview says when its tab did not open: under the presses, so the icons keep their line.
              const previewSaidLine =
                previewSaid?.id === row.id ? (
                  <p role="status" data-testid="contract-book-preview-said" style={{ flexBasis: '100%', margin: narrowViewport ? '0.5rem 0 0' : 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                    {previewSaid.words}
                    {previewSaid.link ? (
                      <>
                        {' '}
                        <a href={previewSaid.link} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600 }}>
                          {CONTRACT_PREVIEW_WORDS.openHere}
                        </a>
                      </>
                    ) : null}
                  </p>
                ) : null
              const entryActions = isEditing ? null : narrowViewport ? (
                <div data-testid="contract-book-row-presses" style={{ marginTop: '0.55rem' }}>
                  {sendPress}
                  <div data-testid="contract-book-row-icons" style={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'minmax(0, 1fr)', gap: 4, marginTop: sendPress ? 8 : 0 }}>
                    {iconPresses}
                  </div>
                  {previewSaidLine}
                </div>
              ) : (
                <div data-testid="contract-book-row-presses" style={{ justifySelf: 'end', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {sendPress}
                  {iconPresses}
                  {previewSaidLine}
                </div>
              )
              // The version line (v2.2808): inline after the chips on desktop so it can flow under the
              // buttons; its own block on phones and while editing.
              const versionLabel = effectiveBookVersionLabel(row)
              const sentCount = sentCountByDocName?.get(row.document_name)
              const versionCustom = bookVersionDateIsCustom(row)
              const versionText =
                versionLabel || sentCount != null ? (
                  <>
                    {versionLabel ? (
                      <>
                        Version date:{' '}
                        <span
                          style={
                            versionCustom
                              ? { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textUnderlineOffset: 3 }
                              : undefined
                          }
                        >
                          {versionLabel}
                        </span>
                        {versionCustom ? ' — set manually' : ''}
                      </>
                    ) : null}
                    {sentCount != null ? (
                      <>
                        {versionLabel ? ' · ' : ''}
                        {sentCount === 0 ? 'not sent to anyone yet' : `sent to ${sentCount} ${sentCount === 1 ? 'person' : 'people'}`}
                      </>
                    ) : null}
                  </>
                ) : null
              const versionBlock = versionText ? (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>{versionText}</div>
              ) : null
              return [
                hasShelf && first ? <ShelfHeading key={`shelf-${half}`} half={half} /> : null,
                <li
                  key={row.id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    padding: '0.75rem',
                    background: isEditing ? 'var(--bg-subtle)' : 'var(--surface)',
                  }}
                >
                  {narrowViewport ? (
                    <div style={{ marginBottom: '0.35rem' }}>
                      <strong style={{ display: 'block', fontSize: '0.9375rem', overflowWrap: 'anywhere' }}>
                        {row.document_name}
                      </strong>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem', marginTop: '0.3rem' }}>
                        {entryChips}
                      </div>
                      {entryActions}
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: '1rem', rowGap: '0.3rem', alignItems: 'start', marginBottom: '0.35rem' }}>
                      <strong style={{ fontSize: '0.9375rem', overflowWrap: 'anywhere', alignSelf: 'center' }}>{row.document_name}</strong>
                      {entryActions}
                      <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
                        {entryChips}
                        {!isEditing && versionText ? <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '0.15rem' }}>· {versionText}</span> : null}
                      </div>
                    </div>
                  )}

                  {narrowViewport || isEditing ? versionBlock : null}

                  {viewingId === row.id && !isEditing ? (
                    <div
                      id={`contract-book-view-${row.id}`}
                      role="region"
                      aria-labelledby={`contract-book-view-trigger-${row.id}`}
                      style={{
                        marginTop: '0.75rem',
                        paddingTop: '0.75rem',
                        borderTop: '1px solid var(--border)',
                        maxHeight: 320,
                        overflow: 'auto',
                        fontSize: '0.875rem',
                        lineHeight: 1.5,
                      }}
                    >
                      {row.book_body_html?.trim() ? (
                        <ContractBodyDisplay
                          format={row.book_body_format}
                          bodyHtml={row.book_body_html}
                          scrollStyles={{ maxHeight: 280 }}
                        />
                      ) : (
                        <p style={{ fontSize: '0.8125rem', color: 'var(--text-faint)', margin: 0, fontStyle: 'italic' }}>
                          No library body yet
                        </p>
                      )}
                    </div>
                  ) : null}

                  {isEditing ? (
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
                  ) : null}
                </li>,
              ]
            })}
          </ul>
        )}
    </>
  )

  // A paper's own page stands in place of the list, and **Back to the library** brings the list back as it was.
  const body = historyRow ? (
    <ContractPaperHistory
      paper={historyRow}
      packetName={templateById.get(historyRow.template_id)?.name ?? null}
      onBack={() => {
        // The cursor goes back to the press that opened the page, once the list is drawn again.
        returnFocusTo.current = `[data-paper-history-press="${historyRow.id}"]`
        setHistoryId(null)
      }}
      onEdit={() =>
        beforeReplacing(() => {
          setHistoryId(null)
          startEdit(historyRow)
        })
      }
      onSend={onQuickSend && (historyRow.book_body_html?.trim() || historyRow.canonical_document_url?.trim()) ? () => onQuickSend(historyRow.document_name) : undefined}
      // A form and a paper built from settings are never copied, from today's words or an earlier version's.
      onCopyVersion={
        copyRefusal(historyRow) == null
          ? (version) =>
              beforeReplacing(() => {
                setHistoryId(null)
                openCopyPanel(historyRow, version)
              })
          : undefined
      }
    />
  ) : (
    listBody
  )

  const deleteConfirm =
    bookEntryDeleteConfirmOpen && editingId && canDeleteLibraryEntries ? (
        <div
          role="presentation"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 713,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setBookEntryDeleteConfirmOpen(false)
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="contract-book-delete-title"
            aria-describedby="contract-book-delete-desc"
            style={{
              background: 'var(--surface)',
              padding: '1.25rem',
              borderRadius: 8,
              maxWidth: 420,
              width: '100%',
              boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <h4 id="contract-book-delete-title" style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>
              Delete library entry?
            </h4>
            <p
              id="contract-book-delete-desc"
              style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-700)', lineHeight: 1.45 }}
            >
              Delete <strong>{editingRow?.document_name ?? 'this entry'}</strong>? This cannot be undone.
              {/* Finding 527: what happens to the copies people hold, signed ones among them. */}
              <span data-testid="contract-book-delete-stays" style={{ display: 'block', marginTop: '0.5rem' }}>
                {libraryDeleteStaysWords(sentCountByDocName ? (sentCountByDocName.get(editingRow?.document_name ?? '') ?? 0) : null, companyHoldersByDocName?.get(editingRow?.document_name ?? '') ?? 0)}
              </span>
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button
                type="button"
                ref={deleteCancel}
                onClick={() => setBookEntryDeleteConfirmOpen(false)}
                disabled={deleting}
                style={{
                  padding: '0.4rem 0.85rem',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 6,
                  background: 'var(--surface)',
                  cursor: deleting ? 'not-allowed' : 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void deleteBookEntry()}
                disabled={deleting}
                style={{
                  padding: '0.4rem 0.85rem',
                  fontWeight: 600,
                  border: 'none',
                  borderRadius: 6,
                  background: deleting ? DEAD_PRESS_FILL : '#dc2626',
                  color: deleting ? DEAD_PRESS_TEXT : '#fff',
                  cursor: deleting ? 'not-allowed' : 'pointer',
                }}
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      ) : null

  if (embedded) {
    return (
      <div>
        {body}
        {deleteConfirm}
      </div>
    )
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 712,
        padding: 'calc(1rem + env(safe-area-inset-top, 0px)) 1rem calc(1rem + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="contract-book-title"
        style={{
          background: 'var(--surface)',
          padding: '1.25rem',
          borderRadius: 8,
          minWidth: 320,
          maxWidth: 'min(96vw, 720px)',
          maxHeight: 'min(90vh, 100%)',
          overflow: 'auto',
          width: '100%',
        }}
      >
        {body}
      </div>
      {deleteConfirm}
      {closeAsk.ask}
    </div>
  )
}
