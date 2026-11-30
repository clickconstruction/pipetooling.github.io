/**
 * Reading and writing the library paper a builder feeds (punch list #456, step 7). Browser io, not pure. The plan and
 * the words are `feedsLibrary.ts`.
 *
 * Everything goes through what is already there: the library's own tables under their own policies, and
 * `set_paper_settings` (a dev or the controller), which checks the list and moves the paper one revision on. No table,
 * no column and no function is new. The paper says which builder feeds it in one tag (`lib/contracts/builderTag.ts`).
 */
import { supabase as db } from '../supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { builderTag } from '../contracts/builderTag'
import { savePaperSettings } from '../contracts/clausesIo'
import { parseSettingsDef, type SettingsDef } from '../contracts/paperSettings'
import type { Landed } from './documentBuildersIo'
import { FEED_WORDS, type FedPaper } from './feedsLibrary'

export type FeedPacket = { id: string; name: string }
export type FeedRead = { papers: FedPaper[]; packets: FeedPacket[] }

type PaperRow = { id: string; document_name: string | null; revision: number | null; settings_def: unknown }

/** The papers that name this builder, each with how many clauses it holds, and the packets a new one can go in. */
export async function readFedPapers(builderKey: string): Promise<FeedRead> {
  const rows = ((await withSupabaseRetry(() => db.from('contract_template_documents').select('id, document_name, revision, settings_def').contains('tags', [builderTag(builderKey)]).order('created_at'), 'read the paper this builder feeds')) as unknown as PaperRow[] | null) ?? []
  const papers: FedPaper[] = []
  for (const row of rows) {
    const clauses = ((await withSupabaseRetry(() => db.from('contract_clauses' as never).select('id').eq('paper_id', row.id).is('retired_at', null), 'count the paper’s clauses')) as unknown as Array<{ id: string }> | null) ?? []
    papers.push({ id: row.id, name: (row.document_name ?? '').trim() || 'A paper with no name', revision: row.revision ?? 0, settingsDef: parseSettingsDef(row.settings_def), liveClauses: clauses.length })
  }
  const packets = ((await withSupabaseRetry(() => db.from('contract_templates').select('id, name, sequence_order').order('sequence_order'), 'read the packets')) as unknown as Array<{ id: string; name: string | null }> | null) ?? []
  return { papers, packets: packets.map((p) => ({ id: p.id, name: (p.name ?? '').trim() || 'A packet with no name' })) }
}

/**
 * Makes the library paper a builder feeds, then writes its settings list. Two writes: when the second does not land the
 * paper stands with its tag and no list, and the next press finds it and writes the list alone.
 */
export async function makeFedPaper(input: { builderKey: string; packetId: string; name: string; def: SettingsDef }): Promise<Landed<{ id: string; revision: number }>> {
  try {
    const last = ((await withSupabaseRetry(() => db.from('contract_template_documents').select('sequence_order').eq('template_id', input.packetId).order('sequence_order', { ascending: false }).limit(1), 'read the packet’s last paper')) as unknown as Array<{ sequence_order: number | null }> | null) ?? []
    const made = (await withSupabaseRetry(
      () =>
        db
          .from('contract_template_documents')
          .insert({ template_id: input.packetId, sequence_order: (last[0]?.sequence_order ?? 0) + 1, document_name: input.name, book_body_html: '', book_body_format: 'html', audience: 'staff', tags: [builderTag(input.builderKey)] })
          .select('id')
          .single(),
      'make the paper this builder feeds',
      { maxRetries: 0 },
    )) as unknown as { id: string } | null
    if (!made?.id) return { ok: false, error: FEED_WORDS.failed }
    const saved = await savePaperSettings(made.id, input.def)
    return { ok: true, value: { id: made.id, revision: saved.revision } }
  } catch (e) {
    return { ok: false, error: formatErrorMessage(e, FEED_WORDS.failed) }
  }
}

/** Moves the published words onto the paper. The database checks the list and says in words why it will not take one. */
export async function moveWordsToPaper(paperId: string, def: SettingsDef): Promise<Landed<{ revision: number }>> {
  try {
    return { ok: true, value: await savePaperSettings(paperId, def) }
  } catch (e) {
    return { ok: false, error: formatErrorMessage(e, FEED_WORDS.failed) }
  }
}
