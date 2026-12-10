import { describe, expect, it } from 'vitest'

import {
  MATERIALS_TABS,
  canAccessMaterials,
  canOpenMaterialsTab,
  isOfficeMaterialsTab,
  materialsTabsFor,
  resolveMaterialsTab,
  supplyHousesPaneFor,
} from './materialsTabs'

const ALL_ROLES = ['dev', 'master_technician', 'assistant', 'controller', 'subcontractor', 'helpers', 'estimator', 'primary', 'superintendent'] as const

describe('materialsTabsFor', () => {
  it('gives office roles every tab in canonical order', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller']) {
      expect(materialsTabsFor(role)).toEqual([...MATERIALS_TABS])
    }
  })

  it('gives estimators the books, the PO lanes, the Supply houses directory, What we buy, On site and Deliveries, never the AP ledgers', () => {
    expect(materialsTabsFor('estimator')).toEqual(['parts-book', 'assembly-book', 'assemblies-po', 'purchase-orders', 'supply-houses', 'what-we-buy', 'on-site', 'deliveries'])
    expect(canOpenMaterialsTab('estimator', 'supply-houses')).toBe(true)
    expect(canOpenMaterialsTab('estimator', 'job-accounts')).toBe(false)
    expect(canOpenMaterialsTab('estimator', 'po-generator')).toBe(false)
    // What we buy reads every bill's lines, which the database opens to the office and, since call 7, to an estimator
    // (punch list #298, migration *_estimator_reads_bill_lines). No field role, and no primary.
    expect(canOpenMaterialsTab('estimator', 'what-we-buy')).toBe(true)
    expect(canOpenMaterialsTab('controller', 'what-we-buy')).toBe(true)
    for (const role of ['primary', 'superintendent', 'subcontractor', 'helpers']) expect(canOpenMaterialsTab(role, 'what-we-buy')).toBe(false)
  })

  it('gives primaries and superintendents the two books and On site', () => {
    expect(materialsTabsFor('primary')).toEqual(['parts-book', 'assembly-book', 'on-site'])
    expect(materialsTabsFor('superintendent')).toEqual(['parts-book', 'assembly-book', 'on-site'])
  })

  it('keeps the strip order: Plan, then Purchase, then Track with On site and Deliveries (punch lists #304 and #502)', () => {
    expect([...MATERIALS_TABS]).toEqual(['parts-book', 'assembly-book', 'assemblies-po', 'purchase-orders', 'po-generator', 'supply-houses', 'job-accounts', 'what-we-buy', 'on-site', 'deliveries'])
    expect(resolveMaterialsTab('primary', 'on-site')).toEqual({ tab: 'on-site', redirect: false })
    expect(resolveMaterialsTab('helpers', 'on-site')).toEqual({ tab: 'parts-book', redirect: true })
  })

  it('opens Deliveries to the office and an estimator, and to no primary, superintendent or field role (punch list #502)', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller', 'estimator']) expect(canOpenMaterialsTab(role, 'deliveries')).toBe(true)
    for (const role of ['primary', 'superintendent', 'subcontractor', 'helpers', null]) expect(canOpenMaterialsTab(role, 'deliveries')).toBe(false)
    expect(resolveMaterialsTab('estimator', 'deliveries')).toEqual({ tab: 'deliveries', redirect: false })
    expect(resolveMaterialsTab('primary', 'deliveries')).toEqual({ tab: 'parts-book', redirect: true })
    // It is not one of the office's lanes before the strip's divider: an estimator opens it too.
    expect(isOfficeMaterialsTab('deliveries')).toBe(false)
  })

  it('gives field roles and unknown roles nothing', () => {
    expect(materialsTabsFor('subcontractor')).toEqual([])
    expect(materialsTabsFor('helpers')).toEqual([])
    expect(materialsTabsFor(null)).toEqual([])
    expect(materialsTabsFor(undefined)).toEqual([])
    expect(materialsTabsFor('digital_twin')).toEqual([])
  })

  it('covers all nine roles', () => {
    const allowed = ALL_ROLES.filter((r) => canAccessMaterials(r))
    expect(allowed).toEqual(['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'primary', 'superintendent'])
  })
})

describe('isOfficeMaterialsTab', () => {
  it('names the office lanes', () => {
    expect(MATERIALS_TABS.filter(isOfficeMaterialsTab)).toEqual(['po-generator', 'supply-houses', 'job-accounts', 'what-we-buy'])
  })
})

describe('resolveMaterialsTab', () => {
  it('writes the default into a URL with no tab', () => {
    expect(resolveMaterialsTab('dev', null)).toEqual({ tab: 'parts-book', redirect: true })
    expect(resolveMaterialsTab('estimator', '')).toEqual({ tab: 'parts-book', redirect: true })
  })

  it('keeps a tab the role may open', () => {
    expect(resolveMaterialsTab('assistant', 'job-accounts')).toEqual({ tab: 'job-accounts', redirect: false })
    expect(resolveMaterialsTab('estimator', 'purchase-orders')).toEqual({ tab: 'purchase-orders', redirect: false })
  })

  it('sends a role away from a tab it may not open', () => {
    expect(resolveMaterialsTab('estimator', 'supply-houses')).toEqual({ tab: 'supply-houses', redirect: false })
    expect(resolveMaterialsTab('estimator', 'job-accounts')).toEqual({ tab: 'parts-book', redirect: true })
    expect(resolveMaterialsTab('estimator', 'po-generator')).toEqual({ tab: 'parts-book', redirect: true })
    expect(resolveMaterialsTab('primary', 'purchase-orders')).toEqual({ tab: 'parts-book', redirect: true })
    expect(resolveMaterialsTab('superintendent', 'assemblies-po')).toEqual({ tab: 'parts-book', redirect: true })
  })

  it('leaves an unknown slug alone', () => {
    expect(resolveMaterialsTab('dev', 'not-a-tab')).toEqual({ tab: null, redirect: false })
  })
})

describe('supplyHousesPaneFor', () => {
  it('gives the office both panes, the estimator the directory alone, everyone else nothing', () => {
    expect(supplyHousesPaneFor('dev')).toBe('office')
    expect(supplyHousesPaneFor('controller')).toBe('office')
    expect(supplyHousesPaneFor('estimator')).toBe('directory')
    expect(supplyHousesPaneFor('primary')).toBeNull()
    expect(supplyHousesPaneFor(null)).toBeNull()
  })
})
