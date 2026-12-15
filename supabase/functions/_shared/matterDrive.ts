// Private review copies only. The existing read_drive_folder sees more than the
// caller. Never ask it about an id until drive-link has checked this job, and
// never return its raw response (parents, permissions, owners, shortcut ids).
import { bytesToBase64 } from './devMcpMailFile.ts'
import { driveViewUrl } from './driveLink.ts'
import type { MatterArgs, MatterContext, MatterHandler } from './matterContext.ts'

const MAX_BYTES = 1024 * 1024
const MAX_LINKS = 8
const ID = /^[A-Za-z0-9_-]{10,200}$/
const HASH = /^[a-f0-9]{64}$/i
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const str = (v: unknown) => typeof v === 'string' ? v : ''
const obj = (v: unknown): MatterArgs => v && typeof v === 'object' && !Array.isArray(v) ? v as MatterArgs : {}

type DriveContext = MatterContext & {
  driveLink?: (action: 'open' | 'read', job: string, id: string) => Promise<Response>
}

// Supply the same caller JWT as ctx.archive. No service token, public links,
// arbitrary function names, Drive writes or user-selected endpoints.
export function withMatterDrive(ctx: MatterContext, url: string, anon: string, jwt: string): DriveContext {
  return {
    ...ctx,
    driveLink: (action, job, id) => fetch(`${url}/functions/v1/drive-link`, {
      method: 'POST', redirect: 'error',
      headers: { apikey: anon, Authorization: `Bearer ${jwt}`, 'X-Dev-Seat': 'dev-mcp', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, job: { jobs_ledger_id: job }, driveFileId: id }),
    }),
  }
}

class Gap extends Error {}
const reason = (e: unknown) => e instanceof Gap ? e.message : 'inaccessible_or_unavailable'

