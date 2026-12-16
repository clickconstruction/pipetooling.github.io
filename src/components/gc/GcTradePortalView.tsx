import { useEffect, useMemo, useRef, useState } from 'react'
import { GC_COMPANY } from '../../lib/gc/company'
import { portalAsks, portalFirstVisit } from '../../lib/gc/portal'
import { pt, pWeekday, type PortalLang } from '../../lib/gc/portalI18n'
import { askChips, askWhen, changedTodos, pastWords, paperworkLineOf, portalHomeGroups, portalHomeTodos, withScheduleTodos, type PaperworkLine, type PortalChangedRow, type PortalFileRow, type SentMessage } from '../../lib/gc/tradePortalPage'
import type { ScheduleWork, TradePortalChart } from '../../../supabase/functions/_shared/gcTradePortalSchedule'
import type { TradeFlowRows } from '../../../supabase/functions/_shared/gcTradeFlow'
import { todayNoon, tradeFirstPage, withoutPageTodos, type TradePagePress } from '../../lib/portal/tradeFirstPage'
import type { PortalAsk, PortalTodo } from '../../lib/gc/portal'
import type { GcState, Partner } from '../../lib/gc/types'
import { HAIR, INK, MUTED, PAPER, PORTAL_FONT } from '../../lib/portal/portalTheme'
import { Btn, Chip } from './gcUi'
import { GcTradePortalProject } from './GcTradePortalProject'
import { PortalLangContext, usePortalLang } from './gcTradePortalLang'
import { usePortalPress, usePress } from './gcTradePortalPress'
import { GcTradePortalPeople } from './GcTradePortalPeople'
import { GcTradePortalThread } from './GcTradePortalThread'
import type { PortalThreadLine } from '../../lib/gc/tradePortalThread'
import { GcTradePortalPaperwork, GcTradePortalPapersPage } from './GcTradePortalPapers'
import { PortalBlock, PortalNote, PortalRow } from './GcTradePortalUi'
import { GcTradePortalWhere } from './GcTradePortalWhere'
import { phoneThumbPressesCss } from '../../lib/phonePress'
import { portalFitCss } from '../../lib/gc/tradePortalFit'

/** The mark on the portal's shell, and the rule that grows the presses inside it on a phone. */
const TRADE_PORTAL_THUMB_CSS = phoneThumbPressesCss('[data-trade-portal]')
/** No card of the portal runs past the shell (finding 334): every grid that names no column takes the shell's room. */
const TRADE_PORTAL_FIT_CSS = portalFitCss('[data-trade-portal]')

/**
 * GC mode, the trade partner portal (P1b-ii-b, to-dos/gc-mode/PORTAL_REAL_BUILD.md): what one company sees at its
 * link, read only, from the design spike's `GcTradePortal.tsx`, `GcPortalHome.tsx` and `GcPortalMessages.tsx`. One
 * link per company: it opens on the company's home (its asks, who gets our emails, its paperwork with us, what came
 * before), a row opens that project's page, Your papers lists every paper it signed with us (P5b-1), and Messages lists
 * what we sent it as it went. Drawn for a phone first.
 *
 * Since Messages cut 8c the home opens on *Where you are with Click Construction*, read from the company's trade flow
 * (`flow`, `GcTradePortalWhere`). It carries the company's asks and its own papers, so Your jobs and Asked to bid
 * leave the home, and Needs you keeps what the flow has no step for. Without a flow (an older function, or one that
 * did not read) the home is as it was.
 *
 * Since punch list #205's PR 5 the Messages tab is the company's thread with its reply box (`GcTradePortalThread`) when
 * the answer carries `thread`: the same lines the office reads on Messages, and the emails we sent. Without one (an
 * older function, or a thread that did not read) the tab keeps the read-only list of what we sent.
 */

const GC = GC_COMPANY.shortName
const NO_CHANGES: Record<string, PortalChangedRow[]> = {}

