import { Fragment, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useReloadDraft } from '../../hooks/useReloadDraft'
import { useAuth } from '../../hooks/useAuth'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import {
  AGREEMENTS_EMPTY_PAGE,
  AGREEMENTS_PAGE,
  AGREEMENTS_SITE_KEYS_MAX,
  AGREEMENTS_SITE_WORDS,
  agreementSiteWords,
  agreementsSiteSentence,
  AGREEMENT_GROUP_COLORS,
  AGREEMENT_STATE_COLORS,
  agreementCountWords,
  agreementDayWords,
  agreementDoor,
  agreementReaderDoor,
  agreementsReaderDoorsWords,
  agreementFindWords,
  agreementJobTail,
  agreementJobTitle,
  agreementKindChips,
  agreementMonthGroups,
  agreementName,
  agreementNeedsAList,
  agreementPaperKindWords,
  agreementSignerWords,
  agreementSigningForWords,
  agreementStateChip,
  agreementStateChips,
  agreementTag,
  agreementsEmptyWords,
  agreementsKeptSite,
  AGREEMENTS_SITE_KEPT_KEY,
  type AgreementsSitePick,
  agreementsNarrowed,
  agreementsPickFromSearch,
  agreementsReader,
  AGREEMENTS_KIND_PARAM,
  AGREEMENTS_STATE_PARAM,
  canActOnAgreements,
  waitingChipLabel,
  type AgreementRow,
  type KindPick,
  type StateAsk,
  type StatePick,
  linkMadeByHandOnRow,
} from '../../lib/documents/agreementsLedger'
import { countAgreementsNotSent, countAgreementsWaiting, readAgreements } from '../../lib/documents/agreementsLedgerIo'
import {
  SHOW_SIGNING_LINK_LABEL,
  linkWindowName,
  agreementPressName,
  SEND_AGAIN_LABEL,
  SEND_LABEL,
  agreementCanBeSent,
  agreementCanBeSentAgain,
  agreementMayHaveReminders,
  agreementOpensContractWindow,
  showSigningLinkConfirm,
} from '../../lib/documents/agreementsActs'
import { TAKE_BACK_LABEL, canTakeBackPapers, takeBackConfirm, takeBackHolder, takeBackOutcomeWords, takeBackVerdict } from '../../lib/documents/paperTakeBack'
import { takeBackCompanyPaper, takeBackPartyPaper } from '../../lib/documents/paperTakeBackIo'
import { canOpenSignedRecord } from '../../lib/contracts/partyPapers'
import { findAgreementHint, paperChipFloor, paperNamePress, paperPressFloor } from '../../lib/documents/agreementsPhonePress'
import { readPersonPaperSendFacts, readSigningLinkRow, sendPersonPaperForSignature, type PersonPaperSendFacts } from '../../lib/contracts/personPaperSendIo'
import { ADD_TO_A_LIST_LABEL } from '../../lib/documents/paperPartyList'
import { NO_PAPER_REMINDERS, readPaperReminders, writePaperReminderSwitch, type PaperReminders } from '../../lib/contracts/personPaperReminderIo'
import { paperReminderLine, paperReminderWords, reminderSwitchWords, TURN_REMINDERS_OFF_LABEL, TURN_REMINDERS_ON_LABEL } from '../../../supabase/functions/_shared/personPaperReminder'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { formatErrorMessage } from '../../utils/errorHandling'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { emptyWordsWithPress } from '../../lib/emptyWords'
import { fetchJobWithDetailsById } from '../../lib/fetchJobWithDetailsById'
import { loadJobContractRows } from '../../lib/jobs/jobLienPaperIo'
import { openHtmlWindowWhenReady } from '../../lib/jobsDocuments/printWindow'
import { calendarYmdInAppTzFromIso, formatWorkDateYmdMonthDayShort, todayYmdInAppTz } from '../../utils/dateUtils'
import type { JobWithDetails } from '../../types/jobWithDetails'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { AgreementsSendPaper } from './AgreementsSendPaper'
import type { SigningLinkRow } from '../../lib/contracts/signingLinkWatch'
import { SHOW_CODE_AGAIN_LABEL, dropSigningLink, keptLinkBefore, keptSigningLink, keptSigningLinkEntry } from '../../lib/contracts/signingLinkKept'
import { SigningCodePress } from '../contracts/SigningCodePress'
import { PrintCodesSection } from '../contracts/PrintCodesSection'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { PaperSitePicker } from './PaperSitePicker'
import { SITE_LINK_PARAM, SITE_LINK_WORDS, siteLinkAsked, siteLinkCopiedWords, siteLinkUrl } from '../../lib/documents/siteLink'
import { makeSiteLink, openSiteLink } from '../../lib/documents/siteLinkIo'
import { SiteLinkNotice } from './SiteLinkNotice'
import { siteLinkPressStyle } from './siteLinkPressStyle'
import { JobPapersWaitingWindow } from '../jobs/JobPapersWaitingWindow'
import { AddressSortControl, AddressSortSentence } from './DocumentsAddressSort'
import { PhoneSheet } from '../PhoneSheet'
import { AGREEMENTS_PHONE_WORDS, AGREEMENTS_SHEET_BODY, agreementsFiltersLabel, agreementsFiltersName, agreementsFiltersOn, agreementsListLine } from '../../lib/documents/agreementsPhoneHeader'
import { BY_ADDRESS_WORDS } from '../../lib/addresses/byAddress'
import { FIND_BY_ADDRESS_WORDS } from '../../lib/documents/addressGather'
import { useAddressSort } from '../../hooks/useAddressSort'
import { addressBands } from '../../lib/addresses/byAddress'
import { agreementRowAddresses, ledgerRowId } from '../../lib/documents/ledgerRowAddresses'
import { developmentIdsOfRows, type PaperSite } from '../../lib/addresses/paperSite'
import { samePlaceKeys } from '../../lib/addresses/lookAlikes'
import { readAnswers } from '../../hooks/useAddressLookAlikes'
import { AgreementsContractLibrary } from './AgreementsContractLibrary'
import { useDevelopmentNames } from '../../hooks/useDevelopmentNames'
import { UploadDocument } from './UploadDocument'
import { UploadedDocumentsList } from './UploadedDocumentsList'
import type { FormTemplateRow } from '../../lib/forms/formTemplateRepo'
import { UPLOAD_A_DOCUMENT_LABEL, canUploadDocuments } from '../../lib/documents/uploadFile'
import { EmptyState } from '../EmptyState'
import { IconPress } from '../IconPress'
import { ContractLibraryIcon, FindByAddressIcon, FindBySiteIcon } from '../icons/AgreementsHeaderIcons'
import JobContractModal from '../jobs/JobContractModal'
import { buildJobContractRecordHtml } from '../jobs/JobContractRecordModal'
import { documentsLinkButton, documentsQuietButton } from '../jobs/jobDocumentsStyles'

