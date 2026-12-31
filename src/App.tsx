import { useEffect, useState, lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import { useAppHealth } from './hooks/useAppHealth'
import { AUTH_GATE_SLOW_AFTER_MS, AUTH_GATE_SLOW_WORDS, gateHoldsFor } from './lib/appHealth'
import { supabase } from './lib/supabase'
import { landSignInLink, signInLinkTokens } from './lib/signInLinkLanding'
import { holdUnsavedWork } from './lib/unsavedWork'
import Layout from './components/Layout'
import { IndexLanding } from './components/IndexLanding'
import { indexLandingPath } from './lib/devBridgeLanding'
import { helpGuideAddressFromSlugPath } from './lib/helpGuideUrlParam'
import SignIn from './pages/SignIn'
import Away from './pages/Away'
import DevLogin from './pages/DevLogin'
import BodyScrollLockSentinel from './components/BodyScrollLockSentinel'
import ResetPassword from './pages/ResetPassword'
import ResetPasswordConfirm from './pages/ResetPasswordConfirm'
import AcceptInvite from './pages/AcceptInvite'
const Customers = lazy(() => import('./pages/Customers'))
const CustomerDetail = lazy(() => import('./pages/CustomerDetail'))
const GcMarginReport = lazy(() => import('./pages/GcMarginReport'))
const InKind = lazy(() => import('./pages/InKind'))
const DevelopmentPage = lazy(() => import('./pages/DevelopmentPage'))
const Projects = lazy(() => import('./pages/Projects'))
const ProjectEditGate = lazy(() => import('./pages/ProjectEditGate'))
const ProjectNewGate = lazy(() => import('./pages/ProjectNewGate'))
const Workflow = lazy(() => import('./pages/Workflow'))
const Settings = lazy(() => import('./pages/Settings'))
const Help = lazy(() => import('./pages/Help'))
const Calendar = lazy(() => import('./pages/Calendar'))
const Map = lazy(() => import('./pages/Map'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const DispatchMode = lazy(() => import('./pages/DispatchMode'))
const JobModeTabs = lazy(() => import('./pages/JobModeTabs'))
const Templates = lazy(() => import('./pages/Templates'))
const People = lazy(() => import('./pages/People'))
const EstimatorJobs = lazy(() => import('./pages/EstimatorJobs'))
const Jobs = lazy(() => import('./pages/Jobs'))
const JobsAccountsReceivable = lazy(() => import('./pages/JobsAccountsReceivable'))
const LegalDeskPage = lazy(() => import('./pages/LegalDeskPage'))
const LienDeskPage = lazy(() => import('./pages/LienDeskPage'))
// The Projects board (punch list #242): every working project as one picture, beside the Pipeline's Forecast.
const ProjectsBoard = lazy(() => import('./pages/ProjectsBoard'))
const Banking = lazy(() => import('./pages/Banking'))
const Materials = lazy(() => import('./pages/Materials'))
const Quickfill = lazy(() => import('./pages/Quickfill'))
const Bridge = lazy(() => import('./pages/Bridge'))
const Scoreboard = lazy(() => import('./pages/Scoreboard'))
const Console = lazy(() => import('./pages/Console'))
const GcProjects = lazy(() => import('./pages/GcProjects'))
const Messages = lazy(() => import('./pages/Messages'))
const Training = lazy(() => import('./pages/Training'))
const Moneyfill = lazy(() => import('./pages/Moneyfill'))
const Partnerships = lazy(() => import('./pages/Partnerships'))
const Bids = lazy(() => import('./pages/Bids'))
const Prospects = lazy(() => import('./pages/Prospects'))
const Duplicates = lazy(() => import('./pages/Duplicates'))
const Checklist = lazy(() => import('./pages/Checklist'))
const Roadmap = lazy(() => import('./pages/Roadmap'))
const PunchList = lazy(() => import('./pages/PunchList'))
const JobTally = lazy(() => import('./pages/JobTally'))
// #319 (v2.6981), the First look spike: the desk that makes a look's link. The customer's page is with the public pages below.
const FirstLooks = lazy(() => import('./pages/FirstLooks'))
const BillsSent = lazy(() => import('./pages/BillsSent'))
const FirstLookRead = lazy(() => import('./pages/FirstLookRead'))
const MachineCode = lazy(() => import('./pages/MachineCode'))
const ScheduleDispatch = lazy(() => import('./pages/ScheduleDispatch'))
const Estimates = lazy(() => import('./pages/Estimates'))
const Documents = lazy(() => import('./pages/Documents'))
const EstimateAcceptStaffPreview = lazy(() => import('./pages/EstimateAcceptStaffPreview'))
/**
 * The pages someone opens from a link with no sign-in (v2.8327). Each is a chunk of its own, held through
 * `lazyWindow` and drawn inside `PublicPage`, so a customer's pay link no longer downloads the estimate, the
 * portals and the law firm's page with it. `ON_DEMAND_PAGES` in `src/lib/entryGraph.ts` lists them, and a
 * plain `import X from './pages/X'` here fails `entryGraph.repo.test.ts` with the chain that did it.
 */
const EstimateAccept = lazyWindow(() => import('./pages/EstimateAccept'))
const EstimatePublicTerms = lazyWindow(() => import('./pages/EstimatePublicTerms'))
const HazmatNoticePublic = lazyWindow(() => import('./pages/HazmatNoticePublic'))
const CustomerPortal = lazyWindow(() => import('./pages/CustomerPortal'))
const PayLink = lazyWindow(() => import('./pages/PayLink'))
const CustomerRating = lazyWindow(() => import('./pages/CustomerRating'))
const JobContractSign = lazyWindow(() => import('./pages/JobContractSign'))
const ContractAccept = lazyWindow(() => import('./pages/ContractAccept'))
const SigningCodePage = lazyWindow(() => import('./pages/SigningCodePage'))
const SubPortal = lazyWindow(() => import('./pages/SubPortal'))
const BidRoom = lazyWindow(() => import('./pages/BidRoom'))
const SubmittalRoom = lazyWindow(() => import('./pages/SubmittalRoom'))
const SupplyHouseQuotePage = lazyWindow(() => import('./pages/SupplyHouseQuotePage'))
const LegalPortal = lazyWindow(() => import('./pages/LegalPortal'))
const LegalConfirm = lazyWindow(() => import('./pages/LegalConfirm'))
const GcWordAsk = lazyWindow(() => import('./pages/GcWordAsk'))
const GcTradePortal = lazyWindow(() => import('./pages/GcTradePortal'))
const BoxCode = lazyWindow(() => import('./pages/BoxCode'))
const BoxScan = lazyWindow(() => import('./pages/BoxScan'))
const ShowUs = lazyWindow(() => import('./pages/ShowUsRoute'))
const PaintedWay = lazyWindow(() => import('./pages/PaintedWay'))
const BuilderLink = lazyWindow(() => import('./pages/BuilderLink'))
const ReceiptLink = lazyWindow(() => import('./pages/ReceiptLink'))
const FileLinkPage = lazyWindow(() => import('./pages/FileLinkPage'))
const PhotoSharePage = lazyWindow(() => import('./pages/PhotoSharePage'))
// Two signed-in pages inside the Layout, lazy as every other page there is (v2.8327). They were plain imports with no
// reason on record, and held 148 kB of the entry's source.
const PartnerStatement = lazy(() => import('./pages/PartnerStatement'))
const Logbook = lazy(() => import('./pages/Logbook'))
import ContractBookPreview from './pages/ContractBookPreview'
import FileOpen from './pages/FileOpen'
import TaskShortcut from './pages/TaskShortcut'
import { LeaveSignIn, SignedOutGate } from './components/SignInReturn'
import { AppToastProvider } from './contexts/AppToastProvider'
import { useToastContext } from './contexts/ToastContext'
import { ConfirmDialogProvider } from './contexts/ConfirmDialogContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { LedgerDisplayPrefixProvider } from './contexts/LedgerDisplayPrefixContext'
import { DispatchNoteRequirementsProvider } from './contexts/DispatchNoteRequirementsContext'
import { UpdatePrompt } from './components/UpdatePrompt'
import { ReloadOverWordsBar } from './components/ReloadOverWordsBar'
import { ForceReloadProvider } from './contexts/ForceReloadContext'
import { RealtimeLifecycleProvider } from './contexts/RealtimeLifecycleContext'
import { ChecklistAddModalProvider } from './contexts/ChecklistAddModalContext'
import { DispatchTaskModalProvider } from './contexts/DispatchTaskModalContext'
import { EstimatorTaskModalProvider } from './contexts/EstimatorTaskModalContext'
import { NewCustomerModalProvider } from './contexts/NewCustomerModalContext'
import { NewProjectModalProvider } from './contexts/NewProjectModalContext'
import { EditCustomerModalProvider } from './contexts/EditCustomerModalContext'
import { EditProjectModalProvider } from './contexts/EditProjectModalContext'
import { BillCustomerModalProvider } from './contexts/BillCustomerModalContext'
import { TestReportModalProvider } from './contexts/TestReportModalContext'
import { JobDetailOpenerBridgeProvider } from './contexts/JobDetailOpenerBridgeContext'
import { JobFormModalProvider } from './contexts/JobFormModalContext'
import { BidPreviewModalProvider } from './contexts/BidPreviewModalContext'
import { RouteChunkBoundary } from './components/RouteChunkBoundary'
import { RoutePageBoundary } from './components/RoutePageBoundary'
import { PublicPage } from './components/PublicPage'
import { UnknownPath } from './components/UnknownPath'
import { lazyWindow } from './lib/lazyWindow'
import { DailyGoalsGateProvider } from './contexts/DailyGoalsGateContext'
import { JobsListCacheProvider } from './contexts/JobsListCacheContext'
import { JobDetailModalProvider } from './contexts/JobDetailModalContext'
import { CustomerProfileModalProvider } from './contexts/CustomerProfileModalContext'
import { PayCalendarModalProvider } from './contexts/PayCalendarModalContext'
import { JobHoursStoryModalProvider } from './contexts/JobHoursStoryModalContext'
import { UpdateFocusOpenerBridgeProvider } from './contexts/UpdateFocusOpenerBridgeContext'
import { UserReviewModalProvider } from './contexts/UserReviewModalContext'
import { PersonDeskProvider } from './contexts/PersonDeskContext'

// Easter egg:
// Jodi if you can see this the secret code is Swordfish

/** Auth-gate loading screen (v2.1051): after 5s it offers the repair page so
 * nobody stares at a bare "Loading…" during an outage or a wedged cache. The
 * useAuth watchdog separately gives up at 8s and falls through to sign-in.
 * In a freeze (#183 PR 1, v2.6009) the app-health kernel has seen a request
 * start and nothing land: past 5 s the screen reads "The app is slow right
 * now. Keep this open." and offers no repair link, and the watchdog holds.
 * The link stays for the case where no request could start at all.
 * No header is over it, so `.appBareScreen` pays the phone's status bar for it. */
function AuthGateLoadingScreen() {
  const [past5s, setPast5s] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setPast5s(true), AUTH_GATE_SLOW_AFTER_MS)
    return () => clearTimeout(t)
  }, [])
  const health = useAppHealth()
  const slow = past5s && gateHoldsFor(health.state)
  return (
    <div className="appBareScreen" data-auth-gate={slow ? 'slow' : 'loading'}>
      {slow ? AUTH_GATE_SLOW_WORDS : 'Loading…'}
      {past5s && !slow ? (
        <div style={{ marginTop: '1rem', fontSize: '0.875rem' }}>
          <a href="/fix-cache.html" style={{ color: 'var(--text-link)' }}>
            Taking too long? Fix the app
          </a>
        </div>
      ) : null}
    </div>
  )
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  // A visitor who arrives signed out asked for this address, and the gate keeps it across the sign-in (v2.7182).
  // One who was signed in on this visit and is not now (Sign out, a session that ended) asked for nothing.
  const [hadSession, setHadSession] = useState(false)
  useEffect(() => {
    if (user) setHadSession(true)
  }, [user])
  if (loading) return <AuthGateLoadingScreen />
  if (!user) return <SignedOutGate hadSession={hadSession} />
  return <>{children}</>
}

