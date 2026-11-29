import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useToastContext } from '../../../../contexts/ToastContext'
import { useOptionalAuth } from '../../../../hooks/useAuth'
import { useCloseOnOutsideClick } from '../../../../hooks/useCloseOnOutsideClick'
import { openFlowStep, useFlowNow } from '../../../../hooks/useFlowNow'
import { useNarrowViewport640 } from '../../../../hooks/useNarrowViewport640'
import { SEED_FLOWS } from '../../../../lib/flows/seed'
import { NOTE_BACK_PRESS, NOTE_BACK_TIP, noteBackToast } from '../../../../lib/followUp/queue'
import { dayKept, OWED_DONE_NEEDS_A_NOTE, OWED_DONE_PLACEHOLDER, OWED_DONE_SEND, OWED_DONE_TOAST, owedMarkedToast, readDay, type DayKept } from '../../../../lib/messages/owed'
import { todayYmdInAppTz, ymdDaysBetween } from '../../../../utils/dateUtils'
import { DayPicker } from '../../../followUp/DayPicker'
import { NoteBackDay } from '../../../followUp/NoteBackDay'
import { SettlingNote } from '../../../followUp/SettlingNote'
import { useOwedSettling } from '../../../followUp/useOwedSettling'
import { useOwedAfterSend } from '../../../followUp/useThreadOwed'
import { fillLine } from '../../../../lib/quickReplies/blanks'
import { nudgeDraftFor, type NudgeKind } from '../../../../lib/messages/nudgeDraft'
import { replyFills, sendWaits } from '../../../../lib/quickReplies/filling'
import { appLinesForStage, isAppLine } from '../../../../lib/messages/stageLines'
import { lineWords } from '../../../../lib/quickReplies/spanish'
import { customerLang } from '../../../../lib/messages/customerLang'
import { findWhere, qrKindOf, stepsByKind, type QuickReply } from '../../../../lib/quickReplies/kernel'
import { paperTeamLine, SLASH_HINT, slashHead, slashLines, slashMove, slashPaperKind, slashPick, slashTotal, slashWordAt, type SlashWord } from '../../../../lib/quickReplies/slash'
import { supabaseQuickRepliesIo, type QuickRepliesIo } from '../../../../lib/quickReplies/quickRepliesIo'
import {
  boxPlaceholder,
  onlyOpening,
  withEmailOpening,
  withoutEmailOpening,
  canSend,
  countLine,
  defaultReplyKind,
  fromLine,
  goesOut,
  NOTE_ASIDE,
  REPLY_KINDS,
  replyRecipient,
  sentWords,
  textBoxBlocked,
  type ComposeCompany,
  type ReplyKind,
} from '../../../../lib/messages/compose'
import { CALL_ASIDE, CALL_WORDS, callDayWords, type CallLogDraft } from '../../../../lib/messages/callLog'
import { boxForReply, lastWroteTo, type BoxSettings } from '../../../../lib/messages/boxes'
import { CallButton } from '../../../messages/CallButton'
import { jobRefOf } from '../../../../lib/messages/jobKeys'
import { defaultEstimatePaper, defaultPaperFills, defaultWarrantyPaper, listedPapers, paperFills, paperLineWords, papersTitle, type Paper } from '../../../../lib/messages/papers'
import { ESTIMATE_LINK_MAKING, estimateLinkNote, supabaseEstimateLinkIo, type EstimateLinkIo } from '../../../../lib/messages/estimateLinkIo'
import { RATING_LINK_MAKING, supabaseRatingLinkIo, type RatingLinkIo } from '../../../../lib/ratings/ratingLinkIo'
import { SHOW_ASK_WORDS, SHOW_BLANK, showAskLine, slashCallsShow, withAsk } from '../../../../lib/firstLook/ask'
import { onAskForPhotos } from '../../../../lib/firstLook/askBus'
import { SEND_PRESSES, sendPressesHead, sendPressesShown, withSlashWord } from '../../../../lib/messages/sendPresses'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../../../lib/deadPress'
import { newestInboundWords } from '../../../../lib/messages/leadDoors'
import { useLookDoors } from '../../../firstLook/useLookDoors'
import { supabaseFirstLookThreadIo, type FirstLookThreadIo } from '../../../../lib/firstLook/threadIo'
import { supabasePapersIo, type PapersIo } from '../../../../lib/messages/papersIo'
import { replyCompany, replyJob, tieWords, TIE_TIP, type ReplyTie } from '../../../../lib/messages/replyBox'
import { loadBoxSettings, SENDS_FROM_BOXES, supabaseReplyIo, type ReplyIo } from '../../../../lib/messages/replyIo'
import { TextsWaitLine } from './TextsWaitLine'
import { supabaseAttachIo, type AttachIo } from '../../../../lib/messages/attachIo'
import { addDraftFile, chipHover } from '../../../../lib/documents/outgoing'
import { sizeWords } from '../../../../lib/documents/jobFiles'
import { audienceOf, STARRED_FORMS, type ReplyFile } from '../../../../lib/messages/replyFiles'
import { portalHasPage } from '../../../../lib/documents/jobFiles'
import { FLOW_PAPERS } from '../../../../lib/flows/facts'
import { firstName, type Contact } from '../../../../lib/contacts/kernel'
import { formatErrorMessage } from '../../../../utils/errorHandling'
import { Btn } from '../../gcUi'
import { JobPickerWindow } from '../JobPickerWindow'
import { useOpenThread } from '../openThread'
import { showReplyFoot } from '../replyFoot'
import { watchSmallPresses } from '../../../jobs/jobWindowPressPad'
import { boxGreyWords, replyBoxFolded } from '../../../../lib/messages/replyFold'
import { useMessagesReread } from '../useMessagesReread'
import { AttachPicker } from './AttachPicker'
import { FindReplyWindow } from './FindReplyWindow'
import { QuickRepliesEditor } from './QuickRepliesEditor'
import { CUSTOMER_BAR, CUSTOMER_LOOK, KIND_LOOK, RING } from './kindLook'
import { QuickRepliesStrip } from './QuickRepliesStrip'
import { SendWindow } from './SendWindow'
import { SlashList } from './SlashList'
import { usePapers } from './usePapers'
import { useQuickReplies } from './useQuickReplies'
import { useTextsOn } from './useTextsOn'

/** The flows' steps for each kind of person, to name a line's step. The seed until the flows table is read here. */
const STEPS = stepsByKind(SEED_FLOWS)

/** The Text tab's words while Send texts is off, in the send window's amber. */
const WAIT_LOOK = { margin: 0, fontSize: '0.85rem', color: 'var(--text-amber-800)', background: 'var(--bg-amber-tint)', borderRadius: 6, padding: '0.45rem 0.6rem' } as const

/** The Call kind's two blanks for Our move (punch list #140 PR 7), drawn as the send window draws them. */
const CALL_INPUT = { border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-base)', font: 'inherit', fontSize: '0.85rem', padding: '0.15rem 0.4rem' } as const

/** The strip's fold is kept on this computer, as the prototype kept it. */
const QR_OPEN_KEY = 'msgQrOpen'
const readOpen = (): boolean => {
  try {
    return localStorage.getItem(QR_OPEN_KEY) === '1'
  } catch {
    return false
  }
}
/** The person folded the strip themselves, so a job's box leaves it folded (v2.5629). */
const foldedByHand = (): boolean => {
  try {
    return localStorage.getItem(QR_OPEN_KEY) === '0'
  } catch {
    return false
  }
}
const keepOpen = (open: boolean) => {
  try {
    localStorage.setItem(QR_OPEN_KEY, open ? '1' : '0')
  } catch {
    // A browser that keeps nothing still folds and opens; it just forgets.
  }
}

