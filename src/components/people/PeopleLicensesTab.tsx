import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { notifyDispatchLicenseExpiry } from '../../lib/people/licenseExpiryNotify'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import PersonLicenseHoursLogModal from './PersonLicenseHoursLogModal'
import { Link } from 'react-router-dom'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { EmptyState } from '../EmptyState'
import { LICENSES_EXPIRED_EMPTY, LICENSES_EXPIRING_EMPTY, personLicensesEmptyWords } from '../../lib/people/peopleEmptyWords'
import { expiredLicensesHeading, lapsedWords, licenseExpiryBuckets, type ExpiredLicense, type ExpiringLicense } from '../../lib/people/licenseExpiry'
import { CLASS_RANK, TRADE_LABEL, parseLicenseTargets, parseLicenseType, type LicenseTarget, type Trade } from '../../lib/logbook/logbook'
import { targetLines } from '../../lib/logbook/licenseTarget'
import LicenseTargetWindow from '../../components/logbook/LicenseTargetWindow'
import { MoneyText } from '../Money'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { PAY_WINDOW_PHONE_CSS } from '../../lib/pay/payWindowPhone'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

/** A window of this tab on a phone: as wide as the screen allows, its padding inside its width. A desk takes nothing. */
const PHONE_WINDOW = { minWidth: 0, width: '100%', boxSizing: 'border-box' } as const
/** The dim ground behind a window, with a little room at each side on a phone. */
const PHONE_WINDOW_GROUND = { paddingLeft: 8, paddingRight: 8 } as const

type PersonLicenseCostLine = { id: string; person_license_id: string; amount: number; note: string | null; date: string; created_at: string | null }
type PersonLicense = {
  id: string
  person_name: string
  license_type: string
  note: string | null
  date_of_expiry: string
  created_at: string | null
  expiry_dispatch_notified_at?: string | null
  person_license_cost_lines?: PersonLicenseCostLine[]
}

function costLinesTotal(lines: PersonLicenseCostLine[] | undefined): number {
  return (lines ?? []).reduce((s, l) => s + l.amount, 0)
}

type Person = { id: string; master_user_id: string; kind: string; name: string; email: string | null; phone: string | null; notes: string | null }
type UserRow = { id: string; email: string | null; name: string; role: string; notes: string | null; phone: string | null }

export type PeopleLicensesTabProps = {
  people: Person[]
  users: UserRow[]
}

const rankOf = (l: { cls: string | null }) => (l.cls ? CLASS_RANK[l.cls as keyof typeof CLASS_RANK] : -1)

const stripThStyle = { padding: '0.5rem', textAlign: 'left' as const, borderBottom: '1px solid var(--border)' }

/**
 * The rows of the Expired section and the thirty-day strip (v2.6424): person, license, expiry,
 * cost, with the days column each section names second, so a phone reads it without scrolling
 * sideways. The person is a press that opens their licenses in the roster below.
 */
