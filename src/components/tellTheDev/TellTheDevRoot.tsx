/**
 * Tell the dev (punch list #380): the wrench and its box, mounted once in the shell.
 *
 * At a desk the wrench floats bottom left, clear of the section dock's stub bottom right, and the
 * box opens above it with the page still in view. On a phone nothing floats, since Job Mode's
 * bars own the bottom and toasts the top right: the header carries the wrench and the box is a
 * sheet. Every door asks through `requestTellTheDev`, and the page is read inside that press,
 * before a menu or a window can close under it.
 *
 * While the wrench floats the root carries its reach, and the page's foot pad is at least that
 * tall, so a page's last line scrolls clear of it (finding 411, `pillReach.ts`).
 *
 * The gear menu's switch off draws nothing and hears nothing.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Wrench } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useIsDigitalTwin } from '../../hooks/useIsDigitalTwin'
import { isImpersonationSessionActive } from '../../lib/impersonationSession'
import { appActivityPageKey, formatAppActivityPageLabel } from '../../lib/appActivityPage'
import { APP_VERSION } from '../../lib/appVersion'
import { recordNavClick } from '../../lib/navClickTelemetry'
import { formatErrorMessage } from '../../utils/errorHandling'
import ResponsiveModalShell from '../ResponsiveModalShell'
import { buildNoteContext, noteContextLines, notePagePath, type NoteContext, type NoteDoor } from '../../lib/tellTheDev/noteContext'
import { readWrenchOpened, writeWrenchOpened } from '../../lib/tellTheDev/fixMode'
import { PILL_HEIGHT_PX, PILL_INSET_PX, PILL_REACH_VAR, pillFloats, pillReachCss } from '../../lib/tellTheDev/pillReach'
import { TELL_THE_DEV_OPEN_CONTROL, TELL_THE_DEV_OPEN_EVENT, TELL_THE_DEV_SENT_CONTROL, requestTellTheDev, setTellTheDevListening, type TellTheDevOpenRequest } from '../../lib/tellTheDev/openBox'
import { TELL_THE_DEV_MARK, openWindowTitle } from '../../lib/tellTheDev/readPage'
import { sendDevNote } from '../../lib/tellTheDev/sendNote'
import { troubleMemory } from '../../lib/tellTheDev/trouble'
import type { NoteKind } from '../../lib/tellTheDev/starts'
import { TellTheDevBox } from './TellTheDevBox'
import { AnswerDot, TellTheDevButton } from './TellTheDevButton'
import { myNoteLine, readNotesKnown, readNotesSeenAt, unreadAnswerCount, writeNotesKnown, writeNotesSeenAt, type MyNote } from '../../lib/tellTheDev/myNotes'
import { loadMyNotes } from '../../lib/tellTheDev/myNotesIo'
import { setUnreadDevAnswers } from '../../lib/tellTheDev/answerDot'
import { useUnreadDevAnswers } from '../../hooks/useUnreadDevAnswers'

/** Above every window, so a note can be written about the one that is open; below toasts and the update prompt. */
const WRENCH_Z = 8990

/** The box's own Close at a desk (finding 567: it stood 21 px square). The margin gives back what it grew by, so the title row keeps its height. */
const DESK_CLOSE_PX = 32
const DESK_CLOSE_BACK_PX = 5

type Snapshot = { pageKey: string; pagePath: string; context: NoteContext }

