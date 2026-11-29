/**
 * A builder on a GC's own page (punch list #404, step 9): the block for each builder the office sent them. One about
 * all their jobs sits at the top, and one about a job sits under that job's name. The block says what it is, with
 * *New* until they open it and *Changed since you opened it* after a newer revision, and one press opens the builder
 * right there to walk. A GC looks, and nothing they pick is sent, unless the office switched the builder to *Look,
 * then send their picks* (step 10). Then the walk's last press sends the levels they picked. It sets nothing, and
 * the office reads it. A preview and the sample page send nothing.
 *
 * Opening it tells the office the day it was opened. A preview and the sample page tell nobody, and a signed-in
 * teammate's look is not counted by the function. The words and the placing are `lib/documentBuilder/customerPageBuilders.ts`.
 * Light always, as their page is.
 */
import { lazy, Suspense, useState } from 'react'
import { sampleStateFromToken } from '../../lib/customerSampleMode'
import { customerBuilderWords, gcPicksPress, gcPicksRefusal, placeCustomerBuilders, type CustomerBuilder, type GcPicksState } from '../../lib/documentBuilder/customerPageBuilders'
import type { PaperSettings } from '../../lib/documentBuilder/documentBuilder'
import { WALKED_LINK_WORDS } from '../../lib/documentBuilder/linkPage'
import { portalFailure, portalFailureCause, portalFailureKind, type PortalFailureCause } from '../../lib/portal/portalFailure'
import { CARD, HAIR, INK, MUTED, PAPER } from '../../lib/portal/portalTheme'
import { staffAwarePublicHeaders } from '../../lib/publicFunctionStaffHeaders'
import { PUBLIC_PREVIEW_PARAM, isPreviewFlag } from '../../lib/publicViewCounting'
import { Chip } from '../gc/gcUi'
import { PortalFailureNote } from './PortalFailureNote'

const DocumentBuilderFlow = lazy(() => import('../documentBuilder/DocumentBuilderFlow').then((m) => ({ default: m.DocumentBuilderFlow })))

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const FUNCTION_URL = `${supabaseUrl}/functions/v1/document-builder-send`
const PICKS_URL = `${supabaseUrl}/functions/v1/submit-portal-request`

/** What a preview and the sample page say under the last press: they send nothing, so the press is dead. */
export const PICKS_PREVIEW_NOTE = 'This is a preview. Nothing is sent from it.'

/** Tell the office a builder was opened. Best effort: the page never waits on it or fails for it. */
function tellOpened(token: string, builderKey: string): void {
  void staffAwarePublicHeaders()
    .then((headers) => fetch(FUNCTION_URL, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'opened', portalToken: token, builderKey }) }))
    .catch(() => {})
}

/**
 * The walk with its last press (step 10): the press sends the picks as they stand, with the day the first page's box
 * was ticked. A refusal the page knows is said under the press. Any other failure reads by its class, under the walk.
 */
function PicksWalk({ builder, company, token, quiet, phone }: { builder: CustomerBuilder; company: string; token: string; quiet: boolean; phone: string | null }) {
  const [held, setHeld] = useState<{ settings: PaperSettings; ackAt: string | null } | null>(null)
  const [state, setState] = useState<GcPicksState>({ kind: 'idle' })
  const [failure, setFailure] = useState<PortalFailureCause | null>(null)
  const busy = state.kind === 'sending'

  const send = async (answer: { settings: PaperSettings; ackAt: string | null }) => {
    if (busy || quiet) return
    setState({ kind: 'sending' })
    setFailure(null)
    try {
      const res = await fetch(PICKS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, kind: 'builder_picks', sendId: builder.sendId, revision: builder.revision, settings: answer.settings, noticeReadAt: answer.ackAt }),
      })
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null
      if (!res.ok || !json?.ok) {
        const said = gcPicksRefusal(json)
        setState({ kind: 'failed', said })
        if (!said) setFailure(portalFailureCause(res.status, json, 'send'))
        return
      }
      setState({ kind: 'sent', sentOn: typeof json.sentOn === 'string' ? json.sentOn : null, picks: answer.settings })
    } catch (e) {
      setState({ kind: 'failed', said: null })
      setFailure(portalFailureKind(e))
    }
  }

  const press = held ? gcPicksPress(state, held.settings, company) : {}
  const confirm = quiet && held && !held.settings.off ? { ...press, dead: true, note: PICKS_PREVIEW_NOTE } : press
  return (
    <div data-portal-builder-picks={state.kind} style={{ display: 'grid', gap: '0.5rem' }}>
      <DocumentBuilderFlow
        def={builder.def}
        host={{ onHeld: setHeld, onConfirm: (answer) => void send(answer), confirm }}
        style={{ height: 'min(780px, calc(100dvh - 96px))', minHeight: 420 }}
      />
      <PortalFailureNote failure={failure ? portalFailure(failure, 'send', 'en', { phone }) : null} onTryAgain={held && state.kind === 'failed' ? () => void send(held) : undefined} busy={busy} />
    </div>
  )
}

