/**
 * Which builder a Contract library paper is fed by (punch list #456, step 7). Pure.
 *
 * The Document builder's published words and a job's walk were two stores that nothing joined. A builder now feeds
 * one library paper: its published copy is written into that paper's settings list (`lib/documentBuilder/feedsLibrary.ts`).
 * The paper says which builder feeds it in one tag, `builder:<the builder's key>`, as a copy says where it came from
 * (`copyOfTag.ts`) and a kept paper says what it was kept from. No table is new and no column.
 *
 * The tag is the app's, never the office's: the Tags box does not show it, a tag of its shape typed into the box is
 * dropped, an edit keeps the one the paper had, the find box does not search it, and **Make a copy** does not carry
 * it, so one builder never feeds two papers by a copy.
 */
export const BUILDER_TAG_PREFIX = 'builder:'

const isBuilderTag = (tag: unknown): boolean => typeof tag === 'string' && tag.trim().toLowerCase().startsWith(BUILDER_TAG_PREFIX)

/** A tag's value holds no comma and no blank: the library's form writes tags as one line, a comma between two. */
const cleanKey = (key: string | null | undefined): string => (key ?? '').trim().toLowerCase().replace(/[\s,]+/g, '')

/** The tag a paper fed by this builder carries. */
export function builderTag(builderKey: string): string {
  return `${BUILDER_TAG_PREFIX}${cleanKey(builderKey)}`
}

/** The key of the builder that feeds a paper, read back from its tags. Null for a paper no builder feeds. */
export function fedByBuilder(tags: ReadonlyArray<string> | null | undefined): string | null {
  const hit = (tags ?? []).find(isBuilderTag)
  const key = hit ? cleanKey(hit.trim().slice(BUILDER_TAG_PREFIX.length)) : ''
  return key || null
}

/** The tags without the one that names a builder: what the Tags box, the chips and the find box read. */
export function tagsWithoutBuilder(tags: ReadonlyArray<string> | null | undefined): string[] {
  return (tags ?? []).filter((t) => typeof t === 'string' && !isBuilderTag(t))
}

/**
 * The tags to save: what the form made, then the tag for the builder that feeds the paper. `builderKey` is the key the
 * paper already named, for an edit, and null for a paper no builder feeds. A tag of this shape typed into the box is
 * dropped either way.
 */
export function withBuilderTag(saved: ReadonlyArray<string>, builderKey: string | null | undefined): string[] {
  const key = cleanKey(builderKey)
  return key ? [...tagsWithoutBuilder(saved), builderTag(key)] : tagsWithoutBuilder(saved)
}