function localStorageOrNull(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function TellTheDevRoot({
  isMobile,
  phoneWidth = isMobile,
  modes,
  fixMode,
}: {
  /** The header's shape: true on a phone, and on a desk whose header folded for want of room. It picks the pill or the header's wrench, and the box or the sheet. */
  isMobile: boolean
  /**
   * The screen itself is a phone's width (finding 613). A desk 1024 wide folds its header and opens the sheet, and the
   * note then said *Screen · Phone* and the sheet took no cursor. The stamp and the cursor go by the screen, not by
   * the header's shape.
   */
  phoneWidth?: boolean
  modes: readonly string[]
  fixMode: boolean
}) {
  const { user: authUser, role, profileName, readOnly } = useAuth()
  const isTwin = useIsDigitalTwin()
  const location = useLocation()
  const userId = authUser?.id ?? null

  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [kind, setKind] = useState<NoteKind>('want')
  const [typed, setTyped] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [openedOnce, setOpenedOnce] = useState<boolean>(() => readWrenchOpened(localStorageOrNull(), userId))
  // The answer coming back: this person's last notes, and when the box last listed them.
  const [myNotes, setMyNotes] = useState<MyNote[]>([])
  const [notesSeenAt, setNotesSeenAt] = useState<string | null>(() => readNotesSeenAt(localStorageOrNull(), userId))
  const unreadAnswers = useUnreadDevAnswers()

  const lastUserId = useRef(userId)
  useEffect(() => {
    setOpenedOnce(readWrenchOpened(localStorageOrNull(), userId))
    if (lastUserId.current === userId) return
    lastUserId.current = userId
    // One person's error lines and half-written words never ride on the next person's note.
    troubleMemory.clear()
    setSnapshot(null)
    setTyped('')
    setMyNotes([])
    setNotesSeenAt(readNotesSeenAt(localStorageOrNull(), userId))
    setUnreadDevAnswers(0)
  }, [userId])

  /** Read this person's notes. `listed` is true when the box is showing them, which is when an answer counts as read. */
  const readMyNotes = useCallback(
    async (listed: boolean) => {
      if (!userId) return
      try {
        const notes = await loadMyNotes(userId)
        setMyNotes(notes)
        if (notes.length > 0) writeNotesKnown(localStorageOrNull(), userId)
        if (listed) {
          // The lines keep the old mark for this showing, so a new answer stands out once; the dot goes now.
          writeNotesSeenAt(localStorageOrNull(), userId, new Date().toISOString())
          setUnreadDevAnswers(0)
        } else {
          setUnreadDevAnswers(unreadAnswerCount(notes, readNotesSeenAt(localStorageOrNull(), userId)))
        }
      } catch {
        // The notes are a courtesy under the box. A read that fails leaves the box as it was.
      }
    },
    [userId],
  )

  // A device that has sent a note, or listed some, looks for an answer when the shell comes up. Any other asks nothing.
  useEffect(() => {
    if (!fixMode || !userId) return
    if (!readNotesKnown(localStorageOrNull(), userId)) return
    void readMyNotes(false)
  }, [fixMode, userId, readMyNotes])

  // The press reads these, so they are kept where a listener can see the latest.
  const live = useRef({ location, role, readOnly, isTwin, phoneWidth, modes })
  live.current = { location, role, readOnly, isTwin, phoneWidth, modes }

  const open = useCallback(
    (request: TellTheDevOpenRequest) => {
      if (!userId) return
      const now = Date.now()
      const at = live.current
      const pageKey = appActivityPageKey(at.location.pathname, at.location.search)
      const context = buildNoteContext(
        {
          pageLabel: formatAppActivityPageLabel(pageKey),
          windowTitle: openWindowTitle(document),
          role: at.role ?? null,
          training: at.readOnly === true,
          twin: at.isTwin === true,
          viewingAs: isImpersonationSessionActive(),
          isPhone: at.phoneWidth,
          width: window.innerWidth,
          height: window.innerHeight,
          modes: at.modes,
          // Built into the app, so a note sent at once carries it too, and so does one from a tab on an old build.
          appVersion: APP_VERSION,
          door: request.door,
          trouble: troubleMemory.recent(now),
        },
        now,
      )
      // Kept once, on the open: a second ask while the box stands keeps the first press as the way back.
      if (openerRef.current == null && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) openerRef.current = document.activeElement
      setSnapshot({ pageKey, pagePath: notePagePath(at.location.pathname, at.location.search), context })
      setNotesSeenAt(readNotesSeenAt(localStorageOrNull(), userId))
      void readMyNotes(true)
      if (request.kind) setKind(request.kind)
      setSent(false)
      setError(null)
      recordNavClick(userId, at.role ?? null, TELL_THE_DEV_OPEN_CONTROL, `/${request.door}`)
      if (!readWrenchOpened(localStorageOrNull(), userId)) {
        writeWrenchOpened(localStorageOrNull(), userId)
        setOpenedOnce(true)
      }
    },
    [userId, readMyNotes],
  )

  useEffect(() => {
    if (!fixMode || !userId) return
    const onRequest = (e: Event) => open((e as CustomEvent<TellTheDevOpenRequest>).detail ?? { door: 'wrench' })
    window.addEventListener(TELL_THE_DEV_OPEN_EVENT, onRequest)
    // The doors drawn outside the shell show only while a box is here to answer them.
    setTellTheDevListening(true)
    return () => {
      setTellTheDevListening(false)
      window.removeEventListener(TELL_THE_DEV_OPEN_EVENT, onRequest)
    }
  }, [fixMode, userId, open])

  const boxOpen = snapshot != null
  const context = snapshot?.context ?? null
  const lines = useMemo(() => (context ? noteContextLines(context, profileName ?? null) : []), [context, profileName])

  /** What had the cursor when the box was asked for: closing hands it back (finding 567). */
  const openerRef = useRef<HTMLElement | null>(null)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const sheetRef = useRef<HTMLDivElement | null>(null)

  const close = useCallback(() => {
    setSnapshot(null)
    // The words typed so far stay in the box for the next open: closing drops nothing.
    const opener = openerRef.current
    openerRef.current = null
    if (opener && opener.isConnected) opener.focus()
  }, [])

  // Finding 567: opening the box moved no cursor into it, so a keyboard stayed on the page behind and Escape, which
  // the box hears on itself, did nothing. At a desk the cursor goes to the note's box, or to the window when the
  // note was just sent. A phone's sheet takes its own: a cursor in the note's box there raises the keyboard over the
  // sheet before a word is read. A desk whose header folded opens the sheet too, with a keyboard already on the desk,
  // so there the cursor goes to the note's box as it does in the desk's box (finding 613).
  useEffect(() => {
    if (!boxOpen || (isMobile && phoneWidth)) return
    const box = isMobile ? sheetRef.current : boxRef.current
    if (!box || box.contains(document.activeElement)) return
    const field = box.querySelector<HTMLElement>('textarea')
    ;(field ?? (isMobile ? null : box))?.focus()
  }, [boxOpen, isMobile, phoneWidth])

  const send = useCallback(async () => {
    if (!userId || !snapshot || !context || sending) return
    setSending(true)
    setError(null)
    try {
      await sendDevNote({ fromUserId: userId, kind, typed, pageKey: snapshot.pageKey, pagePath: snapshot.pagePath, context })
      recordNavClick(userId, role ?? null, TELL_THE_DEV_SENT_CONTROL, `/${kind}`)
      setTyped('')
      setSent(true)
      writeNotesKnown(localStorageOrNull(), userId)
      void readMyNotes(true)
    } catch (err) {
      setError(formatErrorMessage(err, 'Could not send the note.'))
    } finally {
      setSending(false)
    }
  }, [userId, snapshot, context, sending, kind, typed, role, readMyNotes])

  const noteLines = useMemo(() => myNotes.map((n) => myNoteLine(n, notesSeenAt)), [myNotes, notesSeenAt])

  // Before paint, so the page never draws once with its last line under the wrench.
  const reach = pillReachCss(pillFloats({ fixMode, signedIn: !!userId, isMobile }))
  useLayoutEffect(() => {
    if (!reach) return
    const root = document.documentElement
    root.style.setProperty(PILL_REACH_VAR, reach)
    return () => {
      root.style.removeProperty(PILL_REACH_VAR)
    }
  }, [reach])

  if (!fixMode || !userId) return null

  const box = (
    <TellTheDevBox
      kind={kind}
      onKind={setKind}
      typed={typed}
      onTyped={setTyped}
      lines={lines}
      sending={sending}
      sent={sent}
      onSendAnother={() => {
        setSent(false)
        setError(null)
      }}
      error={error}
      onSend={() => void send()}
      notes={noteLines}
    />
  )

  const mark = { [TELL_THE_DEV_MARK]: '' }

  return (
    <>
      <style>{'@media print { [data-tell-the-dev] { display: none !important; } }'}</style>
      {!isMobile && (
        <button
          {...mark}
          type="button"
          title={unreadAnswers > 0 ? 'The dev answered your note' : 'Tell the dev about this page'}
          aria-label={unreadAnswers > 0 ? 'Tell the dev. An answer is waiting.' : 'Tell the dev'}
          aria-expanded={boxOpen}
          onClick={() => (boxOpen ? close() : requestTellTheDev({ door: 'wrench' }))}
          style={{
            position: 'fixed',
            left: PILL_INSET_PX,
            bottom: `calc(var(--app-bottom-chrome, 0px) + ${PILL_INSET_PX}px)`,
            zIndex: WRENCH_Z,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            height: PILL_HEIGHT_PX,
            minWidth: PILL_HEIGHT_PX,
            justifyContent: 'center',
            padding: openedOnce ? 0 : '0 16px 0 12px',
            borderRadius: 999,
            border: 'none',
            background: 'var(--text-strong)',
            color: 'var(--surface)',
            fontSize: '0.875rem',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(20, 30, 50, 0.25)',
          }}
        >
          <Wrench size={20} strokeWidth={2.25} aria-hidden />
          {!openedOnce && <span>Tell the dev</span>}
          {unreadAnswers > 0 ? <AnswerDot ring="var(--text-strong)" /> : null}
        </button>
      )}
      {boxOpen && !isMobile && (
        <div
          {...mark}
          ref={boxRef}
          tabIndex={-1}
          role="dialog"
          aria-label="Tell the dev"
          onKeyDown={(e) => {
            // The box takes its own Escape, so a window open under it stays open.
            if (e.key !== 'Escape') return
            e.preventDefault()
            e.stopPropagation()
            close()
          }}
          style={{
            position: 'fixed',
            left: 14,
            bottom: 'calc(var(--app-bottom-chrome, 0px) + 68px)',
            zIndex: WRENCH_Z + 1,
            width: 384,
            maxWidth: 'calc(100vw - 28px)',
            maxHeight: 'calc(100vh - var(--app-bottom-chrome, 0px) - 96px)',
            overflowY: 'auto',
            boxSizing: 'border-box',
            padding: '0.85rem',
            background: 'var(--surface)',
            color: 'var(--text-base)',
            border: '1px solid var(--chrome-border)',
            borderRadius: 12,
            boxShadow: '0 12px 34px rgba(20, 30, 50, 0.22)',
            whiteSpace: 'normal',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 2 }}>
            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Tell the dev</h2>
            <button type="button" onClick={close} aria-label="Close" title="Close" style={{ background: 'none', border: 'none', padding: 0, minWidth: DESK_CLOSE_PX, minHeight: DESK_CLOSE_PX, margin: -DESK_CLOSE_BACK_PX, cursor: 'pointer', color: 'var(--text-muted)', fontSize: '1rem', lineHeight: 1 }}>
              ✕
            </button>
          </div>
          {box}
        </div>
      )}
      {boxOpen && isMobile && (
        <div {...mark} ref={sheetRef}>
          <ResponsiveModalShell title="Tell the dev" onRequestClose={close} zIndex={WRENCH_Z + 1} maxWidthDesktop={420} tellTheDevDoor={false}>
            {box}
          </ResponsiveModalShell>
        </div>
      )}
    </>
  )
}

/** The phone's door: a wrench in the header, beside Search. It asks; the root draws the sheet. */
export function TellTheDevHeaderButton({ door = 'header' }: { door?: NoteDoor }) {
  return <TellTheDevButton door={door} withDot />
}
