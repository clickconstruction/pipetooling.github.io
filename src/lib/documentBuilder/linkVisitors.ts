/**
 * The same visitor of a link twice, for the app (punch list #416, part 4). The rules are the edge function's own file,
 * re-exported here so the app and its tests read the one copy.
 */
export * from '../../../supabase/functions/_shared/documentBuilderLinkVisitors'
