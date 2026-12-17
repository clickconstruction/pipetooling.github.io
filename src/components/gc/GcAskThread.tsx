import { useState } from 'react'
import { GC_WAITING_ON_THEM_ID } from '../../lib/gc/links'
import { bidsIn } from '../../lib/gc/bids'
import { ASK_BACK_FAILED, ASK_BACK_PRESS, askBackConfirmWords, askBackPressTitle, askHeard, canTakeAskBack } from '../../lib/gc/askBack'
import { declinedTitle, declinedWords } from '../../lib/gc/decline'
import { askPromise, followUps, promiseWords, wordRecord, type FollowUp, type FollowUpWhy, type PromiseState } from '../../lib/gc/followUp'
import { telHref } from '../../lib/gc/followUpSheet'
import { allPeople, type ProjectPerson } from '../../lib/gc/projectPeople'
import { callSheetId } from '../../lib/gc/schedule/callList'
import type { AskContact, DeclineReason, GcProject, GcState, Invite, Partner, TradePackage } from '../../lib/gc/types'
import { daysUntil, shortDate, weekdayDate } from '../../lib/gc/words'
import { GcDeclineForm } from './GcDeclineForm'
import { PartnerName } from './GcPartnerName'
import { PeopleRows } from './GcPeopleRows'
import { Btn, Card, Chip, input, type Tone } from './gcUi'
import { formatErrorMessage } from '../../utils/errorHandling'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'

/**
 * GC mode, the real build (the Board's B4-b): keeping up with a company on one ask, from the design
 * spike's `GcAskThread.tsx`. Every call, text, email and portal answer is a line on the ask, newest
 * first. A line can carry their word ("quote by Monday"). When that day passes with no quote, the
 * ask lands at the top of Follow up. Will not do it and Cannot do it take a company off the ask with
 * the reason kept. Since the Board's B2b-ii-b **By people · N** lists everyone we wait on, once a person across their jobs
 * (`allPeople`), the number on the list's heading, **We are waiting on them (N)** (until v2.5289 Follow up's badge said it
 * too; the badge now counts the people waiting on us); each person has Call. Since B2b-viii-a, with
 * `onFollowUp`, **Work the list · N people** and each person's Follow up open the Follow up sheet, and By urgency ends with
 * **More to follow up on**: everyone we wait on for something other than a quote. Log a contact stays on each card.
 * Since v2.8440 an ask the company has not heard about has **Take the ask back…** beside the two (`askBack.ts`):
 * behind a confirm, `gc_take_ask_back` deletes the ask, and refuses in words one they opened, quoted or heard of.
 */

/** What the asks write, through the company record (B1). */
export interface AskWrites {
  logContact: (ask: { companyId: string; inviteId: string }, how: 'call' | 'text' | 'email', note: string, promisedBy: string | null) => Promise<void>
  decline: (inviteId: string, why: 'wont' | 'cant', reason: DeclineReason, note: string) => Promise<void>
  /** Take back an ask the company has not heard about (v2.8440). Unset: the reader cannot, and no press shows. */
  takeBack?: (inviteId: string) => Promise<void>
}

const PROMISE_TONE: Record<PromiseState, Tone> = {
  kept: 'green',
  late: 'amber',
  pending: 'blue',
  today: 'amber',
  passed: 'red',
}

const HOW_WORDS: Record<AskContact['how'], string> = {
  call: 'call',
  text: 'text',
  email: 'email',
  nudge: 'nudge',
  portal: 'their portal',
}

const ASK_WORDS: Record<Invite['status'], { tone: Tone; word: string }> = {
  invited: { tone: 'red', word: 'has not opened it' },
  opened: { tone: 'blue', word: 'looking' },
  bid: { tone: 'green', word: 'quote in' },
  declined: { tone: 'grey', word: 'passed' },
}

export function PromiseChip({ invite, today }: { invite: Invite; today: string }) {
  const promise = askPromise(invite, today)
  if (!promise) return null
  return <Chip tone={PROMISE_TONE[promise.state]}>{promiseWords(promise)}</Chip>
}