function SignInRoute() {
  const { user, loading, role } = useAuth()
  if (loading) return <AuthGateLoadingScreen />
  if (user) {
    // The address the person asked for before signing in, once: the gate's, the standalone /task launch's, a box
    // label's, a file link's, or the one an emailed sign-in link carries (`signInReturnAddress.ts` holds the rule: a
    // path on this site and nothing else). With none waiting, the role's landing: a dev on the Bridge, everyone else
    // on the Dashboard (v2.5879, `indexLandingPath`).
    return <LeaveSignIn landing={indexLandingPath(role)} />
  }
  return <SignIn />
}

// Component to handle magic link authentication from hash fragments
function AuthHandler() {
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    // A sign-in link's two tokens in the hash: an emailed sign-in link, and View as (login-as-user).
    const tokens = signInLinkTokens(location.hash)
    if (!tokens) return
    // The hold keeps the self-update from reloading the page while the tokens are in neither the
    // address nor the device (`signInLinkLanding.ts`): that reload spent the link without a sign-in.
    void landSignInLink({
      hold: holdUnsavedWork,
      // Clear hash FIRST so back button cannot return to token URL
      clearAddress: () => window.history.replaceState(null, '', window.location.pathname + window.location.search),
      store: () => supabase.auth.setSession({ access_token: tokens.accessToken, refresh_token: tokens.refreshToken }),
    }).then(({ error }) => {
      if (error) {
        console.error('Failed to set session from magic link:', error)
        navigate('/sign-in', { replace: true })
      } else {
        // A reload, so the app starts over with the new session. Nothing is wiped first (v2.8990, punch
        // list #455): the wipe cost the device every file of the app again, about 1,000 of them, on each
        // sign-in by link. `UpdatePrompt` finds a newer build, as on any load.
        window.location.reload()
      }
    })
  }, [location.hash, navigate])

  return null
}

