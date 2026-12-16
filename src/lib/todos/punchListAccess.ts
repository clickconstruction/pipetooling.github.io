import type { UserRole } from '../../types/userRole'

/**
 * The Punch list (`/punch-list`) shows the planning board from `to-dos/` to dev and
 * master_technician. The gear menu and page use this gate. A refused link lands on Today.
 * Keep the picks table's RLS aligned with these roles.
 */
export function canOpenPunchList(role: UserRole | null | undefined): boolean {
  return role === 'dev' || role === 'master_technician'
}

export const PUNCH_LIST_PATH = '/punch-list'
