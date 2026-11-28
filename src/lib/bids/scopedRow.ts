import type { RowKind } from './rowKinds'

/**
 * What a scoped tool of the Workbench needs to know about a row (`useRowScope`). Its home is here, under `src/lib`,
 * so the kernels that build a tool's rows can name it without reading the hook (punch list #434: a lower layer
 * reads nothing from one above it, `npm run check:layers`). `src/hooks/useRowScope.tsx` exports it again.
 */
export type ScopedRow = {
  id: string
  name: string
  kind: RowKind
  tags: ReadonlyArray<string>
}
