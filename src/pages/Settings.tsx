import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { leaveViewAsHere } from '../lib/impersonationExit'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { SIGN_OUT_WORDS, signOutHere } from '../lib/signOutReach'
import { useAuth } from '../hooks/useAuth'
import {
  impersonationExitDisplayLabel,
  impersonationExitPressName,
  impersonationExitTitle,
  impersonationSignedInAsDescription,
} from '../lib/impersonationUiLabels'
import { getMergedFilteredPins, type PinnedItem } from '../lib/pinnedTabs'
import { resolveSettingsDeepLink, settingsFocusParam } from '../lib/settingsDeepLink'
import { usePushNotifications } from '../hooks/usePushNotifications'
import { useToastContext } from '../contexts/ToastContext'
import ReportViewModal from '../components/ReportViewModal'
import ReportEditModal, { type ReportForEdit } from '../components/ReportEditModal'
import MyReportsModal from '../components/MyReportsModal'
import ChecklistItemMuteModal from '../components/ChecklistItemMuteModal'
import SettingsRecentPushNotifications from '../components/settings/SettingsRecentPushNotifications'
import SettingsRecentEmailsSent from '../components/settings/SettingsRecentEmailsSent'
import SettingsAdvancedTab from '../components/settings/SettingsAdvancedTab'
import SettingsDataTab from '../components/settings/SettingsDataTab'
import { settingsJobsDevCards } from '../components/settings/SettingsJobsTab'
import { SettingsJobsBillingGroups, type JobsBillingCardElements } from '../components/settings/SettingsJobsBillingGroups'
import { useJobsBillingValueLines } from '../hooks/useJobsBillingValueLines'
import { SettingsFoldCard } from '../components/settings/SettingsFoldCard'
import { MOVED_SETTINGS_CARDS } from '../lib/settings/settingsFoldCards'
import HideHcpFieldSettingsBlock from '../components/settings/HideHcpFieldSettingsBlock'
import SubPortalPaySettingsBlock from '../components/settings/SubPortalPaySettingsBlock'
import LegalFirmSettingsBlock from '../components/settings/LegalFirmSettingsBlock'
import OfficeCountySettingsBlock from '../components/settings/OfficeCountySettingsBlock'
import UncollectibleListSettingsBlock from '../components/settings/UncollectibleListSettingsBlock'
import TripChargeAmountsSettingsBlock from '../components/settings/TripChargeAmountsSettingsBlock'
import RatesChargedByCrewSettingsBlock from '../components/settings/RatesChargedByCrewSettingsBlock'
import MaterialsMarkupSettingsBlock from '../components/settings/MaterialsMarkupSettingsBlock'
import JobAddressCityListSettingsBlock from '../components/settings/JobAddressCityListSettingsBlock'
import TxCountyMapSettingsBlock from '../components/settings/TxCountyMapSettingsBlock'
import DevelopmentsSettingsBlock from '../components/settings/DevelopmentsSettingsBlock'
import { GuideBrowser } from '../components/GuideBrowser'
import type { Database } from '../types/database'
import { formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'
import OfflineRetryPanel from '../components/OfflineRetryPanel'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import SettingsTemplatesTab from '../components/settings/SettingsTemplatesTab'
import DigitalTwinsPanel from '../components/settings/DigitalTwinsPanel'
import DevMcpKeysCard from '../components/settings/DevMcpKeysCard'
import LienSignCodeCard from '../components/settings/LienSignCodeCard'
import SettingsPeopleTab from '../components/settings/SettingsPeopleTab'
import SettingsDashboardTab from '../components/settings/SettingsDashboardTab'
import SettingsCatalogsTab from '../components/settings/SettingsCatalogsTab'
import SettingsCatalogsProspectsTab from '../components/settings/SettingsCatalogsProspectsTab'
import SettingsAccountTab from '../components/settings/SettingsAccountTab'
import SettingsAccountSchedulingTab from '../components/settings/SettingsAccountSchedulingTab'
import SettingsMyEmailScheduleSection from '../components/settings/SettingsMyEmailScheduleSection'
import SettingsEmailStreamsSection from '../components/settings/SettingsEmailStreamsSection'
import { SettingsUsageTab } from '../components/settings/SettingsUsageTab'
import { SettingsWhatCustomersSeeTab } from '../components/settings/SettingsWhatCustomersSeeTab'
import { SettingsWhatTheTeamSeesTab } from '../components/settings/SettingsWhatTheTeamSeesTab'
import { SettingsWhatEveryoneSeesTab } from '../components/settings/SettingsWhatEveryoneSeesTab'
import { SettingsContractsTab } from '../components/settings/SettingsContractsTab'
import { SettingsClausesTab } from '../components/settings/SettingsClausesTab'
import { SecrecyCompanyValuesCard } from '../components/settings/SecrecyCompanyValuesCard'
import { canReadCompanyPaperValues } from '../lib/contracts/companyPaperValues'
import { SettingsFlowsTab } from '../components/settings/SettingsFlowsTab'
import { SettingsTrainingTab } from '../components/settings/SettingsTrainingTab'
import { canEditClause, canEditFlows } from '../lib/gc/access'
import { isControllerOrDev, isEstimatorOrDev, isOfficeRole, isOwnerOrDev } from '../lib/doorRoles'
import { ReplyPushSettingsCard } from '../components/settings/ReplyPushSettingsCard'
import { OfficeHoursSettingsCard } from '../components/settings/OfficeHoursSettingsCard'
import { MissedCallReplyCard } from '../components/settings/MissedCallReplyCard'
import { RemindersSettingsCard } from '../components/settings/RemindersSettingsCard'
import { canSwitchReplyPush } from '../lib/messages/replyPushSwitch'
import { PhoneAndTextsSettingsSection } from '../components/settings/PhoneAndTextsSettingsSection'
import { QuoSeatsSettingsSection } from '../components/settings/QuoSeatsSettingsSection'
import { QuoConnectionCard } from '../components/settings/QuoConnectionCard'
import { QuoConnectionProvider } from '../components/settings/QuoConnectionContext'
import { ModelKeysSettingsCard } from '../components/settings/ModelKeysSettingsCard'
import { EmailReaderSettingsCard } from '../components/settings/EmailReaderSettingsCard'
import { EmailCountSettingsCard } from '../components/settings/EmailCountSettingsCard'
import { BoxesSettingsCard } from '../components/settings/BoxesSettingsCard'
import { TextsSwitchSettingsCard } from '../components/settings/TextsSwitchSettingsCard'
import { ReceiptTextsSettingsCard } from '../components/settings/ReceiptTextsSettingsCard'
import { canSeePhoneAndTexts, canSetAssignSeats } from '../lib/messages/assignRule'
import { canSwitchReader } from '../lib/messages/emailReader'
import { canSetEmailCount } from '../lib/emailIn/countCard'
import { canSwitchTexts } from '../lib/quo/textsSwitch'
import { ANCHOR_BID_COVER_LETTER_DEFAULTS, ANCHOR_ESTIMATE_CX_DEFAULTS, ANCHOR_ESTIMATE_PUBLIC_TERMS, CONTRACTS_TAB_ID, contractAnchorId, stepParam, type ContractStepRef } from '../lib/contracts/customerContractCatalog'
import type { EmailStreamKey } from '../lib/emailLogStreamLink'
import SettingsAccountBackupTrailing from '../components/settings/SettingsAccountBackupTrailing'
import { useSettingsBackupExports } from '../hooks/useSettingsBackupExports'
import { useSettingsCatalogs } from '../hooks/useSettingsCatalogs'
import { useSettingsJobsAdmin } from '../hooks/useSettingsJobsAdmin'
import { useSettingsProspectsCatalog } from '../hooks/useSettingsProspectsCatalog'
import { useSettingsPeopleDirectory } from '../hooks/useSettingsPeopleDirectory'
import { useSettingsFinancialPins } from '../hooks/useSettingsFinancialPins'
import { useSettingsMyReports } from '../hooks/useSettingsMyReports'
import { useSettingsAccount } from '../hooks/useSettingsAccount'
import type { UserRow } from '../types/settingsRows'
import { isAssistantLike, isSubcontractorLikeRole } from '../lib/subcontractorLikeRole'
import { getZonedSettingsGroups, canSeeShipPace, canSeeWhatCustomersSee } from '../lib/settingsGroups'
import SettingsCompanyDocumentsSection from '../components/settings/SettingsCompanyDocumentsSection'
import SettingsHcpReconcileSection from '../components/settings/SettingsHcpReconcileSection'
import SettingsReleaseNotesSection from '../components/settings/SettingsReleaseNotesSection'
import { RELEASE_NOTES } from '../content/releaseNotes'
import SettingsShipPaceSection from '../components/settings/SettingsShipPaceSection'
import TeamReviewCadenceSettingsBlock from '../components/settings/TeamReviewCadenceSettingsBlock'
import LegalThemesSettingsBlock from '../components/settings/LegalThemesSettingsBlock'
import EasterEggsSettingsBlock from '../components/settings/EasterEggsSettingsBlock'
import OfficeAddressSettingsBlock from '../components/settings/OfficeAddressSettingsBlock'
import { PermitOurNamesSettingsCard } from '../components/settings/PermitOurNamesSettingsCard'
import BankTransferDetailsSettingsBlock from '../components/settings/BankTransferDetailsSettingsBlock'
import MapDefaultViewSettingsBlock from '../components/settings/MapDefaultViewSettingsBlock'
import StripeInvoiceFooterDevSettingsBlock from '../components/settings/StripeInvoiceFooterDevSettingsBlock'
import PhysicalInvoiceIssuerDevSettingsBlock from '../components/settings/PhysicalInvoiceIssuerDevSettingsBlock'
import TestReportSettingsBlock from '../components/settings/TestReportSettingsBlock'
import StageChecklistSettingsCard from '../components/settings/StageChecklistSettingsCard'
import MachineTemplatesSettingsCard from '../components/settings/MachineTemplatesSettingsCard'
import OwnerAutoConfirmSettingsBlock from '../components/settings/OwnerAutoConfirmSettingsBlock'
import LineBudgetSettingsBlock from '../components/settings/LineBudgetSettingsBlock'
import SuperintendentBonusSettingsBlock from '../components/settings/SuperintendentBonusSettingsBlock'
import PaperRemindersSettingsBlock from '../components/settings/PaperRemindersSettingsBlock'
import GcBillDayCutoffSettingsBlock from '../components/settings/GcBillDayCutoffSettingsBlock'
import TripFarMilesSettingsBlock from '../components/settings/TripFarMilesSettingsBlock'
import OffLotMilesSettingsBlock from '../components/settings/OffLotMilesSettingsBlock'
import GcCardBillSettingsBlock from '../components/settings/GcCardBillSettingsBlock'
import GcOfficeNoticesSettingsBlock from '../components/settings/GcOfficeNoticesSettingsBlock'
import GcCustomerDueNoticesSettingsBlock from '../components/settings/GcCustomerDueNoticesSettingsBlock'
import PhysicalInvoiceFooterDevSettingsBlock from '../components/settings/PhysicalInvoiceFooterDevSettingsBlock'
import BillCustomerMemoDevSettingsBlock from '../components/settings/BillCustomerMemoDevSettingsBlock'
import DocsmitDevSettingsBlock from '../components/settings/DocsmitDevSettingsBlock'
import DevDoorsCard from '../components/settings/DevDoorsCard'
import DifficultyCriteriaCard from '../components/settings/DifficultyCriteriaCard'
import BidCoverLetterDefaultsSettingsBlock from '../components/settings/BidCoverLetterDefaultsSettingsBlock'
import BidBoardValueRuleSettingsBlock from '../components/settings/BidBoardValueRuleSettingsBlock'
import JobBookSettingsSection from '../components/settings/JobBookSettingsSection'
import ReportPhotoSizeSettingsBlock from '../components/settings/ReportPhotoSizeSettingsBlock'
import { SettingsOrgDefaultsSection } from '../components/settings/SettingsOrgDefaultsSection'
import SettingsSearchBar from '../components/settings/SettingsSearchBar'
import { SettingsRail } from '../components/settings/SettingsRail'
import { ViewAsPanel } from '../components/layout/ViewAsPanel'
import { settingsRailDoors, settingsViewAsHashAct } from '../lib/settingsRailDoors'
import { hiddenTabsCount, hiddenTabsNote, landingTab, readRecentTabs, recentChips, rememberTab } from '../lib/settingsRail'
import { pollScrollToSettingsAnchor, settingsSearchGuideQuery } from '../lib/settingsSearch'
import { pickableServiceTypes } from '../lib/serviceTypePickers'

type UserRole =
  | 'dev'
  | 'master_technician'
  | 'assistant'
  | 'subcontractor'
  | 'helpers'
  | 'estimator'
  | 'primary'
  | 'superintendent'
type NotificationHistoryRow = Database['public']['Tables']['notification_history']['Row']

function SettingsGroup({
  id,
  title,
  description,
  titleTrailing,
  hidden,
  children,
}: {
  id: string
  title: string
  description?: string
  titleTrailing?: React.ReactNode
  hidden?: boolean
  children: React.ReactNode
}) {
  const headingId = `${id}-heading`
  const titleRowMarginBottom = description ? '0.5rem' : '0.75rem'
  const heading = (
    <h2
      id={headingId}
      style={{
        fontSize: '1.125rem',
        marginTop: 0,
        marginBottom: titleTrailing ? 0 : titleRowMarginBottom,
        fontWeight: 600,
        color: 'var(--text-strong)',
      }}
    >
      {title}
    </h2>
  )
  return (
    <section id={id} aria-labelledby={headingId} style={{ marginBottom: '2rem', scrollMarginTop: '0.75rem', display: hidden ? 'none' : undefined }}>
      {titleTrailing ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            marginBottom: titleRowMarginBottom,
          }}
        >
          {heading}
          {titleTrailing}
        </div>
      ) : (
        heading
      )}
      {description ? (
        <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '1rem', marginTop: 0 }}>{description}</p>
      ) : null}
      {children}
    </section>
  )
}

