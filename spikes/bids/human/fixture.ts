import type { BidTab } from '../tabs'
import type { Bid } from '../board'
// The parent attaches only an isolated, in-memory client for the selected copy.
// The normal Human preview keeps its existing read-only client.
export const workspace = (
  window.frameElement as
    | (Element & {
        bidPreview?: {
          path: string
          connect: (switchTab: (tab: BidTab) => void) => () => void
          from: (table: string) => Record<string, unknown>
          rpc: (name: string, args?: Record<string, unknown>) => unknown
          route: (path: string) => void
          back: () => void
        }
      })
    | null
)?.bidPreview
const estimator = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Alex Morgan',
  is_digital_twin: false,
  role: 'estimator',
  estimator_service_type_ids: null,
  primary_service_type_ids: null,
  superintendent_service_type_ids: null,
}
const user = { id: estimator.id, email: 'estimator@example.invalid' }
const identity = {
  user,
  session: null,
  role: estimator.role,
  profileName: estimator.name,
  loading: false,
  readOnly: !workspace,
  archivedCaller: false,
  sessionExpiresAt: null,
  signOut: async () => {},
}
export const useAuth = () => identity
export const useOptionalAuth = useAuth
export const isArchivedCallerRefusal = () => false
const plumbing = {
  id: '00000000-0000-4000-8000-000000000002',
  name: 'Plumbing',
  sequence_order: 1,
}
const samples: Bid[] = JSON.parse(
  document.getElementById('samples')!.textContent!,
)
const bids = samples.map((b) => {
  const date = new Date(b.due * 60000)
  const builder = { id: 'builder-' + b.id, name: b.builder }
  return {
    id: '00000000-0000-4000-8001-' + String(b.id).padStart(12, '0'),
    bid_number: String(b.id),
    project_name: b.name,
    address: null,
    service_type_id: plumbing.id,
    outcome: null,
    bid_date_sent: null,
    bid_due_date: new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10),
    bid_value: null,
    customer_id: null,
    gc_builder_id: builder.id,
    customers: null,
    bids_gc_builders: builder,
    estimator_id: user.id,
    account_manager_id: null,
    created_by: user.id,
    estimator,
    account_manager: null,
    adopted_into_bid_id: null,
    working_board_archived_at: null,
    materials_model: 'rough',
  }
})
type Row = Record<string, unknown>
const tables: Record<string, Row[]> = {
  users: [estimator],
  service_types: [plumbing],
  bids,
  bids_gc_builders: bids.map((b) => b.bids_gc_builders),
}
const refusal = {
  message:
    'This action needs a connected service. Nothing was sent or saved to production.',
}
const decline = async () => ({ data: null, error: refusal })
function query(table: string) {
  let rows = tables[table] ?? []
  let single = false,
    write = false
  const result = async () =>
    write
      ? decline()
      : {
          data: single ? (rows[0] ?? null) : rows,
          error: null,
          count: rows.length,
        }
  const builder: Row = {}
  for (const method of [
    'select',
    'neq',
    'gt',
    'gte',
    'lt',
    'lte',
    'like',
    'ilike',
    'or',
    'not',
    'contains',
    'filter',
    'order',
    'abortSignal',
    'throwOnError',
    'overrideTypes',
    'returns',
  ])
    builder[method] = () => builder
  for (const method of ['single', 'maybeSingle'])
    builder[method] = () => {
      single = true
      return builder
    }
  for (const method of ['insert', 'update', 'upsert', 'delete'])
    builder[method] = () => {
      write = true
      return builder
    }
  builder.eq = builder.is = (field: string, value: unknown) => {
    rows = rows.filter((row) => !(field in row) || row[field] === value)
    return builder
  }
  builder.in = (field: string, values: unknown[]) => {
    rows = rows.filter((row) => !(field in row) || values.includes(row[field]))
    return builder
  }
  builder.range = (start: number, end: number) => {
    rows = rows.slice(start, end + 1)
    return builder
  }
  builder.limit = (limit: number) => {
    rows = rows.slice(0, limit)
    return builder
  }
  builder.then = (resolve: () => void, reject: () => void) =>
    result().then(resolve, reject)
  builder.catch = (reject: () => void) => result().catch(reject)
  builder.finally = (done: () => void) => result().finally(done)
  return builder
}
export const supabase = {
  from: workspace?.from ?? query,
  rpc: workspace?.rpc ?? (() => query('')),
  functions: { invoke: decline },
  auth: {
    getSession: async () => ({ data: { session: null }, error: null }),
    getUser: async () => ({ data: { user }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
  channel() {
    return {
      on() {
        return this
      },
      subscribe() {
        return this
      },
      unsubscribe: async () => 'ok',
    }
  },
  removeChannel: async () => 'ok',
  storage: {
    from: () => ({
      upload: decline,
      createSignedUrl: decline,
      getPublicUrl: () => ({ data: { publicUrl: '' } }),
    }),
  },
}