function linkId(value: unknown): string {
  const raw = str(value).trim()
  if (ID.test(raw)) return raw
  // Parse only canonical locations. No URL supplied here is ever fetched.
  if (!/^https:\/\/(drive|docs)\.google\.com\//.test(raw)) return ''
  const url = new URL(raw)
  if (url.pathname === '/open' || url.pathname === '/uc') {
    const ids = url.searchParams.getAll('id')
    return ids.length === 1 && ID.test(ids[0]!) ? ids[0]! : ''
  }
  return /^\/(?:drive\/(?:u\/\d+\/)?folders|(?:file|document|presentation|spreadsheets)\/(?:u\/\d+\/)?d)\/([\w-]{10,200})(?:\/|$)/.exec(url.pathname)?.[1] ?? ''
}

type Scope = { matter_id: string; job_id: string }
async function checkGrant(ctx: MatterContext, scope: Scope) {
  const grants = await ctx.archive('archive_sources', { matter_id: scope.matter_id })
  if (grants.error || grants.matter_id !== scope.matter_id || !Array.isArray(grants.sources) || !grants.sources.includes('drive') ||
      !Array.isArray(grants.job_ids) || !grants.job_ids.includes(scope.job_id)) throw new Gap('drive_scope_denied')
}

async function open(ctx: DriveContext, scope: Scope, id: string) {
  if (!ctx.driveLink || !ID.test(id)) throw new Gap('drive_access_unavailable')
  const res = await ctx.driveLink('open', scope.job_id, id)
  if (res.status !== 200) {
    await res.body?.cancel()
    throw new Gap('inaccessible_or_unavailable')
  }
  if (obj(await res.json()).url !== driveViewUrl(id)) throw new Gap('inaccessible_or_unavailable')
}

async function facts(ctx: DriveContext, scope: Scope, id: string) {
  await open(ctx, scope, id)
  const reply = obj(await ctx.invoke('read_drive_folder', { file: id }))
  const file = obj(reply.file)
  if (reply.error || file.id !== id || file.trashed !== false || !str(file.name) || !str(file.kind)) throw new Gap('inaccessible_or_unavailable')
  return file
}

function version(file: MatterArgs) {
  const modified_time = str(file.modified_time)
  const sha256 = str(file.sha256).toLowerCase()
  const size_bytes = file.size_bytes
  const mime_type = str(file.mime)
  if (file.kind !== 'file' || !mime_type || mime_type.startsWith('application/vnd.google-apps.')) throw new Gap('select_binary_file')
  if (!HASH.test(sha256) || !Number.isFinite(Date.parse(modified_time))) throw new Gap('missing_version_or_sha256')
  if (typeof size_bytes !== 'number' || !Number.isSafeInteger(size_bytes) || size_bytes <= 0) throw new Gap('invalid_size')
  if (size_bytes > MAX_BYTES) throw new Gap('direct_transfer_limit')
  return { file_id: str(file.id), name: str(file.name), modified_time, mime_type, size_bytes, sha256 }
}

// List one bounded slice only on explicit request. A listed child has to pass
// the job check independently. A shortcut target is checked on its own lookup.
async function children(ctx: DriveContext, scope: Scope, id: string, args: MatterArgs) {
  const offset = args.offset ?? 0
  if (typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0) throw new Gap('invalid_offset')
  const reply = obj(await ctx.invoke('read_drive_folder', { folder: id, page: args.page ?? null }))
  if (reply.error || obj(reply.folder).id !== id || obj(reply.folder).trashed !== false || !Array.isArray(reply.entries)) throw new Gap('folder_unavailable')
  await open(ctx, scope, id)
  const entries = await Promise.all(reply.entries.slice(offset, offset + MAX_LINKS).map(async (entry: unknown, i: number) => {
    const child = obj(entry)
    try {
      await open(ctx, scope, str(child.id))
      return { file_id: child.id, name: str(child.name), kind: str(child.kind) }
    } catch {
      return { index: offset + i, gap: 'child_inaccessible' }
    }
  }))
  const more = offset + entries.length < reply.entries.length
  const next = more ? { page: args.page ?? null, offset: offset + entries.length }
    : reply.next_page ? { page: reply.next_page, offset: 0 } : null
  const gap = reply.read_next && !reply.next_page ? 'folder_page_truncated' : offset > reply.entries.length ? 'offset_past_page' : null
  return { entries, next, gap }
}

async function resolve(ctx: DriveContext, scope: Scope, args: MatterArgs) {
  if (!Array.isArray(args.links) || !args.links.length || args.links.length > MAX_LINKS ||
      (args.list_folder === true && args.links.length !== 1)) throw new Gap('invalid_links')
  const results: MatterArgs[] = []
  for (const [index, raw] of args.links.entries()) {
    try {
      let id = linkId(raw)
      if (!id) throw new Gap('invalid_drive_link')
      const visited = new Set<string>()
      while (true) {
        if (visited.has(id) || visited.size >= 5) throw new Gap('shortcut_cycle_or_limit')
        visited.add(id)
        const file = await facts(ctx, scope, id)
        if (file.kind === 'shortcut') {
          id = str(file.points_to)
          continue
        }
        const item = { index, file_id: id, name: str(file.name), kind: file.kind, shortcut_hops: visited.size - 1 }
        if (file.kind === 'folder') {
          results.push({ ...item, ...(args.list_folder === true ? await children(ctx, scope, id, args) : { gap: 'folder_not_listed' }) })
        } else {
          try {
            results.push({ ...item, ...version(file) })
          } catch (e) {
            results.push({ ...item, gap: reason(e) })
          }
        }
        break
      }
    } catch (e) {
      results.push({ index, gap: reason(e) })
    }
  }
  await checkGrant(ctx, scope)
  return { ...scope, results, max_bytes: MAX_BYTES }
}

async function sha256(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

type Version = ReturnType<typeof version>
async function download(ctx: DriveContext, scope: Scope, file: Version) {
  if (!ctx.driveLink) throw new Gap('drive_access_unavailable')
  const res = await ctx.driveLink('read', scope.job_id, file.file_id)
  if (res.status !== 200 || !res.body || res.headers.get('content-type')?.split(';')[0] !== 'application/octet-stream') {
    await res.body?.cancel()
    throw new Gap('download_denied')
  }
  const reader = res.body.getReader()
  const bytes = new Uint8Array(file.size_bytes)
  let used = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (used + value.length > bytes.length) {
      await reader.cancel()
      throw new Gap('size_mismatch')
    }
    bytes.set(value, used)
    used += value.length
  }
  if (used !== bytes.length || await sha256(bytes) !== file.sha256) throw new Gap('checksum_mismatch')
  const after = version(await facts(ctx, scope, file.file_id))
  if (JSON.stringify(after) !== JSON.stringify(file)) throw new Gap('version_changed')
  return bytesToBase64(bytes)
}

// Read back the exact private row. A source id or filename can have many
// revisions. Never mark an import verified based only on its write receipt.
async function verifyStored(ctx: MatterContext, scope: Scope, file: Version, id: string) {
  if (!UUID.test(id)) return false
  const detail = await ctx.archive('get_matter_communications', { ...scope, id })
  if (detail.error || detail.matter_id !== scope.matter_id || !Array.isArray(detail.items) || detail.items.length !== 1) return false
  const item = obj(detail.items[0])
  if (item.id !== id || item.source !== 'drive' || item.source_id !== file.file_id || item.job_id !== scope.job_id ||
      obj(item.metadata).modified_time !== file.modified_time || !Array.isArray(item.files) || item.files.length !== 1) return false
  const part = obj(item.files[0])
  const data = str(part.content_base64)
  if (part.name !== file.name || part.mime_type !== file.mime_type || part.part_id !== file.file_id || part.sha256 !== file.sha256 || data.length !== 4 * Math.ceil(file.size_bytes / 3)) return false
  const raw = atob(data)
  if (raw.length !== file.size_bytes) return false
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return await sha256(bytes) === file.sha256
}

async function transfer(ctx: DriveContext, scope: Scope, args: MatterArgs, apply: boolean) {
  const allowed = ['matter_id', 'job_id', 'file_id', 'modified_time', 'sha256']
  if (apply) allowed.push('plan_hash')
  if (Object.keys(args).some(k => !allowed.includes(k)) || !ID.test(str(args.file_id)) ||
      !HASH.test(str(args.sha256)) || !str(args.modified_time)) throw new Gap('select_one_resolved_version')
  if (apply && !HASH.test(str(args.plan_hash))) throw new Gap('plan_hash_required')

  const file = version(await facts(ctx, scope, str(args.file_id)))
  if (file.modified_time !== args.modified_time || file.sha256 !== str(args.sha256).toLowerCase()) throw new Gap('version_changed')
  const content_base64 = await download(ctx, scope, file)
  const { file_id, name, mime_type, modified_time, sha256 } = file
  const item = {
    job_id: scope.job_id, source: 'drive', source_id: file_id, thread_id: file_id,
    channel: 'file', direction: 'unknown', sent_at: modified_time, sender: '', recipients: [],
    subject: name, body: '', fidelity: 'original',
    files: [{ part_id: file_id, name, mime_type, sha256, content_base64 }],
    metadata: { modified_time, size_bytes: file.size_bytes, drive_url: driveViewUrl(file_id) },
  }

  // The SQL plan binds the caller, matter, job, bytes and import state. Apply
  // supplies the rebuilt payload and the original token to the same RPC.
  await checkGrant(ctx, scope)
  const input = {
    matter_id: scope.matter_id, items: [item],
    coverage: { source: 'drive', selected: 1, file_id, modified_time, sha256 },
    ...(apply ? { plan_hash: args.plan_hash } : {}),
  }
  const result = await ctx.archive(apply ? 'apply_matter_import' : 'plan_matter_import', input)
  if (result.error) throw new Gap('archive_refused')
  if (result.applied !== apply || result.audience !== 'matter_owner_only' || result.released_to_firm !== false ||
      result.job_visible !== false || result.source_writes !== false || result.notifications !== false) {
    throw new Gap(apply ? 'archive_receipt_unconfirmed' : 'archive_plan_unavailable')
  }
  const preview = {
    ...scope, file, audience: 'matter_owner_only',
    destination: 'private_communications', firm_release: false, evidence_promotion: false,
    job_visible: false, notifications: false, provenance: 'reviewer_supplied', provider_verified: false,
    drive_changes: false, duplicates: result.duplicates, new: result.new, expires_in_minutes: result.expires_in_minutes,
  }
  if (!apply) {
    if (!HASH.test(str(result.plan_hash))) throw new Gap('archive_plan_unavailable')
    return { ...preview, plan_hash: result.plan_hash }
  }

  const id = Array.isArray(result.item_ids) && result.item_ids.length === 1 ? str(result.item_ids[0]) : ''
  let verified = false
  try {
    verified = await verifyStored(ctx, scope, file, id)
  } catch {
    // A committed write may be followed by a failed read. Never retry a
    // write automatically or imply that an unverified write was rolled back.
  }
  if (!verified) return { applied: true, verified: false, imported: result.imported, gaps: ['stored_copy_unverified'] }
  return { ...preview, applied: true, id, imported: result.imported, verified, gaps: [] }
}

export const driveMatter: MatterHandler = async (name, args, ctx: DriveContext) => {
  try {
    const scope = { matter_id: str(args.matter_id), job_id: str(args.job_id) }
    if (!ctx.userId || !UUID.test(scope.matter_id) || !UUID.test(scope.job_id)) throw new Gap('invalid_scope')
    if (!ctx.driveLink) throw new Gap('drive_access_unavailable')
    await checkGrant(ctx, scope)
    if (name === 'resolve_evidence_links') return await resolve(ctx, scope, args)
    if (name === 'plan_drive_evidence' || name === 'apply_drive_evidence') {
      return await transfer(ctx, scope, args, name === 'apply_drive_evidence')
    }
    throw new Gap('unsupported_drive_action')
  } catch (e) {
    return { error: reason(e) }
  }
}
