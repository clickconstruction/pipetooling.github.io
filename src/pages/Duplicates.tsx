import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { isEstimatorOrDev } from '../lib/doorRoles'
import { useAuth } from '../hooks/useAuth'
import { Database } from '../types/database'
import { loadWholePartPricesCatalog, loadWholePartsCatalog } from '../lib/materials/partsCatalog'
import { buildDuplicateGroups, isExactGroup } from '../lib/materials/duplicateParts'
import { duplicatePartsEmptyWords } from '../lib/materials/duplicatePartsEmptyWords'
import { EmptyState } from '../components/EmptyState'
import { formatErrorMessage } from '../utils/errorHandling'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../lib/deadPress'
import { useConfirmDialog } from '../contexts/ConfirmDialogContext'
import { sameModelGroups } from '../lib/materials/partMatch'
import { addMergeCounts, allCalledDistinct, callDistinct, loadDistinctPairs, mergeAsk, mergeOutcome, mergeParts, NO_MERGE_COUNTS } from '../lib/materials/mergeParts'
import { Money } from '../components/Money'

type MaterialPart = Database['public']['Tables']['material_parts']['Row']
type UserRole = 'dev' | 'master_technician' | 'assistant' | 'estimator'

interface PartType {
  id: string
  name: string
  service_type_id: string
}
interface ServiceType {
  id: string
  name: string
}

