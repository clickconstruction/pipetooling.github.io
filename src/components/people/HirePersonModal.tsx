import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useMatchMedia } from '../../hooks/useMatchMedia'
import { supabase } from '../../lib/supabase'
import { useOptionalPersonDesk } from '../../contexts/PersonDeskContext'
import type { PersonKind } from '../../hooks/usePeopleRoster'
import { KINDS, KIND_LABELS } from './peopleUsersTabShared'
import { denverWorkDateToday } from '../../lib/salaryScheduleSync'
import { APP_CALENDAR_TZ } from '../../utils/dateUtils'
import {
  addHireWithoutLogin,
  assignPacketToPerson,
  createRosterRow,
  findNameCollision,
  hirePlan,
  listArchivedPeople,
  inviteHire,
  createHireLogin,
  HIRE_LINK_WORDS,
  INVITE_LINK_MISSING,
  hireDeadReason,
  saveSalaryTemplate,
  upsertPayConfigRow,
  type HireInput,
  type HireStep,
  type HireStepId,
} from '../../lib/people/hireWrites'
import { BTN, BTN_BLUE, BTN_QUIET, DESK_EDITOR_Z, deskBtn } from '../personDesk/personDeskShared'
import { formatErrorMessage } from '../../utils/errorHandling'
import { archivedMatchWords, findArchivedMatch, type ArchivedPerson } from '../../lib/people/bringBack'

type StepState = { state: 'pending' | 'running' | 'done' | 'failed'; message?: string }

/**
 * Hire (People spine PR 3, v2.3701): one form for a new person — who, from when, paid how, with
 * which paperwork — run as an ordered list of writes with a result per step and Retry on the one
 * that failed. Nothing is written until Hire is pressed; the plan's problems block it before that.
 */
/** The window width under which the form's paired boxes stack. */
const HIRE_FORM_NARROW = '(max-width: 480px)'
/** A label over its box. The one column is held to the cell, so a box never runs under its neighbour (finding 994). */
const FIELD_LABEL: CSSProperties = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.2rem' }
/** A box fills its cell and no more: a text box's own width is wider than half a phone. */
const FIELD_BOX: CSSProperties = { fontSize: '0.875rem', padding: '0.3rem 0.5rem', width: '100%', minWidth: 0, boxSizing: 'border-box' }
/** The dead press's reason: beside the presses while 14rem fits there, else on a line of its own above them (finding 993). */
const DEAD_REASON: CSSProperties = { flex: '1 1 14rem', minWidth: 0, marginRight: 'auto' }
/** On a phone the reason takes the whole line, whatever the name's length: a short reason shared its line with Cancel (finding 1001). */
const DEAD_REASON_PHONE: CSSProperties = { ...DEAD_REASON, flex: '1 1 100%' }
/** Cancel and the press move as one, so a wrap never parts them (finding 1001). They wrap inside only when a name is too long for one line. */
const FOOT_PRESSES: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'flex-end', alignItems: 'center', marginLeft: 'auto', maxWidth: '100%' }

