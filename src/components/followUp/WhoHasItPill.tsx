/**
 * Messages, cut 2: who has a conversation (v1.90). A pill on a Follow up row and in the thread's header: *Rosa has this*
 * (the holder by name, yourself included, since v2.6521) or *Nobody has it · Take it*, its hover saying since when. Pressing it lists the team (*I'll take it*
 * first when it is not yours, each teammate with what they hold open, *Nobody* to put it back); a press takes or hands
 * it on, and the thread records the change (`take_it`, `hand_to`). The words are `followUp/queue.ts`'s.
 *
 * Punch list #141 PR 4 (v2.6060): with the team's Push me hours (`pushHours`), the pill says when whoever has it is off,
 * *Rosa has this · off until 6 AM*, and when nobody has it and every office member is, *the office is off until 6 AM*;
 * the hover says what that means (`messages/whoIsOff.ts`). Without the hours, or with nobody off, it reads as before.
 *
 * On a kept row (punch list #183 PR 5, `held`) the pill is inert under `keptPress` with the hover *reading again…*:
 * Take it and a hand-off act on who has it now, which the device's kept read cannot say.
 *
 * The menu (v2.6506, Grace's ask): a search box on top, focused on open unless the screen is a phone's (the keyboard
 * would jump), typing narrowing the list by name with the run lit; the team in three groups under thin headings,
 * the office and the estimators first, then the owner and the devs, then anyone else, each by name
 * (`messages/handToOrder.ts`); ↓ and ↑ walk the rows, Enter hands it to the lit one, Escape closes. With nothing
 * typed the first row is *I'll take it*, so Enter alone takes it. The samples, the twins and the walk tester are
 * not on the team the reads hand in (`loadGcTeam`, `followUpThreadIo.loadTeam`).
 *
 * In a folded thread header the pill is a face alone (`face`, punch list #348). The folded header was drawn that way
 * on 2026-10-12 and the window has handed the look to the slot since; the slot did not read it, so a phone drew the
 * whole pill, 171 px of a 296 px row, and the person's name had no room. Its words are its name to a screen reader
 * and its hover.
 *
 * Since v2.8768 (the owner's pick A of 2026-11-28) a Follow up row draws the face too, 28 px with a 44 px press pad on
 * a phone, in place of the bordered pill, whose five words repeated down two rows in three. The face has three looks
 * that read apart with no colour (`followUp/whoFace.ts`): a teammate's letters on a tint, yours on a solid fill inside
 * a ring, an empty dashed ring with a plus for nobody; a moon rides it while whoever has it is off. A press opens a
 * small window in place of the menu that hung under the pill, on every look: who has them and since when, who is off,
 * **I'll take it** as its one filled press, and a name box over the team, each teammate with what they hold and when
 * they are off. The keys are the menu's: the box is focused at a desk, Enter alone takes it, the arrows walk the rows.
 */
import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import type { FollowUpContact } from '../../lib/followUp/followUpRows'
import { hasPillWords, hasSinceWords, holdCount, takeItWords, whoPickerHead, type QueueContact } from '../../lib/followUp/queue'
import { faceLetters, NOBODY_FACE, teammateOffWords, WHO_WINDOW_WORDS, whoFaceKind, type WhoFaceKind } from '../../lib/followUp/whoFace'
import { READING_AGAIN_WORDS } from '../../lib/keptRead'
import { exactStamp } from '../../lib/messages/owed'
import { whenWords } from '../../lib/messages/thread'
import type { PushHoursByUser } from '../../lib/messages/pushHours'
import { offPillTip, offPillWords, threadOff } from '../../lib/messages/whoIsOff'
import type { Teammate } from '../../lib/followUp/team'
import { filterHandTo, nextLit, orderHandTo } from '../../lib/messages/handToOrder'
import { splitTextForQueryHighlight } from '../../lib/assignJobPickerHighlight'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { EmptyState } from '../EmptyState'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { WHO_WINDOW_Z } from '../../lib/windowLayers'
import ResponsiveModalShell from '../ResponsiveModalShell'

export type { Teammate }

