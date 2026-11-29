// The Team Summary's types. Their home is here, under `src/lib`, so the kernels that build a person's summary, rank a
// review and write the summary's page can name them without reading the component's folder (punch list #434: a
// lower layer reads nothing from one above it, `npm run check:layers`).
// `src/components/people/teamSummary/types.ts` exports every one again.
//
// Shared types for the Team Summary inline React surface.
//
// These mirror the types currently defined inline inside `People.tsx`
// (`HoursBreakdown`, `GrossRevenueBreakdown`, `NetRevenueBreakdown`,
// `ProfitAfterOverheadBreakdown`, `OverheadSessionLine`, `TeamSummaryRow`).
// We intentionally redefine them here rather than exporting from `People.tsx`
// to avoid a load-order tangle with the People component's local-function
// scope — the shapes are stable and the structural-typing compiler check
// catches any drift at the wiring site.

export type HoursBreakdown = {
  source: 'salary' | 'hourly' | 'unknown'
  onlyPaidJobs: boolean
  dailyRows: Array<{
    date: string
    hours: number
    crewAllocations: Array<{ hcp: string; jobName: string; address: string; pct: number; hours: number; valueCreated: number }>
  }>
  subLaborRows: Array<{ hcp: string; date: string; hours: number }>
  totals: {
    daily: number
    crew: number
    subLabor: number
    /** The person's hours in the period (clocked, or the salaried 8/0 credit) — the per-hour denominator. */
    totalHours: number
    /** Under "Only paid in full": hours that landed on paid jobs (crew + sub labor). Undefined otherwise. */
    onPaidJobs?: number
  }
}

export type GrossRevenueBreakdown = {
  jobs: Array<{
    jobId: string
    hcp: string
    jobName: string
    totalBill: number
    pctComplete: number
    pctCompleteSource: 'set' | 'assumed'
    valueCreated: number
    totalLaborOnJob: number
    costInPeriod: number
    /** This person's crew clock hours on the job in the period (v2.3360 — the share numerator). */
    hoursInPeriod: number
    /** The job's lifetime crew clock hours, every person (the share denominator). */
    lifetimeHours: number
    ratio: number
    allocatedRevenue: number
  }>
  total: number
}

export type NetRevenueBreakdown = {
  jobs: Array<{
    jobId: string
    hcp: string
    jobName: string
    valueCreated: number
    partsCost: number
    /** Slices of `partsCost` by cost-line tag id (label's tag, else bank category's tag). */
    tagCosts: Record<string, number>
    totalLaborOnJob: number
    revenueBeforeOverhead: number
    costInPeriod: number
    ratio: number
    allocatedNet: number
  }>
  total: number
}

export type ProfitAfterOverheadBreakdown = {
  jobs: Array<{
    jobId: string
    hcp: string
    jobName: string
    allocatedNet: number
    hoursInPeriod: number
  }>
  totalNet: number
  totalHours: number
  fieldHours: number
  overheadHours: number
  unaccountedHours: number
}

export type OverheadSessionLine = {
  workDate: string
  bucket: 'office' | 'bid'
  /** e.g. "8:00 AM" in the company TZ. */
  startTime: string
  /** e.g. "5:00 PM" in the company TZ. */
  endTime: string
  /** Approved closed session hours. */
  hours: number
  /** Bid display number with "B" prefix (e.g. "B201"). Empty for office. */
  bidHcp: string
  /** Bid project name. Empty for office. */
  bidName: string
  /** Bid address. Empty for office or when address blank. */
  bidAddress: string
}

export type TeamSummaryRow = {
  personName: string
  profit: number
  gross: number
  /** This person's share of parts (all card charges, invoices, tally, billed materials — tag lines included). gross − parts − labor = profit. */
  allocatedParts: number
  /** Slices of `allocatedParts` by cost-line tag id (fuel, permits, …). */
  allocatedByTag: Record<string, number>
  /** This person's share of every contributor's labor on the jobs (own labor included). */
  allocatedLabor: number
  revPerHour: number
  profitPerHour: number
  totalHours: number
  overheadHours: number
  officeHours: number
  bidHours: number
  fieldHours: number
  /** Field wage (`hourly_wage`). */
  hourlyWage: number
  /** Wage the office/bid hours are priced at: `office_hourly_wage` when dual-rate applies, else `hourlyWage`. */
  overheadWage: number
  /** Wheels on Labor (v2.2735): the person's vehicle deal; `none` when they have no deal. */
  vehicleArrangement: 'none' | 'own_fuel_paid' | 'company'
  /** The deal's fixed $/field h (company truck: insurance + registration + service + wear ÷ field h, 90-day, v2.5039; own: $0); the override wins. null when unknown. Fuel is never in it (v2.4653). */
  vehicleRate: number | null
  vehicleTruckName: string | null
  /** −(field hours × vehicleRate); 0 with no deal or no fixed rate. Stored negative. */
  vehicleFixedCost: number
  /** −(the person's fuel on no job in the period): their fuel on jobs is in the parts (v2.4653). Stored negative. */
  vehicleFuelOffJobs: number
  /** vehicleFixedCost + vehicleFuelOffJobs; 0 with no deal. Stored negative like the other overhead costs. */
  vehicleCost: number
  overheadLaborCost: number
  hoursBreakdown: HoursBreakdown
  grossBreakdown: GrossRevenueBreakdown
  netBreakdown: NetRevenueBreakdown
  profitBreakdown: ProfitAfterOverheadBreakdown
  overheadSessions: OverheadSessionLine[]
}

