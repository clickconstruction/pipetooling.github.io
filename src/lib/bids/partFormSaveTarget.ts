/**
 * Where a newly-created part goes after the Takeoffs part form saves (v2.1395).
 *
 * Pulled out of BidsTakeoffTab's inline if/else chain after the rough-part-line
 * route silently broke: the chain read `takeoffRoughPartPickerLineId`, but the
 * part form focuses its Name input on open, which blurs the row's search box,
 * whose onBlur nulls that id 150ms later. By save time the id was gone, the
 * chain fell through to the Add-Assembly branch, and the part was created but
 * never landed on the line ("SAVE AND ADD DID NOT ADD" — Wendi, 2026-08-04).
 *
 * The fix is `capturedRoughLineId`: recorded when the user clicks "Add Part",
 * so it cannot be cleared by focus moving into the modal. It wins over the
 * live picker state, which is kept only as a fallback for any path that opens
 * the form without capturing.
 */

export type PartFormSaveTarget =
  | { kind: 'editTemplateItem' }
  | { kind: 'roughLine'; lineId: string }
  | { kind: 'assemblyDraftItem' }

export function resolvePartFormSaveTarget(input: {
  /** Line id captured at click time — immune to the blur race. */
  capturedRoughLineId: string | null
  editTemplateModalOpen: boolean
  /** Live picker state; may already be null by save time. */
  livePickerLineId: string | null
}): PartFormSaveTarget {
  const captured = input.capturedRoughLineId?.trim()
  if (captured) return { kind: 'roughLine', lineId: captured }
  if (input.editTemplateModalOpen) return { kind: 'editTemplateItem' }
  const live = input.livePickerLineId?.trim()
  if (live) return { kind: 'roughLine', lineId: live }
  return { kind: 'assemblyDraftItem' }
}

/**
 * One press of Save & add another on the Takeoffs part form. Until this kernel the press only reloaded the catalog,
 * so every part but the last had to be found again by search ("YOU HAVE TO BACKTRACK AND FIND ALL ITEMS AGAIN").
 *
 * A press lands its part where a plain save would, with two differences. A line target carries the fixture's row,
 * because the press also opens the next empty line under it. And a press with nowhere to land says so
 * (`catalogOnly`) instead of staging an id for a window that is not open.
 */
export type SaveAndAddAnotherStep =
  | { kind: 'roughLine'; lineId: string; countRowId: string }
  | { kind: 'editTemplateItem' }
  | { kind: 'assemblyDraftItem' }
  | { kind: 'catalogOnly' }

export function resolveSaveAndAddAnotherStep(input: {
  /** The line this press fills: the one that opened the form, then the line the press before it opened. */
  capturedRoughLineId: string | null
  editTemplateModalOpen: boolean
  addAssemblyModalOpen: boolean
  livePickerLineId: string | null
  /** The takeoff's lines as they stand, to find the fixture row the target line sits under. */
  lines: ReadonlyArray<{ id: string; countRowId: string }>
}): SaveAndAddAnotherStep {
  const target = resolvePartFormSaveTarget(input)
  switch (target.kind) {
    case 'roughLine': {
      // A line that has left the takeoff takes no part, so the press must not say it did.
      const line = input.lines.find((l) => l.id === target.lineId)
      return line ? { kind: 'roughLine', lineId: line.id, countRowId: line.countRowId } : { kind: 'catalogOnly' }
    }
    case 'editTemplateItem':
      return target
    case 'assemblyDraftItem':
      return input.addAssemblyModalOpen ? target : { kind: 'catalogOnly' }
  }
}

/** The form's Saved line after a press: the part's name and where it went. */
export function savedAndAddAnotherNote(
  partName: string,
  step: SaveAndAddAnotherStep,
  names: { fixture?: string | null; assemblyName?: string | null } = {},
): string {
  const saved = `Saved “${partName.trim()}”`
  const fixture = names.fixture?.trim()
  const assembly = names.assemblyName?.trim()
  switch (step.kind) {
    case 'roughLine':
      return `${saved} on the takeoff${fixture ? ` under ${fixture}` : ''}. A new line is ready for the next part.`
    case 'editTemplateItem':
      return `${saved} and added it to ${assembly ? `the assembly ${assembly}` : 'the assembly'}.`
    case 'assemblyDraftItem':
      return `${saved} and added it to ${assembly ? `the assembly ${assembly}` : 'the new assembly'}.`
    case 'catalogOnly':
      return `${saved} to the parts book. It is not on the takeoff.`
  }
}
