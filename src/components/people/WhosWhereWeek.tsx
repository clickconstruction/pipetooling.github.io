/**
 * People → Who's where (to-dos/whos-where, PR 2): the week as crews.
 *
 * The front door. Heads are clustered by who was on a job together this week —
 * Dispatch's linked blocks say who was meant to be, the clock says who was — with
 * days-together under each head, the jobs the crew touched, and — since v2.3611 — a
 * *supervising* mark on every head that can run a job (masters; helpers and subs with
 * the office's switch off). A crew with nobody like that reads *unsupervised*. Where the
 * plan and the clock disagree the head says so. Nothing is written.
 */
import { useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { WW_RING_LEGEND, roleRing, wwInitials, type WwCrew, type WwCrewMember, type WwPerson, type WwWeek } from '../../lib/people/whosWhere'
import { isSupervisor } from '../../lib/people/supervision'
import { EmptyState, type EmptyStateWords } from '../EmptyState'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

type Props = {
  week: WwWeek
  loading: boolean
  /** What an empty week says, with the tab's own pager as the press (punch list #184, sweep C). */
  whenEmpty: EmptyStateWords
  /**
   * A phone only (punch list #519): a head is a press, and a press hands over what a desk's hover says, for the tab's
   * sheet. Absent at a desk, where a head is the same `div` with its `title`.
   */
  onWords?: (w: WwWeekWords) => void
}

/** A hover's words for a phone's sheet: who, then one fact a line. */
export type WwWeekWords = { title: string; lines: string[] }

/** The smallest letters the week draws on a phone are 11 px. */
const smallType = (phone: boolean, desk: string): string => (phone ? '0.6875rem' : desk)

/** A head's frame: a `div` with hover words at a desk, a press a fingertip tall that opens those words on a phone. */
function HeadFrame({ title, words, width, onWords, children }: { title: string; words: WwWeekWords; width: number; onWords?: (w: WwWeekWords) => void; children: ReactNode }) {
  const frame: CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', width }
  if (!onWords) return <div title={title} style={frame}>{children}</div>
  return (
    <button type="button" data-ww-head aria-label={title} onClick={() => onWords(words)} style={{ border: 'none', background: 'transparent', padding: 0, margin: 0, fontFamily: 'inherit', color: 'inherit', cursor: 'pointer', ...frame, minHeight: PHONE_PRESS_MIN_HEIGHT }}>
      {children}
    </button>
  )
}

const HEAD = 40

function firstName(name: string): string {
  return name.split(/\s+/)[0] ?? name
}

function Disc({ person, hollow, size = HEAD, phone = false }: { person: WwPerson; hollow: boolean; size?: number; phone?: boolean }) {
  const supervising = isSupervisor(person)
  const ring = roleRing(person.role)
  return (
    <span style={{ position: 'relative', display: 'inline-block' }}>
      <span
        aria-hidden
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          fontSize: size >= 36 ? '0.85rem' : '0.7rem',
          fontWeight: 700,
          color: hollow ? 'var(--text-faint)' : 'var(--text-700)',
          background: hollow ? 'transparent' : 'var(--bg-muted)',
          border: `3px ${hollow ? 'dotted' : 'solid'} ${ring.color}`,
          boxSizing: 'border-box',
        }}
      >
        {wwInitials(person.name)}
      </span>
      {supervising && (
        <span
          aria-label="can run a job"
          title="Can run a job — masters always; a helper or sub once the office switches off “needs supervision”. Read off the schedule, never set here."
          style={{ position: 'absolute', top: -8, right: -10, fontSize: phone ? 11 : 9, fontWeight: 800, letterSpacing: '0.04em', background: '#15803d', color: 'white', borderRadius: 999, padding: '1px 5px', lineHeight: 1.3 }}
        >
          SUP
        </span>
      )}
    </span>
  )
}

