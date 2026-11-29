/**
 * The job form's autosave slice lives in `src/hooks/useJobFormAutosaveSlice.ts`, so a hook can call it without
 * reading a component's folder (punch list #434). It is exported again here for the form's own files.
 */
export { useJobFormAutosaveSlice } from '../../hooks/useJobFormAutosaveSlice'
export type { AutosaveSliceStatus, JobFormAutosaveSlice } from '../../hooks/useJobFormAutosaveSlice'