export function GcTradePortalView({
  state,
  partnerId,
  lang,
  messages,
  planUrl,
  files = {},
  changes = NO_CHANGES,
  banner,
  schedules = {},
  scheduleWork = {},
  scheduleTodos = [],
  flow = null,
  thread = null,
}: {
  state: GcState
  partnerId: string
  lang: PortalLang
  messages: SentMessage[]
  /** The Drive link of a project's set by its number; empty when it has none. */
  planUrl: (projectId: string, rev: number) => string
  /** The company's files on each job, by the job's id (punch list #205, PR 4). None: no block. */
  files?: Record<string, PortalFileRow[]>
  /** The changes it was told of and has not pressed We saw it on, by the job's id (punch list #494, PR 5c). None: no block. */
  changes?: Record<string, PortalChangedRow[]>
  /** A line above the page: the sample, or the office's preview. */
  banner?: string
  /** The company's chart on each job being built, by the job's id (the schedule's PR 14b), with the planned finish (#205, PR 2). */
  schedules?: Record<string, TradePortalChart>
  /** Its side of the schedule on each job being built (P5d-ii), and the home's schedule to-dos the function works out. */
  scheduleWork?: Record<string, ScheduleWork>
  scheduleTodos?: PortalTodo[]
  /** The company's trade flow rows, for the home's first page (Messages cut 8c). Null: the home as it was. */
  flow?: TradeFlowRows | null
  /** Its thread on Messages (punch list #205, PR 5). Null: the tab keeps its read-only list. */
  thread?: PortalThreadLine[] | null
}) {
  const partner = state.partners.find((p) => p.id === partnerId)
  const [viewId, setViewId] = useState<string | null>(null)
  const [screen, setScreen] = useState<'portal' | 'messages' | 'papers'>('portal')
  // A to-do lands on its block of the project page (P5c-3c-i): the block's data-portal-anchor, once the page is drawn.
  const [anchor, setAnchor] = useState<string | null>(null)
  const top = useRef<HTMLDivElement | null>(null)
  const shown = viewId === null ? null : (state.projects.find((p) => p.id === viewId) ?? null)
  const go = (id: string | null, at?: string) => {
    setViewId(id)
    setScreen('portal')
    setAnchor(at ?? null)
    const box = top.current?.getBoundingClientRect()
    if (box && box.top < 0) top.current?.scrollIntoView({ block: 'start' })
  }
  useEffect(() => {
    if (!anchor || !shown) return
    top.current?.querySelector(`[data-portal-anchor="${anchor}"]`)?.scrollIntoView?.({ block: 'start' })
    setAnchor(null)
  }, [anchor, shown])
  // The company's to-dos, once (#205, PR 2): the home's Needs you reads them, and a job's page reads its own under its head.
  // The schedule's come worked out by the function (P5d-ii-2), in their place by portalTodos' own order.
  const asks = useMemo(() => portalAsks(state, partnerId), [state, partnerId])
  const allTodos = useMemo(
    () => withScheduleTodos(portalHomeTodos(state, partnerId, asks, lang), [...scheduleTodos, ...changedTodos(changes, state.projects, lang)]),
    [state, partnerId, asks, lang, scheduleTodos, changes],
  )
  if (!partner) return null
  const tab = (key: 'portal' | 'messages', label: string) => (
    <button
      key={key}
      type="button"
      role="tab"
      aria-selected={screen === key}
      onClick={() => setScreen(key)}
      style={{
        flex: 1,
        minHeight: 36,
        padding: '0.3rem 0.5rem',
        borderRadius: 999,
        border: `1px solid ${PAPER}`,
        background: screen === key ? PAPER : 'transparent',
        color: screen === key ? INK : PAPER,
        fontWeight: 600,
        fontSize: '0.8rem',
        cursor: 'pointer',
      }}
    >
      {label}
    </button>
  )
  return (
    <PortalLangContext.Provider value={lang}>
      <div
        ref={top}
        data-theme="light"
        data-trade-portal=""
        lang={lang}
        style={{ background: PAPER, color: INK, fontFamily: PORTAL_FONT, border: `1px solid ${INK}`, borderRadius: 10, overflow: 'hidden', width: '100%', maxWidth: 520, marginInline: 'auto' }}
      >
        {/* On a phone every press of the portal stands a fingertip tall (finding 290). At a desk nothing changes. */}
        <style>{TRADE_PORTAL_THUMB_CSS}</style>
        <style>{TRADE_PORTAL_FIT_CSS}</style>
        <header style={{ background: INK, color: PAPER, padding: '0.7rem 0.9rem' }}>
          <div style={{ fontSize: '0.7rem', letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.8 }}>
            {GC_COMPANY.name} · {pt(lang, 'letterhead')}
          </div>
          <div style={{ marginTop: '0.3rem', fontSize: '1rem', fontWeight: 600 }}>{partner.company}</div>
          <div role="tablist" aria-label={partner.company} style={{ display: 'flex', gap: '0.3rem', marginTop: '0.45rem' }}>
            {tab('portal', pt(lang, 'navPortal'))}
            {tab('messages', thread ? pt(lang, 'navMessagesThread') : pt(lang, 'navMessages', { gc: GC }))}
          </div>
        </header>
        {banner && <div style={{ padding: '0.45rem 0.9rem', borderBottom: `1px solid ${HAIR}`, fontSize: '0.8rem', background: 'var(--bg-amber-100)' }}>{banner}</div>}
        {screen === 'messages' ? (
          <div style={{ padding: '0.9rem' }}>
            {thread ? <GcTradePortalThread lines={thread} messages={messages} projects={state.projects} /> : <Messages partner={partner} messages={messages} onOpenPortal={() => go(null)} />}
          </div>
        ) : screen === 'papers' ? (
          <GcTradePortalPapersPage state={state} partner={partner} onHome={() => go(null)} onOpenProject={(id) => go(id)} />
        ) : shown ? (
          <GcTradePortalProject
            project={shown}
            partner={partner}
            today={state.today}
            planUrl={(rev) => planUrl(shown.id, rev)}
            files={files[shown.id] ?? []}
            changed={changes[shown.id] ?? []}
            onHome={() => go(null)}
            schedule={schedules[shown.id] ?? null}
            work={scheduleWork[shown.id] ?? null}
            todos={allTodos.filter((todo) => todo.projectId === shown.id)}
            onTodo={(todo) => go(shown.id, todo.anchor)}
          />
        ) : (
          <div style={{ padding: '0.9rem' }}>
            <Home state={state} partner={partner} asks={asks} allTodos={allTodos} flow={flow} onOpenProject={go} onPapers={() => setScreen('papers')} />
          </div>
        )}
      </div>
    </PortalLangContext.Provider>
  )
}

