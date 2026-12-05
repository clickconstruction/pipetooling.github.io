// @vitest-environment jsdom
/**
 * Edit Assembly opened from a bundle line's breakdown (punch list #474, step 1): the radio **Use for takeoff** says
 * which price that line is at, a press puts another price on the line, and a lone price added there goes on the line
 * by itself. Every house, fixture and price here is invented, and the database is a list in this file.
 */
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { BUNDLE_USE_UNSET } from '../../lib/bids/bundleUseChoice'
import type { TakeoffRoughPartLineRow } from '../../lib/bids/bidPricingEngineTypes'
import { TakeoffAssemblyAuthoringModals, type TakeoffAssemblyAuthoringModalsProps } from './TakeoffAssemblyAuthoringModals'

const db = vi.hoisted(() => ({ prices: [] as Array<{ id: string; supply_house_id: string; price: number }>, n: 0 }))
const HOUSE_NAMES: Record<string, string> = { 'h-north': 'North Yard Supply', 'h-cedar': 'Cedar Pipe Co' }

vi.mock('../../lib/supabase', () => {
  const names: Record<string, string> = { 'h-north': 'North Yard Supply', 'h-cedar': 'Cedar Pipe Co' }
  const from = (table: string) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order', 'in', 'is', 'limit', 'update', 'delete']) b[m] = () => b
    b.insert = (row: { supply_house_id: string; price: number }) => {
      if (table === 'material_template_prices') {
        db.n += 1
        db.prices.push({ id: `p-${db.n}`, supply_house_id: row.supply_house_id, price: row.price })
      }
      return b
    }
    b.then = (ok?: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => {
      const data = table === 'material_template_prices' ? [...db.prices].sort((x, y) => x.price - y.price).map((r) => ({ ...r, supply_houses: { name: names[r.supply_house_id] } })) : []
      return Promise.resolve({ data, error: null }).then(ok, bad)
    }
    return b
  }
  return { supabase: { from } }
})

type SupplyHouse = TakeoffAssemblyAuthoringModalsProps['supplyHouses'][number]
const HOUSES = Object.entries(HOUSE_NAMES).map(([id, name]) => ({ id, name }) as unknown as SupplyHouse)
const bundleLine = (unitPrice: number): TakeoffRoughPartLineRow => ({ id: 'line-1', countRowId: 'row-1', partId: null, quantity: 1, unitPrice, sourceMaterialPartPriceId: null, sourceTemplateId: 'tpl-1', sequenceOrder: 0, isSaved: true }) as TakeoffRoughPartLineRow

const puts: Array<[string, number]> = []

function Harness({ lineAt, fromLine = true }: { lineAt: number; fromLine?: boolean }) {
  const [lines, setLines] = useState<TakeoffRoughPartLineRow[]>([bundleLine(lineAt)])
  const [open, setOpen] = useState(true)
  const [id, setId] = useState<string | null>('tpl-1')
  const [name, setName] = useState<string | null>('EWC-1 - ZZ Test Clinic')
  const [editPartId, setEditPartId] = useState('')
  return (
    <TakeoffAssemblyAuthoringModals
      error={null}
      setError={() => {}}
      selectedServiceTypeId="st-1"
      supplyHouses={HOUSES}
      materialTemplates={[]}
      loadMaterialTemplates={async () => {}}
      takeoffAddTemplateParts={[]}
      invalidateBundleParts={() => {}}
      filterPartsByQuery={() => []}
      filterTemplatesByQuery={() => []}
      openBidsPartFormForCreate={() => {}}
      setPartPricesModal={() => {}}
      takeoffAddTemplateModalOpen={false}
      setTakeoffAddTemplateModalOpen={() => {}}
      takeoffNewTemplateName=""
      setTakeoffNewTemplateName={() => {}}
      takeoffNewTemplateItems={[]}
      setTakeoffNewTemplateItems={() => {}}
      takeoffNewItemPartId=""
      setTakeoffNewItemPartId={() => {}}
      saveAsAssemblyCountRowId={null}
      setSaveAsAssemblyCountRowId={() => {}}
      takeoffNewTemplateBundleUse={BUNDLE_USE_UNSET}
      setTakeoffNewTemplateBundleUse={() => {}}
      takeoffRoughPartLines={lines}
      replaceRowLinesWithBundle={async () => {
        throw new Error('the test replaces no line')
      }}
      editTemplateModalOpen={open}
      setEditTemplateModalOpen={setOpen}
      editTemplateModalId={id}
      setEditTemplateModalId={setId}
      editTemplateModalName={name}
      setEditTemplateModalName={setName}
      editTemplateNewItemPartId={editPartId}
      setEditTemplateNewItemPartId={setEditPartId}
      editTemplateLine={fromLine ? { lineId: 'line-1', fixture: 'EWC-1' } : null}
      putBundlePriceOnLine={(lineId, price) => {
        puts.push([lineId, price])
        setLines((prev) => prev.map((l) => (l.id === lineId ? { ...l, unitPrice: price } : l)))
      }}
    />
  )
}