function MemberHead({ member, onWords }: { member: WwCrewMember; onWords?: (w: WwWeekWords) => void }) {
  const ring = roleRing(member.person.role)
  const hollow = member.daysClocked === 0
  const under = member.daysClocked > 0 ? `${member.daysClocked} day${member.daysClocked === 1 ? '' : 's'}` : `listed ${member.daysListed}`
  const title = [member.person.name, ring.label, `clocked ${member.daysClocked} · listed ${member.daysListed}`, member.note].filter(Boolean).join(' · ')
  const words = { title: member.person.name, lines: [ring.label, `clocked ${member.daysClocked} · listed ${member.daysListed}`, member.note].filter((l): l is string => !!l) }
  return (
    <HeadFrame title={title} words={words} width={HEAD + 22} onWords={onWords}>
      <Disc person={member.person} hollow={hollow} phone={!!onWords} />
      <span style={{ fontSize: '0.7rem', marginTop: 3, whiteSpace: 'nowrap', maxWidth: HEAD + 22, overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text-700)' }}>{firstName(member.person.name)}</span>
      <span style={{ fontSize: smallType(!!onWords, '0.6rem'), lineHeight: 1.15, textAlign: 'center', color: member.note ? 'var(--text-amber-700)' : 'var(--text-faint)', fontStyle: hollow ? 'italic' : 'normal', maxWidth: HEAD + 22 }} title={onWords ? undefined : (member.note ?? undefined)}>
        {member.note ?? under}
      </span>
    </HeadFrame>
  )
}

function LeadHead({ crew, onWords }: { crew: WwCrew; onWords?: (w: WwWeekWords) => void }) {
  if (!crew.lead) return null
  const ring = roleRing(crew.lead.role)
  const hollow = crew.leadDaysClocked === 0
  const under = hollow ? `listed ${crew.leadDaysListed}` : `${crew.leadDaysClocked} day${crew.leadDaysClocked === 1 ? '' : 's'}`
  const title = `${crew.lead.name} · ${ring.label} · the crew formed around them this week${hollow ? ' (listed, never clocks)' : ''}`
  const words = { title: crew.lead.name, lines: [ring.label, `the crew formed around them this week${hollow ? ' (listed, never clocks)' : ''}`] }
  return (
    <HeadFrame title={title} words={words} width={HEAD + 22} onWords={onWords}>
      <Disc person={crew.lead} hollow={hollow} phone={!!onWords} />
      <span style={{ fontSize: '0.7rem', marginTop: 3, whiteSpace: 'nowrap', maxWidth: HEAD + 22, overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text-700)', fontWeight: 600 }}>{firstName(crew.lead.name)}</span>
      <span style={{ fontSize: smallType(!!onWords, '0.62rem'), color: 'var(--text-faint)', fontStyle: hollow ? 'italic' : 'normal', whiteSpace: 'nowrap' }}>{under}</span>
    </HeadFrame>
  )
}

function crewTitle(crew: WwCrew): string {
  if (crew.lead) return `${firstName(crew.lead.name)}'s crew`
  return crew.members.map((m) => firstName(m.person.name)).join(' + ')
}

const railHeading: CSSProperties = { fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }

export default function WhosWhereWeek({ week, loading, whenEmpty, onWords }: Props) {
  const phone = !!onWords
  const [notInOpen, setNotInOpen] = useState(false)
  const empty = week.crews.length === 0 && week.alone.length === 0 && week.office.length === 0

  return (
    <div style={{ display: 'grid', gap: '0.7rem', opacity: loading ? 0.6 : 1 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '0.7rem', alignItems: 'start' }}>
        {empty && (
          <div style={{ gridColumn: '1 / -1' }}>
            <EmptyState compact {...whenEmpty} />
          </div>
        )}
        {week.crews.map((crew) => (
          <section
            key={crew.key}
            aria-label={crewTitle(crew)}
            style={{
              background: 'var(--surface)',
              border: `1px ${crew.supervisors.length > 0 ? 'solid var(--border-strong)' : 'dashed #dc2626'}`,
              borderRadius: 20,
              padding: '0.6rem 0.75rem 0.7rem',
            }}
          >
            <div style={{ fontWeight: 700, fontSize: '0.85rem', lineHeight: 1.25, display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
              {crewTitle(crew)}
              {crew.lead?.role === 'subcontractor' && <span style={{ fontWeight: 400, fontSize: '0.7rem', color: 'var(--text-muted)' }}>sub</span>}
              <span style={{ fontWeight: 400, fontSize: '0.7rem', color: 'var(--text-faint)' }}>
                {crew.days} day{crew.days === 1 ? '' : 's'}
                {crew.supervisors.length > 1 ? ` · ${crew.supervisors.length} supervising` : ''}
                {crew.unsupervisedDays > 0 && crew.supervisors.length > 0 ? ` · ${crew.unsupervisedDays} unsupervised` : ''}
              </span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.1rem', marginTop: 8 }}>
              <LeadHead crew={crew} onWords={onWords} />
              {crew.members.map((m) => (
                <MemberHead key={m.person.id} member={m} onWords={onWords} />
              ))}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 8, borderTop: '1px dashed var(--border)', paddingTop: 6 }}>
              {crew.jobs.map((j) => `${j.target.label} ×${j.days}`).join(' · ')}
              {crew.supervisors.length === 0 && <span style={{ color: 'var(--text-red-600)', fontWeight: 600 }}> · unsupervised — nobody on this block can run it</span>}
            </div>
          </section>
        ))}
        {(week.office.length > 0 || week.alone.length > 0 || week.notIn.length > 0) && (
          <aside style={{ background: 'var(--bg-subtle)', border: '1px dashed var(--border)', borderRadius: 20, padding: '0.6rem 0.75rem 0.7rem', fontSize: '0.75rem' }}>
            {week.office.length > 0 && (
              <>
                <div style={{ ...railHeading, fontSize: smallType(phone, '0.65rem') }}>Office</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.1rem', marginBottom: 8 }}>
                  {week.office.map((o) => (
                    <HeadFrame key={o.person.id} title={`${o.person.name} · ${o.days} day${o.days === 1 ? '' : 's'} on the office job`} words={{ title: o.person.name, lines: [`${o.days} day${o.days === 1 ? '' : 's'} on the office job`] }} width={52} onWords={onWords}>
                      <Disc person={o.person} hollow={false} size={34} phone={phone} />
                      <span style={{ fontSize: smallType(phone, '0.66rem'), marginTop: 2, whiteSpace: 'nowrap', maxWidth: 52, overflow: 'hidden', textOverflow: 'ellipsis' }}>{firstName(o.person.name)}</span>
                    </HeadFrame>
                  ))}
                </div>
              </>
            )}
            {week.alone.length > 0 && (
              <>
                <div style={{ ...railHeading, fontSize: smallType(phone, '0.65rem') }}>Alone this week</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.1rem', marginBottom: 8 }}>
                  {week.alone.map((a) => (
                    <HeadFrame key={a.person.id} title={`${a.person.name} · ${a.days} day${a.days === 1 ? '' : 's'} on a job with nobody else`} words={{ title: a.person.name, lines: [`${a.days} day${a.days === 1 ? '' : 's'} on a job with nobody else`] }} width={52} onWords={onWords}>
                      <Disc person={a.person} hollow={false} size={34} phone={phone} />
                      <span style={{ fontSize: smallType(phone, '0.66rem'), marginTop: 2, whiteSpace: 'nowrap', maxWidth: 52, overflow: 'hidden', textOverflow: 'ellipsis' }}>{firstName(a.person.name)}</span>
                      <span style={{ fontSize: smallType(phone, '0.6rem'), color: 'var(--text-faint)' }}>
                        {a.days} day{a.days === 1 ? '' : 's'}
                      </span>
                    </HeadFrame>
                  ))}
                </div>
              </>
            )}
            {week.notIn.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setNotInOpen((o) => !o)}
                  aria-expanded={notInOpen}
                  style={{ ...railHeading, fontFamily: 'inherit', fontSize: smallType(phone, '0.65rem'), fontWeight: 700, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', marginBottom: 0, minHeight: phone ? PHONE_PRESS_MIN_HEIGHT : undefined }}
                >
                  Not in · {week.notIn.length} {notInOpen ? '▾' : '▸'}
                </button>
                {notInOpen && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.8rem', marginTop: 4, opacity: 0.75 }}>
                    {week.notIn.map((p) => (
                      <span key={p.id} title={`${p.name} · ${roleRing(p.role).label}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        <span aria-hidden style={{ width: 10, height: 10, borderRadius: '50%', border: `2px solid ${roleRing(p.role).color}`, boxSizing: 'border-box' }} />
                        {p.name}
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
          </aside>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 1rem', fontSize: '0.7rem', color: 'var(--text-muted)', alignItems: 'center' }}>
        {WW_RING_LEGEND.map((r) => (
          <span key={r.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <i aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', border: `2.5px solid ${r.color}`, boxSizing: 'border-box' }} />
            {r.label}
          </span>
        ))}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <i aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', border: '2.5px dotted var(--text-faint)', boxSizing: 'border-box' }} />
          listed only (masters never clock)
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <i aria-hidden style={{ fontSize: phone ? 11 : 8, fontWeight: 800, background: '#15803d', color: 'white', borderRadius: 999, padding: '1px 4px', fontStyle: 'normal' }}>SUP</i>
          can run a job — read off the schedule, not set here
        </span>
        <span>
          {week.crews.length} crew{week.crews.length === 1 ? '' : 's'} · {week.alone.length} alone · {week.office.length} office · {week.notIn.length} not in
          {(() => {
            const n = Object.values(week.unsupervisedByDay).reduce((t, v) => t + v, 0)
            return n > 0 ? <b style={{ color: 'var(--text-red-600)', marginLeft: 8 }}>{n} unsupervised job-day{n === 1 ? '' : 's'}</b> : null
          })()}
        </span>
      </div>
    </div>
  )
}