/**
 * The company's home: hello, Where you are (Messages cut 8c), what else needs it, who gets our emails, and what came
 * before. Without a flow: hello, Needs you, its asks still open, who gets our emails, and what came before.
 */
function Home({
  state,
  partner,
  asks,
  allTodos,
  flow,
  onOpenProject,
  onPapers,
}: {
  state: GcState
  partner: Partner
  asks: PortalAsk[]
  /** Every to-do of the company's, the schedule's among them, as the view works them out once (#205, PR 2). */
  allTodos: PortalTodo[]
  flow: TradeFlowRows | null
  onOpenProject: (id: string, anchor?: string) => void
  onPapers: () => void
}) {
  const { lang, t } = usePortalLang()
  const { jobs, bidding, past } = portalHomeGroups(asks)
  const page = useMemo(
    () => (flow ? tradeFirstPage(flow, Object.fromEntries(state.projects.map((p) => [p.id, p.name])), todayNoon(state.today), lang) : null),
    [flow, state.projects, state.today, lang],
  )
  // What the first page shows as theirs leaves Needs you, so each thing to do shows once.
  const todos = page ? withoutPageTodos(allTodos, page) : allTodos
  const press = usePortalPress()
  // The paperwork line a to-do opened (P5b-1): its block scrolls into view, and the vetting form opens.
  const [paperLine, setPaperLine] = useState<PaperworkLine | null>(null)
  const paperwork = useRef<HTMLDivElement | null>(null)
  const openPaperwork = (line: PaperworkLine | null) => {
    setPaperLine(line)
    paperwork.current?.scrollIntoView?.({ block: 'start' })
  }
  const openTodo = (todo: PortalTodo) => {
    if (todo.projectId) {
      onOpenProject(todo.projectId, todo.anchor)
      return
    }
    openPaperwork(paperworkLineOf(todo.key))
  }
  const openPage = (where: TradePagePress) => (where.kind === 'project' ? onOpenProject(where.projectId) : openPaperwork(where.line))
  return (
    <div style={{ display: 'grid', gap: '0.9rem' }}>
      {press && portalFirstVisit(state, partner.id) ? (
        <Welcome partner={partner} firstAsk={bidding[0]} />
      ) : (
        <div>
          <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{t('hello', { name: partner.contact || partner.company })}</div>
          <div style={{ fontSize: '0.85rem', color: MUTED }}>{t('homeIntro', { company: partner.company, gc: GC_COMPANY.name })}</div>
        </div>
      )}
      {page && <GcTradePortalWhere page={page} onPress={openPage} />}
      {(!page || todos.length > 0) && <NeedsYou todos={todos} onOpen={openTodo} />}
      {!page && jobs.length > 0 && (
        <PortalBlock title={`${t('yourJobs')} · ${jobs.length}`}>
          <div style={{ display: 'grid' }}>
            {jobs.map((ask, i) => (
              <PortalRow key={ask.invite.id} first={i === 0} onClick={() => onOpenProject(ask.project.id)}>
                <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: '0.2rem' }}>
                  <strong>{ask.project.name}</strong>
                  <span style={{ color: MUTED }}>{ask.pkg.trade}</span>
                </span>
              </PortalRow>
            ))}
          </div>
        </PortalBlock>
      )}
      {!page && (
        <PortalBlock title={bidding.length > 0 ? `${t('askedToBid')} · ${bidding.length}` : t('askedToBid')}>
          {bidding.length === 0 ? (
            <div style={{ fontSize: '0.9rem' }}>{t('nothingNeeds')}</div>
          ) : (
            <div style={{ display: 'grid' }}>
              {bidding.map((ask, i) => (
                <PortalRow key={ask.invite.id} first={i === 0} onClick={() => onOpenProject(ask.project.id)}>
                  <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: '0.2rem' }}>
                    <strong>{ask.project.name}</strong>
                    <span style={{ color: MUTED }}>{ask.pkg.trade}</span>
                    <span style={{ fontSize: '0.85rem' }}>{askWhen(ask, state.today, lang)}</span>
                    <span style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                      {askChips(ask, lang).map((c) => (
                        <Chip key={c.words} tone={c.tone}>
                          {c.words}
                        </Chip>
                      ))}
                    </span>
                  </span>
                </PortalRow>
              ))}
            </div>
          )}
        </PortalBlock>
      )}
      <div ref={paperwork} data-portal-anchor="paperwork" style={{ scrollMarginTop: '0.5rem' }}>
        <GcTradePortalPaperwork partner={partner} today={state.today} open={paperLine} onOpen={setPaperLine} onPapers={onPapers} />
      </div>
      <GcTradePortalPeople partner={partner} />
      {past.length > 0 && (
        <PortalBlock title={t('before')}>
          <div style={{ display: 'grid' }}>
            {past.map((ask, i) => (
              <PortalRow key={ask.invite.id} first={i === 0} onClick={() => onOpenProject(ask.project.id)}>
                <span style={{ flex: 1, minWidth: 0, fontSize: '0.85rem' }}>
                  {ask.project.name} · {ask.pkg.trade} · {pastWords(ask, lang)}
                </span>
              </PortalRow>
            ))}
          </div>
        </PortalBlock>
      )}
    </div>
  )
}