function BuilderBlock({ builder, company, token, quiet, phone, onOpened }: { builder: CustomerBuilder; company: string; token: string; quiet: boolean; phone: string | null; onOpened: () => void }) {
  const [open, setOpen] = useState(false)
  const w = customerBuilderWords(builder, company)
  return (
    <div data-portal-builder={builder.builderKey} style={{ background: CARD, border: `1px solid ${INK}`, padding: '1rem 1.3rem', display: 'grid', gap: '0.6rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.6rem', alignItems: 'center' }}>
        <b style={{ fontSize: '1rem' }}>{w.title}</b>
        {w.chip ? (
          <Chip tone={w.chip.tone === 'changed' ? 'amber' : 'blue'} wrap>
            {w.chip.words}
          </Chip>
        ) : null}
      </div>
      <div style={{ fontSize: '0.92rem' }}>{w.says}</div>
      <div>
        <button
          type="button"
          onClick={() => {
            if (!open) onOpened()
            setOpen((was) => !was)
          }}
          style={{ border: `1px solid ${INK}`, background: open ? CARD : INK, color: open ? INK : PAPER, borderRadius: 6, padding: '10px 18px', fontFamily: 'inherit', fontSize: '0.92rem', fontWeight: 600, minHeight: 44, cursor: 'pointer' }}
        >
          {open ? w.close : w.open}
        </button>
      </div>
      <div style={{ fontSize: '0.8rem', color: MUTED }}>{w.fine}</div>
      {open ? (
        <Suspense fallback={<div style={{ fontSize: '0.85rem', color: MUTED }}>Opening the builder…</div>}>
          {builder.canSendPicks ? (
            <PicksWalk builder={builder} company={company} token={token} quiet={quiet} phone={phone} />
          ) : (
            // Look only (step 8's flow): the last step has no press, so nothing on a GC's page reads as an ask to require the paper.
            <DocumentBuilderFlow def={builder.def} look={{ lastStep: WALKED_LINK_WORDS.lastStep }} style={{ height: 'min(780px, calc(100dvh - 96px))', minHeight: 420 }} />
          )}
        </Suspense>
      ) : null}
    </div>
  )
}

/**
 * Every builder on the page, placed. `jobOrder` is the order the page lists the jobs they are the GC on. Draws nothing
 * for a customer who was sent none.
 */
export function PortalBuilders({ builders, token, company, jobOrder = [], phone = null }: { builders: CustomerBuilder[]; token: string; company: string; jobOrder?: readonly string[]; phone?: string | null }) {
  // What this visit opened: the page is not read again after a press, so the block moves its own chip.
  const [openedNow, setOpenedNow] = useState<Record<string, true>>({})
  if (builders.length === 0) return null
  const quiet = !!sampleStateFromToken(token) || isPreviewFlag(new URLSearchParams(window.location.search).get(PUBLIC_PREVIEW_PARAM))
  const shown = builders.map((b) => (openedNow[b.sendId] ? { ...b, opened: true, changed: false } : b))
  const placed = placeCustomerBuilders(shown, jobOrder)
  const block = (b: CustomerBuilder) => (
    <BuilderBlock
      key={b.sendId}
      builder={b}
      company={company}
      token={token}
      quiet={quiet}
      phone={phone}
      onOpened={() => {
        if (openedNow[b.sendId]) return
        setOpenedNow((was) => ({ ...was, [b.sendId]: true }))
        if (!quiet) tellOpened(token, b.builderKey)
      }}
    />
  )
  return (
    <div data-screen-only data-portal-builders="" style={{ margin: '1.4rem 0 0', display: 'grid', gap: '0.8rem' }}>
      {placed.top.map(block)}
      {placed.byJob.map((job) => (
        <div key={job.jobId} data-portal-builder-job={job.jobId} style={{ display: 'grid', gap: '0.4rem' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: MUTED, borderBottom: `1px solid ${HAIR}`, paddingBottom: 4 }}>{job.job}</div>
          {job.builders.map(block)}
        </div>
      ))}
    </div>
  )
}

export default PortalBuilders
