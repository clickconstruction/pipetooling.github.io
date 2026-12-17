import { describe, expect, it } from 'vitest'
import { payRunMoreRows } from './payRunPressWords'

describe('payRunMoreRows', () => {
  it('lists the three doors the header held', () => {
    expect(payRunMoreRows({ forecastDisabled: false }).map((r) => [r.key, r.dead])).toEqual([['forecast', false], ['cashApp', false], ['payConfig', false]])
  })
  it('keeps Plan payouts in its place when nothing is unpaid, and says why it is dead', () => {
    const forecast = payRunMoreRows({ forecastDisabled: true })[0]
    expect(forecast).toMatchObject({ key: 'forecast', dead: true })
    expect(forecast?.hint).toContain('Every pay report is paid')
  })
})
