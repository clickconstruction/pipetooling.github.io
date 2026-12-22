import { describe, expect, it } from 'vitest'
import { resolvePartFormSaveTarget, resolveSaveAndAddAnotherStep, savedAndAddAnotherNote } from './partFormSaveTarget'

function input(partial: Partial<Parameters<typeof resolvePartFormSaveTarget>[0]> = {}) {
  return {
    capturedRoughLineId: null,
    editTemplateModalOpen: false,
    livePickerLineId: null,
    ...partial,
  }
}

describe('resolvePartFormSaveTarget', () => {
  it('THE REGRESSION: a captured rough line still routes after the blur race nulls the live picker id', () => {
    expect(resolvePartFormSaveTarget(input({ capturedRoughLineId: 'line-1', livePickerLineId: null }))).toEqual({
      kind: 'roughLine',
      lineId: 'line-1',
    })
  })

  it('without a capture and with the live id gone, it falls through to the assembly draft (the old broken path)', () => {
    expect(resolvePartFormSaveTarget(input())).toEqual({ kind: 'assemblyDraftItem' })
  })

  it('keeps the live picker id as a fallback when nothing was captured', () => {
    expect(resolvePartFormSaveTarget(input({ livePickerLineId: 'line-2' }))).toEqual({ kind: 'roughLine', lineId: 'line-2' })
  })

  it('a captured line wins over the Edit Assembly modal (its capture is explicit)', () => {
    expect(resolvePartFormSaveTarget(input({ capturedRoughLineId: 'line-3', editTemplateModalOpen: true }))).toEqual({
      kind: 'roughLine',
      lineId: 'line-3',
    })
  })

  it('routes into the Edit Assembly modal when no line was captured', () => {
    expect(resolvePartFormSaveTarget(input({ editTemplateModalOpen: true }))).toEqual({ kind: 'editTemplateItem' })
  })

  it('treats blank/whitespace ids as absent', () => {
    expect(resolvePartFormSaveTarget(input({ capturedRoughLineId: '   ', livePickerLineId: '  ' }))).toEqual({
      kind: 'assemblyDraftItem',
    })
  })
})

function step(partial: Partial<Parameters<typeof resolveSaveAndAddAnotherStep>[0]> = {}) {
  return resolveSaveAndAddAnotherStep({
    capturedRoughLineId: null,
    editTemplateModalOpen: false,
    addAssemblyModalOpen: false,
    livePickerLineId: null,
    lines: [
      { id: 'line-1', countRowId: 'row-lav' },
      { id: 'line-2', countRowId: 'row-wc' },
    ],
    ...partial,
  })
}

describe('resolveSaveAndAddAnotherStep', () => {
  it('fills the line that opened the form and names its fixture row, where the next line opens', () => {
    expect(step({ capturedRoughLineId: 'line-2' })).toEqual({ kind: 'roughLine', lineId: 'line-2', countRowId: 'row-wc' })
  })

  it('a run of presses: the line the last press opened is the next target, under the same fixture', () => {
    const lines = [{ id: 'line-1', countRowId: 'row-lav' }]
    const first = resolveSaveAndAddAnotherStep({ capturedRoughLineId: 'line-1', editTemplateModalOpen: false, addAssemblyModalOpen: false, livePickerLineId: null, lines })
    expect(first).toEqual({ kind: 'roughLine', lineId: 'line-1', countRowId: 'row-lav' })
    // The press saved line-1 (its id is now the database's) and opened next-1 under the same row.
    const after = [{ id: 'db-1', countRowId: 'row-lav' }, { id: 'next-1', countRowId: 'row-lav' }]
    expect(resolveSaveAndAddAnotherStep({ capturedRoughLineId: 'next-1', editTemplateModalOpen: false, addAssemblyModalOpen: false, livePickerLineId: null, lines: after })).toEqual({
      kind: 'roughLine',
      lineId: 'next-1',
      countRowId: 'row-lav',
    })
  })

  it('a captured line wins over an open assembly window, as a plain save does', () => {
    expect(step({ capturedRoughLineId: 'line-1', editTemplateModalOpen: true, addAssemblyModalOpen: true })).toEqual({
      kind: 'roughLine',
      lineId: 'line-1',
      countRowId: 'row-lav',
    })
  })

  it('a line that has left the takeoff takes no part: the press lands in the parts book only', () => {
    expect(step({ capturedRoughLineId: 'gone' })).toEqual({ kind: 'catalogOnly' })
  })

  it('adds to the assembly being edited', () => {
    expect(step({ editTemplateModalOpen: true })).toEqual({ kind: 'editTemplateItem' })
  })

  it('adds to the new assembly while its window is open', () => {
    expect(step({ addAssemblyModalOpen: true })).toEqual({ kind: 'assemblyDraftItem' })
  })

  it('with no line and no assembly window, nothing is staged for a window that is not open', () => {
    expect(step()).toEqual({ kind: 'catalogOnly' })
  })

  it('keeps the live picker id as the fallback when nothing was captured', () => {
    expect(step({ livePickerLineId: 'line-1' })).toEqual({ kind: 'roughLine', lineId: 'line-1', countRowId: 'row-lav' })
  })
})

describe('savedAndAddAnotherNote', () => {
  it('says the fixture the part went under and that the next line is ready', () => {
    expect(savedAndAddAnotherNote(' ZZ PULL DOWN FAUCET ', { kind: 'roughLine', lineId: 'l', countRowId: 'r' }, { fixture: 'LAV-1' })).toBe(
      'Saved “ZZ PULL DOWN FAUCET” on the takeoff under LAV-1. A new line is ready for the next part.',
    )
  })

  it('a fixture with no name is left out', () => {
    expect(savedAndAddAnotherNote('ZZ TRAP', { kind: 'roughLine', lineId: 'l', countRowId: 'r' }, { fixture: '  ' })).toBe(
      'Saved “ZZ TRAP” on the takeoff. A new line is ready for the next part.',
    )
  })

  it('names the assembly being edited', () => {
    expect(savedAndAddAnotherNote('ZZ TRAP', { kind: 'editTemplateItem' }, { assemblyName: 'ZZ Lavatory kit' })).toBe(
      'Saved “ZZ TRAP” and added it to the assembly ZZ Lavatory kit.',
    )
    expect(savedAndAddAnotherNote('ZZ TRAP', { kind: 'editTemplateItem' })).toBe('Saved “ZZ TRAP” and added it to the assembly.')
  })

  it('names the new assembly once it has a name', () => {
    expect(savedAndAddAnotherNote('ZZ TRAP', { kind: 'assemblyDraftItem' })).toBe('Saved “ZZ TRAP” and added it to the new assembly.')
    expect(savedAndAddAnotherNote('ZZ TRAP', { kind: 'assemblyDraftItem' }, { assemblyName: 'ZZ Sink kit' })).toBe(
      'Saved “ZZ TRAP” and added it to the assembly ZZ Sink kit.',
    )
  })

  it('never says a part is on the takeoff when it is not', () => {
    expect(savedAndAddAnotherNote('ZZ TRAP', { kind: 'catalogOnly' }, { fixture: 'LAV-1' })).toBe(
      'Saved “ZZ TRAP” to the parts book. It is not on the takeoff.',
    )
  })
})
