import type { Target } from './worksheet'

// This adapter only serves the isolated Bids frame. It contains no network client.
type Row = Record<string, unknown>
export type Tables = Record<string, Row[]>
const id = () => crypto.randomUUID()
const stamp = () => new Date().toISOString()
const estimator = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Alex Morgan',
  role: 'estimator',
  is_digital_twin: false,
  estimator_service_type_ids: null,
}
const plumbing = {
  id: '00000000-0000-4000-8000-000000000002',
  name: 'Plumbing',
  billing_only: false,
  sequence_order: 1,
}

export function seedTables(target: Target, selected: number): Tables {
  const bid_id = id(),
    builder = { id: id(), name: target.builder || 'Builder not recorded' }
  const bid: Row = {
    id: bid_id,
    bid_number: target.number.replace(/^b-?/i, ''),
    project_name: target.name,
    address: null,
    service_type_id: plumbing.id,
    outcome: null,
    bid_date_sent: null,
    bid_due_date: target.due ?? null,
    bid_value: null,
    customer_id: null,
    gc_builder_id: builder.id,
    customers: null,
    bids_gc_builders: builder,
    estimator_id: estimator.id,
    account_manager_id: null,
    created_by: estimator.id,
    estimator,
    account_manager: null,
    adopted_into_bid_id: null,
    working_board_archived_at: null,
    materials_model: 'rough',
    alternate_group_tags: [],
    selected_bid_version_id: null,
    selected_price_book_version_id: null,
  }
  const tables: Tables = {
    users: [estimator],
    service_types: [plumbing],
    bids: [bid],
    cost_estimates: [{ id: id(), bid_id, labor_rate: null }],
    bids_gc_builders: [builder],
  }
  function add(table: string, row: Row) {
    const item = { id: id(), created_at: stamp(), ...row }
    ;(tables[table] ??= []).push(item)
    return item.id
  }
  const types = new Map<string, string>()
  function fixture(name: string) {
    if (!types.has(name))
      types.set(
        name,
        add('fixture_types', {
          name,
          sequence_order: types.size,
          service_type_id: plumbing.id,
        }),
      )
    return types.get(name)!
  }
  target.sheets.forEach((sheet, index) => {
    const bid_version_id = target.sheets.length > 1 ? id() : null
    const countIds = sheet.counts.map((c, sequence_order) => {
      fixture(c.name)
      return add('bids_count_rows', {
        bid_id,
        bid_version_id,
        fixture: c.name,
        count: c.qty,
        group_tag: c.group || null,
        plan_tag: c.tag || null,
        page: c.page || null,
        kind: c.kind || null,
        unit: c.unit || null,
        tags: [],
        sequence_order,
      })
    })
    sheet.parts.forEach((p, sequence_order) => {
      const part_id = add('material_parts', {
        name: p.name,
        service_type_id: plumbing.id,
      })
      add('bids_takeoff_rough_part_lines', {
        bid_id,
        bid_version_id,
        part_id,
        count_row_id: p.countIndex == null ? null : countIds[p.countIndex],
        quantity: p.qty,
        unit_price: p.price,
        sequence_order,
      })
    })
    const books = sheet.books.map((book, sort_order) => {
      const version_id = add('price_book_versions', {
        bid_id,
        bid_version_id,
        name: book.name,
        service_type_id: plumbing.id,
        include_in_submission: true,
        sort_order,
      })
      const entries = new Map<string, string>()
      book.rates.forEach((r, i) => {
        if (r.price == null || !countIds[i]) return
        const count_row_id = countIds[i]
        const name =
          !r.source || r.source === 'Sample' ? sheet.counts[i]!.name : r.source
        const key = JSON.stringify([name, r.price])
        const override = name === 'Override' || name === 'Custom price'
        if (!override && !entries.has(key))
          entries.set(
            key,
            add('price_book_entries', {
              version_id,
              fixture_type_id: fixture(name),
              fixture_types: { name },
              total_price: r.price,
              sequence_order: i,
            }),
          )
        add('bid_pricing_assignments', {
          bid_id,
          count_row_id,
          price_book_version_id: version_id,
          price_book_entry_id: entries.get(key) ?? null,
          is_fixed_price: r.fixed,
          unit_price_override: override ? r.price : null,
        })
      })
      return version_id
    })
    if (bid_version_id)
      add('bid_versions', {
        id: bid_version_id,
        bid_id,
        name: sheet.label,
        sort_order: index,
        starred_price_book_version_id: books[0] ?? null,
        locked_at: null,
        include_in_submission: true,
      })
    if (index === selected) {
      bid.selected_bid_version_id = bid_version_id
      bid.selected_price_book_version_id = books[0] ?? null
    }
  })
  return tables
}