/**
 * Documents → Agreements (punch list #376): every agreement the app makes, sends, signs or stores, one list, newest
 * first. A job's contract, a warranty, a GC's own paper, a signed paper the office filed, a staff, sub or partner
 * agreement and a sub work order each keep their own window; this tab lists them side by side, a line each: its kind,
 * its name, who it is with and the job, where it stands in that kind's own words, and its day. A chip picks a kind or a
 * state, the box finds by customer, job number, person or paper, and a press opens the window that kind already has.
 * A staff, sub or partner paper that waits on a signature acts where it sits: Send again and Show the signing link, both
 * through the sender People → Contracts uses (`lib/documents/agreementsActs.ts`), and the list reads again after.
 * An outside party's paper that is not signed also carries **Take back** (punch list #403): the paper is deleted and its
 * signing link ends, after a confirm that says so (`lib/documents/paperTakeBack.ts`). A signed paper is kept. The
 * press is the leader's and a dev's, the two roles that delete a paper anywhere in the app.
 * **Send a paper**, beside the box, sends a Contract Book paper to a person (`AgreementsSendPaper.tsx`), and
 * **Contract library** opens the library People → Contracts opens, in place (`AgreementsContractLibrary.tsx`).
 * An outside party's paper is listed whatever its kind and state (punch list #403, the owner's first decision): a W-9 or
 * a certificate carries a second tag that says so, and one that was made and never sent reads *not sent*, under a
 * **Not sent** chip that shows while one exists, with **Send** and **Take back** on its line.
 * The read is the `agreements_on_file` view, where each table's own row security decides what the reader sees; a read
 * that fails says so with Retry and never reads as an empty ledger. The rules are `lib/documents/agreementsLedger.ts`.
 *
 * An estimator has the tab to read (punch list #403, call 8). They are drawn the chips for the kinds their role reads,
 * no **Send a paper**, no **Contract library**, and no act on a line. Since the owner's second decision a signed
 * line's name is a press that opens the signed record, the one window their role reads whole (`agreementReaderDoor`):
 * a waiting paper's name and a job are plain words. A training account reads the lines and opens nothing
 * (`canOpenSignedRecord`). Sending stays with the four roles, and the server holds that too.
 *
 * At a desk the header is four rows (v2.9296, the owner's pick of header way E): the bar, the Kind chips, the State
 * chips with **Sort** at the row's end, and the count. On the bar **Send a paper** keeps its words beside the find
 * box, and **Show a signing code**, **Contract library**, **Upload a document**, **Find by site…** and **Find by
 * address…** are icons (`IconPress`), each with its name on hover and on keyboard focus. The presses are one group
 * that never breaks: in a window too narrow for the box and the group on one line, the box takes its own row and the
 * group stands in one row under it.
 *
 * On a phone (640 px and under) every press stands a fingertip tall: a line's name, its acts, the chips, the find box,
 * Contract library and Show more (`lib/documents/agreementsPhonePress.ts`). A desk's look is as it was. A job's name
 * inside a line's sentence and the two links in the foot's sentence stay the height of their words.
 *
 * With `embedSearch` (the Search tab) the box is the page's own: the tab draws no box and no chips, asks for the words
 * it is handed across every kind and every state, so a voided paper is found too, and stays quiet until there are two
 * letters.
 */

const WorkOrderAssemblerModal = lazy(() => import('../jobs/WorkOrderAssemblerModal').then((m) => ({ default: m.WorkOrderAssemblerModal })))
const PaperPartyAddToList = lazy(() => import('./PaperPartyAddToList').then((m) => ({ default: m.PaperPartyAddToList })))
const PersonContractSignedRecordModal = lazy(() => import('../contracts/PersonContractSignedRecordModal').then((m) => ({ default: m.PersonContractSignedRecordModal })))
const ContractSendWindow = lazy(() => import('../contracts/ContractSendWindow').then((m) => ({ default: m.ContractSendWindow })))
const SigningLinkWindow = lazy(() => import('../contracts/SigningLinkWindow').then((m) => ({ default: m.SigningLinkWindow })))

