import { PhoneSheet } from '../PhoneSheet'
import { ChangeableValue, ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import type { PersonDeskSectionId } from '../../lib/people/personDeskSections'
import { hasSupervisionSwitch } from '../../lib/people/supervision'
import { accountSignInWords } from '../../lib/people/usersTabLens'
import { humanRoleLabel } from '../../lib/roleLabels'
import { UsersTabChip } from './UsersTabRow'

/** Under the windows a press here opens, like the Pay lens's sheet. */
const Z_ACCOUNT_SHEET = 1050

export type UsersTabAccountPhoneItem = {
  source: 'user' | 'people'
  id: string
  name: string
  role?: string | null
  needs_supervision?: boolean | null
  read_only?: boolean | null
  last_sign_in_at?: string | null
  login_attached_at: string | null
}

const NOTE = { display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)' } as const

/**
 * One person in the Account lens on a phone (punch list #522): the name, the role and the last sign-in on one
 * line under it, and a chip for training mode and for supervision. The whole row is the press, and it opens their
 * account sheet. It is the desk's Account columns (`UsersTabAccountCells`) read down a row.
 */
export function UsersTabAccountPhoneRow({ item, onOpen }: { item: UsersTabAccountPhoneItem; onOpen: () => void }) {
  const isAccount = item.source === 'user'
  const signIn = accountSignInWords({ isAccount, loginAttachedAt: item.login_attached_at, lastSignInAt: item.last_sign_in_at }, Date.now())
  const facts = isAccount ? [humanRoleLabel(item.role ?? ''), signIn].filter((f) => f !== '') : [signIn]
  const supervised = isAccount && hasSupervisionSwitch(item.role)
  return (
    <li style={{ borderTop: '1px solid var(--border)' }}>
      <button
        type="button"
        data-account-lens-phone-row={item.name}
        onClick={onOpen}
        style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', width: '100%', minHeight: PHONE_PRESS_MIN_HEIGHT + 8, padding: '0.5rem 0.75rem', border: 'none', borderRadius: 0, background: 'none', color: 'var(--text-base)', fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer' }}
      >
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: '1rem', fontWeight: 600, overflowWrap: 'anywhere' }}>{item.name}</span>
          <span style={NOTE}>{facts.join(' · ')}</span>
          {item.read_only || supervised ? (
            <span style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.2rem' }}>
              {item.read_only ? <UsersTabChip tone="blue">training mode</UsersTabChip> : null}
              {supervised ? item.needs_supervision === false ? <UsersTabChip tone="green">can run a job</UsersTabChip> : <UsersTabChip tone="amber">needs supervision</UsersTabChip> : null}
            </span>
          ) : null}
        </span>
        <span aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: '1.25rem', lineHeight: 1 }}>›</span>
      </button>
    </li>
  )
}

/**
 * One person's account on a phone: the Account lens's columns one a line. Training mode and supervision are the
 * desk's two ticks, changed where they stand with Keep and Cancel, by the people who may tick them at a desk and
 * never on your own row. The role and the sign-in are read here and changed on the desk, as at a desk.
 */
export function UsersTabAccountPhoneSheet({
  item,
  isSelf,
  onSetTraining,
  onSetSupervision,
  openDesk,
  onClose,
}: {
  item: UsersTabAccountPhoneItem
  isSelf: boolean
  /** Flips training mode; undefined when the viewer may not. */
  onSetTraining?: (userId: string, on: boolean) => void
  /** Flips "needs supervision"; undefined when the viewer may not, and for the devs' group. */
  onSetSupervision?: (userId: string, needsSupervision: boolean) => void
  openDesk?: (section: PersonDeskSectionId) => void
  onClose: () => void
}) {
  const { name } = item
  const isAccount = item.source === 'user'
  const signIn = accountSignInWords({ isAccount, loginAttachedAt: item.login_attached_at, lastSignInAt: item.last_sign_in_at }, Date.now())
  const training = Boolean(item.read_only)
  const needs = item.needs_supervision !== false
  return (
    <PhoneSheet label={`Account for ${name}`} title={name} zIndex={Z_ACCOUNT_SHEET} dataAttrs={{ 'data-account-lens-sheet': name }} onClose={onClose}>
      <div style={{ overflowY: 'auto', padding: '0.75rem 1rem 1.25rem', fontSize: '0.9375rem' }}>
        <ValueLines>
          {isAccount ? (
            <ValueLine label="Role">
              <WorkedOutValue>{humanRoleLabel(item.role ?? '')}</WorkedOutValue>
              <span style={NOTE}>A dev changes a role, on the desk.</span>
            </ValueLine>
          ) : null}
          <ValueLine label="Sign-in">
            <WorkedOutValue>{signIn}</WorkedOutValue>
            {isAccount ? null : <span style={NOTE}>Their hours, pay and paperwork work without a login.</span>}
          </ValueLine>
          {isAccount ? (
            <ValueLine label="Training mode">
              {onSetTraining && !isSelf ? (
                <ChangeableValue
                  text={training ? 'On' : 'Off'}
                  label={`training mode for ${name}`}
                  type="choice"
                  value={training ? 'on' : 'off'}
                  choices={[{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }]}
                  hint="Read-only. What they change is not saved, except clocking in and out."
                  onKeep={(v) => onSetTraining(item.id, v === 'on')}
                />
              ) : (
                <>
                  <WorkedOutValue>{training ? 'On' : 'Off'}</WorkedOutValue>
                  <span style={NOTE}>{isSelf ? 'You cannot flag your own account.' : 'A dev, a controller or a pay-approved leader sets this.'}</span>
                </>
              )}
            </ValueLine>
          ) : null}
          {isAccount && hasSupervisionSwitch(item.role) ? (
            <ValueLine label="Supervision">
              {onSetSupervision && !isSelf ? (
                <ChangeableValue
                  text={needs ? 'Needs supervision' : 'Can run a job'}
                  label={`supervision for ${name}`}
                  type="choice"
                  value={needs ? 'needs' : 'can'}
                  choices={[{ value: 'needs', label: 'Needs supervision' }, { value: 'can', label: 'Can run a job' }]}
                  hint="Someone who can run a job counts as coverage for a job-day."
                  onKeep={(v) => onSetSupervision(item.id, v === 'needs')}
                />
              ) : (
                <WorkedOutValue>{needs ? 'Needs supervision' : 'Can run a job'}</WorkedOutValue>
              )}
            </ValueLine>
          ) : null}
        </ValueLines>
        {openDesk ? (
          <>
            <button
              type="button"
              onClick={() => {
                onClose()
                openDesk('access')
              }}
              style={{ width: '100%', minHeight: PHONE_PRESS_MIN_HEIGHT, marginTop: '1rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-base)', fontFamily: 'inherit', fontSize: '0.9375rem', fontWeight: 600, cursor: 'pointer' }}
            >
              Open desk
            </button>
            <p style={{ margin: '0.4rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Name, email, trades, password and archive are on their desk.</p>
          </>
        ) : null}
      </div>
    </PhoneSheet>
  )
}
