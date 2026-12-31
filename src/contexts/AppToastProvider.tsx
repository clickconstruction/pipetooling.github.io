import type { ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { isDashboardRecentReportsRole } from '../lib/dashboardRecentReports'
import { ToastProvider } from './ToastContext'

/** Report notices can outlive the Dashboard route, including on the sign-in and Away screens. */
export function AppToastProvider({ children }: { children: ReactNode }) {
  const { user, role, archivedCaller } = useAuth()
  const reportViewerId = user && !archivedCaller && isDashboardRecentReportsRole(role) ? user.id : null
  return <ToastProvider reportViewerId={reportViewerId}>{children}</ToastProvider>
}
