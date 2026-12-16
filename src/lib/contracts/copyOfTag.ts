/**
 * Where a copy came from (the contract editor's design, the *Copy of …* line of its mock-up). Pure.
 *
 * **Make a copy** writes a new library paper that had nothing to say which paper it was copied from. A copy now
 * carries one tag, `copy-of:<the first paper's id>`, as a kept paper carries where it was kept from. No table is new
 * and no column.
 *
 * The tag is the app's, never the office's: the Tags box does not show it, a tag of its shape typed into the box is
 * dropped, an edit keeps the one the paper had, the find box does not search it, and a copy of a copy names the paper
 * it was made from, not that paper's own source.
 */
export const COPY_OF_PREFIX = 'copy-of:'

const isCopyOfTag = (tag: unknown): boolean => typeof tag === 'string' && tag.trim().toLowerCase().startsWith(COPY_OF_PREFIX)

/** A tag's value holds no comma and no blank: the library's form writes tags as one line, a comma between two. */
const cleanId = (id: string | null | undefined): string => (id ?? '').trim().replace(/[\s,]+/g, '')

/** The id of the paper a copy was made from, read back from its tags. Null for a paper written by hand. */
export function copiedFromId(tags: ReadonlyArray<string> | null | undefined): string | null {
  const hit = (tags ?? []).find(isCopyOfTag)
  const id = hit ? cleanId(hit.trim().slice(COPY_OF_PREFIX.length)) : ''
  return id || null
}

/** The tags without the one that says where a copy came from: what the Tags box, the chips and the find box read. */
export function tagsWithoutCopyOf(tags: ReadonlyArray<string> | null | undefined): string[] {
  return (tags ?? []).filter((t) => typeof t === 'string' && !isCopyOfTag(t))
}

/**
 * The tags to save: what the form made, then the tag for the paper this one was copied from. `sourceId` is the paper
 * **Make a copy** was pressed on for a new paper, and the id the paper already named for an edit. Null adds none. A
 * tag of this shape typed into the box is dropped either way.
 */
export function withCopyOfTag(saved: ReadonlyArray<string>, sourceId: string | null | undefined): string[] {
  const id = cleanId(sourceId)
  return id ? [...tagsWithoutCopyOf(saved), `${COPY_OF_PREFIX}${id}`] : tagsWithoutCopyOf(saved)
}

/** The line a copy's row shows. `sourceName` is null once the first paper has left the library. */
export function copyOfWords(sourceName: string | null | undefined): string {
  const name = (sourceName ?? '').trim()
  return name ? `Copy of ${name}` : 'Copy of a paper no longer in the library'
}