const writable =
  /^(bids|bids_count_rows|bids_takeoff_rough_part_lines|bid_versions|bid_payment_schedule_rows|bid_sov_lines|bid_sov_stage_overrides|bid_pricing_assignments|bid_count_row_custom_prices|bid_count_row_custom_costs|counts_fixture_groups|counts_fixture_group_items|material_part_prices|material_template_prices|bid_count_row_submission_hides|price_book_versions|price_book_entries|fixture_types|material_parts|material_templates|material_template_items|takeoff_book_versions|takeoff_book_entries|takeoff_book_entry_items|cost_estimates|cost_estimate_[a-z_]+_rows|cost_estimate_labor_rows_unmatched|bid_labor_overrides|bids_takeoff_[a-z_]+)$/
export function localClient(tables: Tables, notify: () => void) {
  const rows = (name: string) => (tables[name] ??= [])
  const response = (data: unknown, error: string | null = null) => ({
    data,
    error: error ? { message: error } : null,
    count: Array.isArray(data) ? data.length : 0,
  })
  const unavailable = () =>
    response(
      null,
      'This operation needs a connected service. The preview cannot send or publish anything.',
    )
  function query(table: string) {
    const chain: Row = {}
    let one = false,
      op = '',
      payload: Row[] = [],
      keys = ['id'],
      take = Infinity,
      start = 0
    const filters: Array<(row: Row) => boolean> = []
    const sorts: Array<[string, number]> = []
    for (const m of [
      'select',
      'abortSignal',
      'throwOnError',
      'overrideTypes',
      'returns',
      'withHeaders',
      'setHeader',
    ])
      chain[m] = () => chain
    for (const m of ['single', 'maybeSingle'])
      chain[m] = () => {
        one = true
        return chain
      }
    for (const m of ['insert', 'upsert', 'update', 'delete'])
      chain[m] = (patch: Row | Row[], opts?: { onConflict?: string }) => {
        op = m
        payload = structuredClone(Array.isArray(patch) ? patch : [patch])
        keys = opts?.onConflict?.split(',').map((x) => x.trim()) ?? ['id']
        return chain
      }
    for (const m of [
      'eq',
      'neq',
      'is',
      'in',
      'gt',
      'lt',
      'gte',
      'lte',
      'ilike',
      'like',
      'not',
      'contains',
      'filter',
    ])
      chain[m] = (col: string, val: unknown, other?: unknown) => {
        filters.push((r) => {
          const v = r[col] ?? null
          if (m === 'in') return Array.isArray(val) && val.includes(v)
          if (m === 'not')
            return val === 'in'
              ? !String(other).slice(1, -1).split(',').includes(String(v))
              : v !== other
          if (m === 'neq') return v !== val
          if (m === 'like' || m === 'ilike')
            return String(v)
              .toLowerCase()
              .includes(String(val).replace(/%/g, '').toLowerCase())
          if (m === 'contains')
            return (
              Array.isArray(v) &&
              Array.isArray(val) &&
              val.every((x) => v.includes(x))
            )
          if (m === 'gt' || m === 'gte' || m === 'lt' || m === 'lte') {
            const cmp =
              typeof v === 'number'
                ? v - Number(val)
                : String(v).localeCompare(String(val))
            return m === 'gt'
              ? cmp > 0
              : m === 'gte'
                ? cmp >= 0
                : m === 'lt'
                  ? cmp < 0
                  : cmp <= 0
          }
          return v === (m === 'filter' ? other : val)
        })
        return chain
      }
    let unsupportedFilter = false
    chain.or = (expression: string) => {
      const alternatives = expression
        .split(',')
        .map((term) => term.match(/^(\w+)\.(eq|neq|is|not\.is|gt)\.(.+)$/))
      if (alternatives.some((term) => !term)) unsupportedFilter = true
      else
        filters.push((row) =>
          alternatives.some((term) => {
            const [, field, op, value] = term!
            const raw = row[field!] ?? null
            if (op === 'gt') return raw !== null && String(raw) > value!
            const equal = String(raw) === value
            return op === 'neq' || op === 'not.is' ? !equal : equal
          }),
        )
      return chain
    }
    chain.order = (col: string, options?: { ascending?: boolean }) => {
      sorts.push([col, options?.ascending === false ? -1 : 1])
      return chain
    }
    chain.range = (a: number, b: number) => {
      start = a
      take = b - a + 1
      return chain
    }
    chain.limit = (max: number) => {
      take = max
      return chain
    }
    function run() {
      if (unsupportedFilter || (op && !writable.test(table)))
        return unavailable()
      const list = rows(table)
      let matched = list.filter((row) => filters.every((fn) => fn(row)))
      if (op === 'insert' || op === 'upsert') {
        matched = payload.map((p) => {
          const existing =
            op === 'upsert' &&
            list.find((r) => keys.every((k) => p[k] != null && p[k] === r[k]))
          if (existing) return Object.assign(existing, p)
          const item = { id: id(), created_at: stamp(), ...p }
          list.push(item)
          return item
        })
      } else if (op === 'update') {
        for (const row of matched) Object.assign(row, payload[0])
      } else if (op === 'delete') {
        tables[table] = list.filter((row) => !matched.includes(row))
        if (table === 'bids_count_rows') {
          const removed = new Set(matched.map((r) => r.id))
          for (const t of [
            'bid_pricing_assignments',
            'bid_count_row_custom_prices',
            'bid_count_row_custom_costs',
            'bid_count_row_submission_hides',
            'bids_takeoff_rough_part_lines',
          ])
            tables[t] = rows(t).filter((r) => !removed.has(r.count_row_id))
        }
      }
      // On opening a tab the estimator fills blank labor rows from counts.
      const generated =
        table === 'cost_estimate_labor_rows' &&
        op === 'insert' &&
        payload.every(
          (r) => !r.rough_in_hrs && !r.top_out_hrs && !r.trim_set_hrs,
        )
      if (op && matched.length && !generated) notify()
      for (const [key, dir] of sorts.reverse())
        matched.sort(
          (a, b) =>
            dir *
            String(a[key] ?? '').localeCompare(
              String(b[key] ?? ''),
              undefined,
              { numeric: true },
            ),
        )
      const page = matched.slice(start, start + take)
      return response(structuredClone(one ? (page[0] ?? null) : page))
    }
    let result: Promise<ReturnType<typeof response>> | undefined
    const promise = () => (result ??= Promise.resolve().then(run))
    chain.then = (resolve: () => void, reject: () => void) =>
      promise().then(resolve, reject)
    chain.catch = (reject: () => void) => promise().catch(reject)
    chain.finally = (cb: () => void) => promise().finally(cb)
    return chain
  }
  function copyBook(source: Row, patch: Row, counts?: Map<unknown, string>) {
    const clone = {
      ...structuredClone(source),
      ...patch,
      id: id(),
      created_at: stamp(),
    }
    rows('price_book_versions').push(clone)
    const entryMap = new Map<unknown, string>()
    const entries = rows('price_book_entries')
    for (const entry of entries.filter((r) => r.version_id === source.id)) {
      const key = id()
      entryMap.set(entry.id, key)
      entries.push({ ...structuredClone(entry), id: key, version_id: clone.id })
    }
    for (const table of [
      'bid_pricing_assignments',
      'bid_count_row_custom_prices',
      'bid_count_row_submission_hides',
    ]) {
      const list = rows(table)
      for (const row of list.filter(
        (r) => r.price_book_version_id === source.id,
      )) {
        if (counts && !counts.has(row.count_row_id)) continue
        list.push({
          ...structuredClone(row),
          id: id(),
          count_row_id: counts?.get(row.count_row_id) ?? row.count_row_id,
          price_book_version_id: clone.id,
          price_book_entry_id: entryMap.get(row.price_book_entry_id) ?? null,
        })
      }
    }
    return clone.id
  }
  // Copy the snapshot-backed relations as a unit. New IDs keep local
  // assignments, overrides and parts independent across versions.
  function copyVersion(split: boolean, a: Row) {
    const bid = rows('bids').find((r) => r.id === a.p_bid_id)
    const versions = rows('bid_versions')
    const name = split ? a.p_new_name : a.p_name
    if (!bid || !name || (split && versions.length)) return unavailable()
    const counts = rows('bids_count_rows')
    const books = rows('price_book_versions')
    const lines = rows('bids_takeoff_rough_part_lines')
    function version(label: unknown, star: unknown) {
      const row = {
        id: id(),
        bid_id: a.p_bid_id,
        name: label,
        created_at: stamp(),
        sort_order: versions.length,
        locked_at: null,
        include_in_submission: true,
        starred_price_book_version_id: star,
      }
      versions.push(row)
      return row
    }
    const source = split
      ? version(a.p_current_name, bid.selected_price_book_version_id)
      : versions.find((v) => v.id === a.p_source_bid_version_id)
    if (!source) return unavailable()
    if (split) {
      for (const row of [...counts, ...books, ...lines])
        row.bid_version_id = source.id
      bid.selected_bid_version_id = source.id
    }
    const next = version(name, null)
    const countMap = new Map<unknown, string>()
    for (const row of counts.filter((r) => r.bid_version_id === source.id)) {
      const key = id()
      countMap.set(row.id, key)
      counts.push({ ...structuredClone(row), id: key, bid_version_id: next.id })
    }
    for (const row of lines.filter((r) => r.bid_version_id === source.id)) {
      lines.push({
        ...structuredClone(row),
        id: id(),
        bid_version_id: next.id,
        count_row_id: countMap.get(row.count_row_id) ?? null,
      })
    }
    for (const row of rows('bid_count_row_custom_costs').filter((r) =>
      countMap.has(r.count_row_id),
    )) {
      rows('bid_count_row_custom_costs').push({
        ...structuredClone(row),
        id: id(),
        count_row_id: countMap.get(row.count_row_id),
      })
    }
    if (a.p_clone_pricing) {
      const bookMap = new Map<unknown, string>()
      for (const book of books.filter((b) => b.bid_version_id === source.id)) {
        bookMap.set(
          book.id,
          copyBook(book, { bid_version_id: next.id }, countMap),
        )
      }
      next.starred_price_book_version_id =
        bookMap.get(
          a.p_pricing_source_version_id ?? source.starred_price_book_version_id,
        ) ??
        bookMap.values().next().value ??
        null
    }
    notify()
    return response(next.id)
  }
  function rpc(name: string, a: Row = {}) {
    if (name === 'create_bid_version' || name === 'split_bid_into_versions')
      return Promise.resolve(copyVersion(name === 'split_bid_into_versions', a))
    if (
      name === 'update_bids_count_rows_order' &&
      Array.isArray(a.p_ordered_ids)
    ) {
      const order = a.p_ordered_ids
      for (const row of rows('bids_count_rows'))
        if (row.bid_id === a.p_bid_id && order.includes(row.id))
          row.sequence_order = order.indexOf(row.id) + 1
      notify()
      return Promise.resolve(response(null))
    }
    if (name === 'clone_price_book_version_to_bid') {
      const source = rows('price_book_versions').find(
        (r) => r.id === a.p_source_version_id,
      )
      if (!source) return Promise.resolve(unavailable())
      const key = copyBook(source, {
        name: a.p_name,
        bid_id: a.p_bid_id,
        sort_order: rows('price_book_versions').length,
      })
      notify()
      return Promise.resolve(response(key))
    }
    if (/^(get_|list_|find_|search_|read_|can_|has_|is_)/.test(name))
      return query('__no_snapshot')
    return Promise.resolve(unavailable())
  }
  return { from: query, rpc }
}