/**
 * Messages, cut 3's screens: the reply box at the foot of a person's thread (`ThreadSlots.box`). The kinds row (Text,
 * Email, Note, the chosen one ringed), the box in the kind's colour with the from line floating in it while it is empty,
 * the count line under it, then *Tie to* at the left and the send at the right. A note goes from here; a text or an
 * email opens the send window first, where nothing goes until its Send. Every word is `compose.ts`'s.
 *
 * It reads the open thread (`useOpenThread`) for the job in view, the rail and our texts; with no window around it (a
 * smoke) it still draws, with no choices for *Tie to*.
 *
 * In a job's window (residential R2) it is given `job`: the reply is tied to that job, *Tie to* names it with no
 * picker, and a text or an email to a customer takes the customer's orange (`CUSTOMER_LOOK`). `kinds` keeps the kinds
 * it offers; with one, the caller's own row chose it and the box draws none.
 *
 * R3: a quick reply goes into the box with its blanks filled from what the box knows (`replyFills`: their first name,
 * yours, the job's name in a job's window or the tied job's). A blank it cannot fill stays in the words, and a text or an email waits until the
 * person fills it (`sendWaits`). A line goes in the language the person reads (`customerLang`), which stays English
 * until the owner's one switch for Spanish, `PORTAL_SPANISH_ON`, is on.
 *
 * Quick replies by keyboard (punch list #126): a `/` at the start of the box, or after a space or a line break, opens
 * `SlashList` above the box, narrowed by the words after it (`quickReplies/slash.ts`). ↑ ↓ move, Enter or Tab puts the
 * line in place of the `/` word, Escape closes the list and nothing else, and a pick counts as a press.
 *
 * Cut 5's switch: while Send texts reads off (`useTextsOn`), the Text tab draws `TextsWaitLine` in place of the strip, the
 * box and the send row, so nobody writes a text the server would refuse. The kinds row stays, to choose an email.
 */
