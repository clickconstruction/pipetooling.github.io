import { useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { useToastContext } from '../../contexts/ToastContext'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { buildRobotQueue } from '../../lib/bids/robotQueue'
import { buildDesktopKickoff, buildDesktopSetupCommand, TWIN_MCP_PUBLIC_URL } from '../../lib/bids/desktopKickoff'
import { relativeTimeFrom } from '../../lib/twinConsoleDisplay'
// The operator prompts are markdown files in the repo — the source of truth — copied whole.
import codeKickoffDoc from '../../../docs/twins/kickoffs/code-operator.md?raw'
import desktopKickoffDoc from '../../../docs/twins/kickoffs/desktop-operator.md?raw'
import shadowOperatorPrompt from '../../../docs/twins/kickoffs/shadow-operator.md?raw'
import pricingKickoffDoc from '../../../docs/twins/kickoffs/pricing-operator.md?raw'
import roundsKickoffDoc from '../../../docs/twins/kickoffs/rounds-operator.md?raw'
import { usePriceMatrixRequests } from '../../hooks/usePriceMatrixRequests'
import { TwinPricerCard } from './TwinPricerCard'
import { TwinSetupDialog, type TwinSetupTarget } from './TwinSetupDialog'
import { TwinOperatorQuestionsCard } from './TwinOperatorQuestionsCard'
import { TwinOwnerMemoCard } from './TwinOwnerMemoCard'
import { TwinRunsLedger } from './TwinRunsLedger'
import { TwinRoundsCard } from './TwinRoundsCard'
import { RobotsBesideCard } from './RobotsBesideCard'
import { BTN, BTN_PRIMARY, CARD, CARD_TITLE, CHIP, MUTED, PROMPT_PRE, STEP_REF, TWIN_VIOLET } from './twinConsoleStyles'
import { todayYmdInAppTz } from '../../utils/dateUtils'

/**
 * The 🤖 Console lens (v2.3224, dev only): the operator's desk. Everything a
 * person does to RUN the robots — start a batch in a Claude Code session
 * (v2.4231: the first way, it reads the plans itself) or in a Claude chat,
 * hand the hourly Claude Code routine to someone, see which bids want a robot,
 * answer what blocked one, watch the runs come in — lives here, beside the Robot
 * Board, Audits and Scoreboard the estimators use. The half that is account
 * and credential admin (mint a twin, issue and revoke keys, the safety rungs,
 * endpoints, the kill switch, the calibration standard) stays on Settings →
 * Digital twins, one door away. Estimators never see this pill.
 */
type Props = {
  /** The human bids (robot scope excluded) — the queue counts come from the same kernel the Queue lens uses. */
  bids: BidWithBuilder[]
  twinBidBySourceId: ReadonlyMap<string, BidWithBuilder>
  /** v2.5753: the one rule's inputs — the Plumbing service type and the latest run per reference, from the robot layer. */
  plumbingServiceTypeId?: string | null
  shadowRunByBidNumber?: ReadonlyMap<string, { status: string }>
  onOpenQueue: () => void
}

const NO_RUNS: ReadonlyMap<string, { status: string }> = new Map()

type PreviewKey = 'setup' | 'code' | 'kickoff' | 'handoff' | 'pricing' | 'rounds'

type TwinRow = { id: string; name: string | null; email: string; read_only: boolean; counttooling_user_id?: string | null }
type CredRow = { twin_user_id: string; label: string; created_at: string; last_used_at: string | null; revoked_at: string | null }

const db = supabase as unknown as SupabaseClient
const SETTINGS_TWINS_HREF = '/settings?tab=settings-digital-twins'

export function BidsRobotConsoleTab({ bids, twinBidBySourceId, plumbingServiceTypeId = null, shadowRunByBidNumber = NO_RUNS, onOpenQueue }: Props) {
  const { showToast } = useToastContext()
  const [openPreview, setOpenPreview] = useState<PreviewKey | null>(null)
  const [fleet, setFleet] = useState<{ twins: TwinRow[]; creds: CredRow[] } | null>(null)
  // PR 6: "Set up on this Mac" — which robot the one-command setup is for (null = closed).
  const [setupTarget, setSetupTarget] = useState<TwinSetupTarget | null>(null)
  // Price Matrix PR 2: the pricing robot's queue, counted beside the bid robots'.
  const { requests: matrixQueued } = usePriceMatrixRequests({ enabled: true, statuses: ['queued', 'working', 'blocked'] })

  const connectorUrl = TWIN_MCP_PUBLIC_URL
  const setupCommand = useMemo(() => buildDesktopSetupCommand({ connectorUrl }), [connectorUrl])
  const codeKickoff = useMemo(() => buildDesktopKickoff(codeKickoffDoc, { connectorUrl }), [connectorUrl])
  const desktopKickoff = useMemo(() => buildDesktopKickoff(desktopKickoffDoc, { connectorUrl }), [connectorUrl])
  // Price Matrix PR 3: the pricing robot's kickoff — same connector, its own seat and key.
  const pricingKickoff = useMemo(() => buildDesktopKickoff(pricingKickoffDoc, { connectorUrl }), [connectorUrl])
  // Robot rounds PR 5 (v2.5735): the round text. Since v2.5752 the setup command installs it as a LaunchAgent; copied, it makes one round by hand in a Code session.
  const roundsKickoff = useMemo(() => buildDesktopKickoff(roundsKickoffDoc, { connectorUrl }), [connectorUrl])

  // Same rule as the Queue lens and the dispatcher (v2.5753), so the counts here, the rows there and
  // what the next round claims can never disagree.
  const queue = useMemo(
    () => buildRobotQueue(bids, { plumbingServiceTypeId, shadowRunByBidNumber, twinExistsForBidId: (bidId) => twinBidBySourceId.has(bidId), todayYmd: todayYmdInAppTz(), nowMs: Date.now() }),
    [bids, twinBidBySourceId, plumbingServiceTypeId, shadowRunByBidNumber],
  )

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [t, c] = await Promise.all([
          db.from('users').select('id, name, email, read_only, counttooling_user_id').eq('is_digital_twin', true).order('email'),
          db.from('twin_credentials').select('twin_user_id, label, created_at, last_used_at, revoked_at').order('created_at', { ascending: false }).limit(100),
        ])
        if (cancelled || t.error) return
        setFleet({ twins: (t.data as TwinRow[] | null) ?? [], creds: (c.data as CredRow[] | null) ?? [] })
      } catch {
        /* the fleet strip hides */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text)
      showToast(`Copied ${what}`, 'success')
    } catch {
      showToast('Could not copy', 'error')
    }
  }

  const stepNo = (n: string): React.CSSProperties => ({
    width: '1.4rem',
    height: '1.4rem',
    borderRadius: '50%',
    background: 'var(--bg-violet-100)',
    color: TWIN_VIOLET,
    fontSize: '0.7rem',
    fontWeight: 800,
    display: 'inline-grid',
    placeItems: 'center',
    flex: 'none',
    ...(n.length > 1 ? { fontSize: '0.62rem' } : {}),
  })
  const stepRow: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }
  const stepText: React.CSSProperties = { flex: '1 1 14rem', minWidth: 0, fontSize: '0.84rem' }
  const stepSub: React.CSSProperties = { display: 'block', color: 'var(--text-muted)', fontSize: '0.76rem' }
  const pathCol: React.CSSProperties = { border: '1px solid var(--border)', borderRadius: 8, padding: '0.6rem 0.75rem', display: 'grid', gap: '0.55rem', alignContent: 'start', background: 'var(--surface)' }
  const pathHead: React.CSSProperties = { fontSize: '0.66rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: TWIN_VIOLET }
  const previewLink = (key: PreviewKey, label: string) => (
    <button
      type="button"
      onClick={() => setOpenPreview((cur) => (cur === key ? null : key))}
      aria-expanded={openPreview === key}
      style={{ font: 'inherit', fontSize: '0.76rem', color: 'var(--text-muted)', background: 'none', border: 'none', padding: 0, cursor: 'pointer', textDecoration: 'underline' }}
    >
      {openPreview === key ? `Hide ${label}` : `Preview ${label}`}
    </button>
  )

  const nowMs = Date.now()

  return (
    <div>
      <p style={{ ...MUTED, margin: '0 0 0.9rem', maxWidth: '72ch' }}>
        The operator's desk: start a robot, see which bids want one, answer what blocked one, and watch the runs come in.
        Keys, seats and the safety rungs are on{' '}
        <a href={SETTINGS_TWINS_HREF} style={{ color: 'var(--text-link)' }}>
          Settings → Digital twins
        </a>
        .
      </p>

      {/* v2.5733 (punch list #142): the robots' status rows — alive, checked in, now, recently — and Stop the rounds. */}
      <TwinRoundsCard onCopyRoundsKickoff={() => void copy(roundsKickoff, 'the round')} />

      {/* Run the robots — Claude Code first (it reads the plans itself), a chat as the fallback. */}
      <div style={CARD}>
        <h4 style={CARD_TITLE}>
          <span style={STEP_REF}>▶</span>Run the robots
        </h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(19rem, 1fr))', gap: '0.7rem' }}>
          <div style={pathCol}>
            <div style={pathHead}>From Claude Code · reads the plans itself</div>
            <div style={stepRow}>
              <span style={stepNo('1')}>1</span>
              <span style={stepText}>
                Set up the connector
                <span style={stepSub}>One Terminal command (Mac), once per machine: it mints the key on the server and writes it straight into Claude's config — nobody sees it — then restarts Claude with the kickoff on the clipboard. The Code tab and chats share the connector.</span>
              </span>
              <span style={{ display: 'inline-flex', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <button type="button" style={BTN_PRIMARY} onClick={() => setSetupTarget({ kind: 'estimator' })} title="One Terminal command that connects the Claude app on this Mac to the robot estimator. The key is minted server-side and never shown.">
                  Set up on this Mac
                </button>
                <button type="button" style={BTN} onClick={() => void copy(setupCommand, 'the Desktop setup command')} title="The key-based command: it asks for a key you issued by hand on Settings → Digital twins">
                  Key-based command
                </button>
              </span>
            </div>
            <div style={stepRow}>
              <span style={stepNo('2')}>2</span>
              <span style={stepText}>
                Start a batch
                <span style={stepSub}>In the Claude app open the Code tab, start a new session and paste. The robot works up to three shells, one at a time, and pulls each plan set through the connector — nothing to attach. A second session can run beside it.</span>
              </span>
              <button type="button" style={{ ...BTN_PRIMARY, background: '#2563eb' }} onClick={() => void copy(codeKickoff, 'the Claude Code kickoff')} title="Copies the robot's instructions for a Claude Code session, with this project's connector filled in">
                Copy Code kickoff
              </button>
            </div>
            <div style={{ ...stepRow, background: 'var(--bg-violet-100)', borderRadius: 8, padding: '0.4rem 0.5rem', margin: '0 -0.5rem' }}>
              <span style={{ ...stepNo('↻'), background: 'var(--surface)' }}>↻</span>
              <span style={stepText}>
                Make this Mac the rounds
                <span style={stepSub}>Press Set up on this Mac above with This Mac makes the rounds ticked. One Terminal paste installs a round every five minutes, with no Claude session open and no question asked. Copy the round to make one round by hand in a Code session.</span>
              </span>
              <button type="button" style={{ ...BTN_PRIMARY, background: '#2563eb' }} onClick={() => void copy(roundsKickoff, 'the round')} title="Copies one round for a Claude Code session by hand, with this project's connector filled in. The rounds themselves are installed by Set up on this Mac.">
                Copy the round
              </button>
            </div>
            <div style={stepRow}>
              <span style={stepNo('↗')}>↗</span>
              <span style={stepText}>
                Hand shadow coverage to someone
                <span style={stepSub}>The hourly routine on a repo checkout: their own key, the one allow rule, and the weekday routine with its prompt verbatim. They never see a robot's number.</span>
              </span>
              <button type="button" style={BTN} onClick={() => void copy(shadowOperatorPrompt, 'the shadow-coverage handoff prompt')} title="Copies the whole handoff prompt — the new operator pastes it into Claude Code in a checkout of the repo">
                Copy handoff prompt
              </button>
            </div>
            <div style={{ display: 'flex', gap: '0.9rem', flexWrap: 'wrap' }}>
              {previewLink('setup', 'the setup command')}
              {previewLink('code', 'the Code kickoff')}
              {previewLink('rounds', 'the round')}
              {previewLink('handoff', 'the handoff prompt')}
            </div>
            {openPreview === 'setup' ? <pre style={PROMPT_PRE}>{setupCommand}</pre> : null}
            {openPreview === 'code' ? <pre style={PROMPT_PRE}>{codeKickoff}</pre> : null}
            {openPreview === 'rounds' ? <pre style={PROMPT_PRE}>{roundsKickoff}</pre> : null}
            {openPreview === 'handoff' ? <pre style={PROMPT_PRE}>{shadowOperatorPrompt}</pre> : null}
          </div>
          <div style={pathCol}>
            <div style={pathHead}>From a Claude chat · when Code is not at hand</div>
            <div style={stepRow}>
              <span style={stepNo('↳')}>↳</span>
              <span style={stepText}>
                Start a batch in a chat
                <span style={stepSub}>claude.ai, the phone, or a Mac without the Code tab — the same connector. Paste into a new incognito chat. A chat cannot open the plan pages, so the robot asks you to drag in each plan PDF, and Claude asks once for each robot tool: choose Always allow.</span>
              </span>
              <button type="button" style={BTN} onClick={() => void copy(desktopKickoff, 'the chat kickoff')} title="Copies the whole chat kickoff: the setup steps for the person and the robot's instructions, with this project's connector filled in">
                Copy chat kickoff
              </button>
            </div>
            <div>{previewLink('kickoff', 'the chat kickoff')}</div>
            {openPreview === 'kickoff' ? <pre style={PROMPT_PRE}>{desktopKickoff}</pre> : null}
          </div>
          <div style={{ ...pathCol, border: `1.5px solid ${TWIN_VIOLET}`, background: 'var(--bg-violet-100)' }}>
            <div style={pathHead}>Pricing robot · never bids</div>
            <div style={stepRow}>
              <span style={stepNo('1')}>1</span>
              <span style={stepText}>
                Connect this Mac to the pricer
                <span style={stepSub}>Its own seat and key — revoking it never touches the bid robots. Estimators can do this themselves from Robots → Scoreboard.</span>
              </span>
              <span style={{ display: 'inline-flex', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <button type="button" style={BTN_PRIMARY} onClick={() => setSetupTarget({ kind: 'pricer' })} title="One Terminal command that connects Claude Desktop to the pricing robot on this Mac. The key is minted server-side and never shown.">
                  Set up on this Mac
                </button>
                <button type="button" style={BTN} onClick={() => void copy(setupCommand, 'the Desktop setup command')} title="The key-based command: it asks for a key you issued by hand on Settings → Digital twins → Twin Pricer 1">
                  Key-based command
                </button>
              </span>
            </div>
            <div style={stepRow}>
              <span style={stepNo('2')}>2</span>
              <span style={stepText}>
                Start a pricing batch
                <span style={stepSub}>Paste into a new incognito chat. Works every queued price-matrix request, oldest ask first, up to three per chat; asks the estimator where the plans decide.</span>
              </span>
              <button type="button" style={{ ...BTN_PRIMARY, background: '#2563eb' }} onClick={() => void copy(pricingKickoff, 'the pricing kickoff')} title="Copies the whole pricing kickoff: the setup steps for the person and the robot's instructions, with this project's connector filled in">
                Copy pricing kickoff
              </button>
            </div>
            <div>{previewLink('pricing', 'the pricing kickoff')}</div>
            {openPreview === 'pricing' ? <pre style={PROMPT_PRE}>{pricingKickoff}</pre> : null}
          </div>
        </div>
        <p style={{ ...MUTED, margin: '0.6rem 0 0' }}>
          Sources of truth: <code style={{ fontSize: '0.7rem' }}>docs/twins/kickoffs/code-operator.md</code>,{' '}
          <code style={{ fontSize: '0.7rem' }}>docs/twins/kickoffs/desktop-operator.md</code>,{' '}
          <code style={{ fontSize: '0.7rem' }}>docs/twins/kickoffs/shadow-operator.md</code>, <code style={{ fontSize: '0.7rem' }}>docs/twins/kickoffs/rounds-operator.md</code> and <code style={{ fontSize: '0.7rem' }}>docs/twins/kickoffs/pricing-operator.md</code>.
        </p>
      </div>

      {/* Bids to run — the Queue keeps its own page (v2.3222 took it off the estimator-facing bar); this is its door. */}
      <div style={CARD}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <h4 style={{ ...CARD_TITLE, margin: 0 }}>
            <span style={STEP_REF}>⇢</span>Bids to run
          </h4>
          <span style={{ ...CHIP, background: 'var(--bg-green-tint)', color: 'var(--text-green-800)' }} title="Stamped front of the line from a bid's robot status sheet — oldest ask first">
            Requested · {queue.requested.length}
          </span>
          <span style={{ ...CHIP, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' }} title="Robot-able live bids nobody has asked about — the one rule the rounds claim by; the next round takes the first">
            Ready · {queue.ready.length}
          </span>
          <span style={{ ...CHIP, background: 'var(--bg-muted)', color: 'var(--text-muted)' }} title={queue.held.length ? queue.held.map((h) => `b${h.bid.bid_number ?? '?'}: ${h.words}`).join('\n') : 'Live bids with plans the rounds pass over, each with its reason on the Queue'}>
            Held · {queue.held.length}
          </span>
          <span style={{ ...CHIP, background: 'var(--bg-violet-100)', color: TWIN_VIOLET }} title="Price-matrix requests waiting for the pricing robot (Bids → Pricing → Price it with the robot)">
            Price matrices · {matrixQueued.length}
          </span>
          <button type="button" style={{ ...BTN_PRIMARY, background: '#2563eb', marginLeft: 'auto' }} onClick={onOpenQueue} title="Every robot-able bid, requested ones first, plus the backtest candidates grouped by the axis whose gate they would feed">
            Open the queue
          </button>
        </div>
        <p style={{ ...MUTED, margin: '0.35rem 0 0' }}>
          Front-of-the-line requests first, then every robot-able live bid by due date, then the bids the rounds pass over with the reason, then the backtest candidates by axis. One rule with the dispatcher, so the Rounds card above never contradicts these counts. Price-matrix requests sit in their own section — the pricing robot's queue, not the bid robots'.
        </p>
      </div>

      {/* Fleet at a glance — admin stays on Settings; this is the door. */}
      {fleet && fleet.twins.length > 0 ? (
        <div style={CARD}>
          {fleet.twins.map((t) => {
            const live = fleet.creds.filter((c) => c.twin_user_id === t.id && !c.revoked_at)
            const newest = live[0]
            return (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', fontSize: '0.84rem' }}>
                <span style={{ width: '2rem', height: '2rem', borderRadius: 8, background: 'var(--bg-violet-100)', display: 'grid', placeItems: 'center', flex: 'none' }}>🤖</span>
                <b>{t.name ?? t.email}</b>
                {'counttooling_user_id' in t && !/^twin-pricer-\d+@/.test(t.email) ? (
                  <span style={{ ...CHIP, borderRadius: 999, background: t.counttooling_user_id ? 'var(--bg-green-tint)' : 'var(--bg-amber-tint)', color: t.counttooling_user_id ? 'var(--text-green-800)' : 'var(--text-amber-800)' }}>
                    CT seat · {t.counttooling_user_id ? 'linked' : 'missing'}
                  </span>
                ) : null}
                <span style={{ ...CHIP, borderRadius: 999, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-800)' }}>{t.read_only ? 'rung 1 · read-only' : 'rung 2 · fenced writes'}</span>
                <span style={{ ...CHIP, borderRadius: 999, background: 'var(--bg-muted)', color: 'var(--text-muted)' }}>
                  {live.length} live key{live.length === 1 ? '' : 's'}
                  {newest ? ` · newest “${newest.label}” ${newest.last_used_at ? `used ${relativeTimeFrom(newest.last_used_at, nowMs)}` : 'never used'}` : ''}
                </span>
                <a href={SETTINGS_TWINS_HREF} style={{ marginLeft: 'auto', color: 'var(--text-link)', fontWeight: 600, fontSize: '0.8rem' }}>
                  Manage keys &amp; seats ↗
                </a>
              </div>
            )
          })}
        </div>
      ) : null}

      {/* v2.3232: pre-rule multi-decision asks wait for the owner here, split into taps or dismissed. */}
      {/* Punch list #468, step 2: who is offered Beside me, a switch a person and one for live bids. */}
      <RobotsBesideCard />
      <TwinOwnerMemoCard />
      <TwinOperatorQuestionsCard />
      {/* Price Matrix PR 5: the pricing robot's rulebook + undigested corrections. */}
      <TwinPricerCard variant="console" />
      {setupTarget ? <TwinSetupDialog open onClose={() => setSetupTarget(null)} target={setupTarget} /> : null}
      <TwinRunsLedger />
    </div>
  )
}
