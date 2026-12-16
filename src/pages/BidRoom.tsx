/**
 * The Bid Room — the GC's durable proposal page (Signable Bids Phase 1, v2.2468). One permanent
 * link per GC packet; always shows the latest PUBLISHED letter revision: base + offered
 * alternates as choices (the letter's own document model — fixture/count lists and one lump
 * total each), inclusions/exclusions/terms, the Google Docs letter riding along. Phase 2 adds
 * sign & decline right here.
 *
 * Customer-facing surface: pinned light, the accept flow's orange as the action accent.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { publicFunctionHeaders, sampleStateFromToken } from '../lib/customerSampleMode'
import { SignatureTypeOrDrawInput, type SignatureMode, type SignatureTypeOrDrawHandle } from '../components/contracts/SignatureTypeOrDrawInput'
import { bidRoomSignatureError, bidRoomSignatureFields } from '../lib/bids/bidRoomSignature'
import { SignerNameInput } from '../components/contracts/SignerNameInput'
import { resolveSignerName } from '../lib/signerNameField'
import { staffAwarePublicHeaders } from '../lib/publicFunctionStaffHeaders'
import { PUBLIC_PREVIEW_PARAM, isPreviewFlag } from '../lib/publicViewCounting'
import { SampleModeBanner } from '../components/SampleModeBanner'
import { gcDisplayName } from '../lib/bids/gcDisplayName'
import { useSearchParams } from 'react-router-dom'
import AuthPublicLandingLayout from '../components/AuthPublicLandingLayout'
import EstimateCustomerAttachmentCard from '../components/estimates/EstimateCustomerAttachmentCard'
import { acceptHeaderBrandImageSrc, acceptHeaderBrandLabel, parseAcceptHeaderBrand } from '../lib/estimateAcceptHeaderBrand'
import { normalizeEstimateLineItemsFromJson } from '../lib/estimateLineItemNormalize'
import { parseEstimateChangeOrderFields } from '../lib/estimateChangeOrder'
import { EsignConsentLine } from '../components/EsignConsentLine'
import { esignConsentPayload, esignConsentText } from '../lib/esignConsent'
import { CHANGE_ORDER_CONSENT_NOUN, changeOrderSignBody, changeOrderSignError, type ChangeOrderSignBody } from '../lib/bidRoom/changeOrderSign'
import {
  parseBidRoomRevisionPayload,
  roomBaseOption,
  type BidRoomRevisionPayloadV1,
  roomGrandTotalCents,
  type RoomOption,
} from '../lib/bids/bidRoomPayload'
import { useHoldsUnsavedWork } from '../hooks/useHoldsUnsavedWork'
import { portalFailure, portalFailureCause, portalFailureKind, type PortalFailureCause } from '../lib/portal/portalFailure'
import { PortalFailureNote } from '../components/portal/PortalFailureNote'
import { LINK_MISSING_KEY } from '../lib/portal/linkMissingKey'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

type RoomDocument = {
  id: string
  title: string
  change_order_fields: unknown
  line_items_snapshot: unknown
  terms_snapshot: string | null
  total_cents: number
  status: string
  sent_at: string | null
  acceptor_printed_name: string | null
  acceptor_consented_at: string | null
}

type RoomFetch = {
  revision: { id: string; rev_number: number; note: string; published_at: string }
  payload: BidRoomRevisionPayloadV1
  attachment: { url: string; label: string | null } | null
  outcome: { event_type: string; metadata: unknown; occurred_at: string } | null
  documents?: RoomDocument[]
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <AuthPublicLandingLayout
      titleLinkText="Click Plumbing and Electrical"
      titleLinkAriaLabel="Visit Click Plumbing and Electrical (opens in new tab)"
    >
      <div className="auth-public-landing__signin-stack auth-public-landing__signin-stack--wide">
        <div className="auth-public-landing__signin-box">{children}</div>
      </div>
    </AuthPublicLandingLayout>
  )
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(cents / 100)
}

function publishedLine(rev: RoomFetch['revision']): string {
  const d = new Date(rev.published_at)
  const when = Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  return `Rev ${rev.rev_number}${when ? ` · published ${when}` : ''}${rev.note.trim() ? ` — “${rev.note.trim()}”` : ''}`
}

export default function BidRoom() {
  const [params] = useSearchParams()
  const token = params.get('t')?.trim() ?? ''
  // What customers see (v2.2758): the sample token renders the fixture for a signed-in office user.
  const sample = sampleStateFromToken(token)
  // Journey-map #37 (J35-F3): an estimator checking their own link is not the GC opening it. The
  // fetches below carry the browser's staff session when there is one (and forward `?preview=1`)
  // so the server writes no room_view / option_viewed for them.
  const preview = isPreviewFlag(params.get(PUBLIC_PREVIEW_PARAM))
  const [loading, setLoading] = useState(true)
  /** A state the room's own code words (withdrawn, nothing published) or a broken link. */
  const [error, setError] = useState<string | null>(null)
  /** The proposal did not open, as kept (v2.5965): its class or the function's own known sentence, never other server text. */
  const [loadFailure, setLoadFailure] = useState<PortalFailureCause | null>(null)
  const [room, setRoom] = useState<RoomFetch | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  // v2.4197: the with-and-without alternates the GC ticks beside the option — all on to start, like the letter offers them.
  const [addOnKeys, setAddOnKeys] = useState<string[]>([])
  // Sign & decline (Phase 2, v2.2470)
  const [printedName, setPrintedName] = useState('')
  const [agreed, setAgreed] = useState(false)
  // v2.3159: Type / Draw — the pad is read when the GC presses Approve.
  const [signMode, setSignMode] = useState<SignatureMode>('type')
  const signPadRef = useRef<SignatureTypeOrDrawHandle>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  // v2.3742: a GC mid-signature holds the auto-reload off.
  useHoldsUnsavedWork(printedName.trim() !== '' || agreed || signMode === 'draw', 'Bid room signature')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  /** The sign or decline send's failure as kept (v2.5965): its class or the function's own known sentence. */
  const [formFailure, setFormFailure] = useState<PortalFailureCause | null>(null)
  /** The last sign or decline, so Try again re-runs exactly it. */
  const lastSendRef = useRef<(() => Promise<void>) | null>(null)
  const [declineOpen, setDeclineOpen] = useState(false)
  const [declineCategory, setDeclineCategory] = useState<string | null>(null)
  const [declineNote, setDeclineNote] = useState('')
  const [localOutcome, setLocalOutcome] = useState<{ event_type: string; metadata: unknown; occurred_at: string } | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  useEffect(() => {
    if (!token) {
      setError(LINK_MISSING_KEY)
      setLoading(false)
      return
    }
    const ac = new AbortController()
    void (async () => {
      try {
        const res = await fetch(`${supabaseUrl}/functions/v1/get-bid-proposal-room?t=${encodeURIComponent(token)}${preview ? `&${PUBLIC_PREVIEW_PARAM}=1` : ''}`, {
          headers: sample ? await publicFunctionHeaders(sample) : await staffAwarePublicHeaders(),
          signal: ac.signal,
        })
        const json = (await res.json()) as RoomFetch & { code?: string; error?: unknown }
        if (!res.ok) {
          // The room's own codes keep their words; anything else reads by its class or the function's own known sentence.
          if (json.code === 'closed') setError('This proposal has been withdrawn. Please contact us for the current version.')
          else if (json.code === 'empty') setError('Nothing has been published to this link yet — check back shortly.')
          else setLoadFailure(portalFailureCause(res.status, json, 'open'))
          return
        }
        const payload = parseBidRoomRevisionPayload(json.payload)
        if (!payload) {
          setLoadFailure('refused')
          return
        }
        if (!ac.signal.aborted) {
          setRoom({ ...json, payload })
          setSelectedKey(roomBaseOption(payload).key)
          setAddOnKeys(payload.add_ons.map((a) => a.key))
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (!ac.signal.aborted) setLoadFailure(portalFailureKind(err))
      } finally {
        if (!ac.signal.aborted) setLoading(false)
      }
    })()
    return () => ac.abort()
  }, [token, reloadNonce, sample, preview])

  function selectOption(key: string) {
    setSelectedKey(key)
    if (sample) return
    void staffAwarePublicHeaders()
      .then((headers) =>
        fetch(`${supabaseUrl}/functions/v1/get-bid-proposal-room${preview ? `?${PUBLIC_PREVIEW_PARAM}=1` : ''}`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, event: 'option_viewed', optionKey: key }),
        }),
      )
      .catch(() => undefined)
  }

  /** Sends one answer. A failure comes back as kept (v2.5965); a revised proposal reloads, in the room's own words. */
  async function post(body: Record<string, unknown>): Promise<{ ok: true } | { ok: false; failure: PortalFailureCause | null }> {
    // Nothing is saved in sample mode — the walkthrough just shows the answered state.
    if (sample) return { ok: true }
    setSubmitting(true)
    setFormError(null)
    setFormFailure(null)
    try {
      const res = await fetch(`${supabaseUrl}/functions/v1/sign-bid-room`, {
        method: 'POST',
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, revision_id: room?.revision.id, ...body }),
      })
      const json = (await res.json()) as { ok?: boolean; code?: string; error?: unknown }
      if (!res.ok || !json.ok) {
        if (json.code === 'stale_revision') {
          setFormError('The proposal was just revised — here is the current version.')
          setReloadNonce((n) => n + 1)
          return { ok: false, failure: null }
        }
        return { ok: false, failure: portalFailureCause(res.status, json, 'send') }
      }
      return { ok: true }
    } catch (e) {
      return { ok: false, failure: portalFailureKind(e) }
    } finally {
      setSubmitting(false)
    }
  }

  // v2.3100: the GC's electronic-signature consent (typed or drawn signature since v2.3159, approval wording).
  const bidRoomConsent = esignConsentText({ audience: 'gc', documentNoun: 'this proposal' })

  async function submitSign(selected: RoomOption) {
    // v2.3739: the box is read at submit — AutoFill can fill it without telling React.
    const nameRead = resolveSignerName(printedName, nameInputRef.current?.value)
    if (nameRead.drifted) setPrintedName(nameInputRef.current?.value ?? '')
    const signature = { printedName: nameRead.name, agreed, mode: signMode, drawnPng: signPadRef.current?.toDataURL() ?? null }
    const problem = bidRoomSignatureError(signature, 'Please confirm you agree to the proposal and terms above.')
    if (problem) {
      setFormFailure(null)
      setFormError(problem)
      return
    }
    const taken = (room?.payload.add_ons ?? []).filter((a) => addOnKeys.includes(a.key))
    lastSendRef.current = () => submitSign(selected)
    const r = await post({ action: 'sign', optionKey: selected.key, addOnKeys: taken.map((a) => a.key), ...bidRoomSignatureFields(signature), esignConsent: esignConsentPayload(bidRoomConsent) })
    if (!r.ok) setFormFailure(r.failure)
    if (r.ok) {
      setLocalOutcome({
        event_type: 'signed',
        metadata: { option_name: selected.name, total_cents: roomGrandTotalCents(selected, taken), printed_name: signature.printedName, add_ons_taken: taken.map((a) => a.name) },
        occurred_at: new Date().toISOString(),
      })
    }
  }

  const [docAnswers, setDocAnswers] = useState<Record<string, 'signed' | 'declined'>>({})

  async function submitDecline() {
    if (!declineCategory && !declineNote.trim()) {
      setFormFailure(null)
      setFormError('Pick a reason or tell us in a sentence.')
      return
    }
    lastSendRef.current = () => submitDecline()
    const r = await post({ action: 'decline', category: declineCategory ?? undefined, note: declineNote.trim() || undefined })
    if (!r.ok) setFormFailure(r.failure)
    if (r.ok) setLocalOutcome({ event_type: 'declined', metadata: {}, occurred_at: new Date().toISOString() })
  }

  if (loading) return <Shell><p style={{ margin: 0 }}>Loading proposal…</p></Shell>
  if (loadFailure) {
    const f = portalFailure(loadFailure, 'open')
    return (
      <Shell>
        <p style={{ margin: 0 }}>{f.message}</p>
        <PortalFailureNote
          failure={f}
          doorsOnly
          onTryAgain={() => {
            setLoadFailure(null)
            setLoading(true)
            setReloadNonce((n) => n + 1)
          }}
          style={{ marginTop: '0.75rem' }}
        />
      </Shell>
    )
  }
  if (error || !room) return <Shell><p style={{ margin: 0 }}>{error ?? portalFailure('refused', 'open').message}</p></Shell>

  const { payload } = room
  const options = payload.options
  const outcome = localOutcome ?? room.outcome
  const answered = outcome != null
  const selected = options.find((o) => o.key === selectedKey) ?? roomBaseOption(payload)
  const addOns = payload.add_ons
  const takenAddOns = addOns.filter((a) => addOnKeys.includes(a.key))
  const grandTotal = roomGrandTotalCents(selected, takenAddOns)
  const scopeRows = [...selected.fixture_rows, ...takenAddOns.flatMap((a) => a.fixture_rows.map((r) => ({ ...r, fixture: `${r.fixture} — ${a.name}` })))]
  const brand = parseAcceptHeaderBrand(payload.header_brand)
  // v2.5111: the keys sign-bid-room saves on the signed event (`add_ons_taken`), so a reopened room reads what was signed.
  const outcomeMeta = (outcome?.metadata ?? {}) as { option_name?: string; total_cents?: number; printed_name?: string; add_ons_taken?: string[] }

  const textBlock = (heading: string, body: string) =>
    body.trim() ? (
      <section key={heading} style={{ marginTop: '1.2rem', borderTop: '1px solid var(--border-rule)', paddingTop: '0.9rem' }}>
        <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.35rem' }}>{heading}</h2>
        <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '0.9rem', color: 'var(--text-700)' }}>{body.trim()}</p>
      </section>
    ) : null

  return (
    <Shell>
      {/* Customer-facing document: pinned light regardless of viewer theme (house rule).
          Explicit base color: the auth landing shell sets light-on-photo text, and anything
          here without its own color token inherited it — the v2.2477 washed-out-text fix. */}
      <div data-theme="light" style={{ color: 'var(--text-strong)' }}>
        {sample ? <SampleModeBanner /> : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem' }}>
          <div style={{ flex: '1 1 16rem', minWidth: 0 }}>
            <h1 style={{ margin: 0 }}>Proposal — {payload.project_name || 'your project'}</h1>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.9rem', color: 'var(--text-700)' }}>
              <strong>For:</strong> {gcDisplayName(payload.gc_name)}
              {payload.project_address ? <> · {payload.project_address}</> : null}
            </p>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{publishedLine(room.revision)}</p>
          </div>
          {brand ? (
            <img
              src={acceptHeaderBrandImageSrc(brand)}
              alt={acceptHeaderBrandLabel(brand)}
              width={140}
              height={56}
              style={{ maxWidth: 140, maxHeight: 56, width: 'auto', height: 'auto', objectFit: 'contain', flex: '0 0 auto' }}
            />
          ) : null}
        </div>

        {answered ? (
          <div
            role="status"
            style={{
              marginTop: '1rem',
              borderRadius: 10,
              padding: '0.7rem 0.9rem',
              fontSize: '0.9rem',
              fontWeight: 600,
              background: outcome!.event_type === 'signed' ? '#f2fbf5' : 'var(--bg-subtle)',
              border: outcome!.event_type === 'signed' ? '1px solid #b5e5c4' : '1px solid var(--border-strong)',
              color: outcome!.event_type === 'signed' ? 'var(--text-green-800)' : 'var(--text-700)',
            }}
          >
            {outcome!.event_type === 'signed' ? (
              <>
                ✍ Signed{outcomeMeta.printed_name ? ` by ${outcomeMeta.printed_name}` : ''}
                {outcomeMeta.option_name ? ` — “${outcomeMeta.option_name}”` : ''}
                {Array.isArray(outcomeMeta.add_ons_taken) && outcomeMeta.add_ons_taken.length > 0 ? ` with ${outcomeMeta.add_ons_taken.join(', ')}` : ''}
                {typeof outcomeMeta.total_cents === 'number' ? ` · ${formatMoney(outcomeMeta.total_cents)}` : ''}
                {'. '}Thank you — we&rsquo;ll be in touch shortly.
              </>
            ) : (
              <>This proposal was declined. Changed your mind, or want to talk it through? Just reply to our email or give us a call.</>
            )}
          </div>
        ) : null}

        {options.length > 1 ? (
          <section role="radiogroup" aria-label="Choose your option" style={{ margin: '1.1rem 0 0.3rem' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#9a5b13', marginBottom: '0.45rem' }}>
              Choose your option
            </div>
            {options.map((o) => (
              <RoomOptionCard key={o.key} option={o} selected={o.key === selected.key} onSelect={() => { if (!answered) selectOption(o.key) }} />
            ))}
          </section>
        ) : null}

        {addOns.length > 0 ? (
          <section aria-label="Add-ons" style={{ margin: '1.1rem 0 0.3rem' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#9a5b13', marginBottom: '0.45rem' }}>
              Add to the proposal, if you want it
            </div>
            {addOns.map((a) => {
              const on = addOnKeys.includes(a.key)
              return (
                <label
                  key={a.key}
                  data-testid={`room-addon-${a.key}`}
                  style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', border: on ? '1.5px solid var(--text-amber-700)' : '1.5px solid var(--border-strong)', background: on ? 'var(--bg-amber-tint)' : 'var(--surface)', borderRadius: 12, padding: '0.7rem 0.8rem', marginBottom: '0.55rem', cursor: answered ? 'default' : 'pointer' }}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={answered}
                    aria-label={`Add ${a.name}`}
                    onChange={(e) => setAddOnKeys((prev) => (e.target.checked ? [...prev.filter((k) => k !== a.key), a.key] : prev.filter((k) => k !== a.key)))}
                    style={{ marginTop: 3 }}
                  />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{a.name}</span>
                    {a.fixture_rows.length > 0 ? (
                      <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{a.fixture_rows.map((r) => `${String(r.count)} ${r.fixture}`).join(' · ')}</span>
                    ) : null}
                  </span>
                  <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>+ {formatMoney(a.total_cents)}</span>
                </label>
              )
            })}
          </section>
        ) : null}

        <section style={{ marginTop: '1.2rem', borderTop: '1px solid var(--border-rule)', paddingTop: '0.9rem' }}>
          <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.5rem' }}>
            {options.length > 1 ? <>Your selection — {selected.name.trim() || 'Option'}</> : 'Scope of work'}
            {takenAddOns.length > 0 ? <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}> with {takenAddOns.map((a) => a.name).join(', ')}</span> : null}
          </h2>
          {scopeRows.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.9rem' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600, padding: '0.3rem 0.5rem', borderBottom: '1px solid var(--border)' }}>Fixture / scope item</th>
                    <th style={{ textAlign: 'right', color: 'var(--text-muted)', fontWeight: 600, padding: '0.3rem 0.5rem', borderBottom: '1px solid var(--border)' }}>Count</th>
                  </tr>
                </thead>
                <tbody>
                  {scopeRows.map((r, i) => (
                    <tr key={i}>
                      <td style={{ padding: '0.32rem 0.5rem', borderBottom: '1px solid var(--border)' }}>{r.fixture || '—'}</td>
                      <td style={{ padding: '0.32rem 0.5rem', borderBottom: '1px solid var(--border)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{String(r.count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <p style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '1.05rem', margin: '0.7rem 0 0' }}>
            <span>{options.length > 1 ? `Total — ${selected.name.trim() || 'Option'}` : 'Total'}</span>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatMoney(grandTotal)}</span>
          </p>
        </section>

        {textBlock('Inclusions', payload.inclusions)}
        {textBlock('Exclusions', payload.exclusions)}
        {textBlock('Terms', payload.terms)}

        {room.attachment ? (
          <EstimateCustomerAttachmentCard attachment={{ url: room.attachment.url, label: room.attachment.label }} />
        ) : null}

        {(room.documents ?? []).length > 0 ? (
          <section style={{ marginTop: '1.4rem', borderTop: '1px solid var(--border-rule)', paddingTop: '1rem' }}>
            <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.5rem' }}>Change orders</h2>
            {(room.documents ?? []).map((doc) => (
              <RoomChangeOrderCard
                key={doc.id}
                doc={doc}
                localAnswer={docAnswers[doc.id]}
                submitting={submitting}
                onAnswer={async (body) => {
                  // v2.3964: a signature's body carries `esignConsent` — the words on the card, stored verbatim.
                  const r = await post(body)
                  if (r.ok) setDocAnswers((prev) => ({ ...prev, [doc.id]: body.action === 'sign' ? 'signed' : 'declined' }))
                  return r
                }}
              />
            ))}
          </section>
        ) : null}

        {!answered ? (
          <section style={{ marginTop: '1.4rem', borderTop: '1px solid var(--border-rule)', paddingTop: '1rem' }}>
            <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.4rem' }}>Approve this proposal</h2>
            <EsignConsentLine
              text={bidRoomConsent}
              lead={`Your typed or drawn signature below applies to the option selected above${options.length > 1 ? ` — ${selected.name.trim() || 'Option'}` : ''}.`}
              disabled={submitting}
              style={{ margin: '0 0 0.6rem', maxWidth: '60ch' }}
            />
            <SignerNameInput
              ref={nameInputRef}
              value={printedName}
              onValueChange={setPrintedName}
              placeholder="Type your full name to sign"
              aria-label="Full name"
              style={{ font: 'inherit', width: '100%', maxWidth: 380, padding: '0.55rem 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'Georgia, serif', fontStyle: 'italic' }}
            />
            <div style={{ maxWidth: 380 }}>
              <SignatureTypeOrDrawInput
                ref={signPadRef}
                mode={signMode}
                onModeChange={(m) => {
                  setSignMode(m)
                  setFormError(null)
                }}
                printedName={printedName}
                placeholderName="Your full name"
                disabled={submitting}
                align="left"
                maxWidth={380}
              />
            </div>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', margin: '0.7rem 0 0', fontSize: '0.85rem', color: 'var(--text-700)', maxWidth: '56ch', cursor: 'pointer' }}>
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ marginTop: 3 }} />
              <span>I agree to conduct business electronically and accept this proposal, its inclusions, exclusions, and terms.</span>
            </label>
            {formError ? <p style={{ margin: '0.6rem 0 0', fontSize: '0.85rem', color: 'var(--text-red-700)' }}>{formError}</p> : null}
            <PortalFailureNote
              failure={formFailure ? portalFailure(formFailure, 'send') : null}
              onTryAgain={() => void lastSendRef.current?.()}
              busy={submitting}
              style={{ margin: '0.6rem 0 0' }}
              messageStyle={{ fontSize: '0.85rem', color: 'var(--text-red-700)' }}
            />
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitSign(selected)}
              style={{ display: 'inline-block', marginTop: '0.8rem', background: '#ea580c', color: '#fff', fontWeight: 800, fontSize: '0.95rem', border: 'none', borderRadius: 9, padding: '0.6rem 1.4rem', cursor: submitting ? 'wait' : 'pointer', opacity: submitting ? 0.6 : 1 }}
            >
              {submitting ? 'Recording…' : `Approve “${selected.name.trim() || 'Option'}” — ${formatMoney(grandTotal)}`}
            </button>

            <div style={{ marginTop: '1.1rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Not moving forward?{' '}
              <button
                type="button"
                onClick={() => setDeclineOpen((v) => !v)}
                style={{ font: 'inherit', border: 'none', background: 'none', color: '#b3541e', fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                Tell us why
              </button>
            </div>
            {declineOpen ? (
              <div style={{ marginTop: '0.5rem', display: 'grid', gap: '0.5rem', maxWidth: 480 }}>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {(
                    [
                      ['price', 'Price'],
                      ['other_sub', 'Went with another sub'],
                      ['project_died', 'Project died / on hold'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={declineCategory === key}
                      onClick={() => setDeclineCategory((c) => (c === key ? null : key))}
                      style={{ font: 'inherit', fontSize: '0.8rem', fontWeight: 600, padding: '0.3rem 0.7rem', borderRadius: 999, border: declineCategory === key ? '1.5px solid #b3541e' : '1px solid var(--border-strong)', background: declineCategory === key ? '#fff8f3' : 'var(--surface)', color: 'var(--text-700)', cursor: 'pointer' }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <textarea
                  value={declineNote}
                  onChange={(e) => setDeclineNote(e.target.value)}
                  placeholder="Anything you can share helps — even one sentence. (Optional)"
                  rows={2}
                  style={{ font: 'inherit', fontSize: '0.85rem', padding: '0.5rem 0.65rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-strong)', resize: 'vertical' }}
                />
                <div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void submitDecline()}
                    style={{ font: 'inherit', fontSize: '0.82rem', fontWeight: 700, padding: '0.4rem 0.9rem', borderRadius: 7, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', cursor: submitting ? 'wait' : 'pointer' }}
                  >
                    {submitting ? 'Sending…' : 'Decline proposal'}
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </Shell>
  )
}

function fmtSignedMoney(cents: number): string {
  const abs = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(Math.abs(cents) / 100)
  return cents < 0 ? `−${abs}` : `+${abs}`
}

function RoomChangeOrderCard({
  doc,
  localAnswer,
  submitting,
  onAnswer,
}: {
  doc: RoomDocument
  localAnswer?: 'signed' | 'declined'
  submitting: boolean
  /** Sends the answer; a failure comes back as kept, or null when the room words it (a revised proposal). */
  onAnswer: (body: ChangeOrderSignBody | { action: 'decline'; documentId: string; note: string }) => Promise<{ ok: true } | { ok: false; failure: PortalFailureCause | null }>
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [agree, setAgree] = useState(false)
  // v2.3964: the electronic-signature consent is its own box here, so the words stored are the words ticked.
  const [consented, setConsented] = useState(false)
  const consentText = esignConsentText({ audience: 'gc', documentNoun: CHANGE_ORDER_CONSENT_NOUN })
  const [mode, setMode] = useState<SignatureMode>('type')
  const padRef = useRef<SignatureTypeOrDrawHandle>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  // v2.3742: a change order being signed holds the auto-reload off.
  useHoldsUnsavedWork(name.trim() !== '' || agree || consented || mode === 'draw', 'Change order signature')
  const [note, setNote] = useState('')
  const [err, setErr] = useState<string | null>(null)
  /** This card's own failed answer (v2.5965): before, it landed on the proposal's form, hidden once the proposal was signed. */
  const [failure, setFailure] = useState<PortalFailureCause | null>(null)
  const lastBodyRef = useRef<Parameters<typeof onAnswer>[0] | null>(null)
  const answer = async (body: Parameters<typeof onAnswer>[0]) => {
    setErr(null)
    setFailure(null)
    lastBodyRef.current = body
    const r = await onAnswer(body)
    if (!r.ok) setFailure(r.failure)
  }
  const co = parseEstimateChangeOrderFields(doc.change_order_fields)
  const lines = normalizeEstimateLineItemsFromJson(doc.line_items_snapshot, { allowNegative: true })
  const status: 'pending' | 'signed' | 'declined' =
    localAnswer ?? (doc.status === 'customer_accepted' ? 'signed' : doc.status === 'declined' ? 'declined' : 'pending')
  const pending = status === 'pending'
  return (
    <div
      style={{
        border: pending ? '1.5px solid #ea580c' : '1.5px solid var(--border-strong)',
        boxShadow: pending ? '0 0 0 1.5px #ea580c inset' : 'none',
        background: pending ? '#fff8f3' : 'var(--surface)',
        borderRadius: 12,
        padding: '0.75rem 0.85rem',
        marginBottom: '0.6rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{doc.title || 'Change order'}</span>
        <span style={{ fontWeight: 800, fontSize: '1rem', fontVariantNumeric: 'tabular-nums' }}>{fmtSignedMoney(doc.total_cents)}</span>
      </div>
      {co.description_of_change.trim() ? (
        <p style={{ margin: '0.3rem 0 0', fontSize: '0.85rem', color: 'var(--text-700)', whiteSpace: 'pre-wrap' }}>{co.description_of_change.trim()}</p>
      ) : null}
      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
        {co.reason_for_change.trim() ? <>Reason: {co.reason_for_change.trim()} · </> : null}
        {co.impact_on_schedule.trim() ? <>Schedule: {co.impact_on_schedule.trim()}</> : null}
      </div>
      {lines.length > 0 ? (
        <details style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
          <summary style={{ cursor: 'pointer', color: '#b3541e', fontWeight: 600 }}>Cost detail</summary>
          <ul style={{ margin: '0.3rem 0 0', paddingLeft: '1.1rem' }}>
            {lines.map((l, i) => (
              <li key={i}>
                {(l.line_item.trim() ? `${l.line_item.trim()} — ` : '') + l.description}
                {' — '}
                {fmtSignedMoney(l.amount_cents)}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {status === 'signed' ? (
        <div style={{ marginTop: '0.5rem', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-green-700)' }}>
          ✍ Signed{doc.acceptor_printed_name ? ` by ${doc.acceptor_printed_name}` : ''}
          {doc.acceptor_consented_at ? ` · ${new Date(doc.acceptor_consented_at).toLocaleDateString()}` : ''}
        </div>
      ) : status === 'declined' ? (
        <div style={{ marginTop: '0.5rem', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)' }}>Declined — talk to us if anything changes.</div>
      ) : !open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          style={{ marginTop: '0.55rem', background: '#ea580c', color: '#fff', fontWeight: 800, fontSize: '0.85rem', border: 'none', borderRadius: 8, padding: '0.45rem 1rem', cursor: 'pointer' }}
        >
          Review &amp; sign — {fmtSignedMoney(doc.total_cents)}
        </button>
      ) : (
        <div style={{ marginTop: '0.6rem', display: 'grid', gap: '0.5rem', maxWidth: 420 }}>
          <SignerNameInput
            ref={nameRef}
            value={name}
            onValueChange={setName}
            placeholder="Type your full name to sign"
            aria-label="Full name"
            style={{ font: 'inherit', padding: '0.5rem 0.65rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'Georgia, serif', fontStyle: 'italic' }}
          />
          <SignatureTypeOrDrawInput
            ref={padRef}
            mode={mode}
            onModeChange={(m) => {
              setMode(m)
              setErr(null)
            }}
            printedName={name}
            placeholderName="Your full name"
            disabled={submitting}
            align="left"
            maxWidth={420}
          />
          <EsignConsentLine
            text={consentText}
            disabled={submitting}
            checkbox={{
              checked: consented,
              onChange: (v) => {
                setConsented(v)
                setErr(null)
              },
            }}
            checkboxAlign="start"
            style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-700)' }}
          />
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-700)', cursor: 'pointer' }}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 2 }} />
            <span>I agree to this change order and its impact on cost and schedule.</span>
          </label>
          {err ? <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-red-700)' }}>{err}</p> : null}
          <PortalFailureNote
            failure={failure ? portalFailure(failure, 'send') : null}
            onTryAgain={() => lastBodyRef.current && void answer(lastBodyRef.current)}
            busy={submitting}
            messageStyle={{ fontSize: '0.82rem', color: 'var(--text-red-700)' }}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setErr(null)
                const nameRead = resolveSignerName(name, nameRef.current?.value)
                if (nameRead.drifted) setName(nameRef.current?.value ?? '')
                const signature = { printedName: nameRead.name, consented, agreed: agree, mode, drawnPng: padRef.current?.toDataURL() ?? null }
                const problem = changeOrderSignError(signature)
                if (problem) {
                  setErr(problem)
                  return
                }
                void answer(changeOrderSignBody(doc.id, signature, esignConsentPayload(consentText)))
              }}
              style={{ background: '#ea580c', color: '#fff', fontWeight: 800, fontSize: '0.85rem', border: 'none', borderRadius: 8, padding: '0.45rem 1rem', cursor: submitting ? 'wait' : 'pointer', opacity: submitting ? 0.6 : 1 }}
            >
              {submitting ? 'Recording…' : `Approve — ${fmtSignedMoney(doc.total_cents)}`}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void answer({ action: 'decline', documentId: doc.id, note: note.trim() })}
              style={{ font: 'inherit', fontSize: '0.8rem', fontWeight: 600, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', borderRadius: 7, padding: '0.4rem 0.8rem', cursor: 'pointer' }}
            >
              Decline
            </button>
          </div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Declining? A sentence on why helps. (Optional)"
            aria-label="Decline note"
            style={{ font: 'inherit', fontSize: '0.82rem', padding: '0.4rem 0.6rem', border: '1px solid var(--border-strong)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text-strong)' }}
          />
        </div>
      )}
    </div>
  )
}

function RoomOptionCard({ option, selected, onSelect }: { option: RoomOption; selected: boolean; onSelect: () => void }) {
  return (
    <div
      role="radio"
      aria-checked={selected}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
      style={{
        border: selected ? '1.5px solid #ea580c' : '1.5px solid var(--border-strong)',
        boxShadow: selected ? '0 0 0 1.5px #ea580c inset' : 'none',
        background: selected ? '#fff8f3' : 'var(--surface)',
        borderRadius: 12,
        padding: '0.7rem 0.8rem',
        marginBottom: '0.55rem',
        cursor: 'pointer',
      }}
    >
      <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '0.6rem' }}>
        <span style={{ fontWeight: 700, fontSize: '0.95rem', display: 'inline-flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
          <span
            aria-hidden
            style={{
              width: 14,
              height: 14,
              flex: '0 0 auto',
              borderRadius: '50%',
              border: selected ? '4px solid #ea580c' : '2px solid var(--border-strong)',
              background: 'var(--surface)',
              boxSizing: 'border-box',
            }}
          />
          {option.name.trim() || 'Option'}
          <span
            style={{
              fontSize: '0.6rem',
              fontWeight: 800,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: option.is_base ? '#9a5b13' : 'var(--text-muted)',
              background: option.is_base ? '#fdeed9' : 'var(--bg-subtle)',
              borderRadius: 999,
              padding: '0.12rem 0.5rem',
              whiteSpace: 'nowrap',
            }}
          >
            {option.is_base ? 'Proposed' : 'Alternate'}
          </span>
        </span>
        <span style={{ fontWeight: 800, fontSize: '1.02rem', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          {formatMoney(option.total_cents)}
        </span>
      </span>
      {option.fixture_rows.length > 0 ? (
        <details style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.4rem' }} onClick={(e) => e.stopPropagation()}>
          <summary style={{ cursor: 'pointer', color: '#b3541e', fontWeight: 600 }}>What&rsquo;s included</summary>
          <ul style={{ margin: '0.3rem 0 0', paddingLeft: '1.1rem' }}>
            {option.fixture_rows.map((r, i) => (
              <li key={i}>
                {r.fixture || '—'}
                {String(r.count).trim() ? ` — ${r.count}` : ''}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  )
}
