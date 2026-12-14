import type { ReactNode } from 'react'
import { ThemeProvider } from '../../src/contexts/ThemeContext'
import { ToastProvider } from '../../src/contexts/ToastContext'
import { ConfirmDialogProvider } from '../../src/contexts/ConfirmDialogContext'
import { ChecklistAddModalProvider } from '../../src/contexts/ChecklistAddModalContext'
import { DispatchTaskModalProvider } from '../../src/contexts/DispatchTaskModalContext'
import { EstimatorTaskModalProvider } from '../../src/contexts/EstimatorTaskModalContext'
import { NewCustomerModalProvider } from '../../src/contexts/NewCustomerModalContext'
import { NewProjectModalProvider } from '../../src/contexts/NewProjectModalContext'
import { EditCustomerModalProvider } from '../../src/contexts/EditCustomerModalContext'
import { EditProjectModalProvider } from '../../src/contexts/EditProjectModalContext'
import { PayCalendarModalProvider } from '../../src/contexts/PayCalendarModalContext'
import { BillCustomerModalProvider } from '../../src/contexts/BillCustomerModalContext'
import { TestReportModalProvider } from '../../src/contexts/TestReportModalContext'
import { JobDetailOpenerBridgeProvider } from '../../src/contexts/JobDetailOpenerBridgeContext'
import { JobFormModalProvider } from '../../src/contexts/JobFormModalContext'
import { BidPreviewModalProvider } from '../../src/contexts/BidPreviewModalContext'
import { DailyGoalsGateProvider } from '../../src/contexts/DailyGoalsGateContext'
import { JobsListCacheProvider } from '../../src/contexts/JobsListCacheContext'
import { UpdateFocusOpenerBridgeProvider } from '../../src/contexts/UpdateFocusOpenerBridgeContext'
import { JobDetailModalProvider } from '../../src/contexts/JobDetailModalContext'
import { CustomerProfileModalProvider } from '../../src/contexts/CustomerProfileModalContext'
import { JobHoursStoryModalProvider } from '../../src/contexts/JobHoursStoryModalContext'
import { UserReviewModalProvider } from '../../src/contexts/UserReviewModalContext'
import { PersonDeskProvider } from '../../src/contexts/PersonDeskContext'
export function Providers({ children }: { children: ReactNode }) {
  return [
    ThemeProvider,
    ToastProvider,
    ConfirmDialogProvider,
    ChecklistAddModalProvider,
    DispatchTaskModalProvider,
    EstimatorTaskModalProvider,
    NewCustomerModalProvider,
    NewProjectModalProvider,
    EditCustomerModalProvider,
    EditProjectModalProvider,
    PayCalendarModalProvider,
    BillCustomerModalProvider,
    TestReportModalProvider,
    JobDetailOpenerBridgeProvider,
    JobFormModalProvider,
    BidPreviewModalProvider,
    DailyGoalsGateProvider,
    JobsListCacheProvider,
    UpdateFocusOpenerBridgeProvider,
    JobDetailModalProvider,
    CustomerProfileModalProvider,
    JobHoursStoryModalProvider,
    UserReviewModalProvider,
    PersonDeskProvider,
  ].reduceRight<ReactNode>((child, Provider) => <Provider>{child}</Provider>, children)
}
