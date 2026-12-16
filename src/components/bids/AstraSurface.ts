import { createContext } from 'react'
import type { ReactNode } from 'react'
import type { RobotLine } from '../../lib/bids/robotLine'

// The host supplies a single, already permission-scoped snapshot. Without a
// provider the existing robot layer and every existing action stay in control.
export interface AstraSurface {
  fleet?: import('../../lib/bids/astraFleet').AstraFleet
  identity?: string
  viewer?: { id: string; ops: boolean }
  refresh?: () => void
  row?: (id: string) => import('../../lib/bids/astraFleet').AstraRow | undefined
  line: (id: string) => RobotLine | null
  open: (id: string) => void
  board: ReactNode
  console: ReactNode
  summary: ReactNode
}
export const AstraSurfaceContext = createContext<AstraSurface | null>(null)
