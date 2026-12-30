import { AstraPickup } from './AstraPickup'
import { useMemo } from 'react'
import { astraLine } from '../../lib/bids/astraFleet'
import { useAstraFleet } from '../../hooks/useAstraFleet'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { AstraSurface } from './AstraSurface'
import { readFailure, type ReadState } from '../../lib/bids/aiBoardReads'
import { AstraWorkload } from './AstraWorkload'
import { BTN } from './twinConsoleStyles'

/** The surface is null while there is nothing to draw, a failed read included. `read` says which of the two it is. */
export function useAstraSurface(
  id: string | undefined,
  role: string | null | undefined,
  enabled: boolean,
  bids: ReadonlyMap<string, BidWithBuilder>,
  users: ReadonlyArray<{ id: string; name?: string | null }>,
  show: (bid: BidWithBuilder) => void,
): { surface: AstraSurface | null; read: ReadState; refresh: () => Promise<void> } {
  const {
    fleet: f,
    refresh,
    read,
    identity,
  } = useAstraFleet(id, role, enabled)
  const failed = !!readFailure(read)
  const surface = useMemo<AstraSurface | null>(() => {
    if (!identity) return null
    const open = (key: string) => {
      const bid = bids.get(key)
      if (bid) show(bid)
    }
    if (!f) {
      if (!failed || role !== 'dev') return null
      const retry = (
        <button type="button" style={BTN} onClick={() => void refresh()}>
          Astra status unavailable · Retry
        </button>
      )
      return {
        refresh,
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
    const view = <AstraWorkload {...props} />
    return {
      fleet: f,
      identity,
      refresh,
      open,
      row: (key: string) => byId.get(key),
      line: (key: string) => {
        const row = byId.get(key)
        return row ? astraLine(f, row) : null
      },
      board: view,
      console: view,
      summary: <AstraPickup key={identity} role={role} fleet={f} refresh={refresh} />,
    }
  }, [f, refresh, identity, failed, role, bids, users, show])
  return { surface, read, refresh }
}