export function ReplyBox({
  contact,
  io: ioGiven,
  quickIo,
  papersIo,
  estimateLinkIo,
  ratingLinkIo,
  showLinkIo,
  job,
  billLink = null,
  startWords = null,
  nudge = null,
  startKind = null,
  stageStepIds = [],
  openStrip = false,
  kinds,
  attachIo,
  loadBoxes = loadBoxSettings,
}: {
  contact: Contact
  io?: ReplyIo
  quickIo?: QuickRepliesIo
  /** Punch list #127: the customer's bills and estimates, for `{amount}`, `{number}` and `{bill}`; a smoke hands its own. */
  papersIo?: PapersIo
  /** #127 PR 3: makes an estimate's link for a message (`share_estimate_link`); a smoke hands its own. */
  estimateLinkIo?: EstimateLinkIo
  /** v2.5877: mints a one-tap rating ask's link for `{rate}` (`mint_customer_rating`); a smoke hands its own. */
  ratingLinkIo?: RatingLinkIo
  /** Punch list #319 PR 1: makes a First look and its link for `{show}` (`mint_first_look`); a smoke hands its own. */
  showLinkIo?: Pick<FirstLookThreadIo, 'mint'>
  /** The job's window: the job every reply here is tied to, and its name. */
  job?: { key: string; name: string }
  /** The job's newest billed bill's pay page, for `{bill}` (v2.5628): the job's box and the Pipeline's sheet read it; the thread's foot has no one job. */
  billLink?: string | null
  /** Words the box opens with, its blanks filled from what it knows, once (Send the pay page under a won bid, v2.5657). */
  startWords?: string | null
  /**
   * Punch list #140 PR 4: the thread's nudge (`?nudge=`, `NudgedReplyBox`). Once the flow and the team's lines are read,
   * the box holds the step's reminder as the morning run would send it (`nudgeDraftFor`) and the send window opens, once:
   * a text, or an email when the text cannot go (no number, STOP, or Send texts off). Words already typed stay.
   */
  nudge?: NudgeKind | null
  /**
   * v2.6513: the kind a press on a number or an address in an email's words asked for (`?reply=`, `NudgedReplyBox`):
   * the box moves to it and wakes, once per ask. A kind the box does not offer leaves it where it was.
   */
  startKind?: Extract<ReplyKind, 'text' | 'email'> | null
  /** A job's box (v2.5629): the steps the job's stage speaks to; their lines lead the strip, the app's own words standing in for a step with no team line. */
  stageStepIds?: readonly string[]
  /** A job's box opens the strip on its own, unless the person folded it by hand. */
  openStrip?: boolean
  /** The kinds it offers, in `REPLY_KINDS`' order. All three when left out. */
  kinds?: readonly ReplyKind[]
  /** What Attach reads (cut 7f): the job's files, their portal, a file from this computer. */
  attachIo?: AttachIo
  /** The two boxes as Settings keeps them (R6), for the from line; a smoke hands its own. */
  loadBoxes?: () => Promise<BoxSettings | null>
}) {
  const open = useOpenThread()
  const reread = useMessagesReread()
  const { showToast } = useToastContext()
  const auth = useOptionalAuth()
  const me = auth?.user?.id ?? ''
  const io = useMemo(() => ioGiven ?? supabaseReplyIo(), [ioGiven])
  const qio = useMemo(() => quickIo ?? supabaseQuickRepliesIo(), [quickIo])
  const aio = attachIo ?? supabaseAttachIo
  const to = useMemo(() => replyRecipient(contact, { lines: open?.lines ?? [] }), [contact, open?.lines])
  const first = contact.kind === 'unknown' ? contact.name : firstName(contact)
  const offered = useMemo(() => REPLY_KINDS.filter((k) => !kinds || kinds.includes(k.kind)), [kinds])
  const [chosen, setKind] = useState<ReplyKind>(() => defaultReplyKind(to))
  // The kind it was on, while it is offered; else the first it offers (the caller's row moved it).
  const kind: ReplyKind = offered.some((k) => k.kind === chosen) ? chosen : (offered[0]?.kind ?? chosen)
  const [stripOpen, setStripOpen] = useState(readOpen)
  const [finding, setFinding] = useState(false)
  // The quick replies editor is open; its add row starts with these words when there are any (the prototype's editQuick).
  const [adding, setAdding] = useState<string | null>(null)
  const [body, setBody] = useState('')
  // A short window or a phone folds the thread's box to one row (v2.6477, v2.6482) until a press into it; a send folds it back.
  const [woke, setWoke] = useState(false)
  // A press anywhere else in the thread folds it too, on any window, with the words kept (v2.6504); a send clears it.
  const [pressedOut, setPressedOut] = useState(false)
  // v2.6513: a press on a number or an address in an email's words asks for the box on that kind, woken.
  useEffect(() => {
    if (!startKind) return
    setKind(startKind)
    setWoke(true)
  }, [startKind])
  // Punch list #126: where the caret is, so a `/` word at it opens the list; the lines are read the first time it does.
  const [caret, setCaret] = useState(0)
  const slashTyped = slashWordAt(body, caret)
  // A job's box opens the strip on its own (v2.5629), so its lines are read then too, not only the app's stage line.
  const stripShown = stripOpen || (openStrip && !foldedByHand())
  const quick = useQuickReplies(qio, me, (goesOut(kind) && (stripShown || finding || slashTyped !== null)) || Boolean(nudge))
  // #127: their bills and estimates, read when the lines are, so a line about money fills from the right bill.
  const pio = useMemo(() => papersIo ?? supabasePapersIo(), [papersIo])
  const papers = usePapers(pio, contact.kind === 'customer' ? (contact.customerId ?? null) : null, goesOut(kind) && (stripShown || finding || slashTyped !== null))
  const [tie, setTie] = useState<ReplyTie>(undefined)
  const [picking, setPicking] = useState(false)
  const [sending, setSending] = useState<'text' | 'email' | null>(null)
  // Cut 7f: the files on the reply, Attach's picker, and whether a link to their portal is on.
  const [files, setFiles] = useState<ReplyFile[]>([])
  const [attaching, setAttaching] = useState(false)
  const [hasPortal, setHasPortal] = useState(false)
  const audience = audienceOf(contact.kind)
  // Read by the person's parts, since the contact object is new on every read of the thread.
  const { kind: whoKind, gcCompanyId, customerId } = contact
  useEffect(() => {
    let live = true
    aio.hasPortal({ kind: whoKind, gcCompanyId, customerId }).then(
      (on) => live && setHasPortal(on),
      () => live && setHasPortal(false),
    )
    return () => {
      live = false
    }
  }, [aio, whoKind, gcCompanyId, customerId])
  const [busy, setBusy] = useState(false)
  // Cut 2: marking what we owe done with a team note (the owed strip's press), and a note's day to come back.
  const settling = useOwedSettling(contact.id)
  const [back, setBack] = useState<DayKept | null>(null)
  const [backOpen, setBackOpen] = useState(false)
  // Punch list #140 PR 7: the Call kind's day they gave, whose move it leaves, and the two blanks for Our move.
  const [callDay, setCallDay] = useState<DayKept | null>(null)
  const [callDayOpen, setCallDayOpen] = useState(false)
  const [callMove, setCallMove] = useState<'theirs' | 'ours'>('theirs')
  const [callOweWhat, setCallOweWhat] = useState('')
  const [callOweWhen, setCallOweWhen] = useState('')
  const afterCall = useOwedAfterSend(contact.id)
  const [settleProblem, setSettleProblem] = useState<string | null>(null)
  // While a settle is under way the box is a team note; the kind chosen comes back after it, untouched.
  const shown: ReplyKind = settling.active ? 'note' : kind
  // Until the switch is read the box draws as before; the send window holds the text until it reads on.
  const textsOn = useTextsOn()
  const textWaits = shown === 'text' && textsOn === false

  const jobFilter = open?.jobFilter ?? null
  const jobKey = job ? job.key : replyJob(tie, jobFilter, contact.defaultJobId)
  const tiles = open?.tiles ?? {}
  const tieLabel = tieWords(tie, jobFilter, contact.defaultJobId, tiles)
  // The box it goes from (R6): the one they last wrote to, else their kind's. Read only once the sends use the boxes.
  const [boxes, setBoxes] = useState<BoxSettings | null>(null)
  useEffect(() => {
    if (!SENDS_FROM_BOXES) return
    let live = true
    loadBoxes()
      .then((b) => live && setBoxes(b))
      // Unread, the from line keeps today's words, which name no box.
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [loadBoxes])
  const lines = open?.lines
  const wroteTo = useMemo(() => lastWroteTo(lines ?? []), [lines])
  const company: ComposeCompany = useMemo(
    () => replyCompany(jobKey, SENDS_FROM_BOXES ? { settings: boxes, kind: contact.kind, wroteTo } : null),
    [jobKey, boxes, contact.kind, wroteTo],
  )
  const blocked = textBoxBlocked(shown, to)
  // #207 PR 1: an email's pre-typed opening alone is an empty box, for the strip, the from line, the count and Send.
  const blank = !body.trim() || (shown === 'email' && onlyOpening(body, first))
  const count = goesOut(shown) ? countLine(shown, blank ? '' : body) : null
  const foldFacts = { foldBox: open?.foldBox ?? false, foldedByPress: pressedOut, inJob: Boolean(job), woke, blank, files: files.length, opensWithWords: Boolean(nudge) || Boolean(startWords) || settling.active, textWaits, blocked: Boolean(blocked) }
  const folded = replyBoxFolded(foldFacts)
  // v2.6504: a click outside the box, anywhere in the thread, folds it (the words stay in its one-line field). Every
  // control of the box's own — the strip, the slash list, Tie to's picker, Attach's sheet, the send window, the quick
  // replies finder and editor — draws inside this element, so a press on one is never read as outside and never pulls
  // the control out from under the press (v2.6477's reason for not folding on a blur). Listens only at the thread
  // window's foot, and only while a press would fold it: a job's box, the Answer all desk's and a box holding files,
  // a held text or words it opened with are left alone.
  const rootRef = useRef<HTMLDivElement>(null)
  // Finding 319: the box woke, and its strip and its row of presses now stand under the field. On a phone the thread's
  // column brings that foot up, so the send press is not left under the keys.
  const wasFolded = useRef(folded)
  useEffect(() => {
    const opened = wasFolded.current && !folded
    wasFolded.current = folded
    if (opened) showReplyFoot(rootRef.current)
  }, [folded])
  // Finding 415: a kind pick makes the box taller (Text adds the Send them presses, two lines on a small phone).
  // With the keyboard down the room did not fall, the box did not wake, and a tapped chip takes no focus on an
  // iPhone, so nothing brought the taller box's foot up. A pick is the person's own press in the box: the column
  // follows the foot after each one, once the new kind is drawn.
  const [kindPicks, setKindPicks] = useState(0)
  useEffect(() => {
    if (kindPicks > 0) showReplyFoot(rootRef.current, { ownPress: true })
  }, [kindPicks])
  const foldOnPressOut = useCallback(() => {
    setPressedOut(true)
    setWoke(false)
  }, [])
  // Finding 352: on a phone the kind chips, Attach and the send press stood 31, 34 and 30 px and no pad reached them.
  // Each gets the shared pad to a thumb's 44 px square, as the job window's presses do. Nothing moves:
  // `watchSmallPresses` marks each small press and one rule in `index.css` draws the pad over the mark. The walk
  // runs on those two rows alone. Over the whole box the pad of one row lay over the press of the next: on a scratch
  // page the Quick replies line's pad took the lower third of every kind chip. Tie to and a note's day sit in the send
  // row and are left as they were (`data-press-pad-skip`), since their pad would reach into the field above them.
  const phone = useNarrowViewport640()
  const kindsRef = useRef<HTMLDivElement>(null)
  const sendRowRef = useRef<HTMLDivElement>(null)
  const kindsShown = offered.length > 1
  const sendRowShown = !folded && !textWaits
  useEffect(() => {
    if (!phone) return
    const stops = [kindsRef.current, sendRowRef.current].filter((row): row is HTMLDivElement => row !== null).map(watchSmallPresses)
    return () => stops.forEach((stop) => stop())
  }, [phone, kindsShown, sendRowShown])
  useCloseOnOutsideClick(rootRef, Boolean(open) && !folded && replyBoxFolded({ ...foldFacts, foldedByPress: true, woke: false }), foldOnPressOut, { escape: false, capture: true })
  const sendLabel = settling.active ? OWED_DONE_SEND : (REPLY_KINDS.find((k) => k.kind === shown)?.send ?? 'Send')
  const orange = Boolean(job) && contact.kind === 'customer' && goesOut(shown)

  /** After a send or a note: the box empties and the page reads again, with one toast for all it did. */
  const after = (sentKind: ReplyKind, more?: string | null) => {
    setBody(sentKind === 'email' && greets ? withEmailOpening('', first) : '')
    setTie(undefined)
    setFiles([])
    setMade(null)
    setWoke(false)
    setPressedOut(false)
    showToast([sentWords(sentKind, company), more].filter(Boolean).join(' '), 'success')
    reread()
  }

  const settle = async (text: string) => {
    if (!text) {
      setSettleProblem(OWED_DONE_NEEDS_A_NOTE)
      return
    }
    setSettleProblem(null)
    setBusy(true)
    try {
      await settling.done(text, jobKey)
      setBody('')
      setTie(undefined)
      showToast(OWED_DONE_TOAST, 'success')
      reread()
    } catch (e) {
      setSettleProblem(formatErrorMessage(e, 'It was not marked done.'))
    } finally {
      setBusy(false)
    }
  }

  /**
   * Punch list #140 PR 7: the call the office made, logged as our line (`log_call`), with the day they gave. Our move
   * then writes what we still owe through the send window's own `mark_owed`; a refusal there keeps the call saved and
   * says so in the same toast.
   */
  const logCall = async (said: string) => {
    setBusy(true)
    try {
      const draft: CallLogDraft = { said, day: callDay, theirMove: callMove === 'theirs' }
      await io.logCall(contact.id, draft, jobKey)
      let more: string | null = null
      if (callMove === 'ours' && callOweWhat.trim()) {
        try {
          await afterCall.mark(callOweWhat.trim(), dayKept(readDay(callOweWhen, todayYmdInAppTz())))
          more = owedMarkedToast(contact.name, { what: callOweWhat.trim() })
        } catch (e) {
          more = formatErrorMessage(e, 'What we owe was not written.')
        }
      }
      setCallDay(null)
      setCallDayOpen(false)
      setCallMove('theirs')
      setCallOweWhat('')
      setCallOweWhen('')
      after('call', more)
    } catch (e) {
      showToast(formatErrorMessage(e, CALL_WORDS.notSaved), 'error')
    } finally {
      setBusy(false)
    }
  }

  const press = async () => {
    const text = blank ? '' : body.trim()
    if (settling.active) {
      await settle(text)
      return
    }
    if (!text) {
      showToast(kind === 'note' ? 'Write the note first.' : kind === 'call' ? CALL_WORDS.needWords : 'Write the message first.', 'info')
      return
    }
    if (kind === 'call') {
      await logCall(text)
      return
    }
    if (kind !== 'note') {
      setSending(kind)
      return
    }
    setBusy(true)
    try {
      await io.addNote(contact.id, text, jobKey, back)
      after('note', noteBackToast(back))
      setBack(null)
      setBackOpen(false)
    } catch (e) {
      showToast(formatErrorMessage(e, 'The note was not added.'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const theirs = (open?.rail ?? []).map((k) => tiles[k]).filter((t): t is NonNullable<typeof t> => Boolean(t))

  // Quick replies: typing folds an open strip until the box is empty again; a press on the folded line peeks at it.
  const [peek, setPeek] = useState(false)
  // The step they are on, cut 4's read (`useFlowNow`, one read shared with the flow panel). Undefined while it reads,
  // so nothing is said until it lands; null when nothing is on, they are off the flow, or the read failed.
  const flowNow = useFlowNow(contact.id)
  const nowStepId = flowNow?.stepId ?? null
  // Cut 7f: the step's forms they fill in on their portal (the W-9, the MSA), starred at the top of Attach, only when a
  // link to their portal is on and it has the papers page.
  const starredForms = useMemo(
    () =>
      hasPortal && (audience === 'trade' || audience === 'customer') && portalHasPage(audience, 'papers')
        ? (flowNow?.papers ?? []).filter((p) => STARRED_FORMS.has(p)).map((p) => ({ paper: p, short: FLOW_PAPERS[p].short }))
        : [],
    [hasPortal, audience, flowNow],
  )
  // The live flow names the step; the seed names the rest of their kind's steps.
  const kindSteps = flowNow ? [{ id: flowNow.stepId, name: flowNow.stepName }, ...(STEPS[qrKindOf(contact.kind)] ?? [])] : (STEPS[qrKindOf(contact.kind)] ?? [])
  // #127: the bill a line about money speaks of: the job's newest open bill when the reply is a Pipeline job's, else theirs.
  const pipelineJob = jobRefOf(jobKey)
  const pipelineJobId = pipelineJob?.kind === 'pipeline' ? pipelineJob.id : null
  const paper = papers ? defaultPaperFills(papers, pipelineJobId, Boolean(job)) : undefined
  const fills = replyFills({ first: contact.kind === 'unknown' ? null : first, myName: open?.userNames[me] ?? auth?.profileName ?? null, jobName: job?.name ?? ((jobKey && tiles[jobKey]?.name) || null), billLink, paper })
  // #140 PR 4: the nudge's words, once the step on now and the team's lines are read (null until then): the step's
  // reminder as the morning run would send it, or a plain check-in on no step. A number nobody has named gets 'Hi'.
  const nudgeWords = useMemo(() => {
    if (!nudge || flowNow === undefined || (quick.lines === null && quick.problem === null)) return null
    const step = flowNow ? { id: flowNow.stepId, name: flowNow.stepName, papers: flowNow.papers } : null
    return nudgeDraftFor({ first: contact.kind === 'unknown' ? '' : first, kind: contact.kind, step }, quick.lines ?? [], null, nudge).words
  }, [nudge, flowNow, quick.lines, quick.problem, contact.kind, first])
  // #207 PR 1: an email opens on their first name and a comma, the greeting theirs to keep, change or delete. Words a
  // caller brings (startWords, a nudge) win, so the line goes in only when none are coming, and only into an empty box;
  // a switch back to a text takes the line out again when it is all the box holds.
  const greets = !startWords && !nudge && contact.kind !== 'unknown'
  useEffect(() => {
    if (!greets) return
    setBody((was) => (kind === 'email' ? withEmailOpening(was, first) : withoutEmailOpening(was, first)))
  }, [kind, first, greets])
  // The caller's opening words go in once, and only into an empty box, so nothing the person typed is lost.
  const opening = startWords ?? nudgeWords
  const startText = opening ? fillLine(opening, fills).text : null
  const started = useRef(false)
  useEffect(() => {
    if (!startText || started.current) return
    started.current = true
    setBody((was) => was || startText)
  }, [startText])
  // The nudge opens the send window once the words are in: a text, or an email when the text cannot go. With neither
  // way open the words wait in the box and the box's own lines say what is missing.
  const nudged = useRef(false)
  useEffect(() => {
    if (!nudge || !startText || nudged.current) return
    nudged.current = true
    const as: 'text' | 'email' = nudge === 'text' && (!canSend('text', to) || textsOn === false) ? 'email' : nudge
    if (!canSend(as, to)) return
    setKind(as)
    setSending(as)
  }, [nudge, startText, to, textsOn])
  // While an estimate's link is being made the line is in the box with its blank, so the send waits on the link, not the person.
  const [linking, setLinking] = useState(false)
  // v2.5877: {rate}'s link the same way — the line is in, the blank takes the minted link when it is back.
  const [rateLinking, setRateLinking] = useState(false)
  // Punch list #319 PR 1: {show}'s link the same way, a First look made for this thread.
  const [showLinking, setShowLinking] = useState(false)
  const waits = goesOut(shown) ? (linking ? ESTIMATE_LINK_MAKING : rateLinking ? RATING_LINK_MAKING : showLinking ? SHOW_ASK_WORDS.making : sendWaits(body)) : null
  const lang = customerLang(contact)
  const where =
    flowNow === undefined
      ? null
      : findWhere({
          step: flowNow ? { name: flowNow.stepName, done: flowNow.finishes } : null,
          who: flowNow?.who ?? 'us',
          firstName: first,
          daysOn: flowNow?.sinceYmd ? ymdDaysBetween(flowNow.sinceYmd, todayYmdInAppTz()) : null,
          off: false,
        })
  // #127 PR 3: a line that holds {estimate} speaks of an estimate: the one picked, else the job's own in a job's box, else
  // their newest sent one (`defaultEstimatePaper`). A link of its own is made for this message (`share_estimate_link`),
  // so the emailed link keeps working. The line goes in at once with its blank, as every line does, and the blank takes
  // the link when it is back (v2.5645), so nothing typed meanwhile is lost; a later press supersedes a share still out,
  // so no line ever takes another's link.
  const eio = useMemo(() => estimateLinkIo ?? supabaseEstimateLinkIo(), [estimateLinkIo])
  const rio = useMemo(() => ratingLinkIo ?? supabaseRatingLinkIo(), [ratingLinkIo])
  const sio = useMemo(() => showLinkIo ?? supabaseFirstLookThreadIo(), [showLinkIo])
  const showSeq = useRef(0)
  const [made, setMade] = useState<{ link: string; number: string } | null>(null)
  const linkSeq = useRef(0)
  const rateSeq = useRef(0)
  const defaultEstimate = papers ? defaultEstimatePaper(papers, pipelineJobId, Boolean(job)) : null
  // The warranty in place of a contract (2026-11-02): `{warranty}` is the Contract Desk's own link, off the row, so it fills at once.
  const defaultWarranty = papers ? defaultWarrantyPaper(papers, pipelineJobId, Boolean(job)) : null
  const fillNow = (words: string, paper: Paper | null) => fillLine(words, { ...fills, ...(paper ? paperFills(paper) : {}) }).text
  /** How a line reads in the lists before a press: one that holds {estimate} or {warranty} with the paper it will speak of. */
  const fillsFor = (q: QuickReply) => {
    const words = lineWords(q, lang)
    if (defaultEstimate && words.includes('{estimate}')) return { ...fills, ...paperFills(defaultEstimate) }
    if (defaultWarranty && words.includes('{warranty}')) return { ...fills, ...paperFills(defaultWarranty) }
    return fills
  }
  const mintRate = () => {
    const mine = ++rateSeq.current
    setRateLinking(true)
    rio.mint(contact.id, pipelineJobId ?? null, contact.name)
      .then(
        (link) => {
          if (mine === rateSeq.current) setBody((b) => b.replace('{rate}', link))
        },
        (e: unknown) => {
          if (mine === rateSeq.current) showToast(formatErrorMessage(e, 'The rating link was not made.'), 'error')
        },
      )
      .finally(() => {
        if (mine === rateSeq.current) setRateLinking(false)
      })
  }
  /** The ask for photos: the look is made for this thread and the blank takes its link when it is back. */
  const mintShow = () => {
    const mine = ++showSeq.current
    setShowLinking(true)
    sio.mint(contact.id)
      .then(
        ({ link }) => {
          if (mine === showSeq.current) setBody((b) => b.replace(SHOW_BLANK, link))
        },
        (e: unknown) => {
          if (mine === showSeq.current) showToast(formatErrorMessage(e, SHOW_ASK_WORDS.notMade), 'error')
        },
      )
      .finally(() => {
        if (mine === showSeq.current) setShowLinking(false)
      })
  }
  const withLink = (words: string, paper: Paper | null, put: (filled: string) => void) => {
    const estimate = words.includes('{estimate}') ? (paper?.kind === 'estimate' ? paper : !paper ? defaultEstimate : null) : null
    const warranty = words.includes('{warranty}') ? (paper?.kind === 'warranty' ? paper : !paper ? defaultWarranty : null) : null
    put(fillNow(words, paper ?? estimate ?? warranty))
    if (words.includes('{rate}')) mintRate()
    if (words.includes(SHOW_BLANK)) mintShow()
    if (!estimate) return
    const mine = ++linkSeq.current
    setLinking(true)
    eio.share(estimate.id)
      .then(
        (link) => {
          if (mine !== linkSeq.current) return
          setMade({ link, number: estimate.number })
          setBody((b) => b.replace('{estimate}', link))
        },
        (e: unknown) => {
          if (mine === linkSeq.current) showToast(formatErrorMessage(e, 'The estimate’s link was not made.'), 'error')
        },
      )
      .finally(() => {
        if (mine === linkSeq.current) setLinking(false)
      })
  }
  const use = (q: QuickReply) => {
    withLink(lineWords(q, lang), null, (filled) => setBody(filled))
    setFinding(false)
    setPeek(false)
    if (!isAppLine(q)) quick.press(q, contact.id)
  }
  // v2.5943 (punch list #185): opening words that hold {rate}, such as the Review asked step's Nudge, take their link the
  // same way, once. The words go in above, and the blank takes the link when it is back.
  const rateOpened = useRef(false)
  useEffect(() => {
    if (!startText?.includes('{rate}') || rateOpened.current) return
    rateOpened.current = true
    mintRate()
    // The mint reads the box's own state; it runs once for the words the box opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startText])
  // The strip's lines on a job's box: the app's own for a stage step the team has no line on, then the team's.
  const stripLines = useMemo(
    () => (stageStepIds.length ? [...appLinesForStage(stageStepIds, quick.lines ?? []), ...(quick.lines ?? [])] : quick.lines),
    [stageStepIds, quick.lines],
  )
  // Finding 445: an open Quick replies strip makes the box taller, by up to eleven lines. With the keyboard down the
  // room did not fall and the box did not wake, and a tapped line takes no focus on an iPhone, so nothing brought the
  // taller box's foot up: the send press stood under the foot of the screen. A press on the strip's line is the
  // person's own press in the box, as a kind pick is, so the column follows the foot once the strip is drawn. Its
  // lines are read on the first open and land a moment later, so it follows once more when they do. A strip that
  // opens with no press (the box emptied by typing) follows only while the box holds the focus.
  const stripDrawnOpen = !folded && goesOut(shown) && !textWaits && stripShown && (blank || peek)
  const stripLinesRead = stripLines != null
  const stripPressed = useRef(false)
  useEffect(() => {
    if (!stripDrawnOpen) {
      stripPressed.current = false
      return
    }
    showReplyFoot(rootRef.current, { ownPress: stripPressed.current })
    if (stripLinesRead) stripPressed.current = false
  }, [stripDrawnOpen, stripLinesRead])

  // Punch list #126: the `/` list. Escape shuts it for the `/` word it was on (`slashShut`, that word's start) until the
  // word is gone; ↑ ↓ light a row (`slashLit`, kept with the words it was lit for, so new words light the first row).
  const listId = useId()
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const caretAfter = useRef<number | null>(null)
  const [slashShut, setSlashShut] = useState<number | null>(null)
  const [slashLit, setSlashLit] = useState<{ key: string; at: number }>({ key: '', at: 0 })
  const slashWord = goesOut(shown) && !textWaits && !settling.active ? slashTyped : null
  const slashOpen = slashWord !== null && slashWord.start !== slashShut
  const slashKey = slashWord ? `${slashWord.start}:${slashWord.words}` : ''
  const slashInput = { kind: contact.kind, nowStepId, stageStepIds, steps: kindSteps, me }
  // Punch list #319 PR 1: `/show` (or `/photo`, `/video`) leads the list with the app's own ask for photos.
  const showLine = useMemo(() => showAskLine(contact.kind === 'unknown' ? null : first), [contact.kind, first])
  const slashRows = slashOpen ? [...(slashCallsShow(slashWord.words) ? [showLine] : []), ...(stripLines ? slashLines(stripLines, slashInput, slashWord.words) : [])] : []
  // #127 PR 2: words that call their papers (`/bill`, `/estimate`) list them after the lines, the job's first.
  const paperKind = slashOpen ? slashPaperKind(slashWord.words) : null
  const slashPapers = paperKind && papers ? listedPapers(papers, paperKind, pipelineJobId) : []
  // Punch list #319 PR 1b: `/estimate` ends with a row that starts one, for a customer or a lead; `/bill` with no open
  // bill says so. Both are the list's own, so the press over the box and the typed word read the same.
  const doors = useLookDoors(contact)
  const slashExtra = slashOpen && paperKind === 'estimate' && doors.has ? { label: slashPapers.length ? SEND_PRESSES.startNewEstimate : SEND_PRESSES.startEstimate, hint: SEND_PRESSES.startEstimateHint } : null
  const papersRead = papers !== null || contact.kind !== 'customer'
  const slashNote = slashOpen && paperKind === 'bill' && papersRead && !slashPapers.some((p) => p.kind === 'bill' && p.open) ? SEND_PRESSES.nothingOwed : null
  const slashCount = slashRows.length + slashPapers.length + (slashExtra ? 1 : 0)
  const lit = slashLit.key === slashKey ? Math.min(slashLit.at, Math.max(0, slashCount - 1)) : 0
  useEffect(() => {
    // After a pick the caret lands after the line, in the box, as typing would leave it.
    const at = caretAfter.current
    if (at === null) return
    caretAfter.current = null
    boxRef.current?.focus()
    boxRef.current?.setSelectionRange(at, at)
  }, [body])
  /** The caret moved or the words changed: a `/` word gone takes Escape's shut with it. */
  const caretAt = (text: string, at: number) => {
    setCaret(at)
    if (slashShut !== null && slashWordAt(text, at)?.start !== slashShut) setSlashShut(null)
  }
  /** The `/` word gives way to a filled line, now or once an estimate's link is back. */
  const putInPlace = (was: string, word: SlashWord) => (filled: string) => {
    const next = slashPick(was, word, filled)
    caretAfter.current = next.caret
    setBody(next.text)
    setCaret(next.caret)
  }
  const pickSlash = (q: QuickReply) => {
    if (!slashWord) return
    withLink(lineWords(q, lang), null, putInPlace(body, slashWord))
    setPeek(false)
    if (!isAppLine(q)) quick.press(q, contact.id)
  }
  /** A paper picked: the team's line for it when there is one, else the app's words, filled for that paper. */
  const pickPaper = (p: Paper) => {
    if (!slashWord) return
    const team = paperTeamLine(stripLines ?? [], contact.kind, p.kind === 'bill' ? { kind: 'bill', open: p.open } : p.kind === 'warranty' ? { kind: 'warranty', signed: p.signed } : { kind: 'estimate', approved: p.approved }, me)
    const words = team ? lineWords(team, lang) : paperLineWords(p)
    withLink(words, p, putInPlace(body, slashWord))
    setPeek(false)
    if (team && !isAppLine(team)) quick.press(team, contact.id)
  }
  // Punch list #319 PR 1: a press on the look's card (Ask again, Ask for more) asks this box for the ask. The thread's
  // own box hears it, never a job's: the box wakes on a text, or an email when a text cannot go, and the line goes in
  // under whatever is already written.
  const askRef = useRef<() => void>(() => undefined)
  askRef.current = () => {
    setKind(canSend('text', to) && textsOn !== false ? 'text' : canSend('email', to) ? 'email' : 'text')
    setWoke(true)
    setPressedOut(false)
    withLink(lineWords(showLine, lang), null, (filled) => setBody((was) => withAsk(was, filled)))
  }
  const hearsAsk = !job
  useEffect(() => (hearsAsk ? onAskForPhotos(contact.id, () => askRef.current()) : undefined), [hearsAsk, contact.id])
  /** Start an estimate from the list: the `/` word leaves the box, and the estimate opens on them. */
  const pickExtra = () => {
    if (!slashWord) return
    putInPlace(body, slashWord)('')
    void doors.startEstimate(newestInboundWords(open?.lines ?? [], contact.id))
  }
  /** An estimate or A bill over the box: the word goes in on a line of its own and the list opens on their papers. */
  const pressWord = (word: 'estimate' | 'bill') => {
    const next = withSlashWord(body, word)
    caretAfter.current = next.caret
    setSlashShut(null)
    setBody(next.text)
    setCaret(next.caret)
  }
  const pressesShown = sendPressesShown({ role: auth?.role ?? null, kind: shown, who: contact.kind, folded, textWaits, settling: settling.active })
  const slashKeys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!slashOpen || !slashWord || e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      // The list closes, and the window around the box stays open.
      e.preventDefault()
      e.stopPropagation()
      setSlashShut(slashWord.start)
      return
    }
    if (!slashCount) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setSlashLit({ key: slashKey, at: slashMove(lit, slashCount, e.key === 'ArrowDown' ? 1 : -1) })
    } else if ((e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) || (e.key === 'Tab' && !e.shiftKey)) {
      e.preventDefault()
      if (lit < slashRows.length) pickSlash(slashRows[lit]!)
      else if (lit < slashRows.length + slashPapers.length) pickPaper(slashPapers[lit - slashRows.length]!)
      else pickExtra()
    }
  }

  // The kinds row and the three presses, drawn together at the top of the box (below).
  const kindsRow =
    offered.length > 1 ? (
      <div ref={kindsRef} role="radiogroup" aria-label="Reply as" style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
        {offered.map((k) => (
          <button
            key={k.kind}
            type="button"
            role="radio"
            aria-checked={shown === k.kind}
            aria-disabled={settling.active || undefined}
            onClick={() => {
              if (settling.active) return
              setKind(k.kind)
              setWoke(true)
              setKindPicks((n) => n + 1)
            }}
            style={{ ...KIND_LOOK[k.kind], borderWidth: 1, borderStyle: 'solid', borderRadius: 6, padding: '0.2rem 0.7rem', fontSize: '0.82rem', cursor: settling.active ? 'not-allowed' : 'pointer', ...(shown === k.kind ? RING : null) }}
          >
            {k.label}
          </button>
        ))}
        {(shown === 'note' || shown === 'call') && (
          <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{(shown === 'call' ? CALL_ASIDE : NOTE_ASIDE).join(' · ')}</span>
        )}
      </div>
    ) : null
  const pressesRow = pressesShown ? (
    <div data-send-presses role="group" aria-label={sendPressesHead(contact.kind === 'unknown' ? null : first)} style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.8rem', marginLeft: 'auto', justifyContent: 'flex-end' }}>
      <span style={{ color: 'var(--text-muted)' }}>{sendPressesHead(contact.kind === 'unknown' ? null : first)}</span>
      {(
        [
          { key: 'photos', label: SEND_PRESSES.photos, tip: SEND_PRESSES.photosTip, run: () => askRef.current() },
          { key: 'estimate', label: SEND_PRESSES.estimate, tip: SEND_PRESSES.estimateTip, run: () => pressWord('estimate') },
          { key: 'bill', label: SEND_PRESSES.bill, tip: SEND_PRESSES.billTip, run: () => pressWord('bill') },
        ] as const
      ).map((p) => (
        <button
          key={p.key}
          type="button"
          data-send-press={p.key}
          disabled={Boolean(blocked)}
          title={blocked || p.tip}
          onClick={p.run}
          style={{
            border: '1px solid var(--border-strong)',
            borderRadius: 999,
            padding: '0.2rem 0.65rem',
            font: 'inherit',
            fontWeight: 600,
            ...(blocked ? { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' } : { background: 'var(--surface)', color: 'var(--text-link)', cursor: 'pointer' }),
          }}
        >
          {p.label}
        </button>
      ))}
    </div>
  ) : null

  return (
    <div
      ref={rootRef}
      data-reply-box
      data-reply-box-phone={phone ? '' : undefined}
      data-reply-fold={folded ? 'folded' : undefined}
      style={{
        // In a job's window the panel's card holds it, so it takes no foot of its own.
        ...(job ? null : { background: 'var(--surface)', borderTop: '1px solid var(--border)', boxShadow: '0 -6px 14px -10px rgba(15, 23, 42, 0.3)', padding: '0.6rem 0.9rem 0.75rem' }),
        // Folded (v2.6477): the kinds and a one-line box side by side, the rest waiting until a press into it.
        display: folded ? 'flex' : 'grid',
        // On a phone the one-line box takes its own line under the kinds (v2.6482).
        ...(folded ? { alignItems: 'center', flexWrap: 'wrap' } : null),
        gap: folded ? '0.6rem' : '0.4rem',
        position: 'relative',
      }}
    >
      {/* The kinds, with the three presses on the same row at the right (the owner's side, 2026-11-12): the box is one
          row shorter. A narrow window wraps the presses under the kinds, still at the right. Folded, the kinds stand
          alone beside the one-line box, as before. */}
      {pressesRow ? (
        <div data-reply-top-row style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem 1rem' }}>
          {kindsRow}
          {pressesRow}
        </div>
      ) : (
        kindsRow
      )}

      {textWaits && (
        <p data-reply-texts-wait role="status" style={WAIT_LOOK}>
          <TextsWaitLine />
        </p>
      )}

      {!folded && goesOut(shown) && !textWaits && (
        <QuickRepliesStrip
          kind={contact.kind}
          lines={stripLines}
          me={me}
          nowStepId={nowStepId}
          stageStepIds={stageStepIds}
          steps={kindSteps}
          fills={fills}
          fillsFor={fillsFor}
          lang={lang}
          open={stripShown && (blank || peek)}
          problem={quick.problem}
          onOpen={(o) => {
            stripPressed.current = o
            setStripOpen(o)
            keepOpen(o)
            setPeek(o && !blank)
          }}
          onUse={use}
          onFind={() => setFinding(true)}
          onEdit={() => setAdding('')}
          onAdd={(words) => setAdding(words)}
        />
      )}

      {settling.active && settling.owed && <SettlingNote owed={settling.owed} onNotYet={settling.cancel} nowIso={open?.nowIso} />}
      {shown === 'note' && !settling.active && (backOpen || back) && (
        <NoteBackDay
          value={back}
          onChange={(day) => {
            setBack(day)
            // "No day ×" clears it, and the chips fold back to the press.
            if (!day) setBackOpen(false)
          }}
          todayYmd={todayYmdInAppTz()}
        />
      )}

      {shown === 'call' && to.number && (
        <CallButton site="reply-box"
          number={to.number}
          name={to.name}
          box={boxForReply(wroteTo, contact)}
          verb={CALL_WORDS.dial}
          glyph="☎ "
          words={(_, plain) => `${plain} ${to.number}`}
          style={{ justifySelf: 'start', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-green-700)', textDecoration: 'none' }}
          testId="reply-call-dial"
        />
      )}

      {slashOpen && slashWord && (
        <SlashList
          id={listId}
          rows={slashRows}
          active={lit}
          words={slashWord.words}
          fills={fills}
          fillsFor={fillsFor}
          lang={lang}
          steps={kindSteps}
          head={slashHead(contact.kind === 'unknown' ? null : first, slashRows.length, stripLines ? slashTotal(stripLines, slashInput) : 0)}
          reading={!stripLines && !quick.problem}
          problem={quick.problem}
          onPick={pickSlash}
          papers={slashPapers}
          papersTitle={paperKind ? papersTitle(contact.kind === 'unknown' ? null : first, paperKind) : ''}
          onPickPaper={pickPaper}
          extra={slashExtra}
          note={slashNote}
          onPickExtra={pickExtra}
          onHover={(at) => setSlashLit({ key: slashKey, at })}
        />
      )}


      {!textWaits && (
        <div style={{ position: 'relative', ...(folded ? { flex: '1 1 14rem', minWidth: 0 } : null) }}>
          <textarea
            ref={boxRef}
            aria-label={shown === 'note' ? 'A note for the team' : shown === 'call' ? CALL_WORDS.said : `Write to ${contact.name}`}
            aria-autocomplete={goesOut(shown) ? 'list' : undefined}
            aria-controls={slashOpen && slashCount ? listId : undefined}
            aria-activedescendant={slashOpen && slashCount ? `${listId}-${lit}` : undefined}
            value={body}
            onChange={(e) => {
              setBody(e.target.value)
              caretAt(e.target.value, e.target.selectionStart ?? e.target.value.length)
              if (settleProblem) setSettleProblem(null)
              // Typing into a folded box that kept the focus (a press that kept it) opens it as a press would.
              setWoke(true)
            }}
            onSelect={(e) => caretAt(e.currentTarget.value, e.currentTarget.selectionStart ?? 0)}
            onKeyDown={slashKeys}
            onFocus={() => setWoke(true)}
            // A press into a folded box that still holds the focus fires no focus event, so the click wakes it too.
            onClick={() => setWoke(true)}
            placeholder={settling.active ? OWED_DONE_PLACEHOLDER : boxGreyWords(boxPlaceholder(shown, contact.name), goesOut(shown) ? SLASH_HINT : null, folded)}
            disabled={Boolean(blocked) || busy}
            rows={folded ? 1 : 3}
            data-reply-look={orange ? 'customer' : shown}
            style={{
              ...(orange ? CUSTOMER_LOOK : KIND_LOOK[shown]),
              width: '100%',
              minHeight: folded ? 0 : 64,
              resize: folded ? 'none' : 'vertical',
              display: 'block',
              borderWidth: 1, borderStyle: 'solid',
              ...(orange ? CUSTOMER_BAR : null),
              borderRadius: 8,
              padding: '0.5rem 0.6rem',
              font: 'inherit',
              fontSize: '0.9rem',
              boxSizing: 'border-box',
            }}
          />
          {!folded && goesOut(shown) && blank && (
            <span
              data-reply-from
              aria-hidden="true"
              // One line, whatever its length (punch list #348): at large text it wrapped to two and its first line sat
              // on the grey words' second. Held to the box's own width, a caption too long for it ends in dots.
              style={{ position: 'absolute', left: '0.6rem', right: '0.6rem', bottom: '0.45rem', fontSize: '0.72rem', color: 'var(--text-muted)', pointerEvents: 'none', textAlign: 'right', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
            >
              {fromLine(shown, company, open?.userNames[me] ?? auth?.profileName ?? null).join(' · ')}
            </span>
          )}
        </div>
      )}

      {shown === 'call' && !settling.active && (
        <div data-reply-call style={{ display: 'grid', gap: '0.4rem' }}>
          {callDayOpen || callDay ? (
            <div data-reply-call-day style={{ display: 'grid', gap: '0.35rem', padding: '0.45rem 0.6rem', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)' }}>
              <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'baseline', flexWrap: 'wrap', fontSize: '0.85rem' }}>
                <b>{CALL_WORDS.dayTitle}</b>
                <span style={{ color: 'var(--text-muted)' }}>{CALL_WORDS.dayNote}</span>
                {callDayWords(callDay) && (
                  <span data-reply-call-day-words style={{ fontWeight: 600, color: 'var(--text-blue-800)' }}>
                    {callDay?.ymd ? callDayWords(callDay) : `${callDayWords(callDay)} · no day`}
                  </span>
                )}
                {callDay && (
                  <button
                    type="button"
                    onClick={() => {
                      setCallDay(null)
                      setCallDayOpen(false)
                    }}
                    style={{ marginLeft: 'auto', border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', font: 'inherit' }}
                  >
                    {CALL_WORDS.noDay}
                  </button>
                )}
              </div>
              <DayPicker todayYmd={todayYmdInAppTz()} chosen={callDay} onPick={(d) => setCallDay(d.ymd || d.words ? d : null)} typedLabel={CALL_WORDS.dayTyped} />
            </div>
          ) : (
            <button
              type="button"
              data-reply-call-day-press
              onClick={() => setCallDayOpen(true)}
              style={{ justifySelf: 'start', border: 'none', background: 'transparent', color: 'var(--text-blue-700)', cursor: 'pointer', fontSize: '0.8rem', padding: 0 }}
            >
              {CALL_WORDS.dayPress}
            </button>
          )}
          <div data-reply-call-after={callMove} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.85rem' }}>
            <strong>{CALL_WORDS.after}</strong>
            <span role="radiogroup" aria-label={CALL_WORDS.after} style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
              {(['theirs', 'ours'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={callMove === m}
                  onClick={() => setCallMove(m)}
                  style={{ border: 'none', padding: '0.2rem 0.6rem', cursor: 'pointer', background: callMove === m ? (m === 'ours' ? 'var(--bg-amber-tint)' : 'var(--bg-green-tint)') : 'var(--surface)', fontWeight: callMove === m ? 600 : 400 }}
                >
                  {m === 'theirs' ? CALL_WORDS.theirs : CALL_WORDS.ours}
                </button>
              ))}
            </span>
            {callMove === 'ours' ? (
              <span style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
                We still owe
                <input aria-label="What we still owe" placeholder="what?" value={callOweWhat} onChange={(e) => setCallOweWhat(e.target.value)} style={{ ...CALL_INPUT, width: 160 }} />
                by
                <input aria-label="By when" placeholder="when?" value={callOweWhen} onChange={(e) => setCallOweWhen(e.target.value)} style={{ ...CALL_INPUT, width: 120 }} />
              </span>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>{CALL_WORDS.hint}</span>
            )}
          </div>
        </div>
      )}

      {settleProblem && (
        <div role="alert" style={{ fontSize: '0.8rem', color: 'var(--text-red-700)' }}>
          {settleProblem}
        </div>
      )}

      {made && body.includes(made.link) && goesOut(shown) && !textWaits && (
        <div data-reply-estimate-link role="status" style={{ fontSize: '0.78rem', color: 'var(--text-green-700)', background: 'var(--bg-green-tint)', borderRadius: 6, padding: '0.25rem 0.5rem' }}>
          {estimateLinkNote(made.number)}
        </div>
      )}

      {!folded && !textWaits && count && count.parts.length > 0 && (
        <div data-reply-count style={{ fontSize: '0.75rem', color: count.long ? 'var(--text-amber-800)' : 'var(--text-muted)' }}>
          {count.parts.join(' · ')}
        </div>
      )}

      {goesOut(shown) && !textWaits && !settling.active && files.length > 0 && (
        <div data-reply-files style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {files.map((f) => (
            <span
              key={f.draft.key}
              data-reply-file={f.draft.key}
              title={chipHover(f.draft).join(' ')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid var(--border)', borderRadius: 8, padding: '3px 4px 3px 8px', fontSize: '0.75rem', background: 'var(--surface)' }}
            >
              <span style={{ overflowWrap: 'anywhere' }}>
                {f.draft.name}
                {sizeWords(f.draft.bytes) && <span style={{ color: 'var(--text-muted)' }}> · {sizeWords(f.draft.bytes)}</span>}
              </span>
              <button
                type="button"
                aria-label={`Take ${f.draft.name} off the message`}
                onClick={() => setFiles((all) => all.filter((x) => x.draft.key !== f.draft.key))}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: 1, padding: '0 0.2rem' }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {sendRowShown && (
        <div ref={sendRowRef} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {job ? (
            <span style={{ fontSize: '0.8rem', color: 'var(--text-600)' }}>
              Tie to: <span data-reply-tie>{job.name}</span>
            </span>
          ) : (
            <span style={{ fontSize: '0.8rem', color: 'var(--text-600)' }}>
              Tie to:{' '}
              <button
                type="button"
                data-reply-tie
                data-press-pad-skip
                title={`${TIE_TIP.title}. ${TIE_TIP.does} ${TIE_TIP.changes}`}
                onClick={() => setPicking(true)}
                style={{ border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', padding: '0.15rem 0.5rem', cursor: 'pointer', fontSize: '0.8rem' }}
              >
                {tieLabel.job}
                {tieLabel.aside && <span style={{ color: 'var(--text-muted)' }}> · {tieLabel.aside}</span>} ▾
              </button>
            </span>
          )}
          <span style={{ flex: 1 }} />
          {shown === 'note' && !settling.active && !backOpen && !back && (
            <button
              type="button"
              data-reply-back
              data-press-pad-skip
              title={NOTE_BACK_TIP}
              onClick={() => setBackOpen(true)}
              style={{ border: 'none', background: 'transparent', color: 'var(--text-blue-700)', cursor: 'pointer', fontSize: '0.8rem' }}
            >
              {NOTE_BACK_PRESS}
            </button>
          )}
          {blocked && <span style={{ fontSize: '0.8rem', color: 'var(--text-red-700)' }}>{blocked}</span>}
          {!blocked && waits && (
            <span data-reply-waits style={{ fontSize: '0.8rem', color: 'var(--text-amber-800)' }}>
              {waits}
            </span>
          )}
          {goesOut(shown) && !settling.active && (
            <Btn onClick={() => setAttaching(true)} title="Adds a file from the job, this computer or a photo. The send window shows how each goes.">
              Attach
            </Btn>
          )}
          <Btn
            kind="primary"
            onClick={() => void press()}
            disabled={Boolean(blocked) || Boolean(waits) || busy}
            title={
              settling.active
                ? 'Marks what we owed done and keeps your words in the thread. The row closes as any note does.'
                : shown === 'note'
                  ? 'Adds the note to the thread and closes the row. Only the team sees it.'
                  : shown === 'call'
                    ? CALL_WORDS.saveTip
                    : 'Shows it the way they will see it, before it goes. Nothing sends until you press Send there.'
            }
          >
            {sendLabel}
          </Btn>
        </div>
      )}

      {picking && (
        <JobPickerWindow
          title="Tie this reply to a job"
          theirs={theirs}
          untie
          searchJobs={open?.searchJobs ?? (async () => [])}
          onPick={(key) => {
            setPicking(false)
            setTie(key)
          }}
          onClose={() => setPicking(false)}
        />
      )}

      {finding && (
        <FindReplyWindow
          contact={contact}
          lines={quick.lines ?? []}
          threadLines={open?.lines ?? []}
          me={me}
          nowStepId={nowStepId}
          steps={kindSteps}
          fills={fills}
          fillsFor={fillsFor}
          lang={lang}
          where={where}
          onOpenStep={
            flowNow
              ? () => {
                  setFinding(false)
                  openFlowStep(contact.id, flowNow.stepId, flowNow.jobId)
                }
              : undefined
          }
          onUse={use}
          onAdd={(words) => {
            setFinding(false)
            setAdding(words)
          }}
          onEdit={() => {
            setFinding(false)
            setAdding('')
          }}
          onClose={() => setFinding(false)}
        />
      )}

      {adding !== null && (
        <QuickRepliesEditor
          io={qio}
          me={me}
          steps={STEPS}
          names={open?.userNames ?? {}}
          contactNames={{ [contact.id]: contact.name }}
          fills={fills}
          previewTo={contact.kind === 'unknown' ? null : first}
          initialAdd={adding}
          onChanged={quick.reload}
          onClose={() => setAdding(null)}
        />
      )}

      {attaching && (
        <AttachPicker
          jobKey={jobKey}
          starred={starredForms}
          stepName={flowNow?.stepName ?? null}
          jobName={jobKey && tiles[jobKey] ? `${tiles[jobKey]!.num} ${tiles[jobKey]!.name}` : job && job.key === jobKey ? job.name : null}
          audience={audience}
          hasPortal={hasPortal}
          io={aio}
          onPick={(f) => {
            const added = addDraftFile(
              files.map((x) => x.draft),
              f.draft,
            )
            if (!added.ok) showToast(added.toast, 'info')
            else setFiles((all) => [...all, f])
            setAttaching(false)
          }}
          onClose={() => setAttaching(false)}
        />
      )}

      {sending && (
        <SendWindow
          contact={contact}
          kind={sending}
          body={body.trim()}
          jobKey={jobKey}
          company={company}
          io={io}
          files={files}
          audience={audience}
          hasPortal={hasPortal}
          attachIo={aio}
          onKind={setSending}
          onClose={() => setSending(null)}
          onSent={(sentKind, more) => {
            setSending(null)
            setKind(sentKind)
            after(sentKind, more)
          }}
        />
      )}
    </div>
  )
}