const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 10))
  })

/** Add one bundle price through the window's own picker and amount box, with Enter. */
async function addPrice(houseName: string, amount: string) {
  fireEvent.click(screen.getByText('Supply house…'))
  fireEvent.click(screen.getByRole('option', { name: houseName }))
  const box = screen.getByLabelText('Bundle price')
  fireEvent.change(box, { target: { value: amount } })
  fireEvent.keyDown(box, { key: 'Enter' })
  await settle()
}

const radios = () => screen.queryAllByRole('radio', { name: 'Use for takeoff' }) as HTMLInputElement[]
const words = () => screen.queryByRole('status')?.textContent ?? null

beforeEach(() => {
  db.prices = []
  db.n = 0
  puts.length = 0
})
afterEach(cleanup)

describe('Edit Assembly opened from a bundle line: Use for takeoff', () => {
  it('marks the price the line is at, and a press puts another price on the line', async () => {
    db.prices = [
      { id: 'p-north', supply_house_id: 'h-north', price: 2544.6 },
      { id: 'p-cedar', supply_house_id: 'h-cedar', price: 2410 },
    ]
    renderWithProviders(<Harness lineAt={2544.6} />)
    await settle()

    // The list is lowest first: Cedar, then North.
    expect(radios().map((r) => r.checked)).toEqual([false, true])
    expect(words()).toBe('EWC-1’s line is at $2,544.60, the price from North Yard Supply.')
    expect(puts).toEqual([])

    fireEvent.click(radios()[0]!)

    expect(puts).toEqual([['line-1', 2410]])
    expect(radios().map((r) => r.checked)).toEqual([true, false])
    expect(words()).toBe('EWC-1’s line is at $2,410.00, the price from Cedar Pipe Co.')
  })

  it('puts a lone price on the line by itself when it is added, and says that it did', async () => {
    renderWithProviders(<Harness lineAt={0} />)
    await settle()
    expect(radios()).toHaveLength(0)
    expect(words()).toBeNull()

    await addPrice('North Yard Supply', '2544.60')

    expect(puts).toEqual([['line-1', 2544.6]])
    expect(radios().map((r) => r.checked)).toEqual([true])
    expect(words()).toBe('This is the only price, so EWC-1’s line is now at $2,544.60.')
  })

  it('moves nothing when a second price is added', async () => {
    renderWithProviders(<Harness lineAt={0} />)
    await settle()
    await addPrice('North Yard Supply', '2544.60')
    await addPrice('Cedar Pipe Co', '2410')

    expect(puts).toEqual([['line-1', 2544.6]])
    expect(radios().map((r) => r.checked)).toEqual([false, true])
    expect(words()).toBe('EWC-1’s line is at $2,544.60, the price from North Yard Supply.')
  })

  it('marks none when the line is at a figure no house quotes', async () => {
    db.prices = [{ id: 'p-north', supply_house_id: 'h-north', price: 2544.6 }]
    renderWithProviders(<Harness lineAt={1999} />)
    await settle()

    expect(radios().map((r) => r.checked)).toEqual([false])
    expect(words()).toBe('EWC-1’s line is at $1,999.00, which no supply house here quotes. Pick a price to use it.')
    expect(puts).toEqual([])
  })
})

describe('Edit Assembly with no line behind it', () => {
  it('draws no radio, says nothing of a line and moves nothing on an add', async () => {
    renderWithProviders(<Harness lineAt={0} fromLine={false} />)
    await settle()
    await addPrice('North Yard Supply', '2544.60')

    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(words()).toBeNull()
    expect(puts).toEqual([])
  })
})

describe('Edit Assembly, the bundle price list: a thousand reads with its comma (finding 883)', () => {
  it('draws the price’s figure and names its change press as the words beside them do', async () => {
    db.prices = [{ id: 'p-north', supply_house_id: 'h-north', price: 1750 }]
    renderWithProviders(<Harness lineAt={1750} />)
    await settle()

    expect(words()).toBe('EWC-1’s line is at $1,750.00, the price from North Yard Supply.')
    const press = screen.getByRole('button', { name: 'Change North Yard Supply bundle price, currently $1,750.00' })
    expect(press.textContent).toBe('$1,750.00')
    // The cents are drawn smaller, as every amount is.
    expect(press.querySelector('[data-cents]')?.textContent).toBe('.00')
  })
})