export interface WhoHasItPillProps {
  contact: FollowUpContact
  me: Teammate
  team: readonly Teammate[]
  /** Everyone Follow up reads, for what each teammate holds open. */
  everyone: readonly QueueContact[]
  todayYmd: string
  nowIso: string
  /** Hands it to someone, or puts it back (null). Taking it is handing it to me. */
  onHand: (userId: string | null) => void
  busy?: boolean
  /** The row is a kept read (#183 PR 5): the pill waits, inert, with *reading again…* as its hover, until the live read lands. */
  held?: boolean
  /** In the thread's header (v2.5542): the header's control class in place of the border, one 28px height; the tint still says it is yours. */
  bare?: boolean
  /** The team's Push me hours (v2.6060), for the off words; none reads as nobody off. */
  pushHours?: PushHoursByUser
  /** The face alone: in a folded thread header with `bare` (punch list #348), and on a Follow up row without it (v2.8768). The words are its name and its hover. */
  face?: boolean
}

const ROLE_WORDS: Readonly<Record<string, string>> = {
  dev: 'dev',
  master_technician: 'owner',
  assistant: 'office',
  controller: 'controller',
  estimator: 'estimator',
  superintendent: 'superintendent',
}

/** The moon a face wears while its holder is off: drawn, since an emoji's look is the device's. */
function Moon({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
      <path fill="currentColor" d="M6.2.6a7.4 7.4 0 1 0 9.2 9.2A6 6 0 0 1 6.2.6z" />
    </svg>
  )
}

const FACE_LOOK: Readonly<Record<WhoFaceKind, CSSProperties>> = {
  theirs: { background: 'var(--bg-blue-200)', color: 'var(--text-blue-800)' },
  mine: { background: '#2563eb', color: 'white' },
  nobody: { border: '1.5px dashed var(--border-strong)', color: 'var(--text-muted)', fontWeight: 500 },
}

/**
 * The round face (`whoFace.ts`): letters for a holder, a plus in a dashed ring for nobody. `ring` is the look that
 * stands alone, where yours wears a ring around its fill so it reads apart from a teammate's without colour, and the
 * moon says whoever has it is off. Inside the worded pill the words say both.
 */
function Face({ kind, letters, size, ring, off }: { kind: WhoFaceKind; letters: string; size: number; ring?: boolean; off?: boolean }) {
  return (
    <span
      aria-hidden
      style={{
        position: 'relative',
        display: 'inline-grid',
        placeItems: 'center',
        boxSizing: 'border-box',
        flex: 'none',
        width: size,
        height: size,
        borderRadius: 999,
        fontSize: kind === 'nobody' ? '0.95rem' : letters.length > 2 ? '0.58rem' : '0.7rem',
        fontWeight: 700,
        lineHeight: 1,
        ...FACE_LOOK[kind],
        ...(ring && kind === 'mine' ? { boxShadow: '0 0 0 2px var(--surface), 0 0 0 3.5px #2563eb' } : {}),
      }}
    >
      {letters}
      {off && (
        <span
          data-who-moon
          style={{ position: 'absolute', right: -5, bottom: -5, display: 'inline-grid', placeItems: 'center', width: 15, height: 15, borderRadius: 999, background: 'var(--surface)', border: '1px solid var(--border-strong)', color: 'var(--text-600)' }}
        >
          <Moon size={9} />
        </span>
      )}
    </span>
  )
}

