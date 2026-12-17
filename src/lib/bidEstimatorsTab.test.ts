import { describe, expect, it } from 'vitest'
import {
  bidEstimatorsBidMatchesSearch,
  buildBidEstimatorsCostModeChip,
  formatBidValueK,
  normalizeBidEstimatorsSearchQuery,
} from './bidEstimatorsTab'

describe('formatBidValueK', () => {
  it('rounds whole-dollar values to nearest thousand with k suffix', () => {
    expect(formatBidValueK(30000)).toBe('30k')
    expect(formatBidValueK(29500)).toBe('30k')
    expect(formatBidValueK(29499)).toBe('29k')
  })

  it('zero returns 0k', () => {
    expect(formatBidValueK(0)).toBe('0k')
  })

  it('sub-$1000 values keep one decimal', () => {
    expect(formatBidValueK(500)).toBe('0.5k')
    expect(formatBidValueK(50)).toBe('0.1k')
  })

  it('negative values get a leading dash', () => {
    expect(formatBidValueK(-30000)).toBe('-30k')
  })

  it('large values get thousands separators on the k portion', () => {
    expect(formatBidValueK(1_500_000)).toBe('1,500k')
  })

  it('non-finite returns 0k', () => {
    expect(formatBidValueK(Number.NaN)).toBe('0k')
    expect(formatBidValueK(Number.POSITIVE_INFINITY)).toBe('0k')
  })
})

describe('buildBidEstimatorsCostModeChip', () => {
  it('returns missing when bid value is null or undefined', () => {
    expect(buildBidEstimatorsCostModeChip(null, 50)).toEqual({ kind: 'missing' })
    expect(buildBidEstimatorsCostModeChip(undefined, 50)).toEqual({ kind: 'missing' })
  })

  it('returns missing when bid value is non-finite', () => {
    expect(buildBidEstimatorsCostModeChip(Number.NaN, 50)).toEqual({ kind: 'missing' })
  })

  it('scales bid value by pct / 100', () => {
    expect(buildBidEstimatorsCostModeChip(30000, 50)).toEqual({
      kind: 'value',
      scaledDollars: 15000,
      totalDollars: 30000,
    })
    expect(buildBidEstimatorsCostModeChip(30000, 100)).toEqual({
      kind: 'value',
      scaledDollars: 30000,
      totalDollars: 30000,
    })
  })

  it('treats null pct as 0% so scaled=0 but total still rendered', () => {
    expect(buildBidEstimatorsCostModeChip(30000, null)).toEqual({
      kind: 'value',
      scaledDollars: 0,
      totalDollars: 30000,
    })
  })
})

describe('normalizeBidEstimatorsSearchQuery', () => {
  it('lowercases and trims', () => {
    expect(normalizeBidEstimatorsSearchQuery('  BE249  ')).toBe('be249')
  })

  it('returns empty for whitespace-only / null / undefined / non-string', () => {
    expect(normalizeBidEstimatorsSearchQuery('   ')).toBe('')
    expect(normalizeBidEstimatorsSearchQuery('')).toBe('')
    expect(normalizeBidEstimatorsSearchQuery(null)).toBe('')
    expect(normalizeBidEstimatorsSearchQuery(undefined)).toBe('')
  })
})

describe('bidEstimatorsBidMatchesSearch', () => {
  const fields = {
    ledgerLabel: 'BE249',
    bidNumber: '249',
    projectName: 'Tune 5 Oil Change',
    gcBuilderName: 'Vernon Construction',
  }

  it('empty / whitespace query matches everything (no filter)', () => {
    expect(bidEstimatorsBidMatchesSearch('', fields)).toBe(true)
    expect(bidEstimatorsBidMatchesSearch('   ', fields)).toBe(true)
  })

  it('matches the full ledger label', () => {
    expect(bidEstimatorsBidMatchesSearch('BE249', fields)).toBe(true)
  })

  it('matches a prefix of the ledger label', () => {
    expect(bidEstimatorsBidMatchesSearch('BE', fields)).toBe(true)
    expect(bidEstimatorsBidMatchesSearch('be2', fields)).toBe(true)
  })

  it('matches the raw bid number digits without prefix', () => {
    expect(bidEstimatorsBidMatchesSearch('249', fields)).toBe(true)
  })

  it('is case-insensitive', () => {
    expect(bidEstimatorsBidMatchesSearch('be249', fields)).toBe(true)
    expect(bidEstimatorsBidMatchesSearch('TUNE 5', fields)).toBe(true)
  })

  it('matches a substring of the project name', () => {
    expect(bidEstimatorsBidMatchesSearch('oil', fields)).toBe(true)
    expect(bidEstimatorsBidMatchesSearch('change', fields)).toBe(true)
  })

  it('matches GC/builder name', () => {
    expect(bidEstimatorsBidMatchesSearch('vernon', fields)).toBe(true)
    expect(bidEstimatorsBidMatchesSearch('construction', fields)).toBe(true)
  })

  it('returns false when query is not in any field', () => {
    expect(bidEstimatorsBidMatchesSearch('asphalt', fields)).toBe(false)
    expect(bidEstimatorsBidMatchesSearch('BE250', fields)).toBe(false)
  })

  it('tolerates null/undefined fields', () => {
    expect(
      bidEstimatorsBidMatchesSearch('249', {
        ledgerLabel: 'BE249',
        bidNumber: null,
        projectName: null,
        gcBuilderName: null,
      }),
    ).toBe(true)
    expect(
      bidEstimatorsBidMatchesSearch('vernon', {
        ledgerLabel: 'B?',
        bidNumber: null,
        projectName: null,
        gcBuilderName: 'Vernon Construction',
      }),
    ).toBe(true)
    expect(
      bidEstimatorsBidMatchesSearch('zzz', {
        ledgerLabel: 'B?',
        bidNumber: null,
        projectName: null,
        gcBuilderName: null,
      }),
    ).toBe(false)
  })

  it('trims and lowercases the query at call time', () => {
    expect(bidEstimatorsBidMatchesSearch('  Oil  ', fields)).toBe(true)
  })
})
