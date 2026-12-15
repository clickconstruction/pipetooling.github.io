import { AstraPickup } from './AstraPickup'
import { useMemo } from 'react'
import { Activity, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { astraLine, checkerWords, needsAstra } from '../../lib/bids/astraFleet'
import { useAstraFleet } from '../../hooks/useAstraFleet'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { AstraSurface } from './AstraSurface'
import { AstraWorkload } from './AstraWorkload'
import { BTN, CARD, MUTED, TWIN_VIOLET } from './twinConsoleStyles'
const flex = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '.65rem',
} as const

export function useAstraSurface(
  id: string | undefined,
  role: string | null | undefined,
  enabled: boolean,
  bids: ReadonlyMap<string, BidWithBuilder>,
  users: ReadonlyArray<{ id: string; name?: string | null }>,
  show: (bid: BidWithBuilder) => void,
): AstraSurface | null {
  const {
    fleet: f,
    refresh,
    error,
    identity,
  } = useAstraFleet(id, role, enabled)
  return useMemo(() => {
    if (!identity) return null
    const open = (key: string) => {
      const bid = bids.get(key)
      if (bid) show(bid)
    }
    if (!f) {
      if (!error || role !== 'dev') return null
      const retry = (
        <button type="button" style={BTN} onClick={() => void refresh()}>
          Astra status unavailable · Retry
        </button>
      )
      return {
        line: () => null,
        open,
        board: retry,
        console: retry,
        summary: null,
      }
    }
    const byId = new Map(f.rows.map((r) => [r.id, r]))
    const props = {
      fleet: f,
      open,
      refresh,
      bids,
      names: new Map(users.map((u) => [u.id, u.name ?? ''])),
      ops: role === 'dev',
    }
    const count = f.rows.filter((r) => r.mine && needsAstra(r)).length
    const view = <AstraWorkload {...props} />
    return {
      fleet: f,
      identity,
      viewer: id ? { id, ops: role === 'dev' } : undefined,
      refresh,
      open,
      row: (key: string) => byId.get(key),
      line: (key: string) => {
        const row = byId.get(key)
        return row ? astraLine(f, row) : null
      },
      board: view,
      console: view,
      summary: (
        <>
          <AstraPickup key={identity} role={role} fleet={f} refresh={refresh} />
          {f.rows.length ? (
            <Link
              to="/bids?tab=robot-board"
              style={{
                ...CARD,
                ...flex,
                fontSize: '.85rem',
                color: 'var(--text)',
                textDecoration: 'none',
                padding: '.65rem .85rem',
              }}
            >
              <Activity size={17} color={TWIN_VIOLET} />
              <b>Astra</b>
              <span>
                {f.busy ? '1 working' : '0 working'} · {f.queued} queued
              </span>
              {count > 0 && (
                <b style={{ color: 'var(--text-amber-700)' }}>
                  {count} {count === 1 ? 'needs' : 'need'} you
                </b>
              )}
              <span style={MUTED}>{checkerWords(f)}</span>
              <span style={{ ...flex, marginLeft: 'auto' }}>
                Robot Board <ArrowRight size={15} />
              </span>
            </Link>
          ) : null}
        </>
      ),
    }
  }, [f, refresh, id, identity, error, role, bids, users, show])
}
