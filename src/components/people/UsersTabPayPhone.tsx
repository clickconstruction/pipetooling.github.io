import { PhoneSheet } from '../PhoneSheet'
import { Money } from '../Money'
import { ChangeableValue, ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { formatCurrency } from '../../lib/format'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { VEHICLE_ARRANGEMENT_OPTIONS, parseVehicleArrangement } from '../../lib/people/wheels'
import { payConfigRowOrEmpty, type PayConfigCellsProps } from './PayConfigCells'

/** Under the workday window (1100) the sheet opens. */
const Z_PAY_SHEET = 1050

const typedOr = (draft: string | undefined, saved: number | null | undefined): string => draft ?? (saved == null ? '' : String(saved))
const rateWords = (v: string, none: string): string => (v.trim() === '' || !Number.isFinite(Number(v)) ? none : `$${formatCurrency(Number(v))}`)

/**
 * One person in the Pay lens on a phone (punch list #516): the name, how they are paid and the wage. The whole row
 * is the press, and it opens their pay sheet. Someone with no wage says so, since payroll cannot pay them.
 */
export function UsersTabPayPhoneRow({ cells, onOpen }: { cells: PayConfigCellsProps; onOpen: () => void }) {
  const c = payConfigRowOrEmpty(cells.payConfig, cells.n)
  const wage = typedOr(cells.payConfigDraft[cells.n], c.hourly_wage)
  const set = wage.trim() !== '' && Number.isFinite(Number(wage))
  const deal = parseVehicleArrangement(c.vehicle_arrangement)
  const facts = [c.is_salary ? 'Salary' : null, VEHICLE_ARRANGEMENT_OPTIONS.find((o) => o.key === deal && o.key !== 'none')?.label ?? null].filter(Boolean)
  return (
    <li style={{ borderTop: '1px solid var(--border)' }}>
      <button
        type="button"
        data-pay-lens-phone-row={cells.n}
        onClick={onOpen}
        style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', width: '100%', minHeight: PHONE_PRESS_MIN_HEIGHT + 8, padding: '0.5rem 0.75rem', border: 'none', borderRadius: 0, background: 'none', color: 'var(--text-base)', fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer' }}
      >
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: '1rem', fontWeight: 600, overflowWrap: 'anywhere' }}>{cells.n}</span>
          {facts.map((f) => (
            <span key={f} style={{ marginRight: '0.75rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{f}</span>
          ))}
        </span>
        {set ? (
          <span style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
            <WorkedOutValue><Money amount={Number(wage)} /></WorkedOutValue> <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>an hour</span>
          </span>
        ) : (
          <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-amber-700)' }}>Wage not set</span>
        )}
        <span aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: '1.25rem', lineHeight: 1 }}>›</span>
      </button>
    </li>
  )
}

/**
 * One person's pay setup on a phone: the Pay lens's columns one a line, each changed where it stands with Keep and
 * Cancel. The saves are the columns' own (`usePayConfig`), so a salary change clears the same workday template.
 */
export function UsersTabPayPhoneSheet({ cells, onOpenWorkday, onClose }: { cells: PayConfigCellsProps; onOpenWorkday: (() => void) | undefined; onClose: () => void }) {
  const { n } = cells
  const c = payConfigRowOrEmpty(cells.payConfig, n)
  const wage = typedOr(cells.payConfigDraft[n], c.hourly_wage)
  const office = typedOr(cells.payConfigOfficeWageDraft[n], c.office_hourly_wage)
  const deal = parseVehicleArrangement(c.vehicle_arrangement)
  return (
    <PhoneSheet label={`Pay setup for ${n}`} title={n} zIndex={Z_PAY_SHEET} dataAttrs={{ 'data-pay-lens-sheet': n }} onClose={onClose}>
      <div style={{ overflowY: 'auto', padding: '0.75rem 1rem 1.25rem', fontSize: '0.9375rem', fontVariantNumeric: 'tabular-nums' }}>
        <ValueLines>
          <ValueLine label="Hourly wage">
            <ChangeableValue text={rateWords(wage, 'Set a wage')} label={`the hourly wage for ${n}`} type="number" min="0" canClear value={wage} onKeep={(v) => cells.onHourlyWageChange(n, v)} />
          </ValueLine>
          <ValueLine label="Office wage">
            {c.is_salary ? (
              <WorkedOutValue>Not used on a salary</WorkedOutValue>
            ) : (
              <ChangeableValue text={rateWords(office, 'Same as hourly')} label={`the office wage for ${n}`} type="number" min="0" canClear value={office} hint="The rate for office and bid time. Empty means the hourly wage." onKeep={(v) => cells.onOfficeHourlyWageChange(n, v)} />
            )}
          </ValueLine>
          <ValueLine label="Paid by">
            <ChangeableValue
              text={c.is_salary ? 'Salary' : 'The hour'}
              label={`how ${n} is paid`}
              type="choice"
              value={c.is_salary ? 'salary' : 'hour'}
              choices={[{ value: 'hour', label: 'The hour' }, { value: 'salary', label: 'Salary' }]}
              onKeep={(v) => cells.onUpsertPayConfig(n, { is_salary: v === 'salary' })}
            />
            {!c.is_salary && cells.salaryTemplateActive ? <span style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-amber-700)' }}>A salaried workday is still set up for this login.</span> : null}
          </ValueLine>
          {c.is_salary ? (
            <ValueLine label="Record hours">
              <ChangeableValue
                text={c.record_hours_but_salary ? 'Yes' : 'No'}
                label={`whether real hours are recorded for ${n}`}
                type="choice"
                value={c.record_hours_but_salary ? 'yes' : 'no'}
                choices={[{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]}
                onKeep={(v) => cells.onUpsertPayConfig(n, { record_hours_but_salary: v === 'yes' })}
              />
            </ValueLine>
          ) : null}
          <ValueLine label="Vehicle">
            <ChangeableValue
              text={VEHICLE_ARRANGEMENT_OPTIONS.find((o) => o.key === deal)?.label ?? 'None'}
              label={`the vehicle deal for ${n}`}
              type="choice"
              value={deal}
              choices={VEHICLE_ARRANGEMENT_OPTIONS.map((o) => ({ value: o.key, label: o.label }))}
              onKeep={(v) => cells.onUpsertPayConfig(n, { vehicle_arrangement: parseVehicleArrangement(v) })}
            />
          </ValueLine>
        </ValueLines>
        {c.is_salary ? (
          onOpenWorkday ? (
            <button type="button" onClick={onOpenWorkday} style={{ width: '100%', minHeight: PHONE_PRESS_MIN_HEIGHT, marginTop: '1rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-base)', fontFamily: 'inherit', fontSize: '0.9375rem', fontWeight: 600, cursor: 'pointer' }}>
              Workday…
            </button>
          ) : (
            <p style={{ margin: '1rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>A workday needs a login, and this person has none.</p>
          )
        ) : null}
      </div>
    </PhoneSheet>
  )
}
