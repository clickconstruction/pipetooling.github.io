import { initial, people, viewer } from './model'
const users = Object.entries(people).map(([id, name]) => ({
  id,
  name,
  role: id === 'ops' ? 'dev' : 'estimator',
  is_digital_twin: false,
  estimator_service_type_ids: null,
  primary_service_type_ids: null,
  superintendent_service_type_ids: null,
}))
const accounts = Object.fromEntries(
  users.map((u) => [
    u.id,
    {
      user: { id: u.id, email: u.id + '@example.invalid' },
      role: u.role,
      profileName: u.name,
      loading: false,
      readOnly: u.id === 'view',
      session: null,
      archivedCaller: false,
      signOut: async () => {},
    },
  ]),
)
export const useAuth = () => accounts[viewer.id]
export const useOptionalAuth = useAuth
export const isArchivedCallerRefusal = () => false
export const AuthProvider = ({ children }: { children: unknown }) => children
const bids = initial().map((b) => ({
  id: b.id,
  bid_number: b.id,
  project_name: 'ZZ Test ' + b.name,
  address: b.address,
  service_type_id: 'plumbing',
  outcome: null,
  robot_way: location.hash === '#integration' && ['1024', '1031', '1018'].includes(b.id) ? 'beside' : 'blind',
  bid_date_sent: null,
  bid_due_date: '2026-12-' + b.due,
  bid_value: null,
  customer_id: null,
  gc_builder_id: 'builder-' + b.id,
  customers: null,
  bids_gc_builders: { id: 'builder-' + b.id, name: b.gc },
  estimator_id: b.owner,
  account_manager_id: null,
  created_by: b.owner,
  estimator: users.find((u) => u.id === b.owner),
  account_manager: null,
  adopted_into_bid_id: null,
  working_board_archived_at: null,
  materials_model: 'rough',
  plans_link: 'https://example.invalid/synthetic.pdf',
  plans_robot_readable: true,
  distance_from_office: '12',
  created_at: '2026-12-10T19:00:00Z',
}))
type Row = Record<string, unknown>
function builder(table = '') {
  let rows: Row[] =
    table === 'users'
      ? users
      : table === 'bids'
        ? bids
        : table === 'service_types'
          ? [{ id: 'plumbing', name: 'Plumbing', billing_only: false, sequence_order: 1 }]
          : []
  let single = false,
    write = false
  const chain: Record<string, unknown> = {}
  for (const method of [
    'select',
    'neq',
    'gt',
    'gte',
    'lt',
    'lte',
    'like',
    'ilike',
    'is',
    'in',
    'or',
    'not',
    'contains',
    'filter',
    'order',
    'range',
    'limit',
    'abortSignal',
    'match',
    'throwOnError',
    'returns',
  ])
    chain[method] = () => chain
  for (const method of ['update', 'insert', 'delete', 'upsert'])
    chain[method] = () => {
      write = true
      return chain
    }
  chain.eq = (k: string, v: unknown) => {
    rows = rows.filter((r) => r[k] === v)
    return chain
  }
  chain.single = chain.maybeSingle = () => {
    single = true
    return chain
  }
  const result = () =>
    Promise.resolve(
      write
        ? { data: null, error: { message: 'Editing records is off in this preview.' } }
        : { data: single ? (rows[0] ?? null) : rows, error: null, count: rows.length },
    )
  chain.then = (f: () => unknown, g: () => unknown) => result().then(f, g)
  chain.catch = (f: () => unknown) => result().catch(f)
  chain.finally = (f: () => void) => result().finally(f)
  return chain
}
// Playwright supplies this binding only for the disposable database test.
declare global {
  interface Window {
    fixtureRpc?: (name: string, params?: Record<string, unknown>) => Promise<unknown>
  }
}
export const supabase = {
  from: builder,
  rpc: (name: string, params?: Record<string, unknown>) =>
    location.hash === '#integration' && window.fixtureRpc && ['astra_bid', 'astra_fleet'].includes(name)
      ? window.fixtureRpc(name, params)
      : builder(),
  functions: { invoke: async () => ({ data: null, error: null }) },
  auth: {
    getSession: async () => ({ data: { session: null }, error: null }),
    getUser: async () => ({ data: { user: useAuth()?.user }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
  storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
  channel: () => {
    const ch = { on: () => ch, subscribe: () => ch, unsubscribe: async () => 'ok' }
    return ch
  },
  removeChannel: () => {},
  removeAllChannels: () => {},
}