export default function Duplicates() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [myRole, setMyRole] = useState<UserRole | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [parts, setParts] = useState<MaterialPart[]>([])
  const [partTypes, setPartTypes] = useState<PartType[]>([])
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([])
  const [bestPriceByPartId, setBestPriceByPartId] = useState<Record<string, { price: number; supplyHouseName: string }>>({})
  const [deleteConfirmPart, setDeleteConfirmPart] = useState<MaterialPart | null>(null)
  const [deleteConfirmName, setDeleteConfirmName] = useState('')
  const [deleting, setDeleting] = useState(false)
  // Exact-name matches by default (v2.2903, J29-F2): near-matches (80%+ similar, every
  // number in the name equal) are opt-in, so a size family never reads as "duplicates".
  const [showNearMatches, setShowNearMatches] = useState(false)
  const [selectedServiceTypeIds, setSelectedServiceTypeIds] = useState<Set<string>>(new Set())
  // Punch list #308 (PR 8): copies found by their model number, a merge in place of a delete, and
  // the pairs a person said are not the same.
  const confirmDialog = useConfirmDialog()
  const [byModel, setByModel] = useState(false)
  const [distinctPairs, setDistinctPairs] = useState<Set<string>>(new Set())
  const [reloadTick, setReloadTick] = useState(0)
  const [working, setWorking] = useState(false)
  const [outcome, setOutcome] = useState<string | null>(null)

  const duplicateGroups = useMemo(() => {
    const groups = byModel
      ? sameModelGroups(parts.filter((p) => !p.is_robot)).map((g) => g.parts)
      : buildDuplicateGroups(parts, showNearMatches ? 'near' : 'exact')
    return groups.filter((g) => !allCalledDistinct(g.map((p) => p.id), distinctPairs))
  }, [parts, showNearMatches, byModel, distinctPairs])

  useEffect(() => {
    if (!user?.id) return
    supabase
      .from('users')
      .select('role')
      .eq('id', user.id)
      .single()
      .then(({ data }) => setMyRole((data as { role: UserRole } | null)?.role ?? null))
  }, [user?.id])

  useEffect(() => {
    // Punch list #188 row 75 (v2.6766): merging duplicate parts is catalog work, so an estimator opens the page with a dev.
    if (!isEstimatorOrDev(myRole)) {
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    // Parts (1,800+) and prices (2,100+) are both past PostgREST's silent
    // 1,000-row cap, so both load paged (v2.2755) — a truncated list here hid
    // the very duplicates this page exists to find.
    const asResult = <T,>(p: Promise<T[]>) =>
      p.then((data) => ({ data, error: null as { message: string } | null })).catch((e: unknown) => ({
        data: null as T[] | null,
        error: { message: formatErrorMessage(e) },
      }))
    Promise.all([
      asResult(loadWholePartsCatalog<MaterialPart>(supabase)),
      supabase.from('part_types').select('id, name, service_type_id'),
      supabase.from('service_types').select('id, name').eq('billing_only', false),
      asResult(
        loadWholePartPricesCatalog<{ part_id: string; price: number; supply_houses: { name: string } | null }>(
          supabase,
          'part_id, price, supply_houses(name)',
        ),
      ),
    ]).then(([partsRes, ptRes, stRes, pricesRes]) => {
      if (cancelled) return
      if (partsRes.error) {
        setError(partsRes.error.message)
        setLoading(false)
        return
      }
      setParts((partsRes.data as MaterialPart[]) ?? [])
      setPartTypes((ptRes.data as PartType[]) ?? [])
      setServiceTypes((stRes.data as ServiceType[]) ?? [])

      // Build best price map (first/lowest price per part)
      const bestByPart: Record<string, { price: number; supplyHouseName: string }> = {}
      for (const row of (pricesRes.data ?? []) as { part_id: string; price: number; supply_houses: { name: string } | null }[]) {
        if (!bestByPart[row.part_id]) {
          bestByPart[row.part_id] = {
            price: row.price,
            supplyHouseName: row.supply_houses?.name ?? '—',
          }
        }
      }
      setBestPriceByPartId(bestByPart)
      setLoading(false)
    })
    void loadDistinctPairs(supabase).then((pairs) => {
      if (!cancelled) setDistinctPairs(pairs)
    })
    return () => { cancelled = true }
  }, [myRole, reloadTick])

  /** Keep this one: every other part of the group goes into it, one merge at a time. A merge that fails stops the rest and says why. */
  async function handleKeep(keep: MaterialPart, group: MaterialPart[]) {
    const others = group.filter((p) => p.id !== keep.id)
    if (others.length === 0) return
    if (!(await confirmDialog({ ...mergeAsk(keep.name, others.map((p) => p.name)), danger: true }))) return
    setWorking(true)
    setError(null)
    setOutcome(null)
    let counts = NO_MERGE_COUNTS
    let merged = 0
    for (const other of others) {
      const res = await mergeParts(supabase, keep.id, other.id)
      if (!res.ok) {
        setError(`“${other.name}” was not merged: ${res.error}`)
        break
      }
      counts = addMergeCounts(counts, res.counts)
      merged += 1
    }
    if (merged > 0) setOutcome(mergeOutcome(keep.name, merged, counts))
    setWorking(false)
    setReloadTick((n) => n + 1)
  }

  async function handleNotTheSame(group: MaterialPart[]) {
    if (!(await confirmDialog({
      title: `Mark all ${group.length} parts as different?`,
      message: 'These parts will no longer be suggested as duplicates of each other. No parts will be deleted.',
      confirmLabel: `Mark all ${group.length} different`,
      cancelIsSafe: true,
    }))) return
    setWorking(true)
    setError(null)
    const { error: why } = await callDistinct(supabase, group.map((p) => p.id))
    if (why) setError(why)
    else setDistinctPairs(await loadDistinctPairs(supabase))
    setWorking(false)
  }

  async function handleDelete() {
    if (!deleteConfirmPart) return
    if (deleteConfirmName.trim() !== deleteConfirmPart.name.trim()) {
      setError('Type the part name exactly to confirm deletion.')
      return
    }
    setDeleting(true)
    setError(null)
    const { error: err } = await supabase.from('material_parts').delete().eq('id', deleteConfirmPart.id)
    setDeleting(false)
    if (err) {
      const msg =
        (err as { code?: string }).code === '23503'
          ? 'Cannot delete because this part is referenced in assemblies, purchase orders, or prices. Remove those references first.'
          : err.message
      setError(msg)
      return
    }
    setDeleteConfirmPart(null)
    setDeleteConfirmName('')
    setParts((prev) => prev.filter((p) => p.id !== deleteConfirmPart.id))
  }

  useEffect(() => {
    if (myRole && !isEstimatorOrDev(myRole)) {
      navigate('/settings', { replace: true })
    }
  }, [myRole, navigate])

  if (!isEstimatorOrDev(myRole) && myRole !== null) {
    return null
  }

  if (!isEstimatorOrDev(myRole)) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading…</div>
  }

  const partTypeMap = Object.fromEntries(partTypes.map((pt) => [pt.id, pt]))
  const serviceTypeMap = Object.fromEntries(serviceTypes.map((st) => [st.id, st]))

  return (
    <div style={{ padding: '2rem', maxWidth: 900 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
        <h1 style={{ margin: 0 }}>Duplicate Materials</h1>
        <Link to="/materials" style={{ fontSize: '0.875rem', color: 'var(--text-blue-500)' }}>
          ← Back to Materials
        </Link>
      </div>

      <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
        {byModel
          ? 'Parts whose names carry the same model number are grouped below, however the number is dashed or spaced, and only when their sizes agree. Press Keep this one on the part that should stay: the others are merged into it, with their prices, assemblies and takeoff lines.'
          : showNearMatches
            ? 'Parts whose names are the same or 80%+ similar are grouped below — but only when every number in the name (sizes, lengths, model numbers) agrees, so a 1/2" fitting never pairs with the 3/4". Press Keep this one on the part that should stay, or delete a copy nothing points at.'
            : 'Parts with the same name (ignoring case and spacing) are grouped below. Press Keep this one on the part that should stay, or delete a copy nothing points at.'}
      </p>

      {!loading && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
          <span role="tablist" aria-label="How copies are found" style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 999, overflow: 'hidden', fontSize: '0.875rem' }}>
            <button type="button" role="tab" aria-selected={!byModel} onClick={() => setByModel(false)} style={{ padding: '0.3rem 0.8rem', border: 'none', cursor: 'pointer', background: !byModel ? 'var(--text-strong)' : 'var(--surface)', color: !byModel ? 'var(--surface)' : 'var(--text-base)' }}>
              Same name
            </button>
            <button type="button" role="tab" aria-selected={byModel} onClick={() => setByModel(true)} style={{ padding: '0.3rem 0.8rem', border: 'none', cursor: 'pointer', background: byModel ? 'var(--text-strong)' : 'var(--surface)', color: byModel ? 'var(--surface)' : 'var(--text-base)' }}>
              Same model number
            </button>
          </span>
          {!byModel ? (
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-700)' }}>
              <input
                type="checkbox"
                checked={showNearMatches}
                onChange={(e) => setShowNearMatches(e.target.checked)}
              />
              Show near-matches (80%+ similar, same numbers)
            </label>
          ) : null}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', fontSize: '0.875rem', color: 'var(--text-700)' }}>
            <span>Only show service types:</span>
            {serviceTypes.map((st) => (
              <label key={st.id} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={selectedServiceTypeIds.has(st.id)}
                  onChange={(e) => {
                    setSelectedServiceTypeIds((prev) => {
                      const next = new Set(prev)
                      if (e.target.checked) next.add(st.id)
                      else next.delete(st.id)
                      return next
                    })
                  }}
                />
                {st.name}
              </label>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div style={{ marginBottom: '1rem', padding: '0.75rem', background: 'var(--bg-red-100)', color: 'var(--text-red-800)', borderRadius: 4, fontSize: '0.875rem' }}>
          {error}
        </div>
      )}

      {outcome && (
        <div role="status" data-testid="duplicates-merge-outcome" style={{ marginBottom: '1rem', padding: '0.75rem', background: 'var(--bg-green-100)', borderRadius: 4, fontSize: '0.875rem' }}>
          {outcome}
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>Loading…</p>
      ) : duplicateGroups.length === 0 ? (
        byModel ? (
          <EmptyState main="Nothing waiting on a merge." tail="No two parts carry the same model number." />
        ) : (
          <EmptyState {...duplicatePartsEmptyWords(showNearMatches, () => setShowNearMatches(true))} />
        )
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {(() => {
            let filtered = duplicateGroups
            if (selectedServiceTypeIds.size > 0) {
              filtered = filtered.filter((group) =>
                group.some((p) => selectedServiceTypeIds.has(p.service_type_id))
              )
            }
            return filtered.map((group, idx) => (
            <div
              key={idx}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 8,
                overflow: 'hidden',
                background: 'var(--surface)',
              }}
            >
              <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)', fontWeight: 500, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <span>{byModel ? `${group.length} with the same model number` : isExactGroup(group) ? `${group.length} with the same name` : `${group.length} near-matches`}</span>
                <button
                  type="button"
                  disabled={working}
                  onClick={() => void handleNotTheSame(group)}
                  title="These are different parts. They are not offered together again."
                  style={{ border: 'none', background: 'none', color: 'var(--text-link)', cursor: working ? 'wait' : 'pointer', padding: 0, fontSize: '0.8125rem', fontWeight: 400 }}
                >
                  Not the same part
                </button>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                <thead style={{ background: 'var(--bg-muted)' }}>
                  <tr>
                    <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left', borderBottom: '1px solid var(--border)' }}>Name</th>
                    <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left', borderBottom: '1px solid var(--border)' }}>Manufacturer</th>
                    <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left', borderBottom: '1px solid var(--border)' }}>Part Type</th>
                    <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left', borderBottom: '1px solid var(--border)' }}>Service Type</th>
                    <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right', borderBottom: '1px solid var(--border)' }}>Best Price</th>
                    <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left', borderBottom: '1px solid var(--border)' }}>Supply House</th>
                    <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right', borderBottom: '1px solid var(--border)' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {group.map((part) => {
                    const best = bestPriceByPartId[part.id]
                    return (
                    <tr key={part.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '0.5rem 0.75rem' }}>{part.name}</td>
                      <td style={{ padding: '0.5rem 0.75rem' }}>{part.manufacturer ?? '—'}</td>
                      <td style={{ padding: '0.5rem 0.75rem' }}>{(part.part_type_id ? partTypeMap[part.part_type_id]?.name : null) ?? '—'}</td>
                      <td style={{ padding: '0.5rem 0.75rem' }}>{serviceTypeMap[part.service_type_id]?.name ?? '—'}</td>
                      <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{best ? <Money amount={best.price} /> : '—'}</td>
                      <td style={{ padding: '0.5rem 0.75rem' }}>{best?.supplyHouseName ?? '—'}</td>
                      <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          disabled={working}
                          onClick={() => void handleKeep(part, group)}
                          title="Merge the other parts of this group into this one"
                          style={{ marginRight: '0.4rem', padding: '0.25rem 0.5rem', background: working ? DEAD_PRESS_FILL : '#2563eb', color: working ? DEAD_PRESS_TEXT : 'white', border: 'none', borderRadius: 4, cursor: working ? 'wait' : 'pointer', fontSize: '0.8125rem', fontWeight: 600 }}
                        >
                          Keep this one
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteConfirmPart(part)
                            setDeleteConfirmName('')
                            setError(null)
                          }}
                          style={{ padding: '0.25rem 0.5rem', background: 'var(--bg-red-100)', color: 'var(--text-red-800)', border: '1px solid var(--border-red)', borderRadius: 4, cursor: 'pointer', fontSize: '0.8125rem' }}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>
            ))
          })()}
        </div>
      )}

      {deleteConfirmPart && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, paddingTop: 'var(--app-top-chrome, 0px)' }}>
          <div role="dialog" aria-modal="true" style={{ background: 'var(--surface)', padding: '1.5rem', borderRadius: 8, maxWidth: 400, width: '90%' }}>
            <h3 style={{ margin: '0 0 1rem', color: 'var(--text-red-700)' }}>Delete material</h3>
            <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-700)' }}>
              Type <strong>{deleteConfirmPart.name}</strong> to confirm. All prices for this part will also be removed.
            </p>
            <input
              type="text"
              value={deleteConfirmName}
              onChange={(e) => {
                setDeleteConfirmName(e.target.value)
                setError(null)
              }}
              placeholder={deleteConfirmPart.name}
              style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, marginBottom: '1rem' }}
              autoFocus
            />
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmPart(null)
                  setDeleteConfirmName('')
                  setError(null)
                }}
                style={{ padding: '0.5rem 1rem', background: 'var(--bg-muted)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleteConfirmName.trim() !== deleteConfirmPart.name.trim() || deleting}
                style={{
                  padding: '0.5rem 1rem',
                  background: deleteConfirmName.trim() === deleteConfirmPart.name.trim() && !deleting ? '#dc2626' : DEAD_PRESS_FILL,
                  color: deleteConfirmName.trim() === deleteConfirmPart.name.trim() && !deleting ? 'white' : DEAD_PRESS_TEXT,
                  border: 'none',
                  borderRadius: 4,
                  cursor: deleteConfirmName.trim() === deleteConfirmPart.name.trim() && !deleting ? 'pointer' : 'not-allowed',
                }}
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