export function WhoHasItPill({ contact, me, team, everyone, todayYmd, nowIso, onHand, busy, held, bare, pushHours, face }: WhoHasItPillProps) {
  const [open, setOpen] = useState(false)
  const press = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const phone = useNarrowViewport640()
  const menuId = useId()
  // The search (v2.6506): the typed run and the lit row, both fresh on every open.
  const [query, setQuery] = useState('')
  const [lit, setLit] = useState(0)
  useEffect(() => {
    if (!open) return
    setQuery('')
    setLit(0)
    // On a phone the keyboard would jump up over the list, so the box waits for a tap.
    if (!phone) input.current?.focus()
  }, [open, phone])
  // Escape closes this window and nothing under it. It is caught on the way down, so the thread's window, whose
  // header draws the pill too, never hears the key.
  useEffect(() => {
    if (!open) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      press.current?.focus()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])

  const mine = contact.hasUserId === me.id
  const since = contact.hasSince ? hasSinceWords(whenWords(contact.hasSince, nowIso), exactStamp(contact.hasSince)) : ''
  const holderName = contact.has ? (mine ? me.name : contact.has) : null
  // Who is off (v2.6060): the holder by their hours, or the whole office when nobody has it. An unread row is any time.
  const off = pushHours
    ? threadOff({ holderId: contact.has ? (contact.hasUserId ?? '') : null, holderName, mine, officeIds: [...team.map((t) => t.id), me.id], hours: pushHours, now: nowIso })
    : null
  // Nobody has it and the office is off: the off words in place of *Take it*, which the hover keeps.
  const label = off?.kind === 'office' ? `Nobody has it · ${offPillWords(off)}` : `${hasPillWords(me.name, holderName)}${off ? ` · ${offPillWords(off)}` : ''}`
  const tip = !contact.has
    ? `${off ? `${offPillTip(off)} ` : 'Nobody has it. Whoever answers first takes it. '}Press to take it or hand it to someone.`
    : off
      ? `${offPillTip(off)}${since ? ` ${since}` : ''}`
      : `${mine ? 'You claimed it, so the team leaves it to you.' : `${contact.has} claimed it, so nobody else answers it.`}${since ? ` ${since}` : ''}`
  // The face (v2.8768): everyone a face may show, so two teammates never draw the same letters.
  const names = useMemo(() => [me.name, ...team.map((t) => t.name)], [me.name, team])
  const kind = whoFaceKind(contact.has, mine)
  const letters = holderName ? faceLetters(holderName, names) : NOBODY_FACE
  const rowFace = Boolean(face) && !bare
  const close = () => {
    setOpen(false)
    press.current?.focus()
  }
  const pick = (userId: string | null) => {
    setOpen(false)
    if (userId !== contact.hasUserId) onHand(userId)
  }
  const typed = query.trim() !== ''
  const groups = useMemo(() => filterHandTo(orderHandTo(team.filter((t) => t.id !== me.id)), query), [team, me.id, query])
  // The rows the keys walk, in the order the window draws them: *I'll take it* and *Nobody* only while nothing is typed.
  const rows = useMemo<Array<{ key: string; userId: string | null }>>(
    () => [
      ...(!mine && !typed ? [{ key: 'take', userId: me.id }] : []),
      ...groups.flatMap((g) => g.people.map((t) => ({ key: t.id, userId: t.id }))),
      ...(contact.has && !typed ? [{ key: 'nobody', userId: null }] : []),
    ],
    [mine, typed, me.id, groups, contact.has],
  )
  const rowIndex = (key: string) => rows.findIndex((r) => r.key === key)
  const rowId = (key: string) => `${menuId}-${key}`
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setLit((i) => nextLit(i, rows.length, e.key === 'ArrowDown' ? 1 : -1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const row = rows[lit]
      if (row) pick(row.userId)
    }
  }
  const litRow = rows[lit]
  const sinceShort = contact.hasSince ? exactStamp(contact.hasSince) : null
  const className = [bare ? 'thread-head-control' : '', rowFace ? 'whoFaceRow' : '', held ? 'keptPress' : ''].filter(Boolean).join(' ') || undefined
  const takeLit = lit === rowIndex('take')

  return (
    <span style={{ position: 'relative', display: 'inline-block', flex: 'none' }}>
      <button
        ref={press}
        type="button"
        title={held ? READING_AGAIN_WORDS : tip}
        aria-label={face ? label : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={busy || held}
        data-held={held ? '' : undefined}
        data-who-face={face ? '' : undefined}
        data-who-kind={kind}
        onClick={() => setOpen((o) => !o)}
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: face ? 'center' : undefined,
          gap: '0.35rem',
          padding: face ? 0 : bare ? '0 0.55rem 0 0.15rem' : '0.15rem 0.6rem 0.15rem 0.2rem',
          borderRadius: 999,
          // A row's face takes its box from `.whoFaceRow` (index.css), which widens the press on a phone.
          border: bare || rowFace ? undefined : '1px solid var(--border-strong)',
          background: face ? undefined : mine ? 'var(--bg-blue-tint)' : bare ? undefined : 'var(--surface)',
          color: 'var(--text-base)',
          fontSize: '0.8rem',
          cursor: busy ? 'wait' : held ? 'not-allowed' : 'pointer',
          whiteSpace: 'nowrap',
          // `keptPress` mutes it and would switch its pointer events off. They stay on: the hover must show, and a press
          // on the dead pill must not fall through to the row, which would open the thread.
          ...(held ? { pointerEvents: 'auto' as const } : {}),
        }}
      >
        <Face kind={kind} letters={letters} size={rowFace ? 28 : 22} ring={face} off={Boolean(face) && off != null} />
        {!face && label}
      </button>
      {open &&
        createPortal(
          // The window is drawn on the page's own layer, yet a press in it still rises through this tree to the row,
          // whose press opens the thread. It stops here.
          <span data-who-window onClick={(e) => e.stopPropagation()}>
            <ResponsiveModalShell title={WHO_WINDOW_WORDS.title} onRequestClose={close} maxWidthDesktop={380} zIndex={WHO_WINDOW_Z} tellTheDevDoor={false}>
              <div style={{ display: 'grid', gap: '0.55rem', paddingTop: '0.15rem', color: 'var(--text-base)' }}>
                <p data-who-head style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-600)' }}>
                  {whoPickerHead(me.name, contact.name, contact.has ? (mine ? me.name : contact.has) : null, sinceShort)}
                </p>
                {off && (
                  <p data-who-off style={{ margin: 0, display: 'flex', gap: '0.4rem', alignItems: 'flex-start', fontSize: '0.85rem', color: 'var(--text-600)' }}>
                    <span aria-hidden style={{ flex: 'none', marginTop: '0.2rem' }}>
                      <Moon size={12} />
                    </span>
                    <span>{offPillTip(off)}</span>
                  </p>
                )}
                {!mine && !typed && (
                  <button
                    id={rowId('take')}
                    type="button"
                    data-who-take
                    data-lit={takeLit ? '' : undefined}
                    onClick={() => pick(me.id)}
                    onMouseEnter={() => setLit(rowIndex('take'))}
                    style={{
                      display: 'grid',
                      gap: '0.1rem',
                      textAlign: 'left',
                      padding: '0.6rem 0.8rem',
                      minHeight: 44,
                      borderRadius: 8,
                      border: '1px solid #2563eb',
                      background: '#2563eb',
                      color: 'white',
                      fontFamily: 'inherit',
                      cursor: 'pointer',
                      boxShadow: takeLit ? '0 0 0 3px var(--bg-blue-200)' : undefined,
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>I&apos;ll take it</span>
                    <span style={{ fontSize: '0.78rem' }}>{takeItWords(contact.has)}</span>
                  </button>
                )}
                <div style={{ display: 'grid', gap: '0.3rem' }}>
                  <span aria-hidden style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-600)' }}>
                    {mine ? WHO_WINDOW_WORDS.handTo : WHO_WINDOW_WORDS.orHandTo}
                  </span>
                  <input
                    ref={input}
                    type="text"
                    inputMode="search"
                    enterKeyHint="go"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value)
                      setLit(0)
                    }}
                    onKeyDown={onKey}
                    placeholder="Type a name"
                    aria-label="Find a teammate"
                    aria-activedescendant={litRow ? rowId(litRow.key) : undefined}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '0.5rem 0.6rem',
                      fontSize: '0.95rem',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 6,
                      background: 'var(--bg-subtle)',
                      color: 'var(--text-strong)',
                    }}
                  />
                </div>
                <div role="menu" aria-label={`Who has ${contact.name}`} style={{ display: 'grid', gap: 2 }}>
                  {groups.map((g, gi) => (
                    <span key={g.key} role="group" aria-label={g.heading} style={{ display: 'grid', gap: 2 }}>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          letterSpacing: '0.02em',
                          color: 'var(--text-muted)',
                          padding: '0.35rem 0.3rem 0.1rem',
                          marginTop: gi === 0 ? 0 : '0.2rem',
                          borderTop: gi === 0 ? 'none' : '1px solid var(--border)',
                        }}
                      >
                        {g.heading}
                      </span>
                      {g.people.map((t) => {
                        const holds = holdCount(everyone, t.name, todayYmd)
                        const offWords = teammateOffWords(t.id, pushHours, nowIso)
                        return (
                          <PickerRow
                            key={t.id}
                            id={rowId(t.id)}
                            name={t.name}
                            query={query}
                            on={contact.hasUserId === t.id}
                            words={`${ROLE_WORDS[t.role] ?? t.role} · holds ${holds} waiting${offWords ? ` · ${offWords}` : ''}`}
                            avatar={faceLetters(t.name, names)}
                            lit={lit === rowIndex(t.id)}
                            onLight={() => setLit(rowIndex(t.id))}
                            onPick={() => pick(t.id)}
                          />
                        )
                      })}
                    </span>
                  ))}
                  {typed && groups.length === 0 && <EmptyState compact {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'teammates', query }), { onPress: () => setQuery('') })} />}
                  {contact.has && !typed && (
                    <PickerRow id={rowId('nobody')} name="Nobody" words="Put it back for whoever answers first." avatar={NOBODY_FACE} empty lit={lit === rowIndex('nobody')} onLight={() => setLit(rowIndex('nobody'))} onPick={() => pick(null)} />
                  )}
                </div>
              </div>
            </ResponsiveModalShell>
          </span>,
          document.body,
        )}
    </span>
  )
}