/** The story on one ask: their word, the last thing said, a way to add a line, and the rest on a press. */
export function AskThread({ state, invite, partner, writes, onList }: { state: GcState; invite: Invite; partner: Partner; writes: AskWrites; onList?: boolean }) {
  const [logging, setLogging] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [how, setHow] = useState<'call' | 'text' | 'email'>('call')
  const [note, setNote] = useState('')
  const [promisedBy, setPromisedBy] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const contacts = invite.contacts ?? []
  const last = contacts[0]
  const word = wordRecord(state, partner)
  const promise = askPromise(invite, state.today)
  const askedDays = daysUntil(state.today, invite.invitedOn)
  const save = () => {
    setBusy(true)
    setProblem(null)
    writes
      .logContact({ companyId: partner.id, inviteId: invite.id }, how, note.trim() || 'Gave a day for the quote.', promisedBy || null)
      .then(() => {
        setNote('')
        setPromisedBy('')
        setLogging(false)
      })
      .catch((e: unknown) => setProblem(formatErrorMessage(e, 'That did not save.')))
      .finally(() => setBusy(false))
  }

  return (
    <div style={{ display: 'grid', gap: '0.3rem', fontSize: '0.85rem' }} data-gc-ask={invite.id}>
      <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <PromiseChip invite={invite} today={state.today} />
        {onList && !promise && (
          <Chip tone="grey">
            asked {weekdayDate(invite.invitedOn)}, {askedDays === 0 ? 'today' : `${askedDays} ${askedDays === 1 ? 'day' : 'days'} ago`}
          </Chip>
        )}
        {word.made > 0 && (
          <span style={{ color: 'var(--text-muted)' }} title="How often the day they gave for a quote held.">
            kept {word.kept} of {word.made} promises
          </span>
        )}
        {!logging && (
          <Btn kind="quiet" onClick={() => setLogging(true)}>
            Log a contact
          </Btn>
        )}
        {contacts.length > 1 && (
          <Btn kind="quiet" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Hide the story' : `The story (${contacts.length})`}
          </Btn>
        )}
      </div>

      {/* The chip already says the promised day: the last line does not say it again. The full story keeps every one. */}
      {last && !showAll && <ContactLine line={last} sayDay={last.promisedBy !== promise?.by} />}
      {showAll && contacts.map((line, i) => <ContactLine key={`${line.on}-${i}`} line={line} sayDay />)}
      {!last && !logging && <span style={{ color: 'var(--text-muted)' }}>No call or message logged yet.</span>}

      {logging && (
        <div style={{ display: 'grid', gap: '0.35rem', padding: '0.5rem', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)' }}>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            <select value={how} onChange={(e) => setHow(e.target.value as 'call' | 'text' | 'email')} style={input} aria-label="How you reached them">
              <option value="call">Call</option>
              <option value="text">Text</option>
              <option value="email">Email</option>
            </select>
            <input autoFocus style={{ ...input, flex: '1 1 14rem' }} placeholder={`What ${partner.contact || 'they'} said`} aria-label="What they said" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
            They promised the quote by
            <input type="date" min={state.today} value={promisedBy} onChange={(e) => setPromisedBy(e.target.value)} style={input} aria-label="The day they promised the quote" />
            <span style={{ color: 'var(--text-muted)' }}>Leave it empty if they gave no day.</span>
          </label>
          <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <Btn kind="primary" disabled={busy || (note.trim() === '' && promisedBy === '')} onClick={save}>
              Save
            </Btn>
            <Btn kind="quiet" onClick={() => setLogging(false)}>
              Cancel
            </Btn>
            {problem && <span style={{ color: 'var(--text-red-700)' }}>{problem}</span>}
          </div>
        </div>
      )}
    </div>
  )
}

function ContactLine({ line, sayDay }: { line: AskContact; sayDay: boolean }) {
  return (
    <div>
      <span style={{ color: 'var(--text-muted)' }}>
        {shortDate(line.on)} · {line.by || 'Someone on our team'} · {HOW_WORDS[line.how]}:
      </span>{' '}
      {line.note}
      {sayDay && line.promisedBy && <strong> Quote by {shortDate(line.promisedBy)}.</strong>}
    </div>
  )
}

/**
 * Take the ask back… (v2.8440), on an ask still open. One the company has not heard about is deleted; one they opened
 * or heard from us about is kept and closes as we took it back (v2.8490), and the confirm says which. A component of
 * its own, mounted only where the write is given, so the confirm's provider is asked for nowhere else. A refusal
 * draws its reason beside it.
 */
function TakeAskBackButton({ pkg, invite, partner, takeBack }: { pkg: TradePackage; invite: Invite; partner: Partner; takeBack: (inviteId: string) => Promise<void> }) {
  const confirmDialog = useConfirmDialog()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const press = async () => {
    if (!(await confirmDialog({ ...askBackConfirmWords(partner.company, pkg.trade, askHeard(invite)), danger: true }))) return
    setBusy(true)
    setProblem(null)
    try {
      await takeBack(invite.id)
    } catch (e) {
      setProblem(formatErrorMessage(e, ASK_BACK_FAILED))
      setBusy(false)
    }
  }
  return (
    <span data-gc-ask-back={invite.id} style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
      <Btn kind="quiet" disabled={busy} title={askBackPressTitle(invite)} onClick={() => void press()}>
        {busy ? 'Taking it back…' : ASK_BACK_PRESS}
      </Btn>
      {problem && <span style={{ color: 'var(--text-red-700)', fontSize: '0.8rem' }}>{problem}</span>}
    </span>
  )
}

/** Will not do it and Cannot do it, with the window that asks why. Only on an ask still open. */
function DeclineButtons({ project, pkg, invite, partner, writes }: { project: GcProject; pkg: TradePackage; invite: Invite; partner: Partner; writes: AskWrites }) {
  // Will not do it / Cannot do it ask why first (the owner, 2026-10-04): the reason stays with the job and the company.
  const [declining, setDeclining] = useState<'wont' | 'cant' | null>(null)
  return (
    <>
      <Btn onClick={() => setDeclining('wont')}>Will not do it</Btn>
      <Btn onClick={() => setDeclining('cant')}>Cannot do it</Btn>
      {writes.takeBack && canTakeAskBack(invite, pkg) && <TakeAskBackButton pkg={pkg} invite={invite} partner={partner} takeBack={writes.takeBack} />}
      {declining && (
        <GcDeclineForm
          company={partner.company}
          why={declining}
          context={`${project.name} · ${pkg.trade}`}
          onCancel={() => setDeclining(null)}
          onSave={async (reason, note) => {
            await writes.decline(invite.id, declining, reason, note)
            setDeclining(null)
          }}
        />
      )}
    </>
  )
}

/** A trade's asks on a project: each company asked, where it stands, and its story, with Ask for quotes while a company in the trade is not asked. */
export function GcTradeAsks({
  state,
  projectId,
  packageId,
  writes,
  onAsk,
  onCompare,
}: {
  state: GcState
  projectId: string
  packageId: string
  writes: AskWrites
  onAsk?: () => void
  /** Open Compare quotes on this trade (B5-b). Shown once a quote is in. */
  onCompare?: () => void
}) {
  const project = state.projects.find((p) => p.id === projectId)
  const pkg = project?.packages.find((k) => k.id === packageId)
  if (!project || !pkg || pkg.selfPerform) return null
  const asked = new Set(pkg.invites.map((i) => i.partnerId))
  const canAsk = Boolean(onAsk) && !project.lostOn && state.partners.some((p) => p.trades.includes(pkg.trade) && !asked.has(p.id))
  const quotes = bidsIn(pkg).length
  const ask = ((canAsk && onAsk) || (onCompare && quotes > 0)) && (
    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
      {onCompare && quotes > 0 && (
        <Btn kind="primary" onClick={onCompare}>
          Compare quotes ({quotes})
        </Btn>
      )}
      {canAsk && onAsk && (
        <Btn kind="quiet" onClick={onAsk}>
          Ask for quotes
        </Btn>
      )}
    </div>
  )
  if (pkg.invites.length === 0)
    return (
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', color: 'var(--text-muted)', fontSize: '0.85rem' }} data-gc-trade-asks={pkg.id}>
        No company asked yet.
        {ask}
      </div>
    )
  return (
    <div style={{ display: 'grid', gap: '0.45rem' }} data-gc-trade-asks={pkg.id}>
      {ask}
      {pkg.invites.map((invite) => {
        const partner = state.partners.find((p) => p.id === invite.partnerId)
        if (!partner) return null
        // A recorded opening may be for an earlier plan set, including revision zero.
        const words = invite.status === 'invited' && invite.seenRev != null
          ? { tone: ASK_WORDS.opened.tone, word: 'opened a plan set' }
          : ASK_WORDS[invite.status]
        const open = invite.status === 'invited' || invite.status === 'opened'
        return (
          <div key={invite.id} style={{ borderLeft: '3px solid var(--border)', paddingLeft: '0.6rem', display: 'grid', gap: '0.25rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.85rem' }}>
              <PartnerName partnerId={partner.id} company={partner.company} />
              {invite.status === 'declined' ? (
                <Chip tone="grey" title={declinedTitle(invite)}>
                  {declinedWords(invite)}
                </Chip>
              ) : (
                <Chip tone={words.tone}>{words.word}</Chip>
              )}
              <span style={{ color: 'var(--text-muted)' }}>asked {shortDate(invite.invitedOn)}</span>
              {open && <DeclineButtons project={project} pkg={pkg} invite={invite} partner={partner} writes={writes} />}
            </div>
            {open && <AskThread state={state} invite={invite} partner={partner} writes={writes} />}
          </div>
        )
      })}
    </div>
  )
}

const WHY_WORDS: Record<FollowUpWhy, { tone: Tone; title: string; blurb: string }> = {
  // The owner, 2026-10-04 (relayed by the Portal lane): "Late on their word", matching the portal's "late: you said Sep 30".
  passed: { tone: 'red', title: 'Late on their word', blurb: 'They gave a day and no quote came. Call them.' },
  today: { tone: 'amber', title: 'Promised today', blurb: 'Their quote is due today. Check before you go home.' },
  silent: { tone: 'red', title: 'Never opened it', blurb: 'We asked and they have not looked. Call, or offer it to the next company.' },
  nodate: { tone: 'amber', title: 'No day given', blurb: 'They have the plans. Get a day from them.' },
  waiting: { tone: 'blue', title: 'Waiting on their word', blurb: 'They gave a day and it has not come. Nothing to do yet.' },
}

const WHY_ORDER: FollowUpWhy[] = ['passed', 'today', 'silent', 'nodate', 'waiting']

/**
 * Follow up: every company we are waiting on for a quote, across every project, the ones to call first (By urgency); or
 * everyone we wait on, each once with everything they owe (By people, the owner, 2026-10-05).
 */
export function GcFollowUp({
  state,
  writes,
  onWhoElse,
  onFollowUp,
}: {
  state: GcState
  writes: AskWrites
  onWhoElse: (trade: string) => void
  /** The Follow up sheet over everyone Follow up counts, at this person (a company's id, or `customer:<id>`). Unset: Call only dials. */
  onFollowUp?: (partnerId?: string, calling?: boolean) => void
}) {
  const all = followUps(state)
  // Everyone we are waiting on, each once across every job: the list's heading. Since v2.5289 Follow up's badge and the
  // Dashboard's line count the people waiting on us instead, which the tab draws above this list.
  const everyone = allPeople(state)
  const listCount = everyone.count
  const [view, setView] = useState<'urgency' | 'people'>('urgency')
  // Who the cards above do not show (the spike's place, call V8-2): everyone we wait on for something other than a quote.
  const more = everyone.people
    .map((p) => ({ ...p, reasons: p.reasons.filter((r) => r.code !== 'ask') }))
    .filter((p) => p.reasons.some((r) => !r.aside))
  const rowFollowUp = onFollowUp ? { onFollowUp: (person: ProjectPerson, calling: boolean) => onFollowUp(callSheetId(person), calling) } : {}
  // A phone puts each person's buttons under their words. Read once: a test page may have no matchMedia.
  const phone = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 480px)').matches
  return (
    <section id={GC_WAITING_ON_THEM_ID} aria-label="We are waiting on them" style={{ display: 'grid', gap: '0.9rem', scrollMarginTop: 'var(--app-top-chrome, 0px)' }}>
      <h3 style={{ margin: 0, fontSize: '1rem' }}>We are waiting on them ({listCount})</h3>
      <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <span role="group" aria-label="Order Follow up" style={{ display: 'inline-flex', justifySelf: 'start', border: '1px solid var(--border)', borderRadius: 999, overflow: 'hidden' }}>
          {(
            [
              { key: 'urgency', label: 'By urgency' },
              { key: 'people', label: `By people · ${listCount}` },
            ] as const
          ).map((o) => (
            <button
              key={o.key}
              type="button"
              aria-pressed={view === o.key}
              onClick={() => setView(o.key)}
              style={{
                border: 'none',
                padding: '0.25rem 0.8rem',
                fontSize: '0.8rem',
                fontWeight: view === o.key ? 600 : 400,
                cursor: 'pointer',
                background: view === o.key ? 'var(--bg-blue-tint)' : 'transparent',
                color: view === o.key ? 'var(--text-blue-800)' : 'var(--text-muted)',
              }}
            >
              {o.label}
            </button>
          ))}
        </span>
        {view === 'people' && listCount > 0 && onFollowUp && (
          <Btn kind="primary" onClick={() => onFollowUp()}>
            Work the list · {listCount} {listCount === 1 ? 'person' : 'people'}
          </Btn>
        )}
      </div>
      {view === 'people' &&
        (listCount > 0 ? (
          <Card style={{ padding: '0.2rem 0.9rem' }}>
            <PeopleRows people={everyone.people} narrow={phone} {...rowFollowUp} />
          </Card>
        ) : (
          <Card style={{ color: 'var(--text-muted)' }}>We are not waiting on anyone.</Card>
        ))}
      {view === 'urgency' && WHY_ORDER.map((why) => {
        const rows = all.filter((f) => f.why === why)
        if (rows.length === 0) return null
        const words = WHY_WORDS[why]
        return (
          <section key={why}>
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'baseline', marginBottom: '0.4rem', flexWrap: 'wrap' }}>
              <h4 style={{ margin: 0, fontSize: '1rem' }}>
                {words.title} ({rows.length})
              </h4>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{words.blurb}</span>
            </div>
            <div style={{ display: 'grid', gap: '0.5rem' }}>
              {rows.map((f) => (
                <FollowUpCard key={f.invite.id} state={state} followUp={f} writes={writes} onWhoElse={onWhoElse} />
              ))}
            </div>
          </section>
        )
      })}
      {view === 'urgency' && all.length === 0 && <Card style={{ color: 'var(--text-muted)' }}>We are not waiting on anyone for a quote.</Card>}
      {view === 'urgency' && more.length > 0 && (
        <section aria-label="More to follow up on">
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'baseline', marginBottom: '0.4rem', flexWrap: 'wrap' }}>
            <h4 style={{ margin: 0, fontSize: '1rem' }}>More to follow up on ({more.length})</h4>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Papers, plans not opened, the schedule, the architect and customers, by job.</span>
          </div>
          <Card style={{ padding: '0.2rem 0.9rem' }}>
            <PeopleRows people={more} narrow={phone} {...rowFollowUp} />
          </Card>
        </section>
      )}
    </section>
  )
}