export function HirePersonModal({
  authUserId,
  isDev,
  canAccessPay,
  canAccessContracts,
  canSetSchedule,
  initialKind,
  onClose,
  onHired,
}: {
  authUserId: string
  isDev: boolean
  canAccessPay: boolean
  canAccessContracts: boolean
  /** A dev or the controller: a salaried hire's workday start shows for them alone, as the database holds it. */
  canSetSchedule: boolean
  /** The Kind the form opens on: an empty roster group's + Hire passes its own (punch list #184, sweep C); Helper otherwise. */
  initialKind?: PersonKind
  onClose: () => void
  /** Rosters reload after a run that wrote anything. */
  onHired: () => void
}) {
  const personDesk = useOptionalPersonDesk()
  const [input, setInput] = useState<HireInput>({
    name: '',
    kind: initialKind ?? 'helper',
    email: '',
    invite: isDev,
    signInBy: 'email',
    password: '',
    passwordAgain: '',
    startInTraining: false,
    startDate: denverWorkDateToday(),
    hourlyWage: null,
    isSalary: false,
    workdayStart: '08:00',
    packetTemplateId: null,
  })
  const [wageText, setWageText] = useState('')
  const [templates, setTemplates] = useState<Array<{ id: string; name: string }>>([])
  const [running, setRunning] = useState(false)
  const [results, setResults] = useState<Partial<Record<HireStepId, StepState>>>({})
  const [context, setContext] = useState<{ userId: string | null; personId: string | null; wrote: boolean }>({ userId: null, personId: null, wrote: false })
  const [collision, setCollision] = useState<string | null>(null)
  // Finding 988 (v2.9424): the link of a login made with no email, held for this window alone and never stored.
  const [inviteLink, setInviteLink] = useState<string | null>(null)
  const [linkNote, setLinkNote] = useState<string | null>(null)
  // Bring back (punch list #256 PR 4, v2.6525): the archived people the name and the email are checked against as
  // they are typed. A match stops the form and offers their desk's Bring back window; "This is someone else" lets it
  // go on, and the Hire press then still refuses an exact archived name, since pay is keyed by name.
  const [archived, setArchived] = useState<ArchivedPerson[]>([])
  const [someoneElse, setSomeoneElse] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    void listArchivedPeople(supabase)
      .then((rows) => {
        if (!cancelled) setArchived(rows)
      })
      .catch(() => {
        /* a table the viewer cannot read: no match, the name check on the press still runs */
      })
    return () => {
      cancelled = true
    }
  }, [])
  const archivedMatch = useMemo(() => {
    const m = findArchivedMatch({ name: input.name, email: input.email }, archived)
    return m && m.person.id !== someoneElse ? m : null
  }, [archived, input.name, input.email, someoneElse])
  const archivedWords = archivedMatch ? archivedMatchWords(archivedMatch) : null

  const caps = useMemo(() => ({ canInvite: isDev, canAccessPay, canAccessContracts, canSetSchedule }), [isDev, canAccessPay, canAccessContracts, canSetSchedule])
  const plan = useMemo(() => hirePlan(input, caps), [input, caps])
  const started = Object.keys(results).length > 0
  const allDone = started && plan.steps.every((s) => results[s.id]?.state === 'done')

  useEffect(() => {
    if (!canAccessContracts) return
    let cancelled = false
    void supabase
      .from('contract_templates')
      .select('id, name')
      .order('sequence_order')
      .then(({ data }) => {
        if (!cancelled) setTemplates((data ?? []) as Array<{ id: string; name: string }>)
      })
    return () => {
      cancelled = true
    }
  }, [canAccessContracts])

  function set<K extends keyof HireInput>(k: K, v: HireInput[K]) {
    setInput((prev) => ({ ...prev, [k]: v }))
  }

  async function runStep(step: HireStep, ctx: { userId: string | null; personId: string | null }): Promise<{ userId: string | null; personId: string | null }> {
    const name = input.name.trim()
    switch (step.id) {
      case 'account': {
        const r =
          input.signInBy === 'password'
            ? await createHireLogin(supabase, { email: input.email, kind: input.kind, name, password: input.password ?? '', startInTraining: input.startInTraining, startDate: input.startDate })
            : await inviteHire(supabase, {
                email: input.email,
                kind: input.kind,
                name,
                startInTraining: input.startInTraining,
                startDate: input.startDate,
                redirectTo: new URL('accept-invite', window.location.href).href,
                linkOnly: input.signInBy === 'link',
              })
        if (input.signInBy === 'link') {
          const link = 'inviteLink' in r && typeof r.inviteLink === 'string' ? r.inviteLink : null
          setInviteLink(link)
          setLinkNote(link ? null : INVITE_LINK_MISSING)
        }
        let personId = r.personId
        // A function deployed before v2.3701 answers without the roster row: make it here, linked.
        if (!personId) personId = await createRosterRow(supabase, { masterUserId: authUserId, kind: input.kind, name, email: input.email, accountUserId: r.userId, startDate: input.startDate })
        return { userId: r.userId, personId }
      }
      case 'roster': {
        // Punch list #260 (v2.6514): the person is a users row with no login and the People record linked to it.
        const added = await addHireWithoutLogin(supabase, { kind: input.kind, name, email: input.email || null, startDate: input.startDate })
        return { userId: added.userId, personId: added.personId }
      }
      case 'pay':
        await upsertPayConfigRow(supabase, { payName: name, personId: ctx.personId, hourlyWage: input.hourlyWage, officeWage: null, isSalary: input.isSalary, recordHoursButSalary: false })
        return ctx
      case 'workday':
        if (!ctx.userId) throw new Error('No login was made, so there is no account to hold the workday template.')
        await saveSalaryTemplate(supabase, { userId: ctx.userId, startLocal: input.workdayStart, timezone: APP_CALENDAR_TZ })
        return ctx
      case 'packet':
        if (!input.packetTemplateId) return ctx
        await assignPacketToPerson(supabase, { payName: name, templateId: input.packetTemplateId })
        return ctx
    }
  }

  async function run(from: HireStepId | null) {
    if (running || plan.problems.length > 0) return
    setRunning(true)
    let ctx = { userId: context.userId, personId: context.personId }
    let wrote = context.wrote
    try {
      if (!started) {
        const c = await findNameCollision(supabase, input.name)
        if (c) {
          setCollision(c.where === 'account' ? 'An account with this exact name already exists — open their desk instead, or use a distinguishing name (pay is keyed by name).' : 'A roster row with this exact name already exists — open their desk instead, or use a distinguishing name (pay is keyed by name).')
          return
        }
        // v2.6525: an archived person with this exact name shares the pay row too, "someone else" or not.
        const gone = findArchivedMatch({ name: input.name, email: '' }, archived)
        if (gone) {
          setCollision(`${gone.person.name} is archived under this exact name — pay is keyed by name, so bring them back from their desk or use a distinguishing name.`)
          return
        }
        setCollision(null)
      }
      const order = plan.steps
      const startIdx = from ? order.findIndex((s) => s.id === from) : 0
      for (let i = Math.max(0, startIdx); i < order.length; i++) {
        const step = order[i]!
        if (results[step.id]?.state === 'done') continue
        setResults((r) => ({ ...r, [step.id]: { state: 'running' } }))
        try {
          ctx = await runStep(step, ctx)
          wrote = true
          setResults((r) => ({ ...r, [step.id]: { state: 'done' } }))
        } catch (e) {
          setResults((r) => ({ ...r, [step.id]: { state: 'failed', message: formatErrorMessage(e, 'That did not save') } }))
          break
        }
      }
    } finally {
      setContext({ ...ctx, wrote })
      setRunning(false)
      if (wrote) onHired()
    }
  }

  function bringBack() {
    if (!archivedMatch || !personDesk) return
    personDesk.open({ userId: archivedMatch.person.userId ?? null, personId: archivedMatch.person.personId ?? null, displayName: archivedMatch.person.name, flow: 'bring_back' })
    onClose()
  }

  function openDesk() {
    if (personDesk && (context.userId || context.personId)) {
      personDesk.open({ userId: context.userId, personId: context.personId, displayName: input.name.trim() })
    }
    onClose()
  }

  // v2.6789: hired without the invite, the person is a users row with no login. The invite is not the door — it mints
  // a second id, and invite-user refuses — so the form's end hands straight to the desk's Attach form, this window
  // closing first, so a dev makes the login in the same sitting with nothing stacked.
  const hiredWithoutLogin = allDone && isDev && Boolean(context.userId) && plan.steps.some((s) => s.id === 'roster')
  function attachLoginOnDesk() {
    if (personDesk && context.userId) {
      personDesk.open({ userId: context.userId, personId: context.personId, displayName: input.name.trim(), section: 'access', flow: 'attach_login' })
    }
    onClose()
  }

  async function copyInviteLink() {
    if (!inviteLink) return
    try {
      await navigator.clipboard.writeText(inviteLink)
      setLinkNote(HIRE_LINK_WORDS.copied)
    } catch {
      setLinkNote(HIRE_LINK_WORDS.copyFailed)
    }
  }

  const nameField = input.name.trim()
  // Why Hire is dead, said beside it; while a run is under way the press says *Hiring…* and needs no reason.
  // A phone (finding 994): two boxes side by side left the name 140 px, so each takes a row of its own there.
  const narrow = useMatchMedia(HIRE_FORM_NARROW)
  const pairRow: CSSProperties = { display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) 180px', gap: '0.5rem' }
  const deadReason = running ? null : hireDeadReason({ name: nameField, problems: plan.problems, archivedMatch: archivedMatch != null })
  const kindOptions: PersonKind[] = KINDS

  return (
    <div role="dialog" aria-modal="true" aria-label="Hire someone" style={{ position: 'fixed', inset: 0, zIndex: DESK_EDITOR_Z, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: 'var(--app-top-chrome, 0px)' }} onClick={(e) => e.target === e.currentTarget && !running && onClose()}>
      <div style={{ background: 'var(--surface)', borderRadius: 8, width: 'min(640px, 96vw)', maxHeight: 'min(92vh, 100%)', display: 'flex', flexDirection: 'column', boxShadow: '0 16px 40px rgba(0,0,0,0.25)', overflow: 'hidden' }}>
        <div style={{ padding: '0.85rem 1rem 0.55rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-strong)' }}>Hire someone</h2>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>one form, every row a new person needs</span>
          <button type="button" aria-label="Close" onClick={onClose} disabled={running} style={{ marginLeft: 'auto', border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.25rem', color: 'var(--text-muted)' }}>
            ×
          </button>
        </div>

        <div style={{ overflow: 'auto', flex: 1, padding: '0.75rem 1rem', display: 'grid', gap: '0.6rem', fontSize: '0.8125rem' }}>
          {!started ? (
            <>
              <div data-hire-pair style={pairRow}>
                <label style={FIELD_LABEL}>
                  <span style={{ color: 'var(--text-muted)' }}>Name</span>
                  <input type="text" value={input.name} onChange={(e) => set('name', e.target.value)} placeholder="First name, as they will be called" style={FIELD_BOX} aria-label="Name" />
                </label>
                <label style={FIELD_LABEL}>
                  <span style={{ color: 'var(--text-muted)' }}>Kind</span>
                  <select value={input.kind} onChange={(e) => set('kind', e.target.value as PersonKind)} style={FIELD_BOX} aria-label="Kind">
                    {kindOptions.map((k) => (
                      <option key={k} value={k}>
                        {KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div data-hire-pair style={pairRow}>
                <label style={FIELD_LABEL}>
                  <span style={{ color: 'var(--text-muted)' }}>Email {isDev ? '' : '(optional — a dev sends the invite later)'}</span>
                  <input type="email" value={input.email} onChange={(e) => set('email', e.target.value)} placeholder="them@example.com" style={FIELD_BOX} aria-label="Email" />
                </label>
                <label style={FIELD_LABEL}>
                  <span style={{ color: 'var(--text-muted)' }}>Starts</span>
                  <input type="date" value={input.startDate} onChange={(e) => set('startDate', e.target.value)} style={FIELD_BOX} aria-label="Start date" />
                </label>
              </div>
              {archivedMatch && archivedWords ? (
                <div role="status" style={{ display: 'grid', gap: '0.35rem', padding: '0.5rem 0.65rem', borderRadius: 6, background: 'var(--bg-amber-tint)', border: '1px solid #f59e0b' }}>
                  <span>
                    <span style={{ fontWeight: 700, color: 'var(--text-amber-800)' }}>{archivedWords.headline}</span>
                    <span style={{ color: 'var(--text-700)' }}> {archivedWords.detail}</span>
                  </span>
                  <span style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {personDesk ? (
                      <button type="button" style={BTN_BLUE} onClick={bringBack} title="Opens their desk with the Bring back window up: the day back, both halves restored together, a new stint.">
                        {archivedWords.bringBackLabel}
                      </button>
                    ) : null}
                    <button type="button" style={BTN_QUIET} onClick={() => setSomeoneElse(archivedMatch.person.id)}>
                      This is someone else
                    </button>
                  </span>
                </div>
              ) : null}
              {isDev ? (
                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                    <input type="checkbox" checked={input.invite} onChange={(e) => set('invite', e.target.checked)} /> Send the invite (makes their login)
                  </label>
                  {input.invite ? (
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <input type="checkbox" checked={input.startInTraining} onChange={(e) => set('startInTraining', e.target.checked)} /> Start in training mode (read-only)
                    </label>
                  ) : null}
                </div>
              ) : null}
              {isDev && input.invite ? (
                <fieldset style={{ margin: 0, border: 'none', padding: 0, display: 'grid', gap: '0.35rem' }}>
                  <legend style={{ padding: 0, color: 'var(--text-muted)' }}>How they sign in</legend>
                  <span style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <input type="radio" name="hire-sign-in" checked={input.signInBy !== 'password' && input.signInBy !== 'link'} onChange={() => set('signInBy', 'email')} /> Email them a link
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <input type="radio" name="hire-sign-in" checked={input.signInBy === 'password'} onChange={() => set('signInBy', 'password')} /> Set a password now
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <input type="radio" name="hire-sign-in" checked={input.signInBy === 'link'} onChange={() => set('signInBy', 'link')} /> {HIRE_LINK_WORDS.choice}
                    </label>
                  </span>
                  {input.signInBy === 'password' ? (
                    <span style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem' }}>
                      <label style={FIELD_LABEL}>
                        <span style={{ color: 'var(--text-muted)' }}>Password</span>
                        <input type="password" autoComplete="new-password" value={input.password ?? ''} onChange={(e) => set('password', e.target.value)} style={FIELD_BOX} aria-label="Password" />
                      </label>
                      <label style={FIELD_LABEL}>
                        <span style={{ color: 'var(--text-muted)' }}>Type it again</span>
                        <input type="password" autoComplete="new-password" value={input.passwordAgain ?? ''} onChange={(e) => set('passwordAgain', e.target.value)} style={FIELD_BOX} aria-label="Type the password again" />
                      </label>
                      <span style={{ gridColumn: '1 / -1', color: 'var(--text-muted)', fontSize: '0.75rem' }}>No email goes out. Give them the password in person or by phone.</span>
                    </span>
                  ) : null}
                  {input.signInBy === 'link' ? <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{HIRE_LINK_WORDS.hint}</span> : null}
                </fieldset>
              ) : null}

              {canAccessPay ? (
                <div style={{ display: 'grid', gap: '0.4rem', padding: '0.6rem 0.75rem', border: '1px solid var(--border)', borderRadius: 6 }}>
                  <div style={{ fontWeight: 700, color: 'var(--text-700)' }}>Pay</div>
                  <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      $
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={wageText}
                        onChange={(e) => {
                          setWageText(e.target.value)
                          const n = Number.parseFloat(e.target.value)
                          set('hourlyWage', Number.isFinite(n) ? n : null)
                        }}
                        style={{ fontSize: '0.875rem', width: 90, padding: '0.25rem 0.4rem' }}
                        aria-label="Hourly wage"
                      />
                      /h
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <input type="checkbox" checked={input.isSalary} onChange={(e) => set('isSalary', e.target.checked)} /> Salaried — a flat 8-hour day, weekdays
                    </label>
                    {input.isSalary && canSetSchedule ? (
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        from <input type="time" value={input.workdayStart} onChange={(e) => set('workdayStart', e.target.value)} step={900} style={{ fontSize: '0.875rem', padding: '0.25rem 0.4rem' }} aria-label="Workday start" />
                      </label>
                    ) : null}
                  </div>
                  {input.isSalary && !canSetSchedule ? (
                    <span data-hire-hours-later style={{ color: 'var(--text-muted)' }}>A dev or the controller sets their hours after. Until then they clock in and out.</span>
                  ) : null}
                  <span style={{ color: 'var(--text-muted)' }}>A pay row always carries a wage — salaried days are priced at it. Office rate and the vehicle deal are set on their desk after.</span>
                </div>
              ) : null}

              {canAccessContracts && templates.length > 0 ? (
                <label style={FIELD_LABEL}>
                  <span style={{ color: 'var(--text-muted)' }}>Paperwork packet (optional)</span>
                  <select value={input.packetTemplateId ?? ''} onChange={(e) => set('packetTemplateId', e.target.value || null)} style={FIELD_BOX} aria-label="Paperwork packet">
                    <option value="">None yet</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {collision ? (
                <p role="alert" style={{ margin: 0, color: 'var(--text-red-600)' }}>
                  {collision}
                </p>
              ) : null}
              {nameField && plan.problems.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: '1.1rem', color: 'var(--text-amber-800)' }}>
                  {plan.problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}

          <div style={{ display: 'grid', gap: '0.3rem' }}>
            <div style={{ fontWeight: 700, color: 'var(--text-700)' }}>{started ? 'What happened' : 'What will happen, in order'}</div>
            {plan.steps.map((s, i) => {
              const r = results[s.id]
              const dot: React.CSSProperties =
                r?.state === 'done'
                  ? { background: '#22c55e', border: '2px solid #22c55e' }
                  : r?.state === 'failed'
                    ? { background: '#dc2626', border: '2px solid #dc2626' }
                    : r?.state === 'running'
                      ? { border: '2px solid #3b82f6', background: 'transparent' }
                      : { border: '2px solid var(--border-strong)', background: 'transparent' }
              return (
                <div key={s.id} style={{ display: 'grid', gridTemplateColumns: '18px minmax(0, 1fr) auto', gap: '0.5rem', alignItems: 'center', padding: '0.35rem 0', borderBottom: '1px solid var(--border)' }}>
                  <span aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', display: 'inline-block', ...dot }} />
                  <span>
                    <span style={{ fontWeight: 700 }}>
                      {i + 1}. {s.label}
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}> · {s.detail}</span>
                    {r?.state === 'failed' ? <span style={{ color: 'var(--text-red-600)' }}> · {r.message}</span> : null}
                  </span>
                  <span>
                    {r?.state === 'failed' ? (
                      <button type="button" style={deskBtn(BTN, running)} disabled={running} onClick={() => void run(s.id)}>
                        Retry
                      </button>
                    ) : r?.state === 'running' ? (
                      <span style={{ color: 'var(--text-muted)' }}>Working…</span>
                    ) : null}
                  </span>
                </div>
              )
            })}
            {inviteLink ? (
              <div style={{ display: 'grid', gap: '0.3rem', padding: '0.5rem 0' }}>
                <div style={{ fontWeight: 700, color: 'var(--text-700)' }}>{HIRE_LINK_WORDS.title}</div>
                <span style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '0.5rem', alignItems: 'center' }}>
                  <input type="text" readOnly value={inviteLink} aria-label={HIRE_LINK_WORDS.title} onFocus={(e) => e.currentTarget.select()} style={{ fontSize: '0.8125rem', padding: '0.3rem 0.5rem', fontFamily: 'inherit' }} />
                  <button type="button" style={BTN} onClick={() => void copyInviteLink()}>
                    {HIRE_LINK_WORDS.copy}
                  </button>
                </span>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{HIRE_LINK_WORDS.after(input.name)}</span>
              </div>
            ) : null}
            {linkNote ? (
              <span role="status" style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                {linkNote}
              </span>
            ) : null}
            <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Each step is its own write; one that fails stops the run and can be retried without redoing the others. Vehicle, housing and the office rate live on their desk.</span>
          </div>
        </div>

        <div data-hire-foot style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'flex-end', alignItems: 'center', padding: '0.7rem 1rem', background: 'var(--bg-subtle)', borderTop: '1px solid var(--border)' }}>
          {allDone ? (
            <>
              <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginRight: 'auto' }}>
                {input.name.trim()} is on the roster{hiredWithoutLogin ? ' with no login.' : '.'}
              </span>
              {hiredWithoutLogin && personDesk ? (
                <button type="button" style={BTN_BLUE} onClick={attachLoginOnDesk} title="Opens their desk on Access & account with the Attach form ready. The login lands on this same person.">
                  Attach a login
                </button>
              ) : null}
              <button type="button" style={hiredWithoutLogin && personDesk ? BTN_QUIET : BTN_BLUE} onClick={openDesk}>
                Open their desk
              </button>
            </>
          ) : (
            <>
              {/* A dead Hire says why, here beside it: the list of problems is up in the form, out of sight once the body scrolls. */}
              {/* On a phone the reason takes a line of its own above the presses (findings 993 and 1001): it asks for the whole line there, and the two presses wrap as one. */}
              {!started && deadReason ? (
                <span id="hire-dead-reason" data-hire-dead-reason style={{ ...(narrow ? DEAD_REASON_PHONE : DEAD_REASON), fontSize: '0.8125rem', color: 'var(--text-amber-800)' }}>
                  {deadReason}
                </span>
              ) : null}
              <div data-hire-presses style={FOOT_PRESSES}>
                <button type="button" style={BTN_QUIET} onClick={onClose} disabled={running}>
                  {started ? 'Close' : 'Cancel'}
                </button>
                {!started ? (
                  <button type="button" style={deskBtn(BTN_BLUE, running || deadReason != null)} disabled={running || deadReason != null} title={deadReason ?? undefined} aria-describedby={deadReason ? 'hire-dead-reason' : undefined} onClick={() => void run(null)}>
                    {running ? 'Hiring…' : `Hire ${nameField || ''}`.trim()}
                  </button>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
