// @vitest-environment jsdom
/**
 * Render tests for the PartFormModal refresh (v2.1325): searchable Part Type +
 * supply-house pickers, the always-a-trailing-blank price row fast-entry
 * contract, remove buttons out of the tab order, and the optional
 * "Save & add another" button.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

import { PartFormModal } from './PartFormModal'
import { renderWithProviders, settle } from '../test/renderSmokeMocks'
import type { Database } from '../types/database'

type SupplyHouse = Database['public']['Tables']['supply_houses']['Row']

const supplyHouses = [
  { id: 'sh1', name: 'Ferguson', website_url: null },
  { id: 'sh2', name: 'Winsupply', website_url: null },
] as unknown as SupplyHouse[]

const partTypes = [
  { id: 'pt1', service_type_id: 'st1', name: 'PVC fittings', category: null },
  { id: 'pt2', service_type_id: 'st1', name: 'Copper pipe', category: null },
]

const serviceTypes = [{ id: 'st1', name: 'Plumbing', description: null }]

function makeProps(overrides: Partial<Parameters<typeof PartFormModal>[0]> = {}) {
  return {
    isOpen: true,
    onClose: vi.fn(),
    onSave: vi.fn(),
    selectedServiceTypeId: 'st1',
    supplyHouses,
    partTypes,
    serviceTypes,
    ...overrides,
  }
}

describe('PartFormModal (add mode)', () => {
  it('offers the office’s own low mark, and says in words what a typed one will do (punch list #503)', async () => {
    renderWithProviders(<PartFormModal {...makeProps()} />)
    await settle()
    const mark = screen.getByLabelText(/Low on site at/) as HTMLInputElement
    expect(mark.value).toBe('')
    expect(screen.getByText('Blank means no mark. The app calls a part low from how fast a site uses it.')).toBeTruthy()
    fireEvent.change(mark, { target: { value: '10' } })
    expect(screen.getByText('Low on every site with 10 or fewer on hand, whatever the pace.')).toBeTruthy()
    fireEvent.change(mark, { target: { value: '0' } })
    expect(screen.getByText('Type 1 or more, or leave it empty for no mark.')).toBeTruthy()
    expect(mark.getAttribute('aria-invalid')).toBe('true')
  })

  it('renders searchable comboboxes for Part Type and the seeded blank price row', async () => {
    renderWithProviders(<PartFormModal {...makeProps()} />)
    await settle()
    // 3 comboboxes: Part Type, the Sold in unit (v2.3406), and one supply house (single seeded blank price row)
    expect(screen.getAllByRole('combobox')).toHaveLength(3)
    expect(screen.getAllByLabelText('Remove price')).toHaveLength(1)
  })

  it('opens the Part Type picker with a type-to-filter search', () => {
    renderWithProviders(<PartFormModal {...makeProps()} />)
    const [partTypeTrigger] = screen.getAllByRole('combobox')
    fireEvent.click(partTypeTrigger!)
    const search = screen.getByPlaceholderText('Search…')
    fireEvent.change(search, { target: { value: 'cop' } })
    expect(screen.getByRole('option', { name: 'Copper pipe' })).toBeTruthy()
    expect(screen.queryByRole('option', { name: 'PVC fittings' })).toBeNull()
  })

  it('the search takes over the box on open (in-place input, no second search field)', () => {
    renderWithProviders(<PartFormModal {...makeProps()} />)
    const [partTypeTrigger] = screen.getAllByRole('combobox')
    fireEvent.click(partTypeTrigger!)
    // searchReplacesTrigger: exactly one search input, rendered in the trigger's slot
    expect(screen.getAllByPlaceholderText('Search…')).toHaveLength(1)
    expect(screen.queryByText('No part type')).toBeTruthy()
  })

  it('appends a blank price row as soon as the last row gets content', async () => {
    renderWithProviders(<PartFormModal {...makeProps()} />)
    await settle()
    const price = screen.getByLabelText('Price')
    fireEvent.change(price, { target: { value: '8.42' } })
    // The filled row plus a fresh trailing blank
    expect(screen.getAllByLabelText('Remove price')).toHaveLength(2)
    expect(screen.getAllByLabelText('Price')).toHaveLength(2)
  })

  it('keeps remove buttons out of the tab order (tab flows row to row)', () => {
    renderWithProviders(<PartFormModal {...makeProps()} />)
    for (const btn of screen.getAllByLabelText('Remove price')) {
      expect(btn.getAttribute('tabindex')).toBe('-1')
    }
  })

  it('removing the only filled row leaves a single blank row', async () => {
    renderWithProviders(<PartFormModal {...makeProps()} />)
    await settle()
    fireEvent.change(screen.getByLabelText('Price'), { target: { value: '8.42' } })
    const [firstRemove] = screen.getAllByLabelText('Remove price')
    fireEvent.click(firstRemove!)
    expect(screen.getAllByLabelText('Remove price')).toHaveLength(1)
    expect((screen.getByLabelText('Price') as HTMLInputElement).value).toBe('')
  })

  it('shows "Save & add another" only when the callback is provided', async () => {
    const { unmount } = renderWithProviders(
      <PartFormModal {...makeProps({ onSaveAndAddAnother: vi.fn() })} />,
    )
    await settle()
    expect(screen.getByRole('button', { name: 'Save & add another' })).toBeTruthy()
    unmount()
    renderWithProviders(<PartFormModal {...makeProps()} />)
    await settle()
    expect(screen.queryByRole('button', { name: 'Save & add another' })).toBeNull()
  })
})

describe('PartFormModal addModeSaveLabel (v2.1392)', () => {
  it('add mode shows the custom primary label when provided', async () => {
    renderWithProviders(<PartFormModal {...makeProps({ addModeSaveLabel: 'Save & add' })} />)
    await settle()
    expect(screen.getByRole('button', { name: 'Save & add' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  })

  it('edit mode ignores the custom label — the button stays "Save"', async () => {
    const editingPart = {
      id: 'p1',
      name: 'Copper elbow',
      service_type_id: 'st1',
      part_type_id: null,
      manufacturer: null,
      notes: null,
      part_types: null,
    } as unknown as Parameters<typeof PartFormModal>[0]['editingPart']
    renderWithProviders(<PartFormModal {...makeProps({ addModeSaveLabel: 'Save & add', editingPart })} />)
    await settle()
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Save & add' })).toBeNull()
  })

  it('without the prop, add mode keeps the plain "Save" label', async () => {
    renderWithProviders(<PartFormModal {...makeProps()} />)
    await settle()
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
  })
})

// Finding 1089 (punch list #503): a delete closed the window and read nothing, so the part's row stayed in the book.
describe('PartFormModal: a part is deleted', () => {
  const editingPart = { id: 'p1', name: 'Copper elbow', service_type_id: 'st1', part_type_id: null, manufacturer: null, notes: null, part_types: null } as unknown as Parameters<typeof PartFormModal>[0]['editingPart']

  async function deleteIt() {
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.change(screen.getByPlaceholderText('Copper elbow'), { target: { value: 'Copper elbow' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }))
  }

  it('tells the caller which part went, so its lists are read again, and leaves the close to it', async () => {
    const onDeleted = vi.fn()
    const props = makeProps({ editingPart, onDeleted })
    renderWithProviders(<PartFormModal {...props} />)
    await deleteIt()
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1))
    expect(onDeleted.mock.calls[0]?.[0]).toMatchObject({ id: 'p1', name: 'Copper elbow' })
    expect(props.onClose).not.toHaveBeenCalled()
  })

  it('with no one to tell, it closes as before', async () => {
    const props = makeProps({ editingPart })
    renderWithProviders(<PartFormModal {...props} />)
    await deleteIt()
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1))
  })
})

// Punch list #308: a typed name is checked against the book, so a part on file is not made twice.
describe('PartFormModal: already in the book', () => {
  const knownParts = [
    { id: 'kit', name: 'AX8802XL-LR-PC ARLO SUPPLY KIT 1/2IPS X 3/8OD', manufacturer: 'Arlo' },
    { id: 'nip', name: '1-1/2XCL BLK STL NIPP S40', manufacturer: null },
    { id: 'robot', name: 'NW-2BL NORDIC COOLER', manufacturer: null, is_robot: true },
  ]

  function typeName(value: string) {
    fireEvent.change(screen.getAllByRole('textbox')[0]!, { target: { value } })
  }

  it('names the part on file when the model number is typed another way', async () => {
    renderWithProviders(<PartFormModal {...makeProps({ knownParts })} />)
    typeName('ARLO AX8802XL LR PC SUPPLY KIT')
    expect(await screen.findByText('Already in the book, by its model number.')).toBeTruthy()
    expect(screen.getByText('AX8802XL-LR-PC ARLO SUPPLY KIT 1/2IPS X 3/8OD')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Use that part' })).toBeTruthy()
  })

  it('Mine is different puts the warning away', async () => {
    renderWithProviders(<PartFormModal {...makeProps({ knownParts })} />)
    typeName('ARLO AX8802XL LR PC SUPPLY KIT')
    fireEvent.click(await screen.findByRole('button', { name: 'Mine is different' }))
    expect(screen.queryByTestId('part-form-already-in-book')).toBeNull()
  })

  it('says nothing for another size of a part on file, a new name, or a robot part', async () => {
    renderWithProviders(<PartFormModal {...makeProps({ knownParts })} />)
    for (const name of ['2XCL BLK STL NIPP S40', 'KESSLER K-4410 CLOSET CARRIER', 'NW-2BL NORDIC COOLER']) {
      typeName(name)
      await new Promise((r) => setTimeout(r, 260))
      await settle()
      expect(screen.queryByTestId('part-form-already-in-book'), name).toBeNull()
    }
  })

  it('never warns while a part is being edited', async () => {
    const editingPart = { id: 'kit', name: 'AX8802XL-LR-PC ARLO SUPPLY KIT 1/2IPS X 3/8OD', manufacturer: 'Arlo' } as never
    renderWithProviders(<PartFormModal {...makeProps({ knownParts, editingPart })} />)
    await new Promise((r) => setTimeout(r, 260))
    await settle()
    expect(screen.queryByTestId('part-form-already-in-book')).toBeNull()
  })
})