function FollowUpCard({ state, followUp, writes, onWhoElse }: { state: GcState; followUp: FollowUp; writes: AskWrites; onWhoElse: (trade: string) => void }) {
  const { project, pkg, invite, partner, why } = followUp
  return (
    <Card style={{ borderLeft: `4px solid ${why === 'waiting' ? 'var(--border-blue)' : why === 'passed' || why === 'silent' ? '#dc2626' : '#d97706'}` }}>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'baseline', flexWrap: 'wrap' }} data-gc-follow-up={invite.id}>
        <PartnerName partnerId={partner.id} company={partner.company} />
        <span style={{ color: 'var(--text-muted)' }}>{partner.contact}</span>
        {/* The bid date sits with the job, once, not as a sentence on every card. The chip wraps: a long job name with its trade
            and bid day forced the page past a phone's edge (the live walk of 2026-10-14). */}
        <Chip tone="grey" wrap>
          {project.name} · {pkg.trade}
          {project.bidDue ? ` · bid ${weekdayDate(project.bidDue)}` : ''}
        </Chip>
        <span style={{ flex: 1 }} />
        {/* One press to call: only a number we have, never a made-up one. */}
        {partner.phone && (
          <a
            href={telHref(partner.phone)}
            title={`Call ${partner.phone}`}
            style={{ display: 'inline-flex', alignItems: 'center', height: 30, padding: '0 0.75rem', borderRadius: 6, border: '1px solid var(--border-strong)', color: 'var(--text-base)', fontWeight: 600, fontSize: '0.85rem', textDecoration: 'none' }}
          >
            Call {partner.contact.split(' ')[0] || partner.company}
          </a>
        )}
        {why !== 'waiting' && <DeclineButtons project={project} pkg={pkg} invite={invite} partner={partner} writes={writes} />}
        <Btn kind="quiet" onClick={() => onWhoElse(pkg.trade)} title="See who else could quote this trade.">
          Who else?
        </Btn>
      </div>
      {/* The section says why they are here, the chip says the day: the card's sentence stays in the data. */}
      <div style={{ marginTop: '0.35rem' }}>
        <AskThread state={state} invite={invite} partner={partner} writes={writes} onList />
      </div>
    </Card>
  )
}
