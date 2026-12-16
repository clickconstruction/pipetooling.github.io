/**
 * The Bids page's list read: every bid with its customer, its builder, its people, its service type and its
 * development. It lives here, under the hook that sends it, so the connection check (`connectionCheckIo.ts`) can time
 * the very same read (v2.9273).
 *
 * Typed as a plain string: the literal grew past what supabase-js's select parser will walk ("Type instantiation is
 * excessively deep", TS2589, once `development:development_id(id, name)` joined it). The hook casts the rows either way.
 */
export const BID_LIST_SELECT: string =
  '*, customers(*), bids_gc_builders(*), estimator:users!bids_estimator_id_fkey(id, name, email), account_manager:users!bids_account_manager_id_fkey(id, name, email), service_type:service_types(id, name, color), development:development_id(id, name)'
