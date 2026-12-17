import type { View } from './tabs'
import { useState } from 'react'
import { Worksheet } from './BidWorksheet'
import { initialVersion, type Target, type Tool } from './worksheet'
import { seedTables, type Tables } from './previewDb'

type Session = { target: Target; tool: View; tables: Tables }
export function useWorksheets() {
  const [session, set] = useState<Session | null>(null)
  const [drafts, change] = useState<Record<number, Tables>>({})
  function open(target: Target, tool: Tool) {
    const tables =
      drafts[target.id] ?? seedTables(target, initialVersion(target, tool))
    set({ target, tool, tables })
  }
  const dirty = (id: number) => !!drafts[id]
  const modal = session && (
    <Worksheet
      key={String(session.tables.bids![0]!.id)}
      {...session}
      edited={dirty(session.target.id)}
      close={() => set(null)}
      save={() =>
        change((prev) =>
          prev[session.target.id] === session.tables
            ? prev
            : { ...prev, [session.target.id]: session.tables },
        )
      }
      discard={(tool) => {
        change((all) => {
          const next = { ...all }
          delete next[session.target.id]
          return next
        })
        set({
          ...session,
          tool,
          tables: seedTables(
            session.target,
            initialVersion(session.target, tool),
          ),
        })
      }}
    />
  )
  return {
    modal,
    open,
    dirty,
    reset() {
      change({})
      set(null)
    },
  }
}