/** The Jobs page's amber mark on the typed run; `display: inline` said outright and the rest bare text, so the row's name reads whole to a screen reader (and to the smoke). */
const LIT_RUN = { display: 'inline', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', borderRadius: 2, padding: 0, fontWeight: 700 } as const

function PickerRow({ id, name, query = '', words, avatar, empty, on, lit, onLight, onPick }: { id: string; name: string; query?: string; words: string; avatar: string; /** The dashed ring of nobody. */ empty?: boolean; on?: boolean; lit: boolean; onLight: () => void; onPick: () => void }) {
  const self = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (lit) self.current?.scrollIntoView?.({ block: 'nearest' })
  }, [lit])
  return (
    <button
      ref={self}
      id={id}
      type="button"
      role="menuitemradio"
      aria-checked={Boolean(on)}
      data-lit={lit ? '' : undefined}
      onClick={onPick}
      onMouseEnter={onLight}
      style={{
        display: 'grid',
        gridTemplateColumns: '26px 1fr',
        gap: '0.5rem',
        alignItems: 'center',
        textAlign: 'left',
        padding: '0.35rem 0.4rem',
        minHeight: 44,
        border: 'none',
        borderRadius: 6,
        background: on ? 'var(--bg-blue-tint)' : lit ? 'var(--bg-muted)' : 'transparent',
        color: 'var(--text-base)',
        fontFamily: 'inherit',
        cursor: 'pointer',
      }}
    >
      <span
        aria-hidden
        style={{
          display: 'inline-grid',
          placeItems: 'center',
          boxSizing: 'border-box',
          width: 26,
          height: 26,
          borderRadius: 999,
          fontSize: empty ? '0.9rem' : avatar.length > 2 ? '0.58rem' : '0.7rem',
          fontWeight: empty ? 500 : 700,
          lineHeight: 1,
          ...(empty ? { border: '1.5px dashed var(--border-strong)', color: 'var(--text-muted)' } : { background: lit && !on ? 'var(--surface)' : 'var(--bg-muted)' }),
        }}
      >
        {avatar}
      </span>
      <span style={{ display: 'grid' }}>
        <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>
          {splitTextForQueryHighlight(name, query).map((seg, i) => (seg.match ? <mark key={i} style={LIT_RUN}>{seg.text}</mark> : <Fragment key={i}>{seg.text}</Fragment>))}
          {on ? ' · has it now' : ''}
        </span>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{words}</span>
      </span>
    </button>
  )
}