const band: CSSProperties = {
  position: 'sticky',
  top: 0,
  zIndex: 1,
  margin: '0.5rem 0 0',
  padding: '0.4rem 0.6rem',
  borderRadius: 6,
  background: 'var(--bg-subtle)',
  borderLeft: '3px solid var(--text-blue-700)',
  color: 'var(--text-strong)',
  fontSize: '0.875rem',
  fontWeight: 800,
}
const bandCount: CSSProperties = { marginLeft: '0.5rem', color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.8125rem' }
const line: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.25rem 0.9rem',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  padding: '0.55rem 0.6rem',
  borderBottom: '1px solid var(--border)',
  background: 'var(--surface)',
}
const lineLeft: CSSProperties = { minWidth: 0, flex: '1 1 20rem' }
const lineRight: CSSProperties = { display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }
const tag: CSSProperties = { display: 'inline-block', verticalAlign: 'text-bottom', marginRight: '0.45rem', padding: '0.08rem 0.45rem', borderRadius: 999, fontSize: '0.7rem', fontWeight: 600, whiteSpace: 'nowrap' }
const subLine: CSSProperties = { display: 'block', color: 'var(--text-muted)', fontSize: '0.8125rem', marginTop: '0.1rem', overflowWrap: 'anywhere' }
const jobLink: CSSProperties = { fontWeight: 600, color: 'var(--text-green-700)', textDecoration: 'none' }
const stateChip: CSSProperties = { padding: '0.08rem 0.5rem', borderRadius: 999, fontSize: '0.7rem', fontWeight: 600, whiteSpace: 'nowrap' }
const day: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.8125rem', whiteSpace: 'nowrap' }
const quiet: CSSProperties = { margin: 0, color: 'var(--text-muted)', fontSize: '0.8125rem' }
/** A site's link (punch list #439): the line after **Copy a link**, amber for a site under a secrecy paper, and the box that shows the link. */
const linkSaidPlain: CSSProperties = { display: 'grid', gap: '0.35rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }
const linkSaidAmber: CSSProperties = { display: 'grid', gap: '0.35rem', fontSize: '0.8125rem', padding: '0.45rem 0.65rem', border: '1px solid var(--border-amber)', borderRadius: 6, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' }
const linkBox: CSSProperties = { width: '100%', minHeight: 44, padding: '0 0.6rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: '0.8125rem', boxSizing: 'border-box' }
const secretChip: CSSProperties = { fontSize: '0.6875rem', fontWeight: 700, borderRadius: 999, padding: '0.1rem 0.5rem', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', border: '1px solid var(--border-amber)', whiteSpace: 'nowrap' }
const doorLink: CSSProperties = { color: 'var(--text-link)', fontWeight: 600 }
const nameText: CSSProperties = { fontWeight: 600, color: 'var(--text-strong)' }
/** The second tag on a party's paper that is not an agreement: an outline, since it names the paper and not a group. */
const kindTag: CSSProperties = { background: 'transparent', color: 'var(--text-700)', boxShadow: 'inset 0 0 0 1px var(--border-strong)' }
/** What a line opens for someone who reads the tab and acts on nothing. */
const actBusy: CSSProperties = { ...documentsQuietButton, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'wait' }
/** Add to a list: the one press on a line that makes a record, so it reads as the main press. */
const addPress: CSSProperties = { ...documentsQuietButton, background: '#2563eb', border: '1px solid #2563eb', color: 'white', fontWeight: 600 }
/**
 * The least the find box is given on the bar's line before the presses fold under it (v2.9296). With the five icons
 * and Send a paper beside it, the fold comes at about 880 px of page.
 */
const FIND_BOX_FLOOR = '27rem'
/** The bar's presses: one group that wraps under the find box whole, and never breaks apart. */
const barPresses: CSSProperties = { display: 'flex', flex: '0 0 auto', flexWrap: 'nowrap', gap: '0.5rem', alignItems: 'stretch' }
/** The State chips and Sort on one row: Sort at the row's end, and under the chips at their start when it wraps. */
const stateRow: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem 1rem' }
/** Take back deletes a paper, so its words are red: the one press on a line that removes something. */
const takeBackPress: CSSProperties = { ...documentsQuietButton, color: 'var(--text-red-700)' }

/**
 * A phone's sheet takes the cursor on its title as it opens, and hands it back to the press that opened it (finding
 * 774: the cursor stood on the press behind an open sheet, and on no press after **Done**). The press is kept by
 * hand in `opener`, never read from where the cursor is: a phone's Safari moves no cursor when a button is tapped,
 * so the cursor may still be where the last sheet left it.
 */
function useSheetCursor(open: boolean, title: RefObject<HTMLElement | null>, opener: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!open) return
    // Read as the sheet opens: the press that opened this sheet, whatever opens next.
    const back = opener.current
    title.current?.focus()
    return () => {
      if (back?.isConnected) back.focus()
    }
  }, [open, title, opener])
}

function pickChipStyle(pressed: boolean, narrow: boolean): CSSProperties {
  const base: CSSProperties = { ...documentsQuietButton, borderRadius: 999, fontWeight: pressed ? 700 : 500, ...paperChipFloor(narrow) }
  return pressed ? { ...base, background: 'var(--bg-blue-tint)', border: '1px solid #3b82f6', color: 'var(--text-blue-700)' } : base
}

export function DocumentsAgreementsTab({
  embedSearch,
  onClearEmbedSearch,
  onFindByAddress,
}: {
  embedSearch?: string
  onClearEmbedSearch?: () => void
  /**
   * Opens the page's own **Find by address…**. On this tab that press stands in the tab's header: an icon on the bar
   * at a desk, and a line under **More** on a phone.
   */
  onFindByAddress?: () => void
} = {}) {
  const embedded = embedSearch !== undefined
  const { user, role, readOnly } = useAuth()
  /** A phone: every press on the tab stands a fingertip tall (`agreementsPhonePress.ts`). A desk adds nothing. */
  const narrow = useNarrowViewport640()
  const pressFloor = paperPressFloor(narrow)
  const namePress = paperNamePress(narrow)
  /** A phone's header: five rows, with the chips in one sheet and the quiet presses under **More**. A computer is as it was. */
  const phoneHeader = narrow && !embedded
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  // A sheet takes the cursor as it opens, on its title, and hands it back to the press that opened it (finding 774).
  const sheetOpener = useRef<HTMLElement | null>(null)
  const filtersTitle = useRef<HTMLHeadingElement>(null)
  const moreTitle = useRef<HTMLHeadingElement>(null)
  useSheetCursor(phoneHeader && filtersOpen, filtersTitle, sheetOpener)
  useSheetCursor(phoneHeader && moreOpen, moreTitle, sheetOpener)
  /** A new object opens the upload window: a phone's **More** closes first, then asks (finding 772). */
  const [uploadAsk, setUploadAsk] = useState<object | null>(null)
  /** Whose tab this is: the office acts on it, and an estimator reads it (punch list #403, call 8). */
  const reader = agreementsReader(role)
  const canAct = canActOnAgreements(role)
  /** A reader's signed line opens its record, unless the reader is in training (punch list #403, decision 2). */
  const readerOpensRecords = canOpenSignedRecord(role, readOnly)
  /** Take back deletes a paper, so it is the leader's and a dev's, as deleting one is on People (punch list #403). */
  const mayTakeBack = canAct && canTakeBackPapers(role)
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  // A link can open the tab on a pair of chips (finding 886): the Console's line *Sign the paper* counts by two of
  // them and opens here on those two. The Search tab has no chips and reads no pick.
  const location = useLocation()
  const [, setSearchParams] = useSearchParams()
  const addressPick = useMemo(() => (embedded ? null : agreementsPickFromSearch(location.search, reader)), [embedded, location.search, reader])
  const addressKind = addressPick?.kind ?? null
  const addressState = addressPick?.state ?? null
  const [kind, setKind] = useState<KindPick>(() => addressPick?.kind ?? 'all')
  const [state, setState] = useState<StatePick>(() => addressPick?.state ?? 'live')
  const [typed, setTyped] = useState('')
  const [asked, setAsked] = useState('')
  const [limit, setLimit] = useState(AGREEMENTS_PAGE)
  // A link pressed while the tab is open picks its chips too.
  useEffect(() => {
    if (addressKind == null || addressState == null) return
    setKind(addressKind)
    setState(addressState)
    setLimit(AGREEMENTS_PAGE)
  }, [addressKind, addressState])
  /** A chip pressed by hand takes the link's pick off the address, so the address never names chips the reader has left. */
  const dropAddressPick = () => {
    if (!addressPick) return
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete(AGREEMENTS_KIND_PARAM)
        next.delete(AGREEMENTS_STATE_PARAM)
        return next
      },
      { replace: true },
    )
  }
  /** One site's papers alone (punch list #439): the picked address, and its keys with every spelling answered Same place. */
  // The pick is kept in the tab for a page opened again, as the red line's Retry opens it (card #439). Leaving the
  // tab inside the app drops it, as before. The Search tab finds by words alone and keeps none.
  const siteKept = useReloadDraft<AgreementsSitePick>(embedded ? null : AGREEMENTS_SITE_KEPT_KEY)
  /** A site's link (punch list #439): the id the page's address asks for, as it is asked of the database. */
  const linkAsked = useMemo(() => (embedded ? null : siteLinkAsked(new URLSearchParams(location.search).get(SITE_LINK_PARAM))), [embedded, location.search])
  // An address that asks for a link starts with no site: nothing of a site is drawn before the database has answered.
  const [site, setSite] = useState<AgreementsSitePick | null>(() => (linkAsked ? null : agreementsKeptSite(siteKept.read())))
  /** The link of the site that stands, once it is known: opened by its link, or made by **Copy a link**. */
  const [link, setLink] = useState<{ id: string; secret: boolean } | null>(null)
  /** What the asked link did in place of opening: it names no site, it waits on a paper, or the login may not read it. */
  const [linkHold, setLinkHold] = useState<'none' | 'owes_paper' | 'not_yours' | null>(null)
  /** The line after **Copy a link**. It stays until the site is cleared or another press is made. */
  const [linkSaid, setLinkSaid] = useState<{ copied: boolean; secret: boolean; url: string } | null>(null)
  const [linkBusy, setLinkBusy] = useState(false)
  const [linkTries, setLinkTries] = useState(0)
  const [myPapersOpen, setMyPapersOpen] = useState(false)
  useEffect(() => {
    if (!linkAsked) {
      setLinkHold(null)
      return
    }
    let live = true
    openSiteLink(linkAsked).then(
      (answer) => {
        if (!live) return
        if (answer.state === 'open') {
          setSite(answer.pick)
          setLink({ id: linkAsked, secret: answer.secret })
          setLinkHold(null)
          setLimit(AGREEMENTS_PAGE)
          return
        }
        setSite(null)
        setLink(null)
        setLinkHold(answer.state)
      },
      // An ask that fails is no link: the tab draws its list as it does with no pick.
      () => live && setLinkHold(null),
    )
    return () => {
      live = false
    }
  }, [linkAsked, linkTries])
  /** The address never names a site the reader has left: a hand pick and **Clear the site** take the id off it. */
  const dropSiteLink = () => {
    setLink(null)
    setLinkSaid(null)
    setLinkHold(null)
    if (!linkAsked) return
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete(SITE_LINK_PARAM)
        return next
      },
      { replace: true },
    )
  }
  useEffect(() => {
    if (site) siteKept.write(site)
    else siteKept.clear()
  }, [site, siteKept])
  useEffect(() => () => siteKept.clear(), [siteKept])
  const [sitePicking, setSitePicking] = useState(false)
  const [siteBusy, setSiteBusy] = useState(false)
  const [rows, setRows] = useState<AgreementRow[] | null>(null)
  // A paper that names a development says the development by its name on its site line (punch list #439).
  const developments = useDevelopmentNames(useMemo(() => developmentIdsOfRows(rows ?? []), [rows]))
  const [more, setMore] = useState(false)
  const [waiting, setWaiting] = useState<number | null>(null)
  /** How many papers were made and never sent under the kind picked; the Not sent chip shows while it is above none. */
  const [notSent, setNotSent] = useState<number | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [reading, setReading] = useState(false)
  const [tries, setTries] = useState(0)
  const [contractWindow, setContractWindow] = useState<{ job: JobWithDetails; recordId: string } | null>(null)
  const [signedDocId, setSignedDocId] = useState<string | null>(null)
  const [workOrder, setWorkOrder] = useState<{ job: JobWithDetails; commitmentId: string } | null>(null)
  /**
   * The paper whose Send window is open, with what the window needs to know about it: a waiting paper sent `again`, or
   * one that was made and never sent, on its first send.
   */
  const [sendAgain, setSendAgain] = useState<{ documentId: string; facts: PersonPaperSendFacts; again: boolean; firstEmail: boolean } | null>(null)
  /** The signing link just made, shown to copy or to scan (punch list #458). The raw link is kept nowhere else. */
  const [shownLink, setShownLink] = useState<{ url: string; documentId: string; paperName: string; withName: string | null; before: string | null | undefined; firstRow?: SigningLinkRow | null; again?: boolean } | null>(null)
  /** The paper whose party is being added to a list (punch list #403). */
  const [addToList, setAddToList] = useState<string | null>(null)
  const [signedNeedsAList, setSignedNeedsAList] = useState(false)
  /** The Contract library, opened in place; and the paper its Send to… named, which starts Send a paper at the person. */
  const [libraryOpen, setLibraryOpen] = useState(false)
  /** Punch list #453: the list of uploaded documents reads again when this moves, and a line's Open hands its form to the window. */
  const [uploadsVersion, setUploadsVersion] = useState(0)
  const [uploadReopen, setUploadReopen] = useState<{ row: FormTemplateRow } | null>(null)
  const [sendStart, setSendStart] = useState<{ documentName: string } | null>(null)
  /** The one act in flight, `<act>:<line id>`, so a second press waits for the first. */
  const [busyAct, setBusyAct] = useState<string | null>(null)
  /** Reminders by email (punch list #376): the Settings switch and each waiting paper's own state. */
  const [reminders, setReminders] = useState<PaperReminders>(NO_PAPER_REMINDERS)

  // What was typed is asked for once the typing rests, so each key is not a read. The Search tab hands its own words.
  const words = embedded ? (embedSearch ?? '') : typed
  useEffect(() => {
    const t = window.setTimeout(() => setAsked(words), 300)
    return () => window.clearTimeout(t)
  }, [words])

  const findWords = useMemo(() => agreementFindWords(asked), [asked])
  // Under the Search tab nothing is asked until there are two letters to ask for.
  const quietEmbed = embedded && findWords.length === 0
  // The Search tab has no chips: it asks across every kind and every state.
  const kindAsk: KindPick = embedded ? 'all' : kind
  const stateAsk: StateAsk = embedded ? 'any' : state
  // The Search tab finds by words alone. The keys are held as one string, so the read runs again only when they change.
  const siteKeysAsked = embedded || !site ? '' : site.keys.join('|')
  // An address in a development also asks for the papers that name the development (punch list #439).
  const siteDevelopmentAsked = embedded || !site ? null : (site.development?.id ?? null)
  const siteAsk = useMemo(() => (siteKeysAsked ? { keys: siteKeysAsked.split('|'), developmentId: siteDevelopmentAsked } : null), [siteKeysAsked, siteDevelopmentAsked])

  // The site the drawn rows were read for (finding 972). A site just picked, or just cleared, stood its line over the
  // list read before it, every paper's count and all, until its own read answered. Rows read for another site are
  // not drawn: the reading line stands until this site's rows are in.
  const siteTag = `${siteKeysAsked}#${siteDevelopmentAsked ?? ''}`
  const [rowsSite, setRowsSite] = useState(siteTag)
  // A site's own place read comes first, with the picker still open over the list (the held-read look of 972): the
  // rows are another site's from the press on, not only once the site's line draws.
  const otherSiteRows = rows != null && (rowsSite !== siteTag || siteBusy)

  useEffect(() => {
    if (quietEmbed) {
      setRows(null)
      setFailure(null)
      return
    }
    let cancelled = false
    setReading(true)
    void readAgreements({ kind: kindAsk, state: stateAsk, typed: asked, limit, reader, site: siteAsk })
      .then((read) => {
        if (cancelled) return
        setRows(read.rows)
        setRowsSite(siteTag)
        setMore(read.more)
        setFailure(null)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setFailure(recoveryFailureFromError(e, 'The agreements did not read.'))
      })
      .finally(() => {
        if (!cancelled) setReading(false)
      })
    return () => {
      cancelled = true
    }
  }, [kindAsk, stateAsk, asked, limit, tries, quietEmbed, reader, siteAsk, siteTag])

  // The count on Waiting on a signature, under the kind picked; a count that cannot be read leaves the chip's words alone.
  // The Search tab draws no chips, so it asks for no count.
  useEffect(() => {
    if (embedded) return
    let cancelled = false
    void countAgreementsWaiting(kind, reader).then((n) => {
      if (!cancelled) setWaiting(n)
    })
    void countAgreementsNotSent(kind, reader).then((n) => {
      if (!cancelled) setNotSent(n)
    })
    return () => {
      cancelled = true
    }
  }, [kind, tries, embedded, reader])

  // Reminders by email: read for the waiting staff and sub papers on the page. A read that fails leaves the lines as
  // they were: the words are a help, never a gate on the list.
  useEffect(() => {
    const ids = (rows ?? []).filter(agreementMayHaveReminders).map((r) => r.source_id)
    if (ids.length === 0) {
      setReminders(NO_PAPER_REMINDERS)
      return
    }
    let cancelled = false
    void readPaperReminders(ids)
      .then((read) => {
        if (!cancelled) setReminders(read)
      })
      .catch(() => {
        if (!cancelled) setReminders(NO_PAPER_REMINDERS)
      })
    return () => {
      cancelled = true
    }
  }, [rows])

  const retry = useCallback(() => setTries((n) => n + 1), [])
  // A paper made by the send press, or one taken back: the list reads again, and so does *Uploaded documents*, whose line counts the
  // papers out on each document (finding 981).
  const paperSent = useCallback(() => {
    setTries((n) => n + 1)
    setUploadsVersion((n) => n + 1)
  }, [])

  // The Contract window says when a contract changed; the list reads again so its line follows.
  useEffect(() => {
    window.addEventListener('job-contract-changed', retry)
    return () => window.removeEventListener('job-contract-changed', retry)
  }, [retry])

  const today = todayYmdInAppTz()
  // Sort by address (punch list #456, step 8): the page of lines the tab holds, under their addresses.
  const listed = useMemo(() => rows ?? [], [rows])
  const addressSort = useAddressSort({ rows: listed, addressesOf: agreementRowAddresses, idOf: ledgerRowId, noun: 'agreement', cap: more ? { read: listed.length, max: listed.length } : null })
  const groups = useMemo(
    () => (addressSort.groups && !embedded ? addressBands(addressSort.groups).map((b) => ({ ym: b.key, label: b.label, rows: b.rows })) : agreementMonthGroups(listed)),
    [addressSort.groups, embedded, listed],
  )
  const query = { kind: kindAsk, state: stateAsk, typed: asked, site: siteAsk }
  const narrowed = agreementsNarrowed(query)
  const clear = () => {
    setTyped('')
    setKind('all')
    setState('live')
    setSite(null)
    dropSiteLink()
    setLimit(AGREEMENTS_PAGE)
    dropAddressPick()
    if (embedded) onClearEmbedSearch?.()
  }

  /** A site was picked in **Find by site…**, or **Every site**. Two spellings answered Same place are one site. */
  const pickSite = async (picked: PaperSite | null) => {
    if (siteBusy) return
    dropSiteLink()
    if (!picked || picked.kind !== 'address') {
      setSite(null)
      setSitePicking(false)
      setLimit(AGREEMENTS_PAGE)
      return
    }
    setSiteBusy(true)
    // Without the answers the picked spelling is still asked for.
    const answers = await readAnswers().catch(() => [])
    setSite({ address: picked.address, keys: [...samePlaceKeys(picked.key, answers)].slice(0, AGREEMENTS_SITE_KEYS_MAX), development: picked.development ?? null })
    setSiteBusy(false)
    setSitePicking(false)
    setLimit(AGREEMENTS_PAGE)
  }

  /**
   * **Copy a link** (punch list #439): the site's id is made at the first press and read at every later one, and the
   * link carries the id alone. A browser that refuses the clipboard is shown the link to select.
   */
  const copySiteLink = async () => {
    if (!site || linkBusy) return
    setLinkBusy(true)
    try {
      let known = link
      if (!known) {
        const id = await makeSiteLink(site)
        // The words differ for a site under a secrecy paper. A read that fails leaves the plain words, which stay true.
        const answer = await openSiteLink(id).catch(() => null)
        known = { id, secret: answer?.state === 'owes_paper' || (answer?.state === 'open' && answer.secret) }
        setLink(known)
      }
      const url = siteLinkUrl(window.location.origin, known.id)
      let copied = true
      try {
        await navigator.clipboard.writeText(url)
      } catch {
        copied = false
      }
      setLinkSaid({ copied, secret: known.secret, url })
    } catch (e) {
      setLinkSaid(null)
      showToast(formatErrorMessage(e, SITE_LINK_WORDS.notMade), 'error')
    } finally {
      setLinkBusy(false)
    }
  }

  const open = async (row: AgreementRow) => {
    const door = agreementDoor(row)
    if (door.kind === 'person-signed') {
      setSignedDocId(door.documentId)
      // A signed paper whose party is on no list carries Add to a list on its record too, for the roles that name one.
      setSignedNeedsAList(canAct && agreementNeedsAList(row))
      return
    }
    if (door.kind === 'contract' && !agreementOpensContractWindow(row)) {
      // A voided contract opens as the preview of the page that went out: the Contract window opens on the job's live
      // contract, never on a voided record. The preview opens inside the press, so a popup blocker allows it, and takes
      // the page once the job and the contract are read.
      const ok = await openHtmlWindowWhenReady(async () => {
        const [job, contracts] = await Promise.all([fetchJobWithDetailsById(door.jobId), loadJobContractRows(door.jobId)])
        const contract = contracts.find((c) => c.id === door.recordId)
        if (!job || !contract) throw new Error('not read')
        return buildJobContractRecordHtml(contract, job, null)
      })
      if (!ok) showToast('The contract did not open. Allow popups for this page, then press it again.', 'error')
      return
    }
    if (door.kind === 'contract' || door.kind === 'work-order') {
      const job = await fetchJobWithDetailsById(door.jobId)
      if (!job) {
        showToast(door.kind === 'contract' ? 'Could not load the job for this contract' : 'Could not load the job for this work order', 'error')
        return
      }
      if (door.kind === 'contract') setContractWindow({ job, recordId: door.recordId })
      else setWorkOrder({ job, commitmentId: door.commitmentId })
    }
  }

  // Send again, or Send for a paper that was never sent: read who the paper is with and their address, then open the
  // Send window on it.
  const openSend = async (row: AgreementRow, again: boolean) => {
    if (busyAct) return
    setBusyAct(`send:${row.id}`)
    try {
      const facts = await readPersonPaperSendFacts(row.source_id, user?.id)
      // A paper whose link was only ever made by hand was never emailed: the window says it is the first email (finding 695).
      setSendAgain({ documentId: row.source_id, facts, again, firstEmail: again && linkMadeByHandOnRow(row) })
    } catch (e) {
      showToast(formatErrorMessage(e, 'The paper did not open to send.'), 'error')
    } finally {
      setBusyAct(null)
    }
  }

  // The paper's own switch for reminders by email. The list reads again, so the line says what is true now.
  const switchReminders = async (row: AgreementRow, turnOn: boolean) => {
    if (busyAct) return
    setBusyAct(`remind:${row.id}`)
    try {
      await writePaperReminderSwitch(row.source_id, turnOn)
      showToast(reminderSwitchWords(turnOn, row.with_name), 'success')
      retry()
    } catch (e) {
      showToast(formatErrorMessage(e, turnOn ? 'The reminders were not turned on.' : 'The reminders were not turned off.'), 'error')
    } finally {
      setBusyAct(null)
    }
  }

  // Show the signing link (punch list #458, step 1): a new link is made and nothing is emailed. The confirm says the
  // link sent before stops working, since the signer may still hold that email. The link then shows in its own
  // window, to copy or to scan as a code, and the window says when the paper is opened and signed. The row's opened
  // stamp is read first, so only a look at the new link reads as opened; a read that fails leaves that to the window.
  const showSigningLink = async (row: AgreementRow) => {
    if (busyAct) return
    if (!(await confirmDialog(showSigningLinkConfirm(row)))) return
    setBusyAct(`link:${row.id}`)
    try {
      let before: string | null | undefined
      try {
        before = (await readSigningLinkRow(row.source_id))?.signer_last_viewed_at ?? null
      } catch {
        before = undefined
      }
      const sent = await sendPersonPaperForSignature({ documentId: row.source_id, mode: 'link' })
      if (!sent.acceptUrl) throw new Error('The signing link did not come back.')
      setShownLink({ url: sent.acceptUrl, documentId: row.source_id, paperName: row.paper_name, withName: linkWindowName(row), before })
      retry()
    } catch (e) {
      showToast(formatErrorMessage(e, 'The signing link was not made.'), 'error')
    } finally {
      setBusyAct(null)
    }
  }

  // Show the code again (finding 691): the tab that made a paper's link still holds it, so the same code shows with
  // no new link made and nothing ended. The window is handed the opened stamp from before the link was made, which
  // the tab kept beside it, and the row as it reads now: a paper opened on this link reads Opened at once (finding
  // 709). Handed the stamp as it stood now, the window read Waiting for a paper opened a minute before.
  const showCodeAgain = async (row: AgreementRow) => {
    const kept = keptSigningLinkEntry(row.source_id)
    if (busyAct || !kept) return
    let now: SigningLinkRow | null | undefined
    try {
      now = await readSigningLinkRow(row.source_id)
    } catch {
      now = undefined
    }
    const before = keptLinkBefore(kept, now === undefined ? undefined : (now?.signer_last_viewed_at ?? null))
    setShownLink({ url: kept.url, documentId: row.source_id, paperName: row.paper_name, withName: linkWindowName(row), before, firstRow: now, again: true })
  }

  // Take back: the paper is deleted and its signing link ends with it. The confirm says so first. The delete itself
  // asks for an unsigned paper, so one signed a moment ago is kept, and the office is told which it was. A trade
  // company's own paper goes through its function, which refuses in words a paper GC mode is waiting on.
  const takeBack = async (row: AgreementRow) => {
    if (busyAct || !mayTakeBack) return
    const verdict = takeBackVerdict(row)
    if (!verdict.ok) return
    if (!(await confirmDialog(takeBackConfirm(row, verdict.sent)))) return
    setBusyAct(`back:${row.id}`)
    try {
      const outcome = takeBackHolder(row.kind) === 'company' ? await takeBackCompanyPaper(row.source_id) : await takeBackPartyPaper(row.source_id)
      const told = takeBackOutcomeWords(outcome, row, verdict.sent)
      showToast(told.words, told.tone)
      // *Uploaded documents* counts the papers out on each document, so it reads again too (finding 984).
      paperSent()
    } catch (e) {
      showToast(formatErrorMessage(e, 'The paper was not taken back.'), 'error')
    } finally {
      setBusyAct(null)
    }
  }

  const empty = agreementsEmptyWords(query, reader)

  // The picks for kind, state and sort. At a desk they stand in the page: the kinds on a row, then the states with
  // Sort at the row's end. On a phone they stand in one sheet, one under another.
  const kindChips = (
    <div role="group" aria-label="Kind of agreement" style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
      {agreementKindChips(reader).map((c) => (
        <button
          key={c.key}
          type="button"
          aria-pressed={kind === c.key}
          onClick={() => {
            setKind(c.key)
            setLimit(AGREEMENTS_PAGE)
            dropAddressPick()
          }}
          style={pickChipStyle(kind === c.key, narrow)}
        >
          {c.label}
        </button>
      ))}
    </div>
  )
  const stateChips = (
    <div role="group" aria-label="State" style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', minWidth: 0 }}>
      {agreementStateChips(notSent, state).map((c) => (
        <button
          key={c.key}
          type="button"
          aria-pressed={state === c.key}
          onClick={() => {
            setState(c.key)
            setLimit(AGREEMENTS_PAGE)
            dropAddressPick()
          }}
          style={pickChipStyle(state === c.key, narrow)}
        >
          {c.key === 'waiting' ? waitingChipLabel(c.label, waiting) : c.key === 'not_sent' ? waitingChipLabel(c.label, notSent) : c.label}
        </button>
      ))}
    </div>
  )
  const sortControl = <AddressSortControl on={addressSort.on} onChange={addressSort.setOn} />
  const filtersOn = agreementsFiltersOn({ kind, state, byAddress: addressSort.on })
  /** Opens a phone's sheet and keeps the press that opened it, where the cursor goes back to. */
  const openSheet = (press: HTMLElement, open: (on: boolean) => void) => {
    sheetOpener.current = press
    open(true)
  }
  // *70 agreements · Sent and signed · Newest first*: what a phone's list shows, in words.
  const listLine = agreementsListLine({
    count: rows != null && !otherSiteRows && rows.length > 0 ? (more ? `The newest ${agreementCountWords(rows.length)}` : agreementCountWords(rows.length)) : '',
    kindLabel: kind === 'all' ? null : (agreementKindChips(reader).find((c) => c.key === kind)?.label ?? null),
    stateLabel: agreementStateChips(notSent, state).find((c) => c.key === state)?.label ?? '',
    sortLabel: addressSort.on ? BY_ADDRESS_WORDS.byAddress : BY_ADDRESS_WORDS.newest,
  })

  // A site's link that does not open for this reader (punch list #439). Nothing of the site is drawn, and no list.
  if (!embedded && linkHold === 'owes_paper') {
    return (
      <section aria-label="Agreements">
        <SiteLinkNotice
          words={SITE_LINK_WORDS.owes}
          testId="site-link-owes"
          press={
            <button type="button" style={siteLinkPressStyle('blue')} onClick={() => setMyPapersOpen(true)}>
              {SITE_LINK_WORDS.owes.press}
            </button>
          }
        />
        {myPapersOpen ? (
          <JobPapersWaitingWindow
            onClose={() => {
              // The link opens once the paper is signed: ask again as the window closes.
              setMyPapersOpen(false)
              setLinkTries((n) => n + 1)
            }}
          />
        ) : null}
      </section>
    )
  }
  if (!embedded && linkHold === 'not_yours') {
    return (
      <section aria-label="Agreements">
        <SiteLinkNotice
          words={SITE_LINK_WORDS.notYours}
          testId="site-link-not-yours"
          press={
            <Link to="/dashboard" style={siteLinkPressStyle('grey')}>
              {SITE_LINK_WORDS.notYours.press}
            </Link>
          }
        />
      </section>
    )
  }

  return (
    <section aria-label="Agreements" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      {!embedded && !phoneHeader ? (
        // The bar's presses and its find box stand one height on a line (finding 727): the quiet presses stood 28 px
        // beside Send a paper's 36. The find box and the group of presses stretch to the tallest on the line, and each
        // press stretches inside its group. The group wraps under the box whole (v2.9296).
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'stretch' }} data-testid="documents-agreements-bar">
          <input
            type="search"
            value={typed}
            onChange={(ev) => {
              setTyped(ev.target.value)
              setLimit(AGREEMENTS_PAGE)
            }}
            placeholder={findAgreementHint(narrow)}
            aria-label="Find an agreement"
            style={{ flex: `1 1 ${FIND_BOX_FLOOR}`, minWidth: 0, textOverflow: 'ellipsis', padding: '0.5rem 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', font: 'inherit', boxSizing: 'border-box', ...pressFloor }}
          />
          <div style={barPresses} data-testid="documents-agreements-bar-presses">
            {canAct ? (
              <>
                {/* The one press in words, and the one filled: it is what most people come for. */}
                <AgreementsSendPaper onSent={paperSent} startOn={sendStart} onOpenLibrary={() => setLibraryOpen(true)} />
                {/* Punch list #458: one code for everyone at the table. No job is open here, so the press asks which site first. */}
                <SigningCodePress role={role} site={null} askSite bare iconPress="bar" testId="agreements-signing-code" onChanged={retry} />
                <IconPress icon={<ContractLibraryIcon />} label="Contract library" size="bar" onClick={() => setLibraryOpen(true)} />
                {/* Punch list #453: a document of the office's own, uploaded to be marked and sent. */}
                {canUploadDocuments(role) ? (
                  <UploadDocument
                    iconPress="bar"
                    reopen={uploadReopen}
                    onChanged={() => {
                      retry()
                      setUploadsVersion((n) => n + 1)
                    }}
                    onSend={(documentName) => setSendStart({ documentName })}
                  />
                ) : null}
              </>
            ) : null}
            {/* A pin and a house are near in meaning, so each says under its name what it finds. The two stand at the
                bar's end, and hang their labels from their own end so none runs past the page. */}
            <IconPress icon={<FindBySiteIcon />} label={AGREEMENTS_SITE_WORDS.find} hint={AGREEMENTS_SITE_WORDS.hint} size="bar" tipSide="end" onClick={() => setSitePicking(true)} />
            {onFindByAddress ? <IconPress icon={<FindByAddressIcon />} label={FIND_BY_ADDRESS_WORDS.find} hint={FIND_BY_ADDRESS_WORDS.hint} size="bar" tipSide="end" onClick={onFindByAddress} /> : null}
          </div>
        </div>
      ) : null}
      {phoneHeader ? (
        <>
          {/* Row 3: the find box at full width, and one press for every filter, with how many are on. */}
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'stretch' }} data-testid="documents-agreements-bar">
            <input
              type="search"
              value={typed}
              onChange={(ev) => {
                setTyped(ev.target.value)
                setLimit(AGREEMENTS_PAGE)
              }}
              placeholder={findAgreementHint(narrow)}
              aria-label="Find an agreement"
              style={{ flex: '1 1 auto', minWidth: 0, padding: '0.5rem 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', font: 'inherit', boxSizing: 'border-box', ...pressFloor }}
            />
            <button type="button" aria-label={agreementsFiltersName(filtersOn)} aria-haspopup="dialog" style={{ ...documentsQuietButton, ...pressFloor, flex: '0 0 auto', fontWeight: filtersOn > 0 ? 700 : 500 }} onClick={(ev) => openSheet(ev.currentTarget, setFiltersOpen)} data-testid="documents-agreements-filters">
              {agreementsFiltersLabel(filtersOn)}
            </button>
          </div>
          {/* Row 4: Send a paper as the one big press, the signing code beside it, and More for the rest. */}
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'stretch' }} data-testid="documents-agreements-presses">
            {canAct ? (
              <>
                <div style={{ flex: '1 1 auto', minWidth: 0, display: 'grid' }}>
                  <AgreementsSendPaper wide onSent={paperSent} startOn={sendStart} onOpenLibrary={() => setLibraryOpen(true)} />
                </div>
                <SigningCodePress role={role} site={null} askSite bare short buttonStyle={{ ...documentsQuietButton, ...pressFloor, flex: '0 0 auto' }} testId="agreements-signing-code" onChanged={retry} />
              </>
            ) : null}
            <button type="button" aria-haspopup="dialog" style={{ ...documentsQuietButton, ...pressFloor, flex: canAct ? '0 0 auto' : '1 1 auto' }} onClick={(ev) => openSheet(ev.currentTarget, setMoreOpen)} data-testid="documents-agreements-more">
              {AGREEMENTS_PHONE_WORDS.more}
            </button>
          </div>
          {/* Row 5: what the list shows, in words, with the way to change it. */}
          <p style={{ ...quiet, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', margin: 0 }} data-testid="documents-agreements-line">
            <span style={{ minWidth: 0 }}>{listLine}</span>
            <button type="button" aria-haspopup="dialog" style={{ ...documentsLinkButton, ...pressFloor, flex: '0 0 auto' }} onClick={(ev) => openSheet(ev.currentTarget, setFiltersOpen)}>
              {AGREEMENTS_PHONE_WORDS.change}
            </button>
          </p>
          {filtersOpen ? (
            <PhoneSheet label={AGREEMENTS_PHONE_WORDS.sheetTitle} title={AGREEMENTS_PHONE_WORDS.sheetTitle} titleRef={filtersTitle} onClose={() => setFiltersOpen(false)} dataAttrs={{ 'data-agreements-filters': '' }}>
              <div style={{ ...AGREEMENTS_SHEET_BODY, gap: '0.75rem' }} data-testid="documents-agreements-sheet-body">
                {kindChips}
                {stateChips}
                {sortControl}
                <button type="button" style={{ ...addPress, ...pressFloor }} onClick={() => setFiltersOpen(false)}>
                  {AGREEMENTS_PHONE_WORDS.done}
                </button>
              </div>
            </PhoneSheet>
          ) : null}
          {moreOpen ? (
            <PhoneSheet label={AGREEMENTS_PHONE_WORDS.moreTitle} title={AGREEMENTS_PHONE_WORDS.more} titleRef={moreTitle} onClose={() => setMoreOpen(false)} dataAttrs={{ 'data-agreements-more': '' }}>
              <div style={{ ...AGREEMENTS_SHEET_BODY, gap: '0.5rem' }} data-testid="documents-agreements-sheet-body">
                {canAct ? (
                  <button
                    type="button"
                    style={{ ...documentsQuietButton, ...pressFloor, textAlign: 'left' }}
                    onClick={() => {
                      setMoreOpen(false)
                      setLibraryOpen(true)
                    }}
                  >
                    Contract library
                  </button>
                ) : null}
                {/* Punch list #453: a document of the office's own, uploaded to be marked and sent. */}
                {canAct && canUploadDocuments(role) ? (
                  <button
                    type="button"
                    style={{ ...documentsQuietButton, ...pressFloor, textAlign: 'left' }}
                    onClick={() => {
                      setMoreOpen(false)
                      setUploadAsk({})
                    }}
                  >
                    {UPLOAD_A_DOCUMENT_LABEL}
                  </button>
                ) : null}
                {onFindByAddress ? (
                  <button
                    type="button"
                    style={{ ...documentsQuietButton, ...pressFloor, textAlign: 'left' }}
                    onClick={() => {
                      setMoreOpen(false)
                      onFindByAddress()
                    }}
                  >
                    {FIND_BY_ADDRESS_WORDS.find}
                  </button>
                ) : null}
                <button
                  type="button"
                  style={{ ...documentsQuietButton, ...pressFloor, textAlign: 'left' }}
                  onClick={() => {
                    setMoreOpen(false)
                    setSitePicking(true)
                  }}
                >
                  {AGREEMENTS_SITE_WORDS.find}
                </button>
              </div>
            </PhoneSheet>
          ) : null}
          {/* The upload window stands in the page, not in **More** (finding 772): the sheet closes on the press and
              the window opens alone. It is also here when the list under asks for a kept document again. */}
          {canAct && canUploadDocuments(role) ? (
            <UploadDocument
              noPress
              openAsk={uploadAsk}
              reopen={uploadReopen}
              onChanged={() => {
                retry()
                setUploadsVersion((n) => n + 1)
              }}
              onSend={(documentName) => setSendStart({ documentName })}
            />
          ) : null}
        </>
      ) : null}
      {!embedded && site ? (
        <p style={{ ...quiet, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.15rem 0.6rem' }} data-testid="documents-agreements-site">
          <span>
            <ValueSentence text={agreementsSiteSentence(site.address, site.development?.name)} />
          </span>
          {link?.secret ? (
            <span style={secretChip} data-testid="documents-agreements-site-secret">
              {SITE_LINK_WORDS.secretChip}
            </span>
          ) : null}
          <button type="button" style={{ ...documentsLinkButton, ...pressFloor }} onClick={() => void pickSite(null)}>
            {AGREEMENTS_SITE_WORDS.clear}
          </button>
          <button type="button" style={{ ...documentsLinkButton, ...pressFloor }} disabled={linkBusy} onClick={() => void copySiteLink()}>
            {linkBusy ? SITE_LINK_WORDS.making : SITE_LINK_WORDS.press}
          </button>
        </p>
      ) : null}
      {!embedded && site && linkSaid ? (
        <div role="status" style={linkSaid.secret || !linkSaid.copied ? linkSaidAmber : linkSaidPlain} data-testid="documents-agreements-site-link">
          <span>{siteLinkCopiedWords(linkSaid.copied, linkSaid.secret)}</span>
          {linkSaid.copied ? null : (
            <input type="text" readOnly value={linkSaid.url} aria-label="The link" onFocus={(ev) => ev.currentTarget.select()} style={linkBox} />
          )}
        </div>
      ) : null}
      {!embedded && linkHold === 'none' ? (
        <p role="status" style={{ ...linkSaidAmber, margin: 0 }} data-testid="documents-agreements-site-link-none">
          {SITE_LINK_WORDS.none}
        </p>
      ) : null}
      {sitePicking ? (
        <PaperSitePicker busy={siteBusy} onPick={(picked) => void pickSite(picked)} onClose={() => setSitePicking(false)} lead={AGREEMENTS_SITE_WORDS.lead} none={{ label: AGREEMENTS_SITE_WORDS.every, hint: AGREEMENTS_SITE_WORDS.everyHint }} closesOnEscape />
      ) : null}
      {!embedded && canAct && canUploadDocuments(role) ? (
        <UploadedDocumentsList version={uploadsVersion} onOpen={(row) => setUploadReopen({ row })} onSend={(documentName) => setSendStart({ documentName })} onChanged={retry} />
      ) : null}
      {quietEmbed ? (
        <p style={quiet} data-testid="documents-agreements-embed-hint">
          Results appear when you type a search above.
        </p>
      ) : (
        <>
          {!embedded && !phoneHeader ? (
            <>
              {kindChips}
              <div style={stateRow} data-testid="documents-agreements-state-row">
                {stateChips}
                {sortControl}
              </div>
              <AddressSortSentence text={addressSort.sentence} />
            </>
          ) : null}
          {phoneHeader ? <AddressSortSentence text={addressSort.sentence} /> : null}
          {failure ? <OfflineRetryPanel failure={failure} onRetry={retry} surface="documents-agreements" idempotent busy={reading} /> : null}
          {(rows == null || otherSiteRows) && !failure ? (
            <p style={quiet} data-testid="documents-agreements-loading">Loading…</p>
          ) : otherSiteRows ? null : rows != null && rows.length === 0 ? (
            <div data-testid="documents-agreements-empty">
              <EmptyState {...emptyWordsWithPress(empty, narrowed ? { onPress: clear } : { to: AGREEMENTS_EMPTY_PAGE.to })} />
            </div>
          ) : rows != null ? (
            <>
              {phoneHeader ? null : (
                <p style={quiet} data-testid="documents-agreements-count">
                  {more ? `The newest ${agreementCountWords(rows.length)}` : agreementCountWords(rows.length)}
                </p>
              )}
              {groups.map((g) => (
                <Fragment key={g.ym || 'no-date'}>
                  <h3 style={band} data-testid="documents-agreements-month">
                    {g.label}
                    <span style={bandCount}>{agreementCountWords(g.rows.length)}</span>
                  </h3>
                  <div>
                    {g.rows.map((row) => {
                      const t = agreementTag(row)
                      // A party on no list belongs to no group yet: its tag is an outline.
                      const colors = t.plain ? { background: 'transparent', color: 'var(--text-700)', boxShadow: 'inset 0 0 0 1px var(--border-strong)' } : AGREEMENT_GROUP_COLORS[t.group]
                      const signerWords = agreementSignerWords(row)
                      // The business the paper names, when it is not the party beside it (the audit's finding 9).
                      const signingForWords = agreementSigningForWords(row)
                      // The site the paper names, on its own line: the list is not always asked for one site.
                      const siteWords = agreementSiteWords(row, developments)
                      const name = agreementName(row)
                      // Finding 529: each press of the line says its paper and who it is with, after the words on the press.
                      const pressName = (words: string) => agreementPressName(words, name, row.with_name)
                      // A reader's signed line opens its record, and every other line of theirs is plain words.
                      const door = canAct ? agreementDoor(row) : agreementReaderDoor(row, readerOpensRecords)
                      const chip = agreementStateChip(row, today)
                      const chipColors = AGREEMENT_STATE_COLORS[chip.tone]
                      const jobTitle = agreementJobTitle(row)
                      const tail = agreementJobTail(row)
                      const dayWords = agreementDayWords(row, today)
                      const acts = canAct && agreementCanBeSentAgain(row)
                      // A paper that was made and never sent: its first send starts on its line.
                      const firstSend = canAct && agreementCanBeSent(row)
                      // A party's paper that is not an agreement says what it is: a W-9, a certificate.
                      const paperKind = agreementPaperKindWords(row)
                      const sending = busyAct === `send:${row.id}`
                      const linking = busyAct === `link:${row.id}`
                      const canTakeBack = mayTakeBack && takeBackVerdict(row).ok
                      const takingBack = busyAct === `back:${row.id}`
                      const kept = agreementMayHaveReminders(row) ? reminders.byId.get(row.source_id) : undefined
                      const reminder = kept ? paperReminderLine(kept, reminders.switchOn) : ({ kind: 'none' } as const)
                      const reminderWords = paperReminderWords(reminder, (iso) => formatWorkDateYmdMonthDayShort(calendarYmdInAppTzFromIso(iso)))
                      const reminderTurnsOn = reminder.kind === 'off' && reminder.canTurnOn
                      const reminding = busyAct === `remind:${row.id}`
                      return (
                        <div key={row.id} style={line} data-testid="documents-agreements-row">
                          <div style={lineLeft}>
                            <span style={{ ...tag, ...colors }}>{t.words}</span>
                            {paperKind ? <span style={{ ...tag, ...kindTag }}>{paperKind}</span> : null}
                            {door.kind === 'people-contracts' || door.kind === 'gc' ? (
                              <Link to={door.to} style={{ ...documentsLinkButton, display: 'inline', ...namePress }}>
                                {name}
                              </Link>
                            ) : door.kind === 'none' ? (
                              <span style={nameText}>{name}</span>
                            ) : (
                              <button type="button" style={{ ...documentsLinkButton, ...namePress }} onClick={() => void open(row)}>
                                {name}
                              </button>
                            )}
                            <span style={subLine}>
                              With <strong style={{ color: 'var(--text-700)', fontWeight: 600 }}>{row.with_name || 'no name on file'}</strong>
                              {signerWords ? ` · ${signerWords}` : null}
                              {signingForWords ? ` · ${signingForWords}` : null}
                              {siteWords ? (
                                <>
                                  {' · '}
                                  <span data-testid="agreement-site">
                                    <ValueSentence text={siteWords} />
                                  </span>
                                </>
                              ) : null}
                              {jobTitle ? (
                                <>
                                  {' · '}
                                  {row.job_id && canAct ? (
                                    <Link to={`/jobs?edit=${row.job_id}`} style={jobLink}>
                                      {jobTitle}
                                    </Link>
                                  ) : (
                                    jobTitle
                                  )}
                                </>
                              ) : null}
                              {jobTitle && tail ? ` · ${tail}` : null}
                            </span>
                          </div>
                          <div style={lineRight}>
                            <span style={{ ...stateChip, background: chipColors.background, color: chipColors.color }}>{chip.words}</span>
                            {dayWords ? <span style={day}>{dayWords}</span> : null}
                            {canAct && agreementNeedsAList(row) ? (
                              <button type="button" aria-label={pressName(ADD_TO_A_LIST_LABEL)} style={{ ...addPress, ...pressFloor }} disabled={busyAct != null} onClick={() => setAddToList(row.source_id)}>
                                {ADD_TO_A_LIST_LABEL}
                              </button>
                            ) : null}
                            {reminderWords ? (
                              <span style={day} data-testid="documents-agreements-reminders">
                                {reminderWords}
                              </span>
                            ) : null}
                            {reminder.kind === 'on' || reminderTurnsOn ? (
                              <button
                                type="button"
                                aria-label={pressName(reminding ? 'Saving…' : reminderTurnsOn ? TURN_REMINDERS_ON_LABEL : TURN_REMINDERS_OFF_LABEL)}
                                style={{ ...(reminding ? actBusy : documentsQuietButton), ...pressFloor }}
                                disabled={busyAct != null}
                                onClick={() => void switchReminders(row, reminderTurnsOn)}
                              >
                                {reminding ? 'Saving…' : reminderTurnsOn ? TURN_REMINDERS_ON_LABEL : TURN_REMINDERS_OFF_LABEL}
                              </button>
                            ) : null}
                            {firstSend ? (
                              <button type="button" aria-label={pressName(sending ? 'Opening…' : SEND_LABEL)} style={{ ...(sending ? actBusy : documentsQuietButton), ...pressFloor }} disabled={busyAct != null} onClick={() => void openSend(row, false)}>
                                {sending ? 'Opening…' : SEND_LABEL}
                              </button>
                            ) : null}
                            {acts ? (
                              <>
                                <button type="button" aria-label={pressName(sending ? 'Opening…' : SEND_AGAIN_LABEL)} style={{ ...(sending ? actBusy : documentsQuietButton), ...pressFloor }} disabled={busyAct != null} onClick={() => void openSend(row, true)}>
                                  {sending ? 'Opening…' : SEND_AGAIN_LABEL}
                                </button>
                                <button type="button" aria-label={pressName(linking ? 'Making the link…' : SHOW_SIGNING_LINK_LABEL)} style={{ ...(linking ? actBusy : documentsQuietButton), ...pressFloor }} disabled={busyAct != null} onClick={() => void showSigningLink(row)}>
                                  {linking ? 'Making the link…' : SHOW_SIGNING_LINK_LABEL}
                                </button>
                                {keptSigningLink(row.source_id) ? (
                                  <button type="button" aria-label={pressName(SHOW_CODE_AGAIN_LABEL)} style={{ ...documentsQuietButton, ...pressFloor }} disabled={busyAct != null} onClick={() => void showCodeAgain(row)}>
                                    {SHOW_CODE_AGAIN_LABEL}
                                  </button>
                                ) : null}
                              </>
                            ) : null}
                            {canTakeBack ? (
                              <button type="button" aria-label={pressName(takingBack ? 'Taking it back…' : TAKE_BACK_LABEL)} style={{ ...(takingBack ? actBusy : takeBackPress), ...pressFloor }} disabled={busyAct != null} onClick={() => void takeBack(row)}>
                                {takingBack ? 'Taking it back…' : TAKE_BACK_LABEL}
                              </button>
                            ) : null}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Fragment>
              ))}
              {more ? (
                <div>
                  <button type="button" style={{ ...documentsQuietButton, ...pressFloor }} onClick={() => setLimit((n) => n + AGREEMENTS_PAGE)}>
                    Show more
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
          {!embedded && !canAct ? (
            <p style={quiet} data-testid="documents-agreements-reader-doors">
              {agreementsReaderDoorsWords(readerOpensRecords)}
            </p>
          ) : null}
          {!embedded && canAct ? (
            <p style={quiet} data-testid="documents-agreements-doors">
              A job with no contract is in the Contract sweep, under Tools on the{' '}
              <Link to={AGREEMENTS_EMPTY_PAGE.to} style={doorLink}>
                Pipeline
              </Link>
              . An accepted estimate is on the{' '}
              <Link to="/documents?tab=estimates" style={doorLink}>
                Estimates
              </Link>{' '}
              tab.
            </p>
          ) : null}
        </>
      )}
      <JobContractModal
        open={contractWindow != null}
        onClose={() => setContractWindow(null)}
        job={contractWindow?.job ?? null}
        initialRecordId={contractWindow?.recordId ?? null}
        onChanged={retry}
      />
      {signedDocId != null ? (
        <Suspense fallback={null}>
          <PersonContractSignedRecordModal
            open
            onClose={() => setSignedDocId(null)}
            documentId={signedDocId}
            {...(signedNeedsAList
              ? {
                  onAddToList: () => {
                    setAddToList(signedDocId)
                    setSignedDocId(null)
                  },
                  // Finding 999: the record's card tied the paper to someone on file. The line behind this window said
                  // Not on a list until the next read, so the list reads now and the window drops its own offer.
                  onTied: () => {
                    setSignedNeedsAList(false)
                    retry()
                  },
                }
              : {})}
          />
        </Suspense>
      ) : null}
      {addToList != null ? (
        <Suspense fallback={null}>
          <PaperPartyAddToList
            documentId={addToList}
            onClose={() => setAddToList(null)}
            onAdded={(words) => {
              setAddToList(null)
              showToast(words, 'success')
              retry()
            }}
          />
        </Suspense>
      ) : null}
      {/* Punch list #458, step 8: the printed codes of every site, each with End, and the press that makes one. No job is open here, so the press asks which site first. */}
      {!embedded && canAct ? <PrintCodesSection role={role} site={null} askSite everySite buttonStyle={{ ...documentsQuietButton, ...pressFloor }} testId="agreements-print-codes" /> : null}
      {!embedded && canAct ? <AgreementsContractLibrary open={libraryOpen} onClose={() => setLibraryOpen(false)} onQuickSend={(documentName) => setSendStart({ documentName })} onChanged={retry} /> : null}
      {sendAgain != null ? (
        <Suspense fallback={null}>
          <ContractSendWindow
            again={sendAgain.again}
            firstEmail={sendAgain.firstEmail}
            target={sendAgain.facts.target}
            docId={sendAgain.documentId}
            initialEmail={sendAgain.facts.initialEmail}
            initialSignerName={sendAgain.facts.signerName}
            initialSignerTitle={sendAgain.facts.signerTitle}
            party={sendAgain.facts.party ?? null}
            sender={sendAgain.facts.sender}
            personId={sendAgain.facts.personId}
            // The copy holds older words than the library has today: the window asks which words go (change 3).
            wordingAsk={sendAgain.facts.wordingAsk ?? null}
            onClose={() => setSendAgain(null)}
            onSent={(sent) => {
              // An email that went made a new link: the one this tab kept no longer works.
              if (sent.emailed) dropSigningLink(sent.docId)
              setSendAgain(null)
              retry()
            }}
          />
        </Suspense>
      ) : null}
      {shownLink != null ? (
        <Suspense fallback={null}>
          <SigningLinkWindow
            url={shownLink.url}
            documentId={shownLink.documentId}
            paperName={shownLink.paperName}
            withName={shownLink.withName}
            before={shownLink.before}
            firstRow={shownLink.firstRow}
            again={shownLink.again === true}
            againLabel={SHOW_CODE_AGAIN_LABEL}
            pressLabel={SHOW_SIGNING_LINK_LABEL}
            onSigned={retry}
            onClose={() => {
              setShownLink(null)
              retry()
            }}
          />
        </Suspense>
      ) : null}
      {workOrder != null ? (
        <Suspense fallback={null}>
          <WorkOrderAssemblerModal
            open
            onClose={() => setWorkOrder(null)}
            jobs={[workOrder.job]}
            initial={{ commitmentId: workOrder.commitmentId, jobId: workOrder.job.id }}
            authUserId={user?.id}
            onChanged={retry}
          />
        </Suspense>
      ) : null}
    </section>
  )
}

export default DocumentsAgreementsTab