const DOT: Record<PortalTodo['tone'], string> = {
  red: 'var(--text-red-700)',
  amber: 'var(--text-amber-700)',
  plain: 'var(--text-muted)',
}

/**
 * Needs you (P5c-3c-i, the spike's `GcPortalHome.tsx`): what is the company's to do, red first, each opening its project
 * at its block. Company paperwork has no project: it opens the home's paperwork block at its line (P5b-1).
 */
function NeedsYou({ todos, onOpen }: { todos: PortalTodo[]; onOpen: (todo: PortalTodo) => void }) {
  const { t } = usePortalLang()
  return (
    <PortalBlock title={todos.length > 0 ? `${t('needsYou')} · ${todos.length}` : t('needsYou')}>
      {todos.length === 0 ? (
        <div style={{ fontSize: '0.9rem' }}>{t('nothingNeeds')}</div>
      ) : (
        <div style={{ display: 'grid' }}>
          {todos.map((todo, i) => {
            const words = (
              <>
                <span aria-hidden style={{ width: 8, height: 8, borderRadius: 999, background: DOT[todo.tone], flexShrink: 0, marginTop: '0.4rem' }} />
                <span style={{ flex: 1, fontWeight: todo.tone === 'red' ? 600 : 400 }}>{todo.text}</span>
              </>
            )
            return (
              <PortalRow key={todo.key} first={i === 0} onClick={() => onOpen(todo)}>
                {words}
              </PortalRow>
            )
          })}
        </div>
      )}
    </PortalBlock>
  )
}