function LicenseExpiryTable<T extends PersonLicense>({
  rows,
  daysHeading,
  daysCell,
  onPickPerson,
}: {
  rows: readonly T[]
  daysHeading: string
  daysCell: (row: T) => string
  onPickPerson: (personName: string) => void
}) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table data-phone-stack style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
        <thead>
          <tr>
            <th style={stripThStyle}>Person</th>
            <th style={stripThStyle}>{daysHeading}</th>
            <th style={stripThStyle}>License and #</th>
            <th style={stripThStyle}>Date of Expiry</th>
            <th style={stripThStyle}>Cost to Company</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id} data-license-strip-row={l.id} style={{ borderBottom: '1px solid var(--border)' }}>
              <td data-cell="title" style={{ padding: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => onPickPerson(l.person_name)}
                  title={`Open ${l.person_name}'s licenses`}
                  style={{ padding: 0, border: 'none', background: 'transparent', font: 'inherit', color: 'var(--text-link)', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 2 }}
                >
                  {l.person_name}
                </button>
              </td>
              <td data-cell="end" data-label={daysHeading} style={{ padding: '0.5rem', whiteSpace: 'nowrap' }}>{daysCell(l)}</td>
              <td data-label="License and #" style={{ padding: '0.5rem' }}>{l.license_type}</td>
              <td data-label="Date of Expiry" style={{ padding: '0.5rem' }}>{l.date_of_expiry}</td>
              <td data-label="Cost to Company" data-blank={costLinesTotal(l.person_license_cost_lines) > 0 ? undefined : ''} style={{ padding: '0.5rem' }}>{costLinesTotal(l.person_license_cost_lines) > 0 ? <MoneyText text={`$${costLinesTotal(l.person_license_cost_lines).toLocaleString('en-US', { minimumFractionDigits: 2 })}`} /> : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function PeopleLicensesTab({ people, users }: PeopleLicensesTabProps) {
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const narrow = useNarrowViewport640()
  const [licenses, setLicenses] = useState<PersonLicense[]>([])
  const [licensesLoading, setLicensesLoading] = useState(false)
  const [licensesError, setLicensesError] = useState<string | null>(null)
  const [licensesExpired, setLicensesExpired] = useState<Array<ExpiredLicense<PersonLicense>>>([])
  const [licensesExpiringSoon, setLicensesExpiringSoon] = useState<Array<ExpiringLicense<PersonLicense>>>([])
  const [selectedLicensePersonName, setSelectedLicensePersonName] = useState<string | null>(null)
  const [licenseFormOpen, setLicenseFormOpen] = useState(false)
  const [editingLicense, setEditingLicense] = useState<PersonLicense | null>(null)
  const [licensePersonName, setLicensePersonName] = useState('')
  const [licenseType, setLicenseType] = useState('')
  const [licenseNote, setLicenseNote] = useState('')
  const [licenseDateOfExpiry, setLicenseDateOfExpiry] = useState(() => todayYmdInAppTz())
  const [costLineFormOpen, setCostLineFormOpen] = useState(false)
  const [editingCostLine, setEditingCostLine] = useState<PersonLicenseCostLine | null>(null)
  const [costLineLicenseId, setCostLineLicenseId] = useState<string | null>(null)
  const [costLineAmount, setCostLineAmount] = useState('')
  const [costLineNote, setCostLineNote] = useState('')
  const [costLineDate, setCostLineDate] = useState(() => todayYmdInAppTz())
  const [expandedCostLinesLicenseId, setExpandedCostLinesLicenseId] = useState<string | null>(null)
  const [hoursLogPersonName, setHoursLogPersonName] = useState<string | null>(null)
  // Teammates the office has shown their own logbook (v2.6483); a failed read just leaves the note off.
  const [logbookShown, setLogbookShown] = useState<Set<string>>(() => new Set())
  // Each person's goals by trade (v2.6626): the class, the board's number, the hours before the clock, by user id.
  const [targetsByUser, setTargetsByUser] = useState<Record<string, LicenseTarget[]>>({})
  const [targetEditing, setTargetEditing] = useState<{ userId: string; personName: string; trade: Trade } | null>(null)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const { data, error } = await supabase.from('logbook_shares' as never).select('user_id')
      if (!cancelled && !error) setLogbookShown(new Set(((data ?? []) as Array<{ user_id: string }>).map((r) => r.user_id)))
      const t = await supabase.from('license_targets' as never).select('user_id,trade,target_class,target_amount,opening_amount,opening_source')
      if (cancelled || t.error) return
      const by: Record<string, LicenseTarget[]> = {}
      for (const row of (t.data ?? []) as Array<{ user_id: string }>) {
        const parsed = parseLicenseTargets([row])[0]
        if (parsed) (by[row.user_id] ??= []).push(parsed)
      }
      setTargetsByUser(by)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function loadLicenses() {
    setLicensesLoading(true)
    setLicensesError(null)
    const { data, error } = await supabase.from('person_licenses').select('*, person_license_cost_lines(id, amount, note, date)').order('date_of_expiry', { ascending: true })
    setLicensesLoading(false)
    if (error) setLicensesError(error.message)
    else {
      const list = (data ?? []) as PersonLicense[]
      setLicenses(list)
      // Expired first, then the thirty-day strip (v2.6424): the strip alone hid every lapsed license.
      const buckets = licenseExpiryBuckets(list, todayYmdInAppTz())
      setLicensesExpired(buckets.expired)
      setLicensesExpiringSoon(buckets.expiringSoon)
    }
  }

  /** A press on a person in the Expired section or the strip: their roster row opens and comes into view. */
  function pickPersonFromStrip(personName: string) {
    setSelectedLicensePersonName(personName)
    requestAnimationFrame(() => {
      const row = [...document.querySelectorAll('[data-license-person]')].find((el) => el.getAttribute('data-license-person') === personName)
      row?.scrollIntoView?.({ block: 'center' })
    })
  }

  function openLicenseForm(personName?: string, license?: PersonLicense) {
    setEditingLicense(license ?? null)
    setLicensePersonName(personName ?? license?.person_name ?? '')
    setLicenseType(license?.license_type ?? '')
    setLicenseNote(license?.note ?? '')
    setLicenseDateOfExpiry(license?.date_of_expiry ?? todayYmdInAppTz())
    setLicenseFormOpen(true)
  }

  function closeLicenseForm() {
    setLicenseFormOpen(false)
    setEditingLicense(null)
    setLicensePersonName('')
    setLicenseType('')
    setLicenseNote('')
    setLicenseDateOfExpiry(todayYmdInAppTz())
  }

  function openCostLineForm(licenseId: string, line?: PersonLicenseCostLine) {
    setCostLineLicenseId(licenseId)
    setEditingCostLine(line ?? null)
    setCostLineAmount(line ? String(line.amount) : '')
    setCostLineNote(line?.note ?? '')
    setCostLineDate(line?.date ?? todayYmdInAppTz())
    setCostLineFormOpen(true)
  }

  function closeCostLineForm() {
    setCostLineFormOpen(false)
    setEditingCostLine(null)
    setCostLineLicenseId(null)
    setCostLineAmount('')
    setCostLineNote('')
    setCostLineDate(todayYmdInAppTz())
  }

  async function addCostLine(licenseId: string, amount: number, note: string, date: string) {
    const { error: err } = await supabase.from('person_license_cost_lines').insert({ person_license_id: licenseId, amount, note: note.trim() || null, date })
    if (err) setLicensesError(err.message)
    else {
      setLicensesError(null)
      closeCostLineForm()
      loadLicenses()
    }
  }

  async function updateCostLine(line: PersonLicenseCostLine, amount: number, note: string, date: string) {
    const { error: err } = await supabase.from('person_license_cost_lines').update({ amount, note: note.trim() || null, date }).eq('id', line.id)
    if (err) setLicensesError(err.message)
    else {
      setLicensesError(null)
      closeCostLineForm()
      loadLicenses()
    }
  }

  async function deleteCostLine(line: PersonLicenseCostLine) {
    if (!(await confirmDialog({ message: `Delete cost line $${line.amount}?`, confirmLabel: 'Delete', danger: true }))) return
    const { error: err } = await supabase.from('person_license_cost_lines').delete().eq('id', line.id)
    if (err) setLicensesError(err.message)
    else {
      setLicensesError(null)
      loadLicenses()
    }
  }

  async function maybeNotifyDispatchLicenseExpiry(licenseId: string) {
    const warning = await notifyDispatchLicenseExpiry(licenseId)
    if (warning) showToast(warning, 'warning')
  }

  async function upsertLicense() {
    if (!licensePersonName.trim()) {
      setLicensesError('Select a person')
      return
    }
    if (!licenseType.trim()) {
      setLicensesError('License type is required')
      return
    }
    if (!licenseDateOfExpiry) {
      setLicensesError('Date of expiry is required')
      return
    }
    if (editingLicense) {
      const { error: err } = await supabase
        .from('person_licenses')
        .update({ person_name: licensePersonName.trim(), license_type: licenseType.trim(), note: licenseNote.trim() || null, date_of_expiry: licenseDateOfExpiry })
        .eq('id', editingLicense.id)
      if (err) setLicensesError(err.message)
      else {
        setLicensesError(null)
        closeLicenseForm()
        loadLicenses()
        void maybeNotifyDispatchLicenseExpiry(editingLicense.id)
      }
    } else {
      const { data: inserted, error: err } = await supabase
        .from('person_licenses')
        .insert({ person_name: licensePersonName.trim(), license_type: licenseType.trim(), note: licenseNote.trim() || null, date_of_expiry: licenseDateOfExpiry })
        .select('id')
        .single()
      if (err) setLicensesError(err.message)
      else {
        setLicensesError(null)
        closeLicenseForm()
        loadLicenses()
        if (inserted?.id) void maybeNotifyDispatchLicenseExpiry(inserted.id)
      }
    }
  }

  async function deleteLicense(l: PersonLicense) {
    if (!(await confirmDialog({ message: `Delete ${l.license_type} for ${l.person_name}?`, confirmLabel: 'Delete', danger: true }))) return
    const { error: err } = await supabase.from('person_licenses').delete().eq('id', l.id)
    if (err) setLicensesError(err.message)
    else {
      setLicensesError(null)
      loadLicenses()
    }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      loadLicenses()
    }, 80)
    return () => clearTimeout(t)
  }, [])

  return (
    <>
      {/* The tab draws the phone rule itself: `People.tsx` draws it for the pay tabs alone (punch list #519). */}
      <style>{PAY_WINDOW_PHONE_CSS}</style>
      <div data-pay-window>
        <h2 style={{ margin: '0 0 1rem 0', fontSize: '1.25rem', fontWeight: 600 }}>Licenses</h2>
        {licensesError && <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem' }}>{licensesError}</p>}
        {licensesLoading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading…</p>
        ) : (
          <>
            <section data-licenses-expired style={{ marginBottom: '1.5rem', padding: '1rem', background: 'var(--bg-red-tint)', borderRadius: 6, border: '1px solid var(--border-red)' }}>
              <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1rem', fontWeight: 600 }}>{expiredLicensesHeading(licensesExpired.length)}</h3>
              {licensesExpired.length === 0 ? (
                <EmptyState compact {...LICENSES_EXPIRED_EMPTY} />
              ) : (
                <LicenseExpiryTable rows={licensesExpired} daysHeading="Lapsed" daysCell={(l) => lapsedWords(l.daysSince)} onPickPerson={pickPersonFromStrip} />
              )}
            </section>
            <section data-licenses-expiring style={{ marginBottom: '1.5rem', padding: '1rem', background: 'var(--bg-amber-tint)', borderRadius: 6, border: '1px solid var(--border-amber-soft)' }}>
              <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1rem', fontWeight: 600 }}>Licenses expiring in the next 30 days</h3>
              {licensesExpiringSoon.length === 0 ? (
                <EmptyState compact {...LICENSES_EXPIRING_EMPTY} />
              ) : (
                <LicenseExpiryTable rows={licensesExpiringSoon} daysHeading="Days left" daysCell={(l) => String(l.daysLeft)} onPickPerson={pickPersonFromStrip} />
              )}
            </section>
            <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 4 }}>
              <table data-phone-stack style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                <thead style={{ background: 'var(--bg-subtle)' }}>
                  <tr>
                    <th style={{ padding: '0.75rem', textAlign: 'left', borderBottom: '1px solid var(--border)' }}>Person</th>
                    <th style={{ padding: '0.75rem', textAlign: 'right', borderBottom: '1px solid var(--border)', width: 1 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const personNames = [...new Set([...people.map((p) => p.name), ...users.map((u) => u.name)])].filter((n): n is string => Boolean(n)).sort((a, b) => a.localeCompare(b))
                    if (personNames.length === 0) {
                      return (
                        <tr>
                          <td colSpan={2} style={{ padding: '1rem', color: 'var(--text-muted)' }}>No people in roster. Add people in Users tab first.</td>
                        </tr>
                      )
                    }
                    return personNames.map((personName) => {
                      const personLicenses = licenses.filter((l) => l.person_name === personName)
                      const isExpanded = selectedLicensePersonName === personName
                      return (
                        <Fragment key={personName}>
                          <tr
                            data-license-person={personName}
                            style={{
                              borderBottom: '1px solid var(--border)',
                              cursor: 'pointer',
                              background: isExpanded ? 'var(--bg-sky-tint)' : undefined,
                            }}
                            onClick={() => setSelectedLicensePersonName((prev) => (prev === personName ? null : personName))}
                          >
                            <td data-cell="title" style={{ padding: '0.75rem' }}>
                              {personName}
                              {personLicenses.length > 0 && (
                                <span style={{ marginLeft: '0.5rem', color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                                  {personLicenses.map((l) => l.license_type).join(', ')}
                                </span>
                              )}
                            </td>
                            <td data-cell="whole" style={{ padding: '0.75rem', textAlign: 'right', width: 1 }}>
                              {isExpanded && (
                                <span style={narrow ? { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' } : { display: 'inline-flex', gap: '0.5rem' }}>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setHoursLogPersonName(personName)
                                    }}
                                    style={{ padding: '0.25rem 0.5rem', fontSize: '0.8125rem', whiteSpace: 'nowrap' }}
                                  >
                                    Hours log
                                  </button>
                                  {(() => {
                                    const logbookUserId = users.find((u) => u.name === personName)?.id
                                    return logbookUserId ? (
                                      <span style={{ display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                                        <Link to={`/logbook/${logbookUserId}`} onClick={(e) => e.stopPropagation()} style={{ padding: '0.25rem 0.5rem', fontSize: '0.8125rem', whiteSpace: 'nowrap', fontWeight: 600 }}>
                                          Open logbook
                                        </Link>
                                        {logbookShown.has(logbookUserId) ? (
                                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }} data-testid="licenses-logbook-shown">
                                            {personName.split(' ')[0]} sees it
                                          </span>
                                        ) : null}
                                      </span>
                                    ) : null
                                  })()}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      openLicenseForm(personName)
                                    }}
                                    style={{ padding: '0.25rem 0.5rem', fontSize: '0.8125rem', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer', whiteSpace: 'nowrap' }}
                                  >
                                    + Add license
                                  </button>
                                </span>
                              )}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr>
                              <td data-cell="whole" colSpan={2} style={{ padding: '1rem', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                  <div>
                                    {personLicenses.length === 0 ? (
                                      <EmptyState compact {...personLicensesEmptyWords(() => openLicenseForm(personName))} />
                                    ) : (
                                      <table data-phone-stack style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
                                        <thead>
                                          <tr>
                                            <th style={{ padding: '0.5rem', textAlign: 'left' }}>License and #</th>
                                            <th style={{ padding: '0.5rem', textAlign: 'left' }}>Note</th>
                                            <th style={{ padding: '0.5rem', textAlign: 'left' }}>Date of Expiry</th>
                                            <th style={{ padding: '0.5rem', textAlign: 'left' }}>Cost to Company</th>
                                            <th style={{ padding: '0.5rem', textAlign: 'left' }}>Actions</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {personLicenses.map((l) => {
                                            const costLines = l.person_license_cost_lines ?? []
                                            return (
                                              <Fragment key={l.id}>
                                                <tr data-license-row={l.id} style={narrow ? undefined : { borderTop: '1px solid var(--border)' }}>
                                                  <td data-cell="title" style={{ padding: '0.5rem' }}>{l.license_type}</td>
                                                  <td data-label="Note" data-blank={l.note ? undefined : ''} style={{ padding: '0.5rem' }}>{l.note || '—'}</td>
                                                  <td data-label="Date of Expiry" style={{ padding: '0.5rem' }}>{l.date_of_expiry}</td>
                                                  <td data-cell="whole" data-label="Cost to Company" style={{ padding: '0.5rem', verticalAlign: 'top' }}>
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                                                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                        {(costLines.length > 0 || costLinesTotal(costLines) > 0) ? (
                                                          <div
                                                            role="button"
                                                            tabIndex={0}
                                                            aria-expanded={expandedCostLinesLicenseId === l.id}
                                                            onClick={(e) => { e.stopPropagation(); setExpandedCostLinesLicenseId((prev) => (prev === l.id ? null : l.id)) }}
                                                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setExpandedCostLinesLicenseId((prev) => (prev === l.id ? null : l.id)) } }}
                                                            style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', minHeight: narrow ? PHONE_PRESS_MIN_HEIGHT : undefined }}
                                                          >
                                                            <span style={{ fontSize: '0.75em', color: 'var(--text-muted)' }}>{expandedCostLinesLicenseId === l.id ? '▾' : '▸'}</span>
                                                            {costLinesTotal(costLines) > 0 ? <MoneyText text={`$${costLinesTotal(costLines).toLocaleString('en-US', { minimumFractionDigits: 2 })}`} /> : '—'}
                                                            {costLines.length > 1 && (
                                                              <span style={{ color: 'var(--text-faint)', fontSize: '0.75rem' }}>({costLines.length} lines)</span>
                                                            )}
                                                          </div>
                                                        ) : null}
                                                        <button type="button" onClick={(e) => { e.stopPropagation(); openCostLineForm(l.id) }} style={{ padding: '0.15rem 0.35rem', fontSize: '0.7rem', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer' }}>+ Add Cost</button>
                                                      </div>
                                                      {expandedCostLinesLicenseId === l.id && costLines.length > 0 && (
                                                        <div style={{ marginTop: '0.5rem', padding: '0.5rem', background: 'var(--bg-subtle)', borderRadius: 4, borderLeft: '3px solid var(--border)' }}>
                                                          <table data-phone-stack style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                                                            <tbody>
                                                              {costLines.map((cl) => (
                                                                <tr key={cl.id}>
                                                                  <td data-cell="title" style={{ padding: '0.2rem 0.35rem 0 0' }}><MoneyText text={`$${Number(cl.amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}`} /></td>
                                                                  <td data-blank={cl.note ? undefined : ''} style={{ padding: '0.2rem 0.35rem 0 0' }}>{cl.note || '—'}</td>
                                                                  <td data-cell="end" style={{ padding: '0.2rem 0.35rem 0 0' }}>{cl.date}</td>
                                                                  <td data-cell="whole" style={{ padding: '0.2rem 0' }}>
                                                                    <button type="button" onClick={(e) => { e.stopPropagation(); openCostLineForm(l.id, cl) }} style={{ marginRight: '0.2rem', padding: '0.1rem 0.3rem', fontSize: '0.7rem' }}>Edit</button>
                                                                    <button type="button" onClick={(e) => { e.stopPropagation(); deleteCostLine(cl) }} style={{ padding: '0.1rem 0.3rem', fontSize: '0.7rem', color: 'var(--text-red-700)' }}>Delete</button>
                                                                  </td>
                                                                </tr>
                                                              ))}
                                                            </tbody>
                                                          </table>
                                                        </div>
                                                      )}
                                                    </div>
                                                  </td>
                                                  <td data-cell="whole" style={{ padding: '0.5rem' }}>
                                                    <button
                                                      type="button"
                                                      onClick={(e) => {
                                                        e.stopPropagation()
                                                        openLicenseForm(undefined, l)
                                                      }}
                                                      style={{ marginRight: '0.35rem', padding: '0.2rem 0.4rem', fontSize: '0.75rem' }}
                                                    >
                                                      Edit
                                                    </button>
                                                    <button
                                                      type="button"
                                                      onClick={(e) => {
                                                        e.stopPropagation()
                                                        deleteLicense(l)
                                                      }}
                                                      style={{ padding: '0.2rem 0.4rem', fontSize: '0.75rem', color: 'var(--text-red-700)' }}
                                                    >
                                                      Delete
                                                    </button>
                                                  </td>
                                                </tr>
                                              </Fragment>
                                            )
                                          })}
                                        </tbody>
                                      </table>
                                    )}
                                  </div>
                                  {(() => {
                                    const goalUserId = users.find((u) => u.name === personName)?.id
                                    if (!goalUserId || personLicenses.length === 0) return null
                                    const held = personLicenses.map((l) => parseLicenseType(l.license_type, l.date_of_expiry))
                                    const lines = targetLines(held, targetsByUser[goalUserId] ?? [])
                                    if (lines.length === 0) return null
                                    return (
                                      <div data-testid="licenses-goals" style={{ display: 'grid', gap: 6, fontSize: '0.8125rem' }}>
                                        <div style={{ fontWeight: 600 }}>Goals</div>
                                        {lines.map((line) => (
                                          <div key={line.trade} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }} data-testid={`licenses-goal-${line.trade}`}>
                                            <span style={{ fontWeight: 600, minWidth: 72 }}>{TRADE_LABEL[line.trade]}</span>
                                            <span>{line.toward}</span>
                                            <span style={{ color: 'var(--text-muted)' }}>· {line.before}</span>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation()
                                                setTargetEditing({ userId: goalUserId, personName, trade: line.trade })
                                              }}
                                              style={{ padding: '0.2rem 0.4rem', fontSize: '0.75rem' }}
                                            >
                                              {line.button}
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    )
                                  })()}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })
                  })()}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {targetEditing ? (
        <LicenseTargetWindow
          personName={targetEditing.personName}
          userId={targetEditing.userId}
          trade={targetEditing.trade}
          holds={(() => {
            const inTrade = licenses.filter((l) => l.person_name === targetEditing.personName).map((l) => parseLicenseType(l.license_type, l.date_of_expiry)).filter((l) => l.trade === targetEditing.trade && l.cls)
            return inTrade.length ? inTrade.reduce((a, b) => (rankOf(b) > rankOf(a) ? b : a)) : null
          })()}
          current={(targetsByUser[targetEditing.userId] ?? []).find((t) => t.trade === targetEditing.trade) ?? null}
          onClose={() => setTargetEditing(null)}
          onSaved={(saved) => {
            const id = targetEditing.userId
            setTargetEditing(null)
            setTargetsByUser((prev) => ({ ...prev, [id]: [...(prev[id] ?? []).filter((t) => t.trade !== saved.trade), saved] }))
          }}
        />
      ) : null}

      {hoursLogPersonName && (
        <PersonLicenseHoursLogModal
          personName={hoursLogPersonName}
          userId={users.find((u) => u.name === hoursLogPersonName)?.id ?? null}
          onClose={() => setHoursLogPersonName(null)}
        />
      )}

      {licenseFormOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 710, paddingTop: 'var(--app-top-chrome, 0px)', ...(narrow ? PHONE_WINDOW_GROUND : null) }}>
          <div role="dialog" data-pay-window aria-modal="true" style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, minWidth: 320, ...(narrow ? PHONE_WINDOW : null) }}>
            <h2 style={{ marginTop: 0 }}>{editingLicense ? 'Edit license' : 'Add license'}</h2>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Person *</label>
              <select value={licensePersonName} onChange={(e) => setLicensePersonName(e.target.value)} disabled={!!editingLicense} style={{ width: '100%', padding: '0.5rem', boxSizing: narrow ? 'border-box' : undefined }}>
                <option value="">— Select —</option>
                {[...new Set([...people.map((p) => p.name), ...users.map((u) => u.name)])].filter(Boolean).sort((a, b) => (a ?? '').localeCompare(b ?? '')).map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: 4 }}>License and # *</label>
              <input type="text" value={licenseType} onChange={(e) => setLicenseType(e.target.value)} placeholder="e.g. Master Plumber" style={{ width: '100%', padding: '0.5rem', boxSizing: narrow ? 'border-box' : undefined }} />
            </div>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Note</label>
              <input type="text" value={licenseNote} onChange={(e) => setLicenseNote(e.target.value)} placeholder="Optional" style={{ width: '100%', padding: '0.5rem', boxSizing: narrow ? 'border-box' : undefined }} />
            </div>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Date of Expiry *</label>
              <input type="date" value={licenseDateOfExpiry} onChange={(e) => setLicenseDateOfExpiry(e.target.value)} style={{ width: '100%', padding: '0.5rem', boxSizing: narrow ? 'border-box' : undefined }} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={upsertLicense} style={{ padding: '0.5rem 1rem' }}>Save</button>
              <button type="button" onClick={closeLicenseForm} style={{ padding: '0.5rem 1rem' }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {costLineFormOpen && costLineLicenseId && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 710, paddingTop: 'var(--app-top-chrome, 0px)', ...(narrow ? PHONE_WINDOW_GROUND : null) }}>
          <div role="dialog" data-pay-window aria-modal="true" style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, minWidth: 320, ...(narrow ? PHONE_WINDOW : null) }}>
            <h2 style={{ marginTop: 0 }}>{editingCostLine ? 'Edit cost line' : 'Add cost line'}</h2>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Amount ($) *</label>
              <input type="number" min={0} step={0.01} value={costLineAmount} onChange={(e) => setCostLineAmount(e.target.value)} style={{ width: '100%', padding: '0.5rem', boxSizing: narrow ? 'border-box' : undefined }} />
            </div>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Note</label>
              <input type="text" value={costLineNote} onChange={(e) => setCostLineNote(e.target.value)} placeholder="Optional" style={{ width: '100%', padding: '0.5rem', boxSizing: narrow ? 'border-box' : undefined }} />
            </div>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Date *</label>
              <input type="date" value={costLineDate} onChange={(e) => setCostLineDate(e.target.value)} style={{ width: '100%', padding: '0.5rem', boxSizing: narrow ? 'border-box' : undefined }} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  const amt = parseFloat(costLineAmount)
                  if (isNaN(amt) || amt < 0) {
                    setLicensesError('Enter a valid amount')
                    return
                  }
                  if (!costLineDate) {
                    setLicensesError('Date is required')
                    return
                  }
                  if (editingCostLine) {
                    updateCostLine(editingCostLine, amt, costLineNote, costLineDate)
                  } else {
                    addCostLine(costLineLicenseId, amt, costLineNote, costLineDate)
                  }
                }}
                style={{ padding: '0.5rem 1rem' }}
              >
                Save
              </button>
              <button type="button" onClick={closeCostLineForm} style={{ padding: '0.5rem 1rem' }}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