/** `/help/<slug>`, the address a guide link is written with: typed or pasted from outside the app, it opens that guide. */
function NavigateToHelpGuide() {
  const { slug } = useParams<{ slug: string }>()
  const { hash } = useLocation()
  return <Navigate to={helpGuideAddressFromSlugPath(slug, hash)} replace />
}

function NavigateToEditCustomer() {
  const { id } = useParams<{ id: string }>()
  return <Navigate to="/customers" state={{ openEditCustomer: id ?? null }} replace />
}

function AppContent() {
  const { showToast } = useToastContext()
  const { pathname } = useLocation()

  useEffect(() => {
    const handleSessionExpiring = ((event: CustomEvent) => {
      const minutes = event.detail.minutesRemaining
      showToast(
        `Your session will expire in ${minutes} minute${minutes !== 1 ? 's' : ''}. Please save your work.`,
        'warning'
      )
    }) as EventListener

    window.addEventListener('session-expiring', handleSessionExpiring)
    return () => window.removeEventListener('session-expiring', handleSessionExpiring)
  }, [showToast])

  return (
    <>
      <AuthHandler />
      <UpdatePrompt />
      <ReloadOverWordsBar />
      {/* Freezes the page behind ANY blocking overlay (modal, sheet, dialog) on every route, the public pages too; opt-out via data-page-scroll="allow". */}
      <BodyScrollLockSentinel />
      {/* Every route sits in a chunk boundary: a page outside the Layout (a box label's scan, a public room), or a provider
          above it, whose chunk the newest deploy no longer serves used to unmount the whole app and leave an empty page.
          The Layout keeps its own around the outlet, so a lost page chunk there still leaves the nav standing. */}
      <RouteChunkBoundary resetKey={pathname}>
      <Routes>
        <Route path="/sign-in" element={<SignInRoute />} />
        <Route path="/dev-login" element={<DevLogin />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/reset-password-confirm" element={<ResetPasswordConfirm />} />
        <Route path="/accept-invite" element={<AcceptInvite />} />
        <Route path="/task" element={<TaskShortcut />} />
        <Route path="/estimate/accept" element={<PublicPage tone="landing" compact><EstimateAccept /></PublicPage>} />
        {/* #281 (v2.6678): the estimate text's short link, my.clickplumbing.com/e/<code>, lands here with the code in the path. */}
        <Route path="/e/:code" element={<PublicPage tone="landing" compact><EstimateAccept /></PublicPage>} />
        <Route path="/bid-room" element={<PublicPage tone="landing"><BidRoom /></PublicPage>} />
        <Route path="/submittal" element={<PublicPage tone="plain"><SubmittalRoom /></PublicPage>} />
        <Route path="/q/:token" element={<PublicPage tone="plain"><SupplyHouseQuotePage /></PublicPage>} />
        {/* Finding 612: a quote link with its key cut off (`/q` or `/q/`) was no page of the app, so it fell to the app's start. It draws the quote page, which says the link is incomplete. */}
        <Route path="/q" element={<PublicPage tone="plain"><SupplyHouseQuotePage /></PublicPage>} />
        <Route path="/contract/accept" element={<PublicPage tone="landing"><ContractAccept /></PublicPage>} />
        {/* A signing code (punch list #458): whoever scans a Leader's code lands here, says who they are, and goes on to /contract/accept. */}
        <Route path="/contract/code" element={<PublicPage tone="landing" compact><SigningCodePage /></PublicPage>} />
        {/* Punch list #471, step 2: the short address a code is drawn with, prts.co/g/s/<token>. Every copy of the app kept
            since 2026-09-29 hands /g/… to the network, so a phone holding an older copy opens this page on the first scan
            (finding 762). The address stays in the bar. Cut off, it draws the same page, which says so. */}
        <Route path="/g/s/:token" element={<PublicPage tone="landing" compact><SigningCodePage /></PublicPage>} />
        <Route path="/g/s" element={<PublicPage tone="landing" compact><SigningCodePage /></PublicPage>} />
        <Route path="/contract/sign" element={<PublicPage tone="landing"><JobContractSign /></PublicPage>} />
        <Route path="/estimate/terms" element={<PublicPage tone="plain"><EstimatePublicTerms /></PublicPage>} />
        <Route path="/hazmat-notice" element={<PublicPage tone="plain"><HazmatNoticePublic /></PublicPage>} />
        <Route path="/portal" element={<PublicPage><CustomerPortal /></PublicPage>} />
        <Route path="/p/:slug" element={<PublicPage><CustomerPortal /></PublicPage>} />
        <Route path="/sub" element={<PublicPage><SubPortal /></PublicPage>} />
        <Route path="/pay/:id" element={<PublicPage><PayLink /></PublicPage>} />
        {/* #294 (v2.6797): a box label's code, prts.co/b/<code>. Signed out it is the public box page; signed in it opens the box on the On site tab. Outside the Layout so the sign-in gate never swallows a scan. */}
        {/* v2.6868: each of the two box routes sits in its own Suspense (`PublicPage` holds one). They are lazy, and a press on
            one opens the other (Open the box, Scan another label, Type the code): with no boundary that press suspended in a
            click and React blanked the page. */}
        <Route
          path="/b/:code"
          element={
            <PublicPage>
              <BoxCode />
            </PublicPage>
          }
        />
        {/* #294 (v2.6799): bare prts.co lands here, Scan a label: type the code, or find a part on the site this phone last scanned. */}
        <Route
          path="/b"
          element={
            <PublicPage>
              <BoxScan />
            </PublicPage>
          }
        />
        {/* #319 (v2.6981), the First look spike: a look's link, /show/<ten letters>. No sign-in: the code is the key. Outside the Layout, in its own Suspense, as the box page is. */}
        <Route
          path="/show/:code"
          element={
            <PublicPage>
              <ShowUs />
            </PublicPage>
          }
        />
        {/* #345 (v2.7223): a painted map, shared, /way/<ten letters>. No sign-in: the code is the key. Outside the Layout, in its own Suspense, as the receipt link is. */}
        <Route
          path="/way/:code"
          element={
            <PublicPage>
              <PaintedWay />
            </PublicPage>
          }
        />
        {/* A Document builder link (punch list #404, step 4): a published sheet, read and printed with no login. Its own chunk and its own boundary, outside the app's frame. */}
        <Route
          path="/d/:code"
          element={
            <PublicPage tone="plain">
              <BuilderLink />
            </PublicPage>
          }
        />
        {/* #299 (v2.7101): a receipt link for a card charge, /r/<ten letters>. No sign-in: the code is the key. Outside the Layout, in its own Suspense, as the box page is. */}
        <Route
          path="/r/:code"
          element={
            <PublicPage>
              <ReceiptLink />
            </PublicPage>
          }
        />
        <Route path="/rate" element={<PublicPage tone="plain"><CustomerRating /></PublicPage>} />
        <Route path="/s/:slug" element={<PublicPage><SubPortal /></PublicPage>} />
        <Route path="/legal" element={<PublicPage><LegalPortal /></PublicPage>} />
        <Route path="/ask" element={<PublicPage><GcWordAsk /></PublicPage>} />
        <Route
          path="/t/:token"
          element={
            <PublicPage>
              <GcTradePortal />
            </PublicPage>
          }
        />
        <Route
          path="/f/:link"
          element={
            <PublicPage>
              <FileLinkPage />
            </PublicPage>
          }
        />
        <Route
          path="/ph/:link"
          element={
            <PublicPage>
              <PhotoSharePage />
            </PublicPage>
          }
        />
        <Route path="/legal/confirm" element={<PublicPage><LegalConfirm /></PublicPage>} />
        {/* The staff preview is lazy and sits outside the Layout's Suspense, so it carries its own: Back onto it after a
            reload suspended in a popstate, which React treats as a press, and blanked the page. */}
        <Route
          path="/estimate/customer-accept-preview/:id"
          element={
            <ProtectedRoute>
              <Suspense fallback={null}>
                <EstimateAcceptStaffPreview />
              </Suspense>
            </ProtectedRoute>
          }
        />
        {/* A kept file's lasting link (Messages cut 6): it signs in on its own, so it returns to the file after. */}
        <Route path="/files/:source/:id" element={<FileOpen />} />
        {/* A GC's margin report (punch list #485): a paper of its own, outside the app's frame, so it prints alone. The page gates itself to the owner and a dev. */}
        <Route
          path="/customers/:id/margin-report"
          element={
            <ProtectedRoute>
              <RoutePageBoundary>
                <Suspense fallback={null}>
                  <GcMarginReport />
                </Suspense>
              </RoutePageBoundary>
            </ProtectedRoute>
          }
        />
        <Route
          path="/contract/book-preview"
          element={
            <ProtectedRoute>
              <ContractBookPreview />
            </ProtectedRoute>
          }
        />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <RealtimeLifecycleProvider>
                <ForceReloadProvider>
                  <ChecklistAddModalProvider>
                    <DispatchTaskModalProvider>
                      <EstimatorTaskModalProvider>
                        <NewCustomerModalProvider>
                          <NewProjectModalProvider>
                            <EditCustomerModalProvider>
                              <EditProjectModalProvider>
                                {/* Above Bill Customer and the job window (punch list #341): both open their own windows from
                                    providers, and a Pay calendar press inside either found no opener while this sat below them. */}
                                <PayCalendarModalProvider>
                                <BillCustomerModalProvider>
                                <TestReportModalProvider>
                                  <JobDetailOpenerBridgeProvider>
                                  <JobFormModalProvider>
                                    <BidPreviewModalProvider>
                                      <DailyGoalsGateProvider>
                                        <JobsListCacheProvider>
                                          <UpdateFocusOpenerBridgeProvider>
                                            <JobDetailModalProvider>
                                              <CustomerProfileModalProvider>
                                              <JobHoursStoryModalProvider>
                                              <UserReviewModalProvider>
                                                <PersonDeskProvider>
                                                  <Layout />
                                                </PersonDeskProvider>
                                              </UserReviewModalProvider>
                                              </JobHoursStoryModalProvider>
                                              </CustomerProfileModalProvider>
                                            </JobDetailModalProvider>
                                          </UpdateFocusOpenerBridgeProvider>
                                        </JobsListCacheProvider>
                                      </DailyGoalsGateProvider>
                                    </BidPreviewModalProvider>
                                  </JobFormModalProvider>
                                  </JobDetailOpenerBridgeProvider>
                                </TestReportModalProvider>
                                </BillCustomerModalProvider>
                                </PayCalendarModalProvider>
                              </EditProjectModalProvider>
                            </EditCustomerModalProvider>
                          </NewProjectModalProvider>
                        </NewCustomerModalProvider>
                      </EstimatorTaskModalProvider>
                    </DispatchTaskModalProvider>
                  </ChecklistAddModalProvider>
                </ForceReloadProvider>
              </RealtimeLifecycleProvider>
            </ProtectedRoute>
          }
        >
          <Route index element={<IndexLanding />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="dispatch-mode" element={<DispatchMode />} />
          <Route path="dispatch-mode/schedule" element={<DispatchMode />} />
          <Route path="dispatch-mode/inbox" element={<DispatchMode />} />
          <Route path="dispatch-mode/customers" element={<DispatchMode />} />

          <Route path="dispatch-mode/po" element={<DispatchMode />} />
          <Route path="job-mode/schedule" element={<JobModeTabs />} />
          <Route path="job-mode/inbox" element={<JobModeTabs />} />
          <Route path="job-mode/customers" element={<JobModeTabs />} />
          <Route path="customers" element={<Customers />} />
          <Route path="customers/new" element={<Navigate to="/customers" state={{ openNewCustomer: true }} replace />} />
          <Route path="customers/:id" element={<CustomerDetail />} />
          <Route path="customers/:id/edit" element={<NavigateToEditCustomer />} />
          {/* The Development page (punch list #208 PR 2): a development's everything-in-one-place page, the Customer Hub's sibling. */}
          <Route path="developments/:id" element={<DevelopmentPage />} />
          <Route path="projects" element={<Projects />} />
          <Route path="projects/new" element={<ProjectNewGate />} />
          <Route path="projects/:id/edit" element={<ProjectEditGate />} />
          <Route path="workflows/:projectId" element={<Workflow />} />
          <Route path="estimator-jobs" element={<EstimatorJobs />} />
          <Route path="jobs" element={<Jobs />} />
          <Route path="accounts-receivable" element={<JobsAccountsReceivable />} />
          {/* A route that keeps a boundary of its own around a lazy page uses RoutePageBoundary: a crash is caught there, and a
              page whose code did not come goes to the Layout's chunk boundary, with its one reload and its Reload press. */}
          {/* Bills sent (punch list #327): every bill that left, to whom and the minute it went, read from the sent copies. */}
          <Route path="bills-sent" element={<RoutePageBoundary><BillsSent /></RoutePageBoundary>} />
          <Route path="in-kind" element={<RoutePageBoundary><InKind /></RoutePageBoundary>} />
          <Route path="legal-desk" element={<LegalDeskPage />} />
          <Route path="lien-desk" element={<LienDeskPage />} />
          <Route path="projects-board" element={<RoutePageBoundary><ProjectsBoard /></RoutePageBoundary>} />
          <Route path="schedule-dispatch" element={<ScheduleDispatch />} />
          <Route path="banking" element={<Banking />} />
          <Route path="quickfill" element={<RoutePageBoundary><Quickfill /></RoutePageBoundary>} />
          <Route path="bridge" element={<RoutePageBoundary><Bridge /></RoutePageBoundary>} />
          {/* The Scoreboard (punch list #466): our permits beside every other plumber's. The owner and a dev, as the Bridge. */}
          <Route path="scoreboard" element={<RoutePageBoundary><Scoreboard /></RoutePageBoundary>} />
          {/* The Console (punch list #463, step 3): the chain from Prospects to Paid, a side for robots and a side for people. The owner and a dev, as the Bridge. */}
          <Route path="console" element={<RoutePageBoundary><Console /></RoutePageBoundary>} />
          <Route path="gc" element={<RoutePageBoundary><GcProjects /></RoutePageBoundary>} />
          <Route path="messages" element={<RoutePageBoundary><Messages /></RoutePageBoundary>} />
          {/* A training course, read at the person's own pace (punch list #111): the lessons ride in this lazy chunk. */}
          <Route path="training/:slug" element={<RoutePageBoundary><Training /></RoutePageBoundary>} />
          <Route path="moneyfill" element={<RoutePageBoundary><Moneyfill /></RoutePageBoundary>} />
          <Route path="partnerships" element={<RoutePageBoundary><Partnerships /></RoutePageBoundary>} />
          <Route path="my-statement" element={<RoutePageBoundary><PartnerStatement /></RoutePageBoundary>} />
          <Route path="logbook/:userId" element={<RoutePageBoundary><Logbook /></RoutePageBoundary>} />
          <Route path="my-logbook" element={<RoutePageBoundary><Logbook own /></RoutePageBoundary>} />
          <Route path="people" element={<People />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="map" element={<Map />} />
          <Route path="templates" element={<Templates />} />
          <Route path="materials" element={<Materials />} />
          <Route path="estimates" element={<Estimates />} />
          <Route path="estimates/:id" element={<Estimates />} />
          <Route path="documents" element={<Documents />} />
          <Route path="duplicates" element={<Duplicates />} />
          <Route path="bids" element={<Bids />} />
          <Route path="prospects" element={<Prospects />} />
          <Route path="checklist" element={<Checklist />} />
          <Route path="roadmap" element={<Roadmap />} />
          <Route path="punch-list" element={<PunchList />} />
          <Route path="first-looks" element={<RoutePageBoundary><FirstLooks /></RoutePageBoundary>} />
          <Route path="first-look/:id" element={<RoutePageBoundary><FirstLookRead /></RoutePageBoundary>} />
          <Route path="tally" element={<JobTally />} />
          <Route path="m/:code" element={<MachineCode />} />
          <Route path="settings" element={<Settings />} />
          <Route path="help" element={<Help />} />
          <Route path="help/:slug" element={<NavigateToHelpGuide />} />
        </Route>
        {/* An address this copy of the app does not know (finding 762): it asks for a newer build and loads the same
            address again once, before it falls to the app's start. An older kept copy sent a new page's link to sign-in. */}
        <Route path="*" element={<UnknownPath />} />
      </Routes>
      </RouteChunkBoundary>
    </>
  )
}

function LedgerDisplayPrefixBridge({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  return <LedgerDisplayPrefixProvider authUserId={user?.id ?? null}>{children}</LedgerDisplayPrefixProvider>
}

function DispatchNoteRequirementsBridge({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  return (
    <DispatchNoteRequirementsProvider authUserId={user?.id ?? null}>
      {children}
    </DispatchNoteRequirementsProvider>
  )
}

/**
 * The Away note (punch list #256 PR 8, v2.6587): a signed-in account the seal refused (archived, with a note left for
 * it) gets the Away page in place of everything under it, providers and routes alike, so nothing else reads as them.
 * Whatever path they typed, this is the page. `my_away_note()` is the one read the gate lets through.
 */
function ArchivedCallerGate({ children }: { children: React.ReactNode }) {
  const { archivedCaller, loading } = useAuth()
  if (!loading && archivedCaller) return <Away />
  return <>{children}</>
}

export default function App() {
  return (
    <ThemeProvider>
      <AppToastProvider>
        <ConfirmDialogProvider>
        <ArchivedCallerGate>
        <LedgerDisplayPrefixBridge>
          <DispatchNoteRequirementsBridge>
            <AppContent />
          </DispatchNoteRequirementsBridge>
        </LedgerDisplayPrefixBridge>
        </ArchivedCallerGate>
        </ConfirmDialogProvider>
      </AppToastProvider>
    </ThemeProvider>
  )
}