/** The first time a company opens its link: who we are, what this page is, and the three things to know (the spike's Welcome). */
function Welcome({ partner, firstAsk }: { partner: Partner; firstAsk: PortalAsk | undefined }) {
  const { t } = usePortalLang()
  const { busy, problem, run } = usePress()
  const name = partner.contact.split(' ')[0] || partner.company
  return (
    <PortalBlock title={t('welcomeTitle')}>
      <div style={{ display: 'grid', gap: '0.5rem', fontSize: '0.9rem', lineHeight: 1.45 }}>
        <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{t('welcomeName', { name })}</div>
        <div>
          {firstAsk
            ? t('welcomeAsked', { gc: GC_COMPANY.name, company: partner.company, trade: firstAsk.pkg.trade, project: firstAsk.project.name })
            : t('welcomeAdded', { gc: GC_COMPANY.name, company: partner.company })}{' '}
          {t('welcomeWhere')}
        </div>
        <div>{t('welcomeHolds')}</div>
        <ol style={{ margin: 0, paddingLeft: '1.2rem', display: 'grid', gap: '0.25rem' }}>
          <li>{t('welcome1')}</li>
          <li>{t('welcome2')}</li>
          <li>{t('welcome3')}</li>
        </ol>
        {problem && <div style={{ color: 'var(--text-red-700)', fontSize: '0.85rem' }}>{problem}</div>}
        <div>
          <Btn kind="primary" disabled={busy} onClick={() => void run('got_it')}>
            {t('gotIt')}
          </Btn>
        </div>
      </div>
    </PortalBlock>
  )
}

/** What we sent the company, newest first, as it went. The newest is open. */
function Messages({ partner, messages, onOpenPortal }: { partner: Partner; messages: SentMessage[]; onOpenPortal: () => void }) {
  const { lang, t } = usePortalLang()
  const [openId, setOpenId] = useState<string | null>(messages[0]?.id ?? null)
  return (
    <div style={{ display: 'grid', gap: '0.6rem' }}>
      <div style={{ fontSize: '0.85rem', color: MUTED }}>{t('messagesIntro', { gc: GC_COMPANY.name, company: partner.company })}</div>
      {messages.length === 0 && <div style={{ fontSize: '0.9rem' }}>{t('nothingSent')}</div>}
      {messages.map((m) =>
        m.id === openId ? (
          <article key={m.id} style={{ background: 'var(--surface)', border: `1px solid ${HAIR}`, borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ padding: '0.55rem 0.75rem', borderBottom: `1px solid ${HAIR}`, fontSize: '0.78rem', display: 'grid', gap: '0.1rem' }}>
              <span>
                <strong>{GC_COMPANY.name}</strong> <span style={{ color: MUTED }}>· {pWeekday(lang, m.on)}</span>
              </span>
              {m.to.length > 0 && <span style={{ color: MUTED }}>{t('sentTo', { names: m.to.join(', ') })}</span>}
              <span style={{ fontSize: '0.95rem', fontWeight: 700, marginTop: '0.2rem' }}>{m.subject}</span>
            </div>
            <div style={{ padding: '0.7rem 0.75rem', display: 'grid', gap: '0.5rem', fontSize: '0.9rem', lineHeight: 1.45 }}>
              {m.lines.map((line, i) =>
                typeof line === 'string' ? (
                  <div key={i}>{line}</div>
                ) : (
                  <div key={i}>
                    {line.title && <div>{line.title}</div>}
                    <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'grid', gap: '0.15rem' }}>
                      {line.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ),
              )}
              <div>
                <button
                  type="button"
                  onClick={onOpenPortal}
                  style={{ minHeight: 40, padding: '0.35rem 0.9rem', borderRadius: 6, border: 'none', background: INK, color: PAPER, fontWeight: 600, cursor: 'pointer' }}
                >
                  {t('openPortal')}
                </button>
              </div>
            </div>
          </article>
        ) : (
          <button
            key={m.id}
            type="button"
            onClick={() => setOpenId(m.id)}
            style={{ display: 'grid', gap: '0.15rem', textAlign: 'left', width: '100%', minHeight: 44, padding: '0.55rem 0.7rem', background: 'var(--surface)', border: `1px solid ${HAIR}`, borderRadius: 8, color: 'inherit', cursor: 'pointer', fontSize: '0.88rem' }}
          >
            <span style={{ fontSize: '0.75rem', color: MUTED }}>
              {GC_COMPANY.name} · {pWeekday(lang, m.on)}
            </span>
            <span style={{ fontWeight: 600 }}>{m.subject}</span>
          </button>
        ),
      )}
      <PortalNote tone="paper">{t('linkYours')}</PortalNote>
    </div>
  )
}