/**
 * Zone-aware tab bar (v2.2088, reorg mockup A): rows per zone with a small
 * caps label — "You", "Company — by page", "System", "Help". Empty zones
 * (role-gated away) render nothing; a lone-zone bar still shows its label so
 * techs learn the vocabulary too.
 */
// The tab bar became the rail in v2.3539 — see components/settings/SettingsRail.tsx.


/** Whole elapsed days since ISO timestamp; null if invalid. */

export default function Settings() {
  const { user: authUser, profileName } = useAuth()
  const settingsImpersonationBannerLine = useMemo(
    () => impersonationSignedInAsDescription(profileName, authUser?.email ?? null),
    [profileName, authUser?.email],
  )
  const settingsImpersonationExitLabel = useMemo(
    () => impersonationExitDisplayLabel(profileName, authUser?.email ?? null),
    [profileName, authUser?.email],
  )
  const settingsImpersonationExitTitle = useMemo(
    () => impersonationExitTitle(profileName, authUser?.email ?? null),
    [profileName, authUser?.email],
  )
  const pushNotifications = usePushNotifications(authUser?.id)
  const { showToast } = useToastContext()
  const [myRole, setMyRole] = useState<UserRole | null>(null)
  const [activeSettingsTab, setActiveSettingsTab] = useState<string>('')
  // v2.3539: the last tabs opened on this device — chips in the rail, and where the page lands when the URL names no tab.
  const [recentTabs, setRecentTabs] = useState<string[]>([])
  // View as (v2.4041): the door moved here from the gear menu; the panel imitates through loginAsUser.
  const [viewAsOpen, setViewAsOpen] = useState(false)
  // A clicked email-log row lands on its stream card in Email & notifications
  // (v2.1754). The nonce re-fires the flash when the same row is clicked twice.
  const [emailStreamFocus, setEmailStreamFocus] = useState<{ key: EmailStreamKey; nonce: number } | null>(null)
  const [myEstimatorProspectsAccess, setMyEstimatorProspectsAccess] = useState(false)
  const [estimatorServiceTypeIds, setEstimatorServiceTypeIds] = useState<string[] | null>(null)
  const [users, setUsers] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** The page's first read failed (punch list #406): drawn with its reason and a Retry, never as raw words alone. */
  const [firstReadFailure, setFirstReadFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [pinsClearSuccess, setPinsClearSuccess] = useState(false)
  const [myPins, setMyPins] = useState<PinnedItem[]>([])
  const [pinsLoading, setPinsLoading] = useState(true)
  const [pinRemovingId, setPinRemovingId] = useState<string | null>(null)
  /** Personal Salaried workday: shown only when people_pay_config matches profile name and is_salary */
  const [dashboardButtons, setDashboardButtons] = useState<Record<string, boolean>>({
    job: true,
    job_labor: true,
    bid: true,
    project: true,
    part: true,
    assembly: true,
    prospect: true,
    inspections: true,
    builder_review: true,
  })
  const [dashboardButtonsSaving, setDashboardButtonsSaving] = useState(false)
  const [dashboardQuickButtonsPlacement, setDashboardQuickButtonsPlacement] = useState<'top' | 'with_pins'>('with_pins')
  const [dashboardQuickButtonsPlacementSaving, setDashboardQuickButtonsPlacementSaving] = useState(false)
  const [goalPickerUsers, setGoalPickerUsers] = useState<Array<{ id: string; name: string | null; email: string | null }>>([])
  const [dailyGoalsTargetUserId, setDailyGoalsTargetUserId] = useState('')
  const [dailyGoalsRows, setDailyGoalsRows] = useState<Array<{ id: string; body: string; sort_order: number }>>([])
  const [dailyGoalsLoading, setDailyGoalsLoading] = useState(false)
  const [dashboardButtonsSectionOpen, setDashboardButtonsSectionOpen] = useState(false)
  const [dailyGoalsSectionOpen, setDailyGoalsSectionOpen] = useState(false)
  const [reportNotificationsSectionOpen, setReportNotificationsSectionOpen] = useState(false)
  const [dataBackupSectionOpen, setDataBackupSectionOpen] = useState(false)


  // Catalogs & trades engines (five type-CRUD engines + orphan prices) — extracted
  // to useSettingsCatalogs (v2.855). Instantiated here (not in the tab) because
  // serviceTypes is cross-tab substrate (estimator sync + visibleServiceTypesForMaterials
  // + loadData's loadServiceTypes call).
  const {
    serviceTypes,
    loadServiceTypes,
    serviceTypeFormOpen,
    editingServiceType,
    serviceTypeName,
    setServiceTypeName,
    serviceTypeDescription,
    setServiceTypeDescription,
    serviceTypeColor,
    setServiceTypeColor,
    serviceTypeLedgerJobPrefix,
    setServiceTypeLedgerJobPrefix,
    serviceTypeLedgerBidPrefix,
    setServiceTypeLedgerBidPrefix,
    serviceTypeSaving,
    serviceTypeError,
    openEditServiceType,
    closeEditServiceType,
    saveServiceType,
    deleteServiceType,
    moveServiceType,
    fixtureTypes,
    selectedServiceTypeForFixtures,
    setSelectedServiceTypeForFixtures,
    fixtureTypeFormOpen,
    editingFixtureType,
    fixtureTypeName,
    setFixtureTypeName,
    fixtureTypeSaving,
    fixtureTypeError,
    fixtureTypePriceBookCounts,
    fixtureTypeLaborBookCounts,
    fixtureTypeTakeoffBookCounts,
    removingUnusedFixtureTypes,
    openEditFixtureType,
    closeEditFixtureType,
    saveFixtureType,
    removeUnusedFixtureTypes,
    deleteFixtureType,
    countsFixtureGroups,
    countsFixtureGroupItems,
    selectedServiceTypeForCountsFixtures,
    setSelectedServiceTypeForCountsFixtures,
    countsFixtureGroupFormOpen,
    editingCountsFixtureGroup,
    countsFixtureGroupLabel,
    setCountsFixtureGroupLabel,
    countsFixtureGroupSaving,
    countsFixtureGroupError,
    countsFixtureItemFormOpen,
    editingCountsFixtureGroupForItem,
    editingCountsFixtureItem,
    countsFixtureItemName,
    setCountsFixtureItemName,
    countsFixtureItemSaving,
    countsFixtureItemError,
    openEditCountsFixtureGroup,
    closeEditCountsFixtureGroup,
    saveCountsFixtureGroup,
    deleteCountsFixtureGroup,
    moveCountsFixtureGroup,
    openEditCountsFixtureItem,
    closeEditCountsFixtureItem,
    saveCountsFixtureItem,
    deleteCountsFixtureItem,
    moveCountsFixtureItem,
    partTypes,
    selectedServiceTypeForParts,
    setSelectedServiceTypeForParts,
    partTypeFormOpen,
    editingPartType,
    partTypeName,
    setPartTypeName,
    partTypeOrderIncrement,
    setPartTypeOrderIncrement,
    partTypeOrderIncrementUnit,
    setPartTypeOrderIncrementUnit,
    partTypeSaving,
    partTypeError,
    partTypePartCounts,
    removingUnusedPartTypes,
    openEditPartType,
    closeEditPartType,
    savePartType,
    deletePartType,
    removeAllUnusedPartTypes,
    movePartType,
    assemblyTypes,
    selectedServiceTypeForAssemblies,
    setSelectedServiceTypeForAssemblies,
    assemblyTypeFormOpen,
    editingAssemblyType,
    assemblyTypeName,
    setAssemblyTypeName,
    assemblyTypeSaving,
    assemblyTypeError,
    assemblyTypeAssemblyCounts,
    removingUnusedAssemblyTypes,
    openEditAssemblyType,
    closeEditAssemblyType,
    saveAssemblyType,
    deleteAssemblyType,
    removeAllUnusedAssemblyTypes,
    moveAssemblyType,
    managePartsSectionOpen,
    setManagePartsSectionOpen,
    viewingOrphanPrices,
    setViewingOrphanPrices,
    orphanPrices,
    setOrphanPrices,
    loadingOrphanPrices,
    orphanError,
    setOrphanError,
    loadOrphanMaterialPrices,
    deleteOrphanPrice,
    deleteAllOrphanPrices,
  } = useSettingsCatalogs({ setError })

  // Jobs & dispatch admin engine — extracted to useSettingsJobsAdmin (v2.856)
  const {
    companyOwnerUserId,
    setCompanyOwnerUserId,
    jobOwnerOverridesSaving,
    jobCountByUserId,
    reassignTargetByUserId,
    setReassignTargetByUserId,
    reassignConfirmOpen,
    setReassignConfirmOpen,
    reassignSourceUserId,
    setReassignSourceUserId,
    reassignTargetUserId,
    setReassignTargetUserId,
    reassignSubmitting,
    defaultLaborRate,
    setDefaultLaborRate,
    defaultLaborRateSaving,
    saveJobOwnerOverrides,
    confirmReassignJobs,
    saveDefaultLaborRate,
  // Punch list #188 row 20 (v2.6756): the default labor rate is the owner's; the company owner account inside the hook stays a dev's by the kernel, and its dev-only count read is caught.
  } = useSettingsJobsAdmin({ enabled: isOwnerOrDev(myRole), users, setError })

  // Prospects/estimate copy engine — extracted to useSettingsProspectsCatalog (v2.856).
  // Parent-instantiated because SettingsCatalogsProspectsTab is conditional-mount
  // (unsaved edits must survive tab switches — map quirk #1).
  const {
    prospectCopyNoResponse,
    setProspectCopyNoResponse,
    prospectCopyPhoneFollowup,
    setProspectCopyPhoneFollowup,
    prospectCopyJustCheckingIn,
    setProspectCopyJustCheckingIn,
    prospectCopyNoResponseSubject,
    setProspectCopyNoResponseSubject,
    prospectCopyPhoneFollowupSubject,
    setProspectCopyPhoneFollowupSubject,
    prospectCopyJustCheckingInSubject,
    setProspectCopyJustCheckingInSubject,
    prospectCopySaving,
    prospectCopySectionOpen,
    setProspectCopySectionOpen,
    estimateCxSectionOpen,
    setEstimateCxSectionOpen,
    estimateCxSaving,
    estimateCxByKey,
    setEstimateCxByKey,
    estimatePublicTermsSaving,
    estimatePublicTermsBody,
    setEstimatePublicTermsBody,
    estimatePublicTermsSectionOpen,
    setEstimatePublicTermsSectionOpen,
    estimateLineItemCatalogSectionOpen,
    setEstimateLineItemCatalogSectionOpen,
    estimateLineItemCatalogSaving,
    estimateLineItemCatalogRows,
    setEstimateLineItemCatalogRows,
    saveProspectCopyDefaults,
    saveEstimateCustomerCopyDefaults,
    saveEstimatePublicTerms,
    saveEstimateLineItemCatalog,
  // Punch list #188 rows 27 and 28 (v2.6764): the estimators' copy and catalog, the owner's customer wording; each section gates itself.
  } = useSettingsProspectsCatalog({ enabled: isEstimatorOrDev(myRole) || isOwnerOrDev(myRole), setError })

  // People & accounts directory engine — extracted to useSettingsPeopleDirectory (v2.857)
  const {
    myPeople,
    nonUserPeople,
    allPeopleCount,
    dispatchMemberIds,
    dispatchGroupError,
    dispatchGroupSavingUserId,
    estimatorMemberIds,
    estimatorGroupError,
    estimatorGroupSavingUserId,
    payApprovedMasterIds,
    payApprovedMasters,
    payApprovedSaving,
    payApprovedError,
    payApprovedMastersSectionOpen,
    setPayApprovedMastersSectionOpen,
    taskDispatchSectionOpen,
    setTaskDispatchSectionOpen,
    estimatorInboxSectionOpen,
    setEstimatorInboxSectionOpen,
    additionalPeopleSectionOpen,
    setAdditionalPeopleSectionOpen,
    roleVisibilityExpanded,
    setRoleVisibilityExpanded,
    editingNonUserPerson,
    setEditingNonUserPerson,
    editPersonName,
    setEditPersonName,
    editPersonEmail,
    setEditPersonEmail,
    editPersonPhone,
    setEditPersonPhone,
    editPersonNotes,
    setEditPersonNotes,
    editPersonSaving,
    editPersonError,
    setEditPersonError,
    deletingPersonId,
    mergeDuplicatesModalOpen,
    setMergeDuplicatesModalOpen,
    mergeDuplicatesLoading,
    mergeDuplicates,
    mergingPersonName,
    toggleDispatchGroupMember,
    toggleEstimatorGroupMember,
    saveNonUserPersonEdit,
    deleteNonUserPerson,
    togglePayApproved,
    openFindDuplicatesModal,
    handleMergeDuplicate,
  } = useSettingsPeopleDirectory({
    enabled: isOfficeRole(myRole),
    authUserId: authUser?.id ?? null,
    users,
    setError,
    onDataChanged: () => loadData(),
  })

  // Dashboard & alerts residue — three seam hooks (v2.858)
  const {
    financialPinsSectionOpen,
    setFinancialPinsSectionOpen,
    pinBilledMasterIds,
    setPinBilledMasterIds,
    pinBilledSaving,
    setPinBilledSaving,
    pinBilledUnpinSaving,
    setPinBilledUnpinSaving,
    pinBilledMessage,
    setPinBilledMessage,
    billedCount,
    billedTotal,
    pinAPMasterIds,
    setPinAPMasterIds,
    pinAPSaving,
    setPinAPSaving,
    pinAPUnpinSaving,
    setPinAPUnpinSaving,
    pinAPMessage,
    setPinAPMessage,
    apTotal,
    pinExternalTeamMasterIds,
    setPinExternalTeamMasterIds,
    pinExternalTeamSaving,
    setPinExternalTeamSaving,
    pinExternalTeamUnpinSaving,
    setPinExternalTeamUnpinSaving,
    pinExternalTeamMessage,
    setPinExternalTeamMessage,
    externalTeamTotal,
    pinCostMatrixMasterIds,
    setPinCostMatrixMasterIds,
    pinCostMatrixSaving,
    setPinCostMatrixSaving,
    pinCostMatrixUnpinSaving,
    setPinCostMatrixUnpinSaving,
    pinCostMatrixMessage,
    setPinCostMatrixMessage,
    costMatrixTotal,
    pinnedUserCounts,
    loadBilledTotalAndPinnedUsers,
    loadSupplyHousesAPTotalAndPinnedUsers,
    loadExternalTeamTotalAndPinnedUsers,
    loadCostMatrixPinnedUsers,
  } = useSettingsFinancialPins(isOwnerOrDev(myRole))

  const showMyReports =
    myRole === 'dev' ||
    myRole === 'master_technician' ||
    isAssistantLike(myRole) ||
    myRole === 'primary' ||
    isSubcontractorLikeRole(myRole)

  const {
    myReports,
    myReportsLoading,
    myReportsExpanded,
    setMyReportsExpanded,
    myReportsReportEditWindowDays,
    loadMyReportsRef,
  } = useSettingsMyReports(showMyReports, authUser?.id ?? null)

  // Your account engine — extracted to useSettingsAccount (v2.859)
  const {
    applyProfileRow,
    refreshSelfPaySalaryForPayName,
    testNotificationSending,
    testNotificationError,
    testNotificationSuccess,
    locationPermission,
    locationLoading,
    passwordChangeOpen,
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    passwordChangeError,
    setPasswordChangeError,
    passwordChangeSuccess,
    passwordChangeSubmitting,
    myProfileName,
    setMyProfileName,
    myProfileEmail,
    setMyProfileEmail,
    myProfilePhone,
    setMyProfilePhone,
    myProfileSaving,
    myProfileError,
    selfIsSalariedInPayConfig,
    setSelfIsSalariedInPayConfig,
    selfPaySalaryLoaded,
    setSelfPaySalaryLoaded,
    salaryWorkdaySectionOpen,
    setSalaryWorkdaySectionOpen,
    handleTestNotification,
    handleEnableLocation,
    saveMyProfile,
    openPasswordChange,
    closePasswordChange,
    handlePasswordChange,
  } = useSettingsAccount({ authUser, myRole })


  const [notificationHistoryOpen, setNotificationHistoryOpen] = useState(false)
  const [mutedTasksOpen, setMutedTasksOpen] = useState(false)
  const [mutedTasks, setMutedTasks] = useState<Array<{ checklist_item_id: string; task_title: string; muted_until: string }>>([])
  const [mutedTasksLoading, setMutedTasksLoading] = useState(false)
  const [ignoredTaskTypesOpen, setIgnoredTaskTypesOpen] = useState(false)
  const [ignoredTaskTypes, setIgnoredTaskTypes] = useState<
    Array<{ checklist_item_id: string; task_title: string; ignored_at: string }>
  >([])
  const [ignoredTaskTypesLoading, setIgnoredTaskTypesLoading] = useState(false)
  const [ignoredTaskTypesUnignoringId, setIgnoredTaskTypesUnignoringId] = useState<string | null>(null)
  const [muteModalItemId, setMuteModalItemId] = useState<string | null>(null)
  const [muteModalTitle, setMuteModalTitle] = useState('')
  const [notificationHistory, setNotificationHistory] = useState<NotificationHistoryRow[]>([])
  const [notificationHistoryLoading, setNotificationHistoryLoading] = useState(false)
  const [notificationHistoryError, setNotificationHistoryError] = useState<string | null>(null)
  const [hasNotificationHistory, setHasNotificationHistory] = useState<boolean | null>(null)
  const {
    exportProjectsLoading,
    exportMaterialsLoading,
    exportBidsLoading,
    exportPeopleLoading,
    exportJobsLoading,
    exportChecklistLoading,
    exportReportsLoading,
    exportProspectsLoading,
    exportSettingsLoading,
    exportAllLoading,
    exportError,
    lastFullBackupAtIso,
    exportBackupBusy,
    exportProjectsBackup,
    exportMaterialsBackup,
    exportBidsBackup,
    exportPeopleBackup,
    exportJobsBackup,
    exportChecklistBackup,
    exportReportsBackup,
    exportProspectsBackup,
    exportSettingsBackup,
    exportAllBackup,
  } = useSettingsBackupExports(authUser?.id)
  const [reportTemplates, setReportTemplates] = useState<Array<{ id: string; name: string }>>([])
  const [reportNotificationTemplateIds, setReportNotificationTemplateIds] = useState<Set<string>>(new Set())
  const [reportNotificationSaving, setReportNotificationSaving] = useState(false)
  const [myReportsModalOpen, setMyReportsModalOpen] = useState(false)
  const [selectedReport, setSelectedReport] = useState<{ id: string; template_name: string; job_display_name: string; created_at: string; created_by_name: string; field_values?: Record<string, string>; reported_at_lat?: number | null; reported_at_lng?: number | null } | null>(null)
  const [viewReportModalOpen, setViewReportModalOpen] = useState(false)
  const [reportForEdit, setReportForEdit] = useState<ReportForEdit | null>(null)
  const [editReportModalOpen, setEditReportModalOpen] = useState(false)
  const [impersonating, setImpersonating] = useState(
    () => typeof window !== 'undefined' && !!localStorage.getItem('impersonation_original')
  )


  async function handleBackToMyAccount() {
    setImpersonating(false)
    // One kernel with the header's Exit: the dev's session back, or this browser signed out.
    await leaveViewAsHere()
  }


  async function loadData() {
    if (!authUser?.id) {
      setSelfPaySalaryLoaded(false)
      setSelfIsSalariedInPayConfig(false)
      setLoading(false)
      return
    }
    setSelfPaySalaryLoaded(false)
    setSelfIsSalariedInPayConfig(false)
    const { data: me, error: eMe } = await supabase
      .from('users')
      .select('role, estimator_service_type_ids, estimator_prospects_access, name, email, phone')
      .eq('id', authUser.id)
      .single()
    if (eMe) {
      const failure = recoveryFailureFromError(eMe, 'Your account did not load.')
      setError(failure.message)
      setFirstReadFailure(failure)
      setSelfIsSalariedInPayConfig(false)
      setSelfPaySalaryLoaded(true)
      setLoading(false)
      return
    }
    const meRow = me as {
      role: UserRole
      estimator_service_type_ids?: string[] | null
      estimator_prospects_access?: boolean | null
      name?: string
      email?: string
      phone?: string | null
    } | null
    const role = meRow?.role ?? null
    const loadedName = meRow?.name ?? ''
    setFirstReadFailure(null)
    applyProfileRow(meRow)
    const estIds = meRow?.estimator_service_type_ids
    setMyRole(role)
    setMyEstimatorProspectsAccess(role === 'estimator' && !!meRow?.estimator_prospects_access)
    if (role === 'estimator' && estIds && estIds.length > 0) {
      setEstimatorServiceTypeIds(estIds)
    } else {
      setEstimatorServiceTypeIds(null)
    }

    await refreshSelfPaySalaryForPayName(loadedName)


    // Load dashboard button visibility for dev, master, assistant
    if (role === 'dev' || role === 'master_technician' || isAssistantLike(role)) {
      const [{ data: btnRows }, { data: dashPref }] = await Promise.all([
        supabase.from('user_dashboard_buttons').select('button_key, visible').eq('user_id', authUser.id),
        supabase.from('user_dashboard_preferences').select('quick_buttons_placement').eq('user_id', authUser.id).maybeSingle(),
      ])
      const defaults: Record<string, boolean> = { job: true, job_labor: true, bid: true, project: true, part: true, assembly: true, prospect: true, inspections: true, builder_review: role === 'master_technician' }
      const map = { ...defaults }
      for (const r of (btnRows ?? []) as Array<{ button_key: string; visible: boolean }>) {
        if (r.button_key in map) map[r.button_key] = r.visible
      }
      setDashboardButtons(map)
      const placement = (dashPref as { quick_buttons_placement?: string } | null)?.quick_buttons_placement
      // Default is with_pins (matches Dashboard); an explicit 'top' row is honored.
      setDashboardQuickButtonsPlacement(placement === 'top' ? 'top' : 'with_pins')

      // Load report templates and report notification preferences
      const [templatesRes, prefsRes] = await Promise.all([
        supabase.from('report_templates').select('id, name').order('sequence_order'),
        supabase.from('user_report_notification_preferences').select('template_id').eq('user_id', authUser.id),
      ])
      setReportTemplates((templatesRes.data ?? []) as Array<{ id: string; name: string }>)
      setReportNotificationTemplateIds(new Set((prefsRes.data ?? []).map((p: { template_id: string }) => p.template_id)))

      const { data: goalUsers } = await supabase
        .from('users')
        .select('id, name, email')
        .is('archived_at', null)
        .order('name')
      setGoalPickerUsers((goalUsers ?? []) as Array<{ id: string; name: string | null; email: string | null }>)

    }
    
    // The roster the People & teams tab's groups and pins pick from: the office's since v2.6755 (punch list #188), a dev's before.
    if (isOfficeRole(role)) {
    const { data: list, error: eList } = await supabase
      .from('users')
      .select('id, email, name, role, last_sign_in_at, estimator_prospects_access, estimator_service_type_ids, primary_service_type_ids, superintendent_service_type_ids, subcontractor_service_type_ids, helpers_service_type_ids')
      .is('archived_at', null)
      .order('name')
    if (eList) setError(formatErrorMessage(eList, 'The team list did not load.'))
    else setUsers((list as UserRow[]) ?? [])
    }

    // People directory / groups / pay-approved data is owned by useSettingsPeopleDirectory

    // Load email templates and service types if dev; service types also for estimators (Material Part/Assembly Types)
    if (role === 'dev' || role === 'estimator') {
      await loadServiceTypes()
    }
    setLoading(false)
  }

  async function saveReportNotificationPreferences(e: React.FormEvent) {
    e.preventDefault()
    if (!authUser?.id || (myRole !== 'dev' && myRole !== 'master_technician' && !isAssistantLike(myRole))) return
    setReportNotificationSaving(true)
    const currentIds = reportNotificationTemplateIds
    const { data: existing } = await supabase
      .from('user_report_notification_preferences')
      .select('template_id')
      .eq('user_id', authUser.id)
    const existingIds = new Set((existing ?? []).map((p: { template_id: string }) => p.template_id))
    for (const tid of currentIds) {
      if (!existingIds.has(tid)) {
        await supabase.from('user_report_notification_preferences').insert({ user_id: authUser.id, template_id: tid })
      }
    }
    for (const tid of existingIds) {
      if (!currentIds.has(tid)) {
        await supabase.from('user_report_notification_preferences').delete().eq('user_id', authUser.id).eq('template_id', tid)
      }
    }
    setReportNotificationSaving(false)
    showToast('Report notification preferences saved.', 'success')
  }

  function toggleReportNotificationTemplate(templateId: string) {
    setReportNotificationTemplateIds((prev) => {
      const next = new Set(prev)
      if (next.has(templateId)) next.delete(templateId)
      else next.add(templateId)
      return next
    })
  }

  useEffect(() => {
    loadData()
  }, [authUser?.id])

  useEffect(() => {
    if (!dailyGoalsTargetUserId) {
      setDailyGoalsRows([])
      return
    }
    let cancelled = false
    setDailyGoalsLoading(true)
    void supabase
      .from('user_dashboard_goals')
      .select('id, body, sort_order')
      .eq('user_id', dailyGoalsTargetUserId)
      .order('sort_order', { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return
        setDailyGoalsLoading(false)
        if (error) {
          setError(formatErrorMessage(error, 'The daily goals did not load.'))
          setDailyGoalsRows([])
          return
        }
        setDailyGoalsRows((data ?? []) as Array<{ id: string; body: string; sort_order: number }>)
      })
    return () => {
      cancelled = true
    }
  }, [dailyGoalsTargetUserId])

  useEffect(() => {
    if (!authUser?.id) return
    supabase
      .from('notification_history')
      .select('id')
      .eq('recipient_user_id', authUser.id)
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        setHasNotificationHistory(error ? false : !!data)
      })
  }, [authUser?.id])

  useEffect(() => {
    if (!notificationHistoryOpen || !authUser?.id) return
    setNotificationHistoryError(null)
    setNotificationHistoryLoading(true)
    supabase
      .from('notification_history')
      .select('*')
      .eq('recipient_user_id', authUser.id)
      .order('sent_at', { ascending: false })
      .limit(100)
      .then(({ data, error }) => {
        setNotificationHistoryLoading(false)
        if (error) {
          setNotificationHistoryError(error.message)
          return
        }
        setNotificationHistory((data ?? []) as NotificationHistoryRow[])
      })
  }, [notificationHistoryOpen, authUser?.id])

  async function loadMutedTasks() {
    if (!authUser?.id) return
    const { data: prefs, error } = await supabase
      .from('user_checklist_item_mute_preferences')
      .select('checklist_item_id, muted_until')
      .eq('user_id', authUser.id)
      .gt('muted_until', new Date().toISOString())
    if (error) return
    const itemIds = (prefs ?? []).map((p) => p.checklist_item_id)
    if (itemIds.length === 0) {
      setMutedTasks([])
      return
    }
    const { data: items } = await supabase
      .from('checklist_items')
      .select('id, title')
      .in('id', itemIds)
    const titleMap = new Map((items ?? []).map((i) => [i.id, i.title ?? 'Untitled']))
    const list = (prefs ?? []).map((p) => ({
      checklist_item_id: p.checklist_item_id,
      task_title: titleMap.get(p.checklist_item_id) ?? 'Untitled',
      muted_until: p.muted_until,
    }))
    setMutedTasks(list)
  }

  useEffect(() => {
    if (!mutedTasksOpen || !authUser?.id) return
    setMutedTasksLoading(true)
    loadMutedTasks().finally(() => setMutedTasksLoading(false))
  }, [mutedTasksOpen, authUser?.id])

  async function loadIgnoredTaskTypes() {
    if (!authUser?.id) return
    try {
      const rows = await withSupabaseRetry(
        async () =>
          supabase
            .from('dev_ignored_checklist_items')
            .select('checklist_item_id, ignored_at')
            .eq('dev_user_id', authUser.id),
        'load dev ignored checklist items',
      )
      const prefs = (rows ?? []) as Array<{ checklist_item_id: string; ignored_at: string }>
      const itemIds = prefs.map((p) => p.checklist_item_id)
      if (itemIds.length === 0) {
        setIgnoredTaskTypes([])
        return
      }
      const items = await withSupabaseRetry(
        async () => supabase.from('checklist_items').select('id, title').in('id', itemIds),
        'load checklist items for ignored types',
      )
      const itemRows = (items ?? []) as Array<{ id: string; title: string | null }>
      const titleMap = new Map(itemRows.map((i) => [i.id, i.title ?? 'Untitled']))
      const list = prefs.map((p) => ({
        checklist_item_id: p.checklist_item_id,
        task_title: titleMap.get(p.checklist_item_id) ?? 'Untitled',
        ignored_at: p.ignored_at,
      }))
      list.sort((a, b) => new Date(b.ignored_at).getTime() - new Date(a.ignored_at).getTime())
      setIgnoredTaskTypes(list)
    } catch (e) {
      setError(formatErrorMessage(e))
      setIgnoredTaskTypes([])
    }
  }

  useEffect(() => {
    if (!ignoredTaskTypesOpen || !authUser?.id || myRole !== 'dev') return
    setIgnoredTaskTypesLoading(true)
    loadIgnoredTaskTypes().finally(() => setIgnoredTaskTypesLoading(false))
  }, [ignoredTaskTypesOpen, authUser?.id, myRole])

  useEffect(() => {
    if (notificationHistoryOpen) {
      const el = document.getElementById('notification-history-content')
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [notificationHistoryOpen])

  const loadMyPins = useCallback(async () => {
    if (!authUser?.id) {
      setMyPins([])
      setPinsLoading(false)
      return
    }
    setPinsLoading(true)
    const pins = await getMergedFilteredPins(authUser.id, myRole, myEstimatorProspectsAccess)
    setMyPins(pins)
    setPinsLoading(false)
  }, [authUser?.id, myRole, myEstimatorProspectsAccess])

  useEffect(() => {
    loadMyPins()
  }, [loadMyPins])

  useEffect(() => {
    const onPinsChanged = () => {
      loadMyPins()
    }
    window.addEventListener('pipetooling-pins-changed', onPinsChanged)
    return () => window.removeEventListener('pipetooling-pins-changed', onPinsChanged)
  }, [loadMyPins])

  // For estimators: sync selected service types to visible list when it changes
  useEffect(() => {
    if (myRole !== 'estimator' || !estimatorServiceTypeIds?.length || serviceTypes.length === 0) return
    const visibleIds = serviceTypes.filter((st) => estimatorServiceTypeIds.includes(st.id)).map((st) => st.id)
    if (visibleIds.length === 0) return
    setSelectedServiceTypeForParts((prev) => (prev && visibleIds.includes(prev) ? prev : visibleIds[0]!))
    setSelectedServiceTypeForAssemblies((prev) => (prev && visibleIds.includes(prev) ? prev : visibleIds[0]!))
  }, [myRole, estimatorServiceTypeIds, serviceTypes])

  const settingsJumpGroups = useMemo(() => getZonedSettingsGroups(myRole), [myRole])
  // v2.4041 / v2.4061: the doors under the rail's search — Job Parts Tally (everyone), View as… (dev, not while imitating), Punch list (dev + master).
  const settingsDoors = settingsRailDoors(myRole, { impersonating })
  // Titles + page-hint lines come from the zoned group defs (one source of truth).
  const settingsGroupMeta = useMemo(() => new Map(settingsJumpGroups.map((g) => [g.id, g])), [settingsJumpGroups])
  const settingsGroupTitle = (id: string, fallback: string) => settingsGroupMeta.get(id)?.label ?? fallback
  const settingsGroupHint = (id: string) => settingsGroupMeta.get(id)?.pagesHint

  // Contracts & terms: its Edit doors open a collapsed editor on Bids & materials, and its
  // sample doors open a step on What customers see. Callbacks, not links, so the same door works
  // twice in a row (the rail changes the tab without changing the URL).
  const [bidCoverLetterOpenSignal, setBidCoverLetterOpenSignal] = useState(0)
  /** v2.4108: the Contracts & terms row to open on arrival from What customers see (the tab's rows start closed). */
  const [contractsOpenEntryId, setContractsOpenEntryId] = useState<string | null>(null)
  const openContractEditorSection = useCallback(
    (anchorId: string) => {
      if (anchorId === ANCHOR_ESTIMATE_PUBLIC_TERMS) setEstimatePublicTermsSectionOpen(true)
      else if (anchorId === ANCHOR_ESTIMATE_CX_DEFAULTS) setEstimateCxSectionOpen(true)
      else if (anchorId === ANCHOR_BID_COVER_LETTER_DEFAULTS) setBidCoverLetterOpenSignal((n) => n + 1)
    },
    [setEstimatePublicTermsSectionOpen, setEstimateCxSectionOpen],
  )

  // Deep links into Settings: /settings?tab=<group-id> and /settings#<section-anchor>
  // (dashboard banners + Calendar). Applied once per unique URL value, re-attempted
  // when the role-filtered groups arrive so a valid target isn't lost to load order.
  const location = useLocation()
  const navigate = useNavigate()
  const appliedDeepLinkRef = useRef<string | null>(null)
  /** `?focus=issuer.companyName` (v2.3697): the Lien desk's door to the claimant's name and address. */
  const settingsFocus = settingsFocusParam(location.search)
  // Jobs, bills and liens’ cards (punch list #261): one element per card, placed under its heading by the kernel's order
  // and gate (`lib/settings/jobsBillingGroups.ts`); the dev-only cards are built for a dev alone, as the page's own
  // gates had it. The company owner account and the labor rate keep their state in this page (`useSettingsJobsAdmin`).
  const jobsDevCards = settingsJobsDevCards({
    saveJobOwnerOverrides,
    users,
    companyOwnerUserId,
    setCompanyOwnerUserId,
    jobOwnerOverridesSaving,
    jobCountByUserId,
    reassignTargetByUserId,
    setReassignTargetByUserId,
    reassignSubmitting,
    setReassignSourceUserId,
    setReassignTargetUserId,
    setReassignConfirmOpen,
    reassignConfirmOpen,
    reassignSourceUserId,
    reassignTargetUserId,
    confirmReassignJobs,
    saveDefaultLaborRate,
    defaultLaborRate,
    setDefaultLaborRate,
    defaultLaborRateSaving,
  })
  const issuerFocus = settingsFocus?.startsWith('issuer.') ? settingsFocus.slice('issuer.'.length) : null
  // PR 3 (v2.6638): each Billing and money card's live value on its folded row, read again when a card folds.
  const jobsBillingValues = useJobsBillingValueLines(myRole)
  // Punch list #188 (v2.6756): every card is built here and the kernel mounts each for its row's audience, so a card
  // a role is not shown never renders (jobsBillingCardVisible); before, this block was built for a dev alone.
  const jobsBillingCards: JobsBillingCardElements = {
    ...jobsDevCards.cards,
    rates: <RatesChargedByCrewSettingsBlock />,
    markup: <MaterialsMarkupSettingsBlock />,
    'trip-charges': <TripChargeAmountsSettingsBlock />,
    developments: <DevelopmentsSettingsBlock />,
    'city-lines': <JobAddressCityListSettingsBlock />,
    'county-suggestions': <TxCountyMapSettingsBlock />,
    'invoice-issuer': <PhysicalInvoiceIssuerDevSettingsBlock focusField={issuerFocus} />,
    'invoice-footer': <PhysicalInvoiceFooterDevSettingsBlock />,
    'stripe-footer': <StripeInvoiceFooterDevSettingsBlock />,
    'bill-memo': <BillCustomerMemoDevSettingsBlock />,
    'legal-firm': <LegalFirmSettingsBlock />,
    uncollectible: <UncollectibleListSettingsBlock />,
    docsmit: <DocsmitDevSettingsBlock />,
    'hide-hcp': <HideHcpFieldSettingsBlock />,
    'job-book': <JobBookSettingsSection onDbError={(msg) => setError(msg)} />,
    photos: <ReportPhotoSizeSettingsBlock canSet={myRole === 'dev' || myRole === 'master_technician'} />,
    'test-reports': <TestReportSettingsBlock />,
    'stage-checklists': <StageChecklistSettingsCard />,
    'machine-templates': <MachineTemplatesSettingsCard />,
    'owner-of-record': <OwnerAutoConfirmSettingsBlock />,
    'line-budgets': <LineBudgetSettingsBlock />,
    'gc-card': <GcCardBillSettingsBlock />,
    'gc-office-notices': <GcOfficeNoticesSettingsBlock />,
    'gc-customer-notice': <GcCustomerDueNoticesSettingsBlock />,
    'gc-cutoff': <GcBillDayCutoffSettingsBlock />,
    trips: <TripFarMilesSettingsBlock />,
    'clock-away': <OffLotMilesSettingsBlock />,
  }
  useEffect(() => {
    const key = `${location.search}|${location.hash}`
    if (appliedDeepLinkRef.current === key) return
    const { tabId, anchorId } = resolveSettingsDeepLink(location.search, location.hash)
    if (!tabId && !anchorId) {
      appliedDeepLinkRef.current = key
      return
    }
    if (tabId) {
      if (!settingsJumpGroups.some((g) => g.id === tabId)) return // groups not loaded yet (or not visible to this role) — retry on next groups change
      setActiveSettingsTab(tabId)
    }
    appliedDeepLinkRef.current = key
    if (anchorId) {
      // Page pins sit inside a collapsed group on Your dashboard — open it so the
      // anchor has something to land on (Tier-2 #17).
      if (anchorId === 'settings-page-pins') setFinancialPinsSectionOpen(true)
      openContractEditorSection(anchorId)
      // The owning tab mounts conditionally and its sections hydrate from async
      // data, so the anchor can appear well after this effect runs, and before the
      // cards above it have their height. Find it, scroll to it, and hold it there
      // until the page settles (the rail search's own helper; punch list #181).
      pollScrollToSettingsAnchor(anchorId)
    }
  }, [location.search, location.hash, settingsJumpGroups, setFinancialPinsSectionOpen, openContractEditorSection])

  // `/settings#view-as` (v2.4041): the address-bar door to View as — open the panel, then drop the hash so a reload does not reopen it.
  useEffect(() => {
    // Wait for the role (finding 973, v2.9405): on a cold load it is not read yet, and dropping the hash then lost the door.
    const act = settingsViewAsHashAct(location.hash, myRole, impersonating)
    if (act === 'none' || act === 'wait') return
    if (act === 'open') setViewAsOpen(true)
    navigate({ pathname: location.pathname, search: location.search, hash: '' }, { replace: true })
  }, [location.hash, location.pathname, location.search, myRole, impersonating, navigate])

  useEffect(() => {
    const first = settingsJumpGroups[0]
    if (!first) return
    // Functional update: when this fires in the same commit as the deep-link
    // effect above, `prev` is the just-queued deep-link tab (not this render's
    // stale closure value), so a valid deep link is never clobbered.
    setActiveSettingsTab((prev) => (settingsJumpGroups.some((g) => g.id === prev) ? prev : (landingTab(settingsJumpGroups, readRecentTabs(typeof localStorage === 'undefined' ? null : localStorage, settingsJumpGroups)) ?? first.id)))
  }, [settingsJumpGroups, activeSettingsTab])

  // v2.3539: remember the tab you are on, for the chips and for next time.
  useEffect(() => {
    if (!activeSettingsTab || settingsJumpGroups.length === 0) return
    const storage = typeof localStorage === 'undefined' ? null : localStorage
    setRecentTabs((prev) => rememberTab(storage, prev.length ? prev : readRecentTabs(storage, settingsJumpGroups), activeSettingsTab))
  }, [activeSettingsTab, settingsJumpGroups])


  if (loading) return <p>Loading…</p>
  if (error && !myRole) {
    // The first read's failure says its reason and offers Retry where one helps (punch list #406). It was one raw red line.
    if (firstReadFailure) {
      const readAgain = () => {
        setError(null)
        setFirstReadFailure(null)
        setLoading(true)
        void loadData()
      }
      return <OfflineRetryPanel failure={firstReadFailure} onRetry={readAgain} surface="settings-first-read" idempotent />
    }
    return <p style={{ color: 'var(--text-red-700)' }}>{error}</p>
  }

  // For estimators with restrictions, only show approved service types in Material Part/Assembly Types
  // A billing-only type has no materials; the catalog list below keeps every type to edit.
  const visibleServiceTypesForMaterials = myRole === 'estimator' && estimatorServiceTypeIds && estimatorServiceTypeIds.length > 0
    ? pickableServiceTypes(serviceTypes).filter((st) => estimatorServiceTypeIds.includes(st.id))
    : pickableServiceTypes(serviceTypes)
  // Punch list #188 row 76 (v2.6766): the same catalog, the same pause — an estimator deletes behind a typed name or count.
  const canDeleteMaterialTypes = isEstimatorOrDev(myRole)


  return (
    <div>
      {impersonating && (
        <div
          style={{
            marginBottom: '1rem',
            padding: '0.75rem 1rem',
            background: 'var(--bg-amber-100)',
            border: '1px solid #f59e0b',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <span style={{ color: 'var(--text-amber-800)', fontWeight: 500 }}>
            Signed in as {settingsImpersonationBannerLine}
          </span>
          <button
            type="button"
            onClick={handleBackToMyAccount}
            title={settingsImpersonationExitTitle}
            aria-label={impersonationExitPressName(settingsImpersonationExitLabel)}
            style={{
              padding: '0.35rem 0.75rem',
              background: 'var(--bg-amber-100)',
              color: 'var(--text-amber-800)',
              border: '1px solid #f59e0b',
              borderRadius: 4,
              fontWeight: 600,
              cursor: 'pointer',
              maxWidth: '18rem',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {settingsImpersonationExitLabel}
          </button>
        </div>
      )}
      {viewAsOpen ? <ViewAsPanel onClose={() => setViewAsOpen(false)} /> : null}
      {/* v2.3539: the rail — groups as one list beside the setting, search on top, the doors (v2.4041), recent tabs, the role note. */}
      <div className="settingsShell">
        <SettingsRail
          groups={settingsJumpGroups}
          activeId={activeSettingsTab}
          onSelect={setActiveSettingsTab}
          doors={
            settingsDoors.length ? (
              <div className="settingsRailDoors" aria-label="Doors">
                {settingsDoors.map((d) =>
                  d.to ? (
                    <Link key={d.id} to={d.to} className="settingsRailDoor" title={d.title}>
                      {d.label}
                    </Link>
                  ) : (
                    <button key={d.id} type="button" className="settingsRailDoor" title={d.title} onClick={() => setViewAsOpen(true)}>
                      {d.label}
                    </button>
                  ),
                )}
              </div>
            ) : null
          }
          recent={recentChips(recentTabs, activeSettingsTab, settingsJumpGroups)}
          hiddenNote={hiddenTabsNote(hiddenTabsCount(myRole))}
          search={
          <SettingsSearchBar
            groups={settingsJumpGroups}
            role={myRole}
            onPick={(entry) => {
              setActiveSettingsTab(entry.tabId)
              // Guide-backed hit (v2.2902, J28-F4): route through the ?tab=&g= deep link so the
              // Guides tab mounts with the article open (GuideBrowser reads the guide param).
              const guideQuery = settingsSearchGuideQuery(location.search, entry)
              if (guideQuery) {
                navigate({ pathname: location.pathname, search: guideQuery, hash: '' }, { replace: true })
                return
              }
              if (entry.anchorId === 'settings-page-pins') setFinancialPinsSectionOpen(true)
              if (entry.anchorId) pollScrollToSettingsAnchor(entry.anchorId)
            }}
          />
          }
          footer={
            <>
              {/* Two presses, each named for what it ends (punch list #524). */}
              <button type="button" onClick={() => void signOutHere('device')} title={SIGN_OUT_WORDS.deviceWhy} data-testid="settings-sign-out-device">
                {SIGN_OUT_WORDS.device}
              </button>
              <button type="button" onClick={() => void signOutHere('everywhere')} title={SIGN_OUT_WORDS.everywhereWhy} data-testid="settings-sign-out-everywhere">
                {SIGN_OUT_WORDS.everywhere}
              </button>
              <button type="button" onClick={openPasswordChange}>
                Change password
              </button>
            </>
          }
        />
        <div className="settingsContent">

      <div style={{ display: activeSettingsTab === 'settings-recent-push' ? undefined : 'none' }}>
        {/* Punch list #188 row 31 (v2.6762): did it go is a question the owner asks, so he reads the log with a dev. */}
        <SettingsRecentEmailsSent
          canRead={isOwnerOrDev(myRole)}
          onOpenStream={(key) => {
            setEmailStreamFocus({ key, nonce: Date.now() })
            setActiveSettingsTab('settings-emails')
          }}
        />
        <SettingsRecentPushNotifications userId={authUser?.id} />
      </div>

      {/* Punch list #188 row 5 (v2.6753): the owner's with a dev's; the streams' keys and get_global_email_schedule admit is_master_or_dev(). */}
      {isOwnerOrDev(myRole) && (
        <SettingsGroup id="settings-emails" hidden={activeSettingsTab !== 'settings-emails'} title={settingsGroupTitle('settings-emails', 'Emails & reports')} description={settingsGroupHint('settings-emails')}>
          {activeSettingsTab === 'settings-emails' && <SettingsEmailStreamsSection focus={emailStreamFocus} />}
        </SettingsGroup>
      )}
      <SettingsGroup
        id="settings-account"
        hidden={activeSettingsTab !== 'settings-account'}
        title="Your account"
        titleTrailing={
          <SettingsAccountBackupTrailing
            myRole={myRole}
            lastFullBackupAtIso={lastFullBackupAtIso}
            exportAllBackup={exportAllBackup}
            exportBackupBusy={exportBackupBusy}
          />
        }
      >
        <SettingsAccountTab
          closePasswordChange={closePasswordChange}
          confirmPassword={confirmPassword}
          currentPassword={currentPassword}
          handleEnableLocation={handleEnableLocation}
          handlePasswordChange={handlePasswordChange}
          handleTestNotification={handleTestNotification}
          locationLoading={locationLoading}
          locationPermission={locationPermission}
          myProfileEmail={myProfileEmail}
          myProfileError={myProfileError}
          myProfileName={myProfileName}
          myProfilePhone={myProfilePhone}
          myProfileSaving={myProfileSaving}
          myRole={myRole}
          newPassword={newPassword}
          passwordChangeError={passwordChangeError}
          passwordChangeOpen={passwordChangeOpen}
          passwordChangeSubmitting={passwordChangeSubmitting}
          passwordChangeSuccess={passwordChangeSuccess}
          pushNotifications={pushNotifications}
          saveMyProfile={saveMyProfile}
          setConfirmPassword={setConfirmPassword}
          setCurrentPassword={setCurrentPassword}
          setMyProfileEmail={setMyProfileEmail}
          setMyProfileName={setMyProfileName}
          setMyProfilePhone={setMyProfilePhone}
          setNewPassword={setNewPassword}
          setPasswordChangeError={setPasswordChangeError}
          testNotificationError={testNotificationError}
          testNotificationSending={testNotificationSending}
          testNotificationSuccess={testNotificationSuccess}
        />
      </SettingsGroup>

      {/* v2.2088 (reorg mockup A): the Company tab — documents, office address,
          and the Map's default view, gathered from Your account + Templates. */}
      {(myRole === 'dev' || myRole === 'master_technician' || isAssistantLike(myRole) || myRole === 'estimator') && (
        <SettingsGroup
          id="settings-company"
          hidden={activeSettingsTab !== 'settings-company'}
          title={settingsGroupTitle('settings-company', 'Company')}
          description={settingsGroupHint('settings-company')}
        >
          <SettingsCompanyDocumentsSection canManage={isOwnerOrDev(myRole)} />
          {myRole === 'dev' || myRole === 'master_technician' ? <SettingsOrgDefaultsSection /> : null}
          {myRole === 'dev' || myRole === 'master_technician' ? <BankTransferDetailsSettingsBlock /> : null}
          {/* Punch list #188 rows 14 and 15 (v2.6753): the shop's address is the owner's, where the Map opens is the office's. */}
          {isOwnerOrDev(myRole) && <OfficeAddressSettingsBlock />}
          {/* Punch list #307: the names a city lists on a plumbing permit that are us, so a bid reads our own permit as ours. */}
          {isOwnerOrDev(myRole) && <PermitOurNamesSettingsCard />}
          {/* Punch list #457, step 2: the company's legal name and who an outside secrecy paper goes to, the owner's and a dev's to set, the office's to read. */}
          {canReadCompanyPaperValues(myRole) && <SecrecyCompanyValuesCard role={myRole} />}
          {/* Punch list #261 PR 2: the office's county beside the office address, off Jobs, bills and liens; its old anchor still lands here. */}
          {myRole === 'dev' && (
            <SettingsFoldCard card={MOVED_SETTINGS_CARDS['office-county']} track="settings-company">
              <OfficeCountySettingsBlock />
            </SettingsFoldCard>
          )}
          {isOfficeRole(myRole) && <MapDefaultViewSettingsBlock />}
        </SettingsGroup>
      )}

      {activeSettingsTab === 'settings-account' && authUser?.id && (
        <SettingsAccountSchedulingTab
          authUser={authUser}
          myProfileName={myProfileName}
          myRole={myRole}
          salaryWorkdaySectionOpen={salaryWorkdaySectionOpen}
          selfIsSalariedInPayConfig={selfIsSalariedInPayConfig}
          selfPaySalaryLoaded={selfPaySalaryLoaded}
          setSalaryWorkdaySectionOpen={setSalaryWorkdaySectionOpen}
        />
      )}
      {activeSettingsTab === 'settings-account' && authUser?.id && <SettingsMyEmailScheduleSection />}
      {/* v2.3643: a dev's own keys — about YOU, so it lives here, not with the robots' fleet admin. */}
      {/* Your signing code (v2.5788): a master or dev's own code for the Lien desk, set here, typed on any screen. */}
      {activeSettingsTab === 'settings-account' && (myRole === 'dev' || myRole === 'master_technician') && <LienSignCodeCard />}
      {activeSettingsTab === 'settings-account' && myRole === 'dev' && <DevMcpKeysCard />}

      <SettingsGroup id="settings-dashboard" hidden={activeSettingsTab !== 'settings-dashboard'} title={settingsGroupTitle('settings-dashboard', 'Your dashboard')} description={settingsGroupHint('settings-dashboard')}>
        <SettingsDashboardTab
          apTotal={apTotal}
          authUser={authUser}
          billedCount={billedCount}
          billedTotal={billedTotal}
          costMatrixTotal={costMatrixTotal}
          dailyGoalsLoading={dailyGoalsLoading}
          dailyGoalsRows={dailyGoalsRows}
          dailyGoalsSectionOpen={dailyGoalsSectionOpen}
          dailyGoalsTargetUserId={dailyGoalsTargetUserId}
          dashboardButtons={dashboardButtons}
          dashboardButtonsSaving={dashboardButtonsSaving}
          dashboardButtonsSectionOpen={dashboardButtonsSectionOpen}
          dashboardQuickButtonsPlacement={dashboardQuickButtonsPlacement}
          dashboardQuickButtonsPlacementSaving={dashboardQuickButtonsPlacementSaving}
          externalTeamTotal={externalTeamTotal}
          financialPinsSectionOpen={financialPinsSectionOpen}
          goalPickerUsers={goalPickerUsers}
          hasNotificationHistory={hasNotificationHistory}
          ignoredTaskTypes={ignoredTaskTypes}
          ignoredTaskTypesLoading={ignoredTaskTypesLoading}
          ignoredTaskTypesOpen={ignoredTaskTypesOpen}
          ignoredTaskTypesUnignoringId={ignoredTaskTypesUnignoringId}
          loadBilledTotalAndPinnedUsers={loadBilledTotalAndPinnedUsers}
          loadCostMatrixPinnedUsers={loadCostMatrixPinnedUsers}
          loadExternalTeamTotalAndPinnedUsers={loadExternalTeamTotalAndPinnedUsers}
          loadIgnoredTaskTypes={loadIgnoredTaskTypes}
          loadMutedTasks={loadMutedTasks}
          loadSupplyHousesAPTotalAndPinnedUsers={loadSupplyHousesAPTotalAndPinnedUsers}
          mutedTasks={mutedTasks}
          mutedTasksLoading={mutedTasksLoading}
          mutedTasksOpen={mutedTasksOpen}
          myPins={myPins}
          myReports={myReports}
          myReportsExpanded={myReportsExpanded}
          myReportsLoading={myReportsLoading}
          myReportsReportEditWindowDays={myReportsReportEditWindowDays}
          myRole={myRole}
          notificationHistory={notificationHistory}
          notificationHistoryError={notificationHistoryError}
          notificationHistoryLoading={notificationHistoryLoading}
          notificationHistoryOpen={notificationHistoryOpen}
          pinAPMasterIds={pinAPMasterIds}
          pinAPMessage={pinAPMessage}
          pinAPSaving={pinAPSaving}
          pinAPUnpinSaving={pinAPUnpinSaving}
          pinBilledMasterIds={pinBilledMasterIds}
          pinBilledMessage={pinBilledMessage}
          pinBilledSaving={pinBilledSaving}
          pinBilledUnpinSaving={pinBilledUnpinSaving}
          pinCostMatrixMasterIds={pinCostMatrixMasterIds}
          pinCostMatrixMessage={pinCostMatrixMessage}
          pinCostMatrixSaving={pinCostMatrixSaving}
          pinCostMatrixUnpinSaving={pinCostMatrixUnpinSaving}
          pinExternalTeamMasterIds={pinExternalTeamMasterIds}
          pinExternalTeamMessage={pinExternalTeamMessage}
          pinExternalTeamSaving={pinExternalTeamSaving}
          pinExternalTeamUnpinSaving={pinExternalTeamUnpinSaving}
          pinnedUserCounts={pinnedUserCounts}
          pinRemovingId={pinRemovingId}
          pinsClearSuccess={pinsClearSuccess}
          pinsLoading={pinsLoading}
          reportNotificationSaving={reportNotificationSaving}
          reportNotificationTemplateIds={reportNotificationTemplateIds}
          reportNotificationsSectionOpen={reportNotificationsSectionOpen}
          reportTemplates={reportTemplates}
          saveReportNotificationPreferences={saveReportNotificationPreferences}
          setDailyGoalsRows={setDailyGoalsRows}
          setDailyGoalsSectionOpen={setDailyGoalsSectionOpen}
          setDailyGoalsTargetUserId={setDailyGoalsTargetUserId}
          setDashboardButtons={setDashboardButtons}
          setDashboardButtonsSaving={setDashboardButtonsSaving}
          setDashboardButtonsSectionOpen={setDashboardButtonsSectionOpen}
          setDashboardQuickButtonsPlacement={setDashboardQuickButtonsPlacement}
          setDashboardQuickButtonsPlacementSaving={setDashboardQuickButtonsPlacementSaving}
          setEditReportModalOpen={setEditReportModalOpen}
          setError={setError}
          setFinancialPinsSectionOpen={setFinancialPinsSectionOpen}
          setIgnoredTaskTypesOpen={setIgnoredTaskTypesOpen}
          setIgnoredTaskTypesUnignoringId={setIgnoredTaskTypesUnignoringId}
          setMuteModalItemId={setMuteModalItemId}
          setMuteModalTitle={setMuteModalTitle}
          setMutedTasksOpen={setMutedTasksOpen}
          setMyReportsExpanded={setMyReportsExpanded}
          setMyReportsModalOpen={setMyReportsModalOpen}
          setNotificationHistoryOpen={setNotificationHistoryOpen}
          setPinAPMasterIds={setPinAPMasterIds}
          setPinAPMessage={setPinAPMessage}
          setPinAPSaving={setPinAPSaving}
          setPinAPUnpinSaving={setPinAPUnpinSaving}
          setPinBilledMasterIds={setPinBilledMasterIds}
          setPinBilledMessage={setPinBilledMessage}
          setPinBilledSaving={setPinBilledSaving}
          setPinBilledUnpinSaving={setPinBilledUnpinSaving}
          setPinCostMatrixMasterIds={setPinCostMatrixMasterIds}
          setPinCostMatrixMessage={setPinCostMatrixMessage}
          setPinCostMatrixSaving={setPinCostMatrixSaving}
          setPinCostMatrixUnpinSaving={setPinCostMatrixUnpinSaving}
          setPinExternalTeamMasterIds={setPinExternalTeamMasterIds}
          setPinExternalTeamMessage={setPinExternalTeamMessage}
          setPinExternalTeamSaving={setPinExternalTeamSaving}
          setPinExternalTeamUnpinSaving={setPinExternalTeamUnpinSaving}
          setPinRemovingId={setPinRemovingId}
          setPinsClearSuccess={setPinsClearSuccess}
          setReportForEdit={setReportForEdit}
          setReportNotificationsSectionOpen={setReportNotificationsSectionOpen}
          setSelectedReport={setSelectedReport}
          setViewReportModalOpen={setViewReportModalOpen}
          showMyReports={showMyReports}
          toggleReportNotificationTemplate={toggleReportNotificationTemplate}
          users={users}
        />
      </SettingsGroup>

      <SettingsGroup id="settings-people" hidden={activeSettingsTab !== 'settings-people'} title={settingsGroupTitle('settings-people', 'People & teams')} description={settingsGroupHint('settings-people')}>
      {/* Punch list #188 rows 8–13 and 22 (v2.6755): the tab is the office's; each block inside reads its own row's audience. */}
      {isOfficeRole(myRole) && (
        <SettingsPeopleTab
          myRole={myRole}
          additionalPeopleSectionOpen={additionalPeopleSectionOpen}
          allPeopleCount={allPeopleCount}
          deleteNonUserPerson={deleteNonUserPerson}
          deletingPersonId={deletingPersonId}
          dispatchGroupError={dispatchGroupError}
          dispatchGroupSavingUserId={dispatchGroupSavingUserId}
          dispatchMemberIds={dispatchMemberIds}
          editPersonEmail={editPersonEmail}
          editPersonError={editPersonError}
          editPersonName={editPersonName}
          editPersonNotes={editPersonNotes}
          editPersonPhone={editPersonPhone}
          editPersonSaving={editPersonSaving}
          editingNonUserPerson={editingNonUserPerson}
          error={error}
          estimatorGroupError={estimatorGroupError}
          estimatorGroupSavingUserId={estimatorGroupSavingUserId}
          estimatorInboxSectionOpen={estimatorInboxSectionOpen}
          estimatorMemberIds={estimatorMemberIds}
          myPeople={myPeople}
          nonUserPeople={nonUserPeople}
          openFindDuplicatesModal={openFindDuplicatesModal}
          mergeDuplicatesModalOpen={mergeDuplicatesModalOpen}
          setMergeDuplicatesModalOpen={setMergeDuplicatesModalOpen}
          mergeDuplicatesLoading={mergeDuplicatesLoading}
          mergeDuplicates={mergeDuplicates}
          mergingPersonName={mergingPersonName}
          handleMergeDuplicate={handleMergeDuplicate}
          payApprovedError={payApprovedError}
          payApprovedMasterIds={payApprovedMasterIds}
          payApprovedMasters={payApprovedMasters}
          payApprovedMastersSectionOpen={payApprovedMastersSectionOpen}
          payApprovedSaving={payApprovedSaving}
          roleVisibilityExpanded={roleVisibilityExpanded}
          saveNonUserPersonEdit={saveNonUserPersonEdit}
          setAdditionalPeopleSectionOpen={setAdditionalPeopleSectionOpen}
          setEditPersonEmail={setEditPersonEmail}
          setEditPersonError={setEditPersonError}
          setEditPersonName={setEditPersonName}
          setEditPersonNotes={setEditPersonNotes}
          setEditPersonPhone={setEditPersonPhone}
          setEditingNonUserPerson={setEditingNonUserPerson}
          setEstimatorInboxSectionOpen={setEstimatorInboxSectionOpen}
          setPayApprovedMastersSectionOpen={setPayApprovedMastersSectionOpen}
          setRoleVisibilityExpanded={setRoleVisibilityExpanded}
          setTaskDispatchSectionOpen={setTaskDispatchSectionOpen}
          taskDispatchSectionOpen={taskDispatchSectionOpen}
          toggleDispatchGroupMember={toggleDispatchGroupMember}
          toggleEstimatorGroupMember={toggleEstimatorGroupMember}
          togglePayApproved={togglePayApproved}
          users={users}
        />
      )}


      {/* v2.2088: review cadence is a People/teams policy, not a Dashboard alert. */}
      {isOwnerOrDev(myRole) && <TeamReviewCadenceSettingsBlock />}
      {(myRole === 'dev' || myRole === 'master_technician') && <SuperintendentBonusSettingsBlock />}
      {/* Punch list #376: the one switch for reminders by email on a staff or sub paper. It ships off. */}
      {(myRole === 'dev' || myRole === 'master_technician') && <PaperRemindersSettingsBlock />}
      {/* Punch list #261 PR 2: the subs' pay schedule under People & teams, off Jobs, bills and liens; its old anchor still lands here. */}
      {/* Punch list #188 row 22 (v2.6755): the pay-run day is payroll's, the controller's with a dev. */}
      {isControllerOrDev(myRole) && (
        <SettingsFoldCard card={MOVED_SETTINGS_CARDS['sub-pay']} track="settings-people">
          <SubPortalPaySettingsBlock />
        </SettingsFoldCard>
      )}

      {/* v2.6545: the catalog of themes on the record, a dev's like the HR file. */}
      {myRole === 'dev' && <LegalThemesSettingsBlock />}

      </SettingsGroup>

      <SettingsGroup id="settings-dev-doors" hidden={activeSettingsTab !== 'settings-dev-doors'} title={settingsGroupTitle('settings-dev-doors', 'Dev doors')} description={settingsGroupHint('settings-dev-doors')}>
        {/* Dev doors (v2.5882, punch list #188): the list is a kernel and nothing loads, so the card mounts with the group. */}
        {myRole === 'dev' && <DevDoorsCard />}
      </SettingsGroup>

      <SettingsGroup id="settings-difficulty-criteria" hidden={activeSettingsTab !== 'settings-difficulty-criteria'} title={settingsGroupTitle('settings-difficulty-criteria', 'Difficulty criteria')} description={settingsGroupHint('settings-difficulty-criteria')}>
        {/* Difficulty criteria (punch list #357 PR 1, v2.7275): the scales a GC is rated on, versioned. Mounted while open, so the versions are read each time. */}
        {activeSettingsTab === 'settings-difficulty-criteria' && myRole === 'dev' && <DifficultyCriteriaCard />}
      </SettingsGroup>

      <SettingsGroup id="settings-usage" hidden={activeSettingsTab !== 'settings-usage'} title={settingsGroupTitle('settings-usage', 'Usage')} description={settingsGroupHint('settings-usage')}>
        {activeSettingsTab === 'settings-usage' && isOwnerOrDev(myRole) && <SettingsUsageTab />}
      </SettingsGroup>

      <SettingsGroup id="settings-what-customers-see" hidden={activeSettingsTab !== 'settings-what-customers-see'} title={settingsGroupTitle('settings-what-customers-see', 'What customers see')} description={settingsGroupHint('settings-what-customers-see')}>
        {activeSettingsTab === 'settings-what-customers-see' && canSeeWhatCustomersSee(myRole) && (
          <SettingsWhatCustomersSeeTab
            onOpenContract={(entryId) => {
              setContractsOpenEntryId(entryId)
              setActiveSettingsTab(CONTRACTS_TAB_ID)
              pollScrollToSettingsAnchor(contractAnchorId(entryId))
            }}
          />
        )}
      </SettingsGroup>

      <SettingsGroup id="settings-what-the-team-sees" hidden={activeSettingsTab !== 'settings-what-the-team-sees'} title={settingsGroupTitle('settings-what-the-team-sees', 'What the team sees')} description={settingsGroupHint('settings-what-the-team-sees')}>
        {activeSettingsTab === 'settings-what-the-team-sees' && isOwnerOrDev(myRole) && <SettingsWhatTheTeamSeesTab />}
      </SettingsGroup>

      <SettingsGroup id="settings-what-everyone-sees" hidden={activeSettingsTab !== 'settings-what-everyone-sees'} title={settingsGroupTitle('settings-what-everyone-sees', 'What everyone sees')} description={settingsGroupHint('settings-what-everyone-sees')}>
        {activeSettingsTab === 'settings-what-everyone-sees' && myRole === 'dev' && <SettingsWhatEveryoneSeesTab />}
      </SettingsGroup>

      <SettingsGroup id={CONTRACTS_TAB_ID} hidden={activeSettingsTab !== CONTRACTS_TAB_ID} title={settingsGroupTitle(CONTRACTS_TAB_ID, 'Contracts & terms')} description={settingsGroupHint(CONTRACTS_TAB_ID)}>
        {/* Mounted while it is open, so it re-reads the wording each time it is opened. */}
        {activeSettingsTab === CONTRACTS_TAB_ID && canSeeWhatCustomersSee(myRole) && (
          <SettingsContractsTab
            role={myRole}
            openEntryId={contractsOpenEntryId}
            onOpenEditor={(tabId, anchorId) => {
              setActiveSettingsTab(tabId)
              openContractEditorSection(anchorId)
              pollScrollToSettingsAnchor(anchorId)
            }}
            onOpenStep={(ref: ContractStepRef) => {
              const params = new URLSearchParams(location.search)
              params.set('tab', 'settings-what-customers-see')
              params.set('step', stepParam(ref))
              params.delete('who')
              navigate({ pathname: location.pathname, search: `?${params.toString()}`, hash: '' }, { replace: true })
              setActiveSettingsTab('settings-what-customers-see')
            }}
          />
        )}
      </SettingsGroup>

      <SettingsGroup id="settings-clauses" hidden={activeSettingsTab !== 'settings-clauses'} title={settingsGroupTitle('settings-clauses', 'Contracts and clauses')} description={settingsGroupHint('settings-clauses')}>
        {/* Mounted while it is open, so it re-reads the clauses and the waiting changes each time it is opened. */}
        {activeSettingsTab === 'settings-clauses' && canEditClause(myRole) && <SettingsClausesTab />}
      </SettingsGroup>

      <SettingsGroup id="settings-phone-texts" hidden={activeSettingsTab !== 'settings-phone-texts'} title={settingsGroupTitle('settings-phone-texts', 'Phone and texts')} description={settingsGroupHint('settings-phone-texts')}>
        {/* Mounted while it is open, so it reads the texts switch, the seats, Quo's seats, the inboxes and the bids@ reader again each time.
            Send texts comes first (v2.5538): it is the one card a text waits on, and the three under it only add names and a second number. */}
        {activeSettingsTab === 'settings-phone-texts' && canSeePhoneAndTexts(myRole) && (
          <div style={{ display: 'grid', gap: '1rem' }}>
            {canSwitchTexts(myRole) && <TextsSwitchSettingsCard />}
            {/* #299 (v2.7142): the receipt text's own switch, off as it ships; it waits on Send texts above. */}
            {canSwitchTexts(myRole) && <ReceiptTextsSettingsCard />}
            <PhoneAndTextsSettingsSection />
            {/* The Quo connection (v2.5718): the key once, then the seats and the inboxes pick from Quo's lists. */}
            <QuoConnectionProvider enabled={canSetAssignSeats(myRole)}>
              <QuoConnectionCard />
              <QuoSeatsSettingsSection />
              <BoxesSettingsCard />
            </QuoConnectionProvider>
            {/* Model keys (punch list #186, v2.5916): a language model's key once, so the report form drafts from a voice note. The card gates itself to the owner or a dev. */}
            <ModelKeysSettingsCard />
            {canSwitchReader(myRole) && <EmailReaderSettingsCard />}
            {/* Mail the app counts (punch list #159): the boxes and labels Quickfill's Email station reads, for the owner and a dev. */}
            {canSetEmailCount(myRole) && <EmailCountSettingsCard />}
            {canSwitchReplyPush(myRole) && <ReplyPushSettingsCard />}
            {/* Office hours (punch list #140 PR 1): the owner and a dev set them; everyone else on the page reads the line. */}
            <OfficeHoursSettingsCard role={myRole} />
            {/* Missed calls (punch list #195 PR 2, v2.6018): the text back after a missed call, after Office hours since it reads them; the owner and a dev set it, everyone else reads. */}
            <MissedCallReplyCard role={myRole} />
            {/* Reminders the app offers (v2.5720): the Flows tab's switch on every step the app can text, for the owner and a dev; nothing for anyone else. */}
            <RemindersSettingsCard role={myRole} />
          </div>
        )}
      </SettingsGroup>

      <SettingsGroup id="settings-flows" hidden={activeSettingsTab !== 'settings-flows'} title={settingsGroupTitle('settings-flows', 'Flows')} description={settingsGroupHint('settings-flows')}>
        {/* Mounted while it is open, so it reads the flow and who is on it each time it is opened. */}
        {activeSettingsTab === 'settings-flows' && canEditFlows(myRole) && <SettingsFlowsTab />}
      </SettingsGroup>

      <SettingsGroup id="settings-training" hidden={activeSettingsTab !== 'settings-training'} title={settingsGroupTitle('settings-training', 'Training')} description={settingsGroupHint('settings-training')}>
        {/* Training (punch list #111, v2.5569): the owner's with a dev since v2.6762 (punch list #188 row 6). Mounted while open, so the counts are read each time. */}
        {activeSettingsTab === 'settings-training' && isOwnerOrDev(myRole) && <SettingsTrainingTab />}
      </SettingsGroup>

      <SettingsGroup id="settings-data" hidden={activeSettingsTab !== 'settings-data'} title={settingsGroupTitle('settings-data', 'Data & recovery')} description={settingsGroupHint('settings-data')}>
      {/* Punch list #188 rows 74 and 77 (v2.6766): the controller's and the owner's sweeps; each block in the tab gates itself. */}
      {(isControllerOrDev(myRole) || isOwnerOrDev(myRole)) && (
        <SettingsDataTab
          myRole={myRole}
          myUserId={authUser?.id ?? null}
          dataBackupSectionOpen={dataBackupSectionOpen}
          setDataBackupSectionOpen={setDataBackupSectionOpen}
          exportError={exportError}
          exportBackupBusy={exportBackupBusy}
          exportProjectsBackup={exportProjectsBackup}
          exportProjectsLoading={exportProjectsLoading}
          exportMaterialsBackup={exportMaterialsBackup}
          exportMaterialsLoading={exportMaterialsLoading}
          exportBidsBackup={exportBidsBackup}
          exportBidsLoading={exportBidsLoading}
          exportPeopleBackup={exportPeopleBackup}
          exportPeopleLoading={exportPeopleLoading}
          exportJobsBackup={exportJobsBackup}
          exportJobsLoading={exportJobsLoading}
          exportChecklistBackup={exportChecklistBackup}
          exportChecklistLoading={exportChecklistLoading}
          exportReportsBackup={exportReportsBackup}
          exportReportsLoading={exportReportsLoading}
          exportProspectsBackup={exportProspectsBackup}
          exportProspectsLoading={exportProspectsLoading}
          exportSettingsBackup={exportSettingsBackup}
          exportSettingsLoading={exportSettingsLoading}
          exportAllBackup={exportAllBackup}
          exportAllLoading={exportAllLoading}
        />
      )}
      {/* Punch list #261 PR 2: HCP reconcile under Data & recovery, off Jobs, bills and liens; its old anchor still lands here.
          Punch list #188 row 25 (v2.6756): reconciling HCP against the books is the controller's, with a dev. */}
      {isControllerOrDev(myRole) && (
        <SettingsFoldCard card={MOVED_SETTINGS_CARDS['hcp-reconcile']} track="settings-data">
          <SettingsHcpReconcileSection />
        </SettingsFoldCard>
      )}
      </SettingsGroup>

      <SettingsGroup id="settings-jobs" hidden={activeSettingsTab !== 'settings-jobs'} title={settingsGroupTitle('settings-jobs', 'Jobs, bills and liens')} description={settingsGroupHint('settings-jobs')}>
      {/* Punch list #261: six headings by the question a person brings, every card under its anchor, the forms folded
          and the switches open, a strip of the headings pinned while the page scrolls. The kernel gates each card by
          role, so a card built above for a role that is not shown it is never mounted. `?focus=issuer.…` opens the
          company block whatever its fold (the Lien desk's and the waiver window's door, v2.3697). */}
      <SettingsJobsBillingGroups role={myRole} cards={jobsBillingCards} forceOpen={{ 'invoice-issuer': issuerFocus != null }} valueLines={jobsBillingValues.lines} onCardFold={jobsBillingValues.refresh} />
      {myRole === 'dev' ? jobsDevCards.modal : null}
      </SettingsGroup>

      {activeSettingsTab === 'settings-catalogs' && (isEstimatorOrDev(myRole) || isOwnerOrDev(myRole)) && (
        <SettingsCatalogsProspectsTab
          myRole={myRole}
          estimateCxByKey={estimateCxByKey}
          estimateCxSaving={estimateCxSaving}
          estimateCxSectionOpen={estimateCxSectionOpen}
          estimateLineItemCatalogRows={estimateLineItemCatalogRows}
          estimateLineItemCatalogSaving={estimateLineItemCatalogSaving}
          estimateLineItemCatalogSectionOpen={estimateLineItemCatalogSectionOpen}
          estimatePublicTermsBody={estimatePublicTermsBody}
          estimatePublicTermsSaving={estimatePublicTermsSaving}
          estimatePublicTermsSectionOpen={estimatePublicTermsSectionOpen}
          prospectCopyJustCheckingIn={prospectCopyJustCheckingIn}
          prospectCopyJustCheckingInSubject={prospectCopyJustCheckingInSubject}
          prospectCopyNoResponse={prospectCopyNoResponse}
          prospectCopyNoResponseSubject={prospectCopyNoResponseSubject}
          prospectCopyPhoneFollowup={prospectCopyPhoneFollowup}
          prospectCopyPhoneFollowupSubject={prospectCopyPhoneFollowupSubject}
          prospectCopySaving={prospectCopySaving}
          prospectCopySectionOpen={prospectCopySectionOpen}
          saveEstimateCustomerCopyDefaults={saveEstimateCustomerCopyDefaults}
          saveEstimateLineItemCatalog={saveEstimateLineItemCatalog}
          saveEstimatePublicTerms={saveEstimatePublicTerms}
          saveProspectCopyDefaults={saveProspectCopyDefaults}
          setEstimateCxByKey={setEstimateCxByKey}
          setEstimateCxSectionOpen={setEstimateCxSectionOpen}
          setEstimateLineItemCatalogRows={setEstimateLineItemCatalogRows}
          setEstimateLineItemCatalogSectionOpen={setEstimateLineItemCatalogSectionOpen}
          setEstimatePublicTermsBody={setEstimatePublicTermsBody}
          setEstimatePublicTermsSectionOpen={setEstimatePublicTermsSectionOpen}
          setProspectCopyJustCheckingIn={setProspectCopyJustCheckingIn}
          setProspectCopyJustCheckingInSubject={setProspectCopyJustCheckingInSubject}
          setProspectCopyNoResponse={setProspectCopyNoResponse}
          setProspectCopyNoResponseSubject={setProspectCopyNoResponseSubject}
          setProspectCopyPhoneFollowup={setProspectCopyPhoneFollowup}
          setProspectCopyPhoneFollowupSubject={setProspectCopyPhoneFollowupSubject}
          setProspectCopySectionOpen={setProspectCopySectionOpen}
        />
      )}








      <SettingsGroup id="settings-catalogs" hidden={activeSettingsTab !== 'settings-catalogs'} title={settingsGroupTitle('settings-catalogs', 'Bids & materials')} description={settingsGroupHint('settings-catalogs')}>
      {(myRole === 'dev' || myRole === 'estimator') && (
        <SettingsCatalogsTab
          assemblyTypeAssemblyCounts={assemblyTypeAssemblyCounts}
          assemblyTypeError={assemblyTypeError}
          assemblyTypeFormOpen={assemblyTypeFormOpen}
          assemblyTypeName={assemblyTypeName}
          assemblyTypeSaving={assemblyTypeSaving}
          assemblyTypes={assemblyTypes}
          canDeleteMaterialTypes={canDeleteMaterialTypes}
          closeEditAssemblyType={closeEditAssemblyType}
          closeEditCountsFixtureGroup={closeEditCountsFixtureGroup}
          closeEditCountsFixtureItem={closeEditCountsFixtureItem}
          closeEditFixtureType={closeEditFixtureType}
          closeEditPartType={closeEditPartType}
          closeEditServiceType={closeEditServiceType}
          countsFixtureGroupError={countsFixtureGroupError}
          countsFixtureGroupFormOpen={countsFixtureGroupFormOpen}
          countsFixtureGroupItems={countsFixtureGroupItems}
          countsFixtureGroupLabel={countsFixtureGroupLabel}
          countsFixtureGroupSaving={countsFixtureGroupSaving}
          countsFixtureGroups={countsFixtureGroups}
          countsFixtureItemError={countsFixtureItemError}
          countsFixtureItemFormOpen={countsFixtureItemFormOpen}
          countsFixtureItemName={countsFixtureItemName}
          countsFixtureItemSaving={countsFixtureItemSaving}
          deleteAssemblyType={deleteAssemblyType}
          deleteCountsFixtureGroup={deleteCountsFixtureGroup}
          deleteCountsFixtureItem={deleteCountsFixtureItem}
          deleteFixtureType={deleteFixtureType}
          deletePartType={deletePartType}
          deleteServiceType={deleteServiceType}
          editingAssemblyType={editingAssemblyType}
          editingCountsFixtureGroup={editingCountsFixtureGroup}
          editingCountsFixtureGroupForItem={editingCountsFixtureGroupForItem}
          editingCountsFixtureItem={editingCountsFixtureItem}
          editingFixtureType={editingFixtureType}
          editingPartType={editingPartType}
          editingServiceType={editingServiceType}
          fixtureTypeError={fixtureTypeError}
          fixtureTypeFormOpen={fixtureTypeFormOpen}
          fixtureTypeLaborBookCounts={fixtureTypeLaborBookCounts}
          fixtureTypeName={fixtureTypeName}
          fixtureTypePriceBookCounts={fixtureTypePriceBookCounts}
          fixtureTypeSaving={fixtureTypeSaving}
          fixtureTypeTakeoffBookCounts={fixtureTypeTakeoffBookCounts}
          fixtureTypes={fixtureTypes}
          loadOrphanMaterialPrices={loadOrphanMaterialPrices}
          managePartsSectionOpen={managePartsSectionOpen}
          moveAssemblyType={moveAssemblyType}
          moveCountsFixtureGroup={moveCountsFixtureGroup}
          moveCountsFixtureItem={moveCountsFixtureItem}
          movePartType={movePartType}
          moveServiceType={moveServiceType}
          myRole={myRole}
          openEditAssemblyType={openEditAssemblyType}
          openEditCountsFixtureGroup={openEditCountsFixtureGroup}
          openEditCountsFixtureItem={openEditCountsFixtureItem}
          openEditFixtureType={openEditFixtureType}
          openEditPartType={openEditPartType}
          openEditServiceType={openEditServiceType}
          partTypeError={partTypeError}
          partTypeFormOpen={partTypeFormOpen}
          partTypeName={partTypeName}
          partTypeOrderIncrement={partTypeOrderIncrement}
          partTypeOrderIncrementUnit={partTypeOrderIncrementUnit}
          setPartTypeOrderIncrement={setPartTypeOrderIncrement}
          setPartTypeOrderIncrementUnit={setPartTypeOrderIncrementUnit}
          partTypePartCounts={partTypePartCounts}
          partTypeSaving={partTypeSaving}
          partTypes={partTypes}
          removeAllUnusedAssemblyTypes={removeAllUnusedAssemblyTypes}
          removeAllUnusedPartTypes={removeAllUnusedPartTypes}
          removeUnusedFixtureTypes={removeUnusedFixtureTypes}
          removingUnusedAssemblyTypes={removingUnusedAssemblyTypes}
          removingUnusedFixtureTypes={removingUnusedFixtureTypes}
          removingUnusedPartTypes={removingUnusedPartTypes}
          saveAssemblyType={saveAssemblyType}
          saveCountsFixtureGroup={saveCountsFixtureGroup}
          saveCountsFixtureItem={saveCountsFixtureItem}
          saveFixtureType={saveFixtureType}
          savePartType={savePartType}
          saveServiceType={saveServiceType}
          selectedServiceTypeForAssemblies={selectedServiceTypeForAssemblies}
          selectedServiceTypeForCountsFixtures={selectedServiceTypeForCountsFixtures}
          selectedServiceTypeForFixtures={selectedServiceTypeForFixtures}
          selectedServiceTypeForParts={selectedServiceTypeForParts}
          serviceTypeColor={serviceTypeColor}
          serviceTypeDescription={serviceTypeDescription}
          serviceTypeError={serviceTypeError}
          serviceTypeFormOpen={serviceTypeFormOpen}
          serviceTypeLedgerBidPrefix={serviceTypeLedgerBidPrefix}
          serviceTypeLedgerJobPrefix={serviceTypeLedgerJobPrefix}
          serviceTypeName={serviceTypeName}
          serviceTypeSaving={serviceTypeSaving}
          serviceTypes={serviceTypes}
          setAssemblyTypeName={setAssemblyTypeName}
          setCountsFixtureGroupLabel={setCountsFixtureGroupLabel}
          setCountsFixtureItemName={setCountsFixtureItemName}
          setFixtureTypeName={setFixtureTypeName}
          setManagePartsSectionOpen={setManagePartsSectionOpen}
          setPartTypeName={setPartTypeName}
          setSelectedServiceTypeForAssemblies={setSelectedServiceTypeForAssemblies}
          setSelectedServiceTypeForCountsFixtures={setSelectedServiceTypeForCountsFixtures}
          setSelectedServiceTypeForFixtures={setSelectedServiceTypeForFixtures}
          setSelectedServiceTypeForParts={setSelectedServiceTypeForParts}
          setServiceTypeColor={setServiceTypeColor}
          setServiceTypeDescription={setServiceTypeDescription}
          setServiceTypeLedgerBidPrefix={setServiceTypeLedgerBidPrefix}
          setServiceTypeLedgerJobPrefix={setServiceTypeLedgerJobPrefix}
          setServiceTypeName={setServiceTypeName}
          setViewingOrphanPrices={setViewingOrphanPrices}
          viewingOrphanPrices={viewingOrphanPrices}
          orphanPrices={orphanPrices}
          setOrphanPrices={setOrphanPrices}
          loadingOrphanPrices={loadingOrphanPrices}
          orphanError={orphanError}
          setOrphanError={setOrphanError}
          deleteOrphanPrice={deleteOrphanPrice}
          deleteAllOrphanPrices={deleteAllOrphanPrices}
          visibleServiceTypesForMaterials={visibleServiceTypesForMaterials}
        />
      )}
      {/* v2.2088: the bid cover letter belongs with Bids, not Templates. Punch list #188 (v2.6764): the cover letter defaults are
          the estimators' words (row 27), the Bid Board value rule the owner's (row 29). */}
      {isEstimatorOrDev(myRole) && <BidCoverLetterDefaultsSettingsBlock openSignal={bidCoverLetterOpenSignal} />}
      {isOwnerOrDev(myRole) && <BidBoardValueRuleSettingsBlock />}
      </SettingsGroup>

      <SettingsGroup id="settings-templates" hidden={activeSettingsTab !== 'settings-templates'} title={settingsGroupTitle('settings-templates', 'Email templates & testing')} description={settingsGroupHint('settings-templates')}>
      {myRole === 'dev' && (
        <SettingsTemplatesTab
          authUser={authUser}
          users={users}
          setError={setError}
        />
      )}
      {myRole === 'dev' && <EasterEggsSettingsBlock users={users} />}
      </SettingsGroup>

      <SettingsGroup id="settings-digital-twins" hidden={activeSettingsTab !== 'settings-digital-twins'} title={settingsGroupTitle('settings-digital-twins', 'Digital twins')} description={settingsGroupHint('settings-digital-twins')}>
      {myRole === 'dev' && <DigitalTwinsPanel />}
      </SettingsGroup>

      {!isSubcontractorLikeRole(myRole) && (
        <SettingsAdvancedTab
          active={activeSettingsTab === 'settings-advanced-tools'}
          isDev={myRole === 'dev'}
          onRoleMaybeChanged={() => { void loadData() }}
          userId={authUser?.id ?? null}
          role={myRole}
        />
      )}

      {showMyReports && (
        <>
          <ReportViewModal
            open={viewReportModalOpen}
            report={selectedReport}
            onClose={() => { setViewReportModalOpen(false); setSelectedReport(null) }}
            viewerRole={myRole}
          />
          <ReportEditModal
            open={editReportModalOpen}
            report={reportForEdit}
            onClose={() => { setEditReportModalOpen(false); setReportForEdit(null) }}
            onSaved={() => {
              setEditReportModalOpen(false)
              setReportForEdit(null)
              loadMyReportsRef.current?.()
            }}
            viewerRole={myRole}
          />
          <MyReportsModal
            open={myReportsModalOpen}
            onClose={() => setMyReportsModalOpen(false)}
            reports={myReports}
            reportEditWindowDays={myReportsReportEditWindowDays}
            onViewReport={(r) => {
              setSelectedReport({ id: r.id, template_name: r.template_name, job_display_name: r.job_display_name, created_at: r.created_at, created_by_name: r.created_by_name, field_values: r.field_values, reported_at_lat: r.reported_at_lat ?? null, reported_at_lng: r.reported_at_lng ?? null })
              setViewReportModalOpen(true)
            }}
            onEditReport={(r) => {
              setReportForEdit({ id: r.id, template_id: r.template_id, template_name: r.template_name, job_display_name: r.job_display_name, created_at: r.created_at, field_values: r.field_values })
              setEditReportModalOpen(true)
            }}
          />
        </>
      )}
      <ChecklistItemMuteModal
        open={!!muteModalItemId}
        checklistItemId={muteModalItemId}
        taskTitle={muteModalTitle}
        authUserId={authUser?.id ?? null}
        onClose={() => setMuteModalItemId(null)}
        onSaved={() => loadMutedTasks()}
      />

      {/* Guides (all roles): the same "How do I…" browser as /help.
          Mounted only while active so its URL param + search focus stay inert
          on other tabs. */}
      {activeSettingsTab === 'settings-guides' && (
        <div id="settings-guides">
          <GuideBrowser />
        </div>
      )}

      <SettingsGroup
        id="settings-release-notes"
        hidden={activeSettingsTab !== 'settings-release-notes'}
        title="Release notes"
      >
        <SettingsReleaseNotesSection notes={RELEASE_NOTES} role={myRole} />
      </SettingsGroup>

      {/* How fast a change ships (v2.6399): the office roles; the row is the ship-pace cron's, so nothing here loads until the tab is open. */}
      {canSeeShipPace(myRole) && activeSettingsTab === 'settings-ship-pace' && (
        <SettingsGroup id="settings-ship-pace" title="How fast a change ships" description={settingsGroupHint('settings-ship-pace')}>
          <SettingsShipPaceSection role={myRole} />
        </SettingsGroup>
      )}
        </div>
      </div>
    </div>
  )
}
