// @vitest-environment jsdom
/**
 * The Add Assembly window's **Use for takeoff** radios: a lone bundle price starts picked, two wait for the person,
 * **Keep the part lines** is the way to say no, and the save button names what the save will do. Every house and
 * price here is invented, and nothing is saved: the test stops before the press.
 */
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { BUNDLE_USE_UNSET, type BundleUseChoice } from '../../lib/bids/bundleUseChoice'
import { TakeoffAssemblyAuthoringModals, type TakeoffAssemblyAuthoringModalsProps } from './TakeoffAssemblyAuthoringModals'

vi.mock('../../lib/supabase', () => ({ supabase: { from: () => ({}) } }))

type SupplyHouse = TakeoffAssemblyAuthoringModalsProps['supplyHouses'][number]
const house = (id: string, name: string) => ({ id, name }) as unknown as SupplyHouse
const HOUSES = [house('h-north', 'North Yard Supply'), house('h-cedar', 'Cedar Pipe Co')]

function Harness({ fromFixture }: { fromFixture: boolean }) {
  const [choice, setChoice] = useState<BundleUseChoice>(BUNDLE_USE_UNSET)
  const [open, setOpen] = useState(true)
  const [name, setName] = useState('EWC-1 - Maple Clinic')
  const [rowId, setRowId] = useState<string | null>(fromFixture ? 'row-1' : null)
  const [partId, setPartId] = useState('')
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
      takeoffAddTemplateModalOpen={open}
      setTakeoffAddTemplateModalOpen={setOpen}
      takeoffNewTemplateName={name}
      setTakeoffNewTemplateName={setName}
      takeoffNewTemplateItems={[]}
      setTakeoffNewTemplateItems={() => {}}
      takeoffNewItemPartId={partId}
      setTakeoffNewItemPartId={setPartId}
      saveAsAssemblyCountRowId={rowId}
      setSaveAsAssemblyCountRowId={setRowId}
      takeoffNewTemplateBundleUse={choice}
      setTakeoffNewTemplateBundleUse={setChoice}
      takeoffRoughPartLines={[]}
      setTakeoffRoughPartLines={() => {}}
      insertRoughBundleLine={async () => {
        throw new Error('the test never saves')
      }}
      editTemplateModalOpen={false}
      setEditTemplateModalOpen={() => {}}
      editTemplateModalId={null}
      setEditTemplateModalId={() => {}}
      editTemplateModalName={null}
      setEditTemplateModalName={() => {}}
      editTemplateNewItemPartId={editPartId}
      setEditTemplateNewItemPartId={setEditPartId}
    />
  )
}

/** Add one bundle price through the window's own picker, amount box and Add press. */
function addPrice(houseName: string, amount: string) {
  fireEvent.click(screen.getByText('Supply house…'))
  fireEvent.click(screen.getByRole('option', { name: houseName }))
  fireEvent.change(screen.getByLabelText('Bundle price'), { target: { value: amount } })
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
}

const useRadios = () => screen.queryAllByRole('radio', { name: 'Use for takeoff' }) as HTMLInputElement[]
const keepRadio = () => screen.getByRole('radio', { name: 'Keep the part lines' }) as HTMLInputElement

afterEach(cleanup)

describe('Add Assembly from Save as Assembly: Use for takeoff', () => {
  it('starts a lone bundle price picked, and the save button names it', () => {
    renderWithProviders(<Harness fromFixture />)
    expect(screen.getByRole('button', { name: 'Save assembly' })).toBeTruthy()

    addPrice('North Yard Supply', '2544.60')

    expect(useRadios().map((r) => r.checked)).toEqual([true])
    expect(keepRadio().checked).toBe(false)
    expect(screen.getByRole('button', { name: 'Save and use $2,544.60' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Saving puts one bundle line at $2,544.60 on this fixture, in place of its part lines.')
  })

  it('keeps the part lines once she picks that, and says so on the button', () => {
    renderWithProviders(<Harness fromFixture />)
    addPrice('North Yard Supply', '2544.60')

    fireEvent.click(keepRadio())

    expect(useRadios().map((r) => r.checked)).toEqual([false])
    expect(keepRadio().checked).toBe(true)
    expect(screen.getByRole('button', { name: 'Save assembly' })).toBeTruthy()
  })

  it('picks nothing when a second price is added, until she picks one', () => {
    renderWithProviders(<Harness fromFixture />)
    addPrice('North Yard Supply', '2544.60')
    addPrice('Cedar Pipe Co', '2410')

    expect(useRadios().map((r) => r.checked)).toEqual([false, false])
    expect(keepRadio().checked).toBe(false)
    expect(screen.getByRole('button', { name: 'Save assembly' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('No price is picked, so saving keeps this fixture’s part lines. Pick the price to use.')

    fireEvent.click(useRadios()[1]!)

    expect(useRadios().map((r) => r.checked)).toEqual([false, true])
    expect(screen.getByRole('button', { name: 'Save and use $2,410.00' })).toBeTruthy()
  })

  it('goes back to the lone price when the picked one is removed', () => {
    renderWithProviders(<Harness fromFixture />)
    addPrice('North Yard Supply', '2544.60')
    addPrice('Cedar Pipe Co', '2410')
    fireEvent.click(useRadios()[1]!)

    fireEvent.click(screen.getByRole('button', { name: 'Remove Cedar Pipe Co bundle price' }))

    expect(useRadios().map((r) => r.checked)).toEqual([true])
    expect(screen.getByRole('button', { name: 'Save and use $2,544.60' })).toBeTruthy()
  })
})

describe('Add Assembly with no fixture', () => {
  it('draws no radio and keeps the plain save', () => {
    renderWithProviders(<Harness fromFixture={false} />)
    addPrice('North Yard Supply', '2544.60')

    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByRole('button', { name: 'Save assembly' })).toBeTruthy()
  })
})
