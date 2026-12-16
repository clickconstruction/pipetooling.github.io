import { useState } from 'react'
import { Worksheet } from './BidWorksheet'
import { initialVersion, type Sheet, type Target, type Tool } from './worksheet'

type Drafts = Record<number, Record<number, Sheet>>
type Session = { target: Target; tool: Tool; version: number }
export function useWorksheets() {
  const [session, set] = useState<Session | null>(null)
  const [drafts, change] = useState<Drafts>({})
  const [versions, remember] = useState<Record<number, number>>({})
  function open(target: Target, tool: Tool) {
    const version = versions[target.id] ?? initialVersion(target, tool)
    set({ target, tool, version })
  }
  function save(version: number, sheet: Sheet | null) {
    if (!session) return
    const id = session.target.id
    remember((prev) => ({ ...prev, [id]: version }))
    change((all) => {
      const next = { ...all[id] }
      if (sheet) next[version] = sheet
      else delete next[version]
      return { ...all, [id]: next }
    })
  }
  const dirty = (id: number) => !!Object.keys(drafts[id] ?? {}).length
  const modal = session && (
    <Worksheet
      target={session.target}
      start={session.tool}
      version={session.version}
      drafts={drafts[session.target.id] ?? {}}
      change={save}
      select={(version) => {
        set({ ...session, version })
        remember((prev) => ({ ...prev, [session.target.id]: version }))
      }}
      close={() => set(null)}
    />
  )
  return {
    modal,
    open,
    dirty,
    reset() {
      change({})
      remember({})
      set(null)
    },
  }
}