/** Pay-config classification used to label "Source:" rows in the modals. */
export type PayConfigSource = 'salary' | 'hourly' | 'unknown'

/**
 * One row in the breakdowns payload that drives the table + drilldown
 * modals. Built by `enrichTeamSummaryRowsForInline()` from the raw
 * `TeamSummaryRow[]`.
 */
export type TeamSummaryBreakdown = {
  idx: number
  name: string
  hb: HoursBreakdown
  gb: GrossRevenueBreakdown
  nb: NetRevenueBreakdown
  pb: ProfitAfterOverheadBreakdown
  totalHours: number
  overheadHours: number
  officeHours: number
  bidHours: number
  fieldHours: number
  hourlyWage: number
  overheadWage: number
  overheadLaborCost: number
  overheadSessions: OverheadSessionLine[]
  gross: number
  allocatedParts: number
  allocatedByTag: Record<string, number>
  /** Wheels on Labor (v2.2735): the person's vehicle deal; `none` when they have no deal. */
  vehicleArrangement: 'none' | 'own_fuel_paid' | 'company'
  /** The deal's fixed $/field h (company truck: insurance + registration + service + wear ÷ field h, 90-day, v2.5039; own: $0); the override wins. null when unknown. Fuel is never in it (v2.4653). */
  vehicleRate: number | null
  vehicleTruckName: string | null
  /** −(field hours × vehicleRate); 0 with no deal or no fixed rate. Stored negative. */
  vehicleFixedCost: number
  /** −(the person's fuel on no job in the period): their fuel on jobs is in the parts (v2.4653). Stored negative. */
  vehicleFuelOffJobs: number
  /** vehicleFixedCost + vehicleFuelOffJobs; 0 with no deal. Stored negative like the other overhead costs. */
  vehicleCost: number
  allocatedLabor: number
  /** Net Revenue (before overhead). Stored under `net` for backward-compat
   * with the iframe code that this component replaces. */
  net: number
  /** Net after overhead deduction; null when overheadRate isn't loaded. */
  profitAfterOverhead: number | null
  /** Overhead burden — this person's field-hour share of the NON-labor
   * overhead pool (office parts), as `−(field hours × parts rate)`. Stored
   * negative (a cost). Office/bid labor is charged separately via
   * `overheadLaborCost`. Null when the overhead rate isn't loaded. */
  overheadBurden: number | null
  revPerHour: number
  netPerHour: number
  profitPerHourAfterOverhead: number | null
  payConfigSource: PayConfigSource
}

/**
 * 90-day overhead rate decomposition used by the "Overhead rate" drilldown.
 * Matches `reviewOverheadRates` in `People.tsx`.
 */
export type OverheadRateDecomp = {
  ratePerHour: number | null
  ratePerRevenueDecimal: number | null
  ratePerLaborDollar: number | null
  windowStart: string | null
  windowEnd: string | null
  officeLabor90d: number
  bidLabor90d: number
  officeParts90d: number
  invoices90d: number
  fieldHours90d: number
  fieldLaborUsd90d: number
}

/** Sort/filter key on the Team Summary table header. */
export type TeamSummarySortKey =
  | 'name'
  | 'totalHours'
  | 'overheadHours'
  | 'overheadLaborCost'
  | 'fieldHours'
  | 'overheadBurden'
  | 'gross'
  | 'net'
  | 'profitAfterOverhead'
  | 'revPerHour'
  | 'netPerHour'
  | 'profitPerHourAfterOverhead'

/** Drilldown modal `type` discriminant. */
export type TeamSummaryDrilldownType =
  | 'hours'
  | 'overhead_hours'
  | 'overhead_labor'
  | 'field_hours'
  | 'overhead_burden'
  | 'gross'
  | 'net'
  | 'profit'
  | 'rev_per_hr'
  | 'net_per_hr'
  | 'profit_per_hr'
  | 'overhead_rate'

/** Imperative handle exposed to the parent so the after-save flow can
 * re-open the Hours drilldown after the data refresh, and so a
 * lifted-out meta header can still open the Overhead rate drilldown.
 * Mirrors the `team-summary-open-hours-drilldown` postMessage path the
 * iframe used. */
export type TeamSummaryInlineHandle = {
  openDrilldown: (personName: string, type: TeamSummaryDrilldownType) => void
  /** Open the global "overhead_rate" drilldown — used when the meta
   * header is rendered outside this component (showInlineMeta=false)
   * and needs to wire its info button back to the same modal. */
  openOverheadRateDrilldown: (triggerEl?: HTMLElement | null) => void
}
