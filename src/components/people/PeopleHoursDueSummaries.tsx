import { useState } from 'react'
import {
  getDaysInRange,
  HOURS_TAB_SECTION_CHEVRON,
  HOURS_TAB_SECTION_SHELL,
  HOURS_TAB_SECTION_TOGGLE_BTN,
  hoursTabSectionHeaderGap,
} from './peopleHoursTabShared'
import type { PeopleHoursTeam } from './PeopleHoursTeams'
import type { PeopleHoursTeamsApi } from '../../hooks/usePeopleHoursTeams'
import { WeekdayCostTable } from './WeekdayCostTable'
import { EmptyState } from '../EmptyState'
import { dueByTeamEmptyWords } from '../../lib/people/peopleEmptyWords'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'

export interface PeopleHoursDueSummariesProps {
  open: boolean
  onToggle: () => void
  /** The teams, their period and a day's cost, as `usePeopleHoursTeams` returns them (#46 row 6, v2.4953). `addTeam` is the empty list's press (punch list #184, sweep C). */
  teams: Pick<PeopleHoursTeamsApi, 'teamsFiltered' | 'teamPeriodStart' | 'teamPeriodEnd' | 'getCostForPersonDateTeams'> & Partial<Pick<PeopleHoursTeamsApi, 'addTeam'>>
}

/** Per-team due totals with a weekday-cost drilldown. (The tag-based "Due by Trade" view retired with the cost matrix.) */
export function PeopleHoursDueSummaries({ open, onToggle, teams }: PeopleHoursDueSummariesProps) {
  const { teamsFiltered, teamPeriodStart, teamPeriodEnd, getCostForPersonDateTeams } = teams
  const [teamLedgerModalTeam, setTeamLedgerModalTeam] = useState<PeopleHoursTeam | null>(null)
  // A phone (punch list #523) has no hover to say a team's line opens its ledger, so the line says it.
  const phone = useNarrowViewport640()

  return (
    <>
      <section id="people-hours-due-summaries" data-pay-window style={HOURS_TAB_SECTION_SHELL}>
        <div style={hoursTabSectionHeaderGap(open)}>
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            style={HOURS_TAB_SECTION_TOGGLE_BTN}
          >
            <span aria-hidden style={HOURS_TAB_SECTION_CHEVRON}>{open ? '▼' : '▶'}</span>
            Due by Team
          </button>
        </div>
        {open ? (
          teamsFiltered.length > 0 ? (
            <section style={{ marginBottom: '1rem' }}>
              <div style={{ fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9375rem' }}>Due by Team:</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.875rem' }}>
                {teamsFiltered.map((team) => {
                  const costForRange = (start: string, end: string) =>
                    team.members.reduce((sum, p) => sum + getDaysInRange(start, end).reduce((s, d) => s + getCostForPersonDateTeams(p, d), 0), 0)
                  const periodCost = costForRange(teamPeriodStart, teamPeriodEnd)
                  return (
                    <span
                      key={team.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setTeamLedgerModalTeam(team)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTeamLedgerModalTeam(team) } }}
                      style={phone ? { fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', minHeight: 44 } : { fontWeight: 500, cursor: 'pointer' }}
                      title="Click to view ledger"
                    >
                      {team.name}: ${Math.round(periodCost).toLocaleString('en-US')}
                      {phone ? <span data-ledger-cue style={{ fontWeight: 400, fontSize: '0.8125rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Ledger ›</span> : null}
                    </span>
                  )
                })}
              </div>
            </section>
          ) : (
            <EmptyState compact {...dueByTeamEmptyWords(teams.addTeam ? () => void teams.addTeam?.() : null)} />
          )
        ) : null}
      </section>
      {teamLedgerModalTeam && (() => {
        const team = teamLedgerModalTeam
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
        const daysInRange = getDaysInRange(teamPeriodStart, teamPeriodEnd)
        const memberCostByWeekday = team.members.map((personName) => {
          const byDay = dayNames.map((_, dayOfWeek) => {
            const matchingDays = daysInRange.filter((d) => new Date(d + 'T12:00:00').getDay() === dayOfWeek)
            return matchingDays.reduce((sum, d) => sum + getCostForPersonDateTeams(personName, d), 0)
          })
          const total = byDay.reduce((s, v) => s + v, 0)
          return { personName, byDay, total }
        })
        return (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
              paddingTop: 'var(--app-top-chrome, 0px)',
            }}
            onClick={() => setTeamLedgerModalTeam(null)}
          >
            <div role="dialog" aria-modal="true" data-pay-window
              style={{
                background: 'var(--surface)',
                borderRadius: 8,
                padding: '1rem 1.25rem',
                ...(phone ? { width: '94vw', boxSizing: 'border-box' as const } : null),
                maxWidth: phone ? '94vw' : '90vw',
                maxHeight: 'min(85vh, 100%)',
                overflow: 'auto',
                boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: phone ? '0.5rem' : undefined, marginBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.125rem' }}>
                  {team.name} — {teamPeriodStart} to {teamPeriodEnd}
                </h3>
                <button
                  type="button"
                  onClick={() => setTeamLedgerModalTeam(null)}
                  style={{ padding: '0.25rem 0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', cursor: 'pointer', fontSize: '0.875rem' }}
                >
                  Close
                </button>
              </div>
              <WeekdayCostTable
                fontSize="0.8125rem"
                rows={memberCostByWeekday.map((r) => ({ label: r.personName, byDay: r.byDay, total: r.total }))}
              />
            </div>
          </div>
        )
      })()}
    </>
  )
}
