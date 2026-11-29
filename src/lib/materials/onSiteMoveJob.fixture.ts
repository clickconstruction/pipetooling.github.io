/**
 * Materials on site (punch list #209, v2.7305): the plan `on_site_move_job` hands back, in the dev seat's own shape
 * (`dev_on_site_move_job` since v2.6808, the four tables of 2026-11-13 since v2.7265), as a fixture for the kernel's
 * tests, the window's render tests and the seat's `devMcpWrites.test.ts`. Two jobs on one site, Sample Trail; every number, name and count here is made up.
 */
export const PLAN_FROM = '1a2b3c4d-0000-4000-8000-000000009001'
export const PLAN_TO = '1a2b3c4d-0000-4000-8000-000000009002'

/** `on_site_job_counts` as the database sends it (every key a number). */
export const planCounts = (o: Partial<Record<string, number>>) => ({ places: 0, containers: 0, retired_containers: 0, movements: 0, container_moves: 0, photos: 0, part_renames: 0, sticker_runs: 0, ties: 0, prices: 0, site_ties: 0, site_prices: 0, lines_on_hand: 0, parts_on_hand: 0, ...o })

/** The reply `on_site_move_job` hands back, the seat's shape since v2.7265: Sample Trail's two jobs, made up. */
export const PLAN_REPLY = {
  ok: true,
  dry_run: true,
  from: { id: PLAN_FROM, label: 'JP9001', name: 'Materials: sample draws' },
  to: { id: PLAN_TO, label: 'JP9002', name: 'Sample site visit' },
  by: 'Pat',
  words: 'Everything on site on JP9001 moves to JP9002: 40 cages and boxes (4 retired), 3 places, 120 ledger rows, 2 box moves, 30 photos. Every cage and box keeps its id and the code printed on its label; no ledger row is rewritten, only the job it sits under.',
  moved: planCounts({ places: 2, containers: 40, retired_containers: 4, movements: 120, container_moves: 2, photos: 30 }),
  places_merged: [{ name: 'Sample trail', containers: 3 }],
  unsorted_folded: null,
  labels_renamed: [{ code: '1A2B3C4D', kind: 'cage', from: 'G3', to: 'G41' }],
  photos: { rows: 30, in_drive: 29, waiting: 1, words: 'Every photo’s row moves with its box. 29 files are already in Drive and stay in JP9001’s photo folder.' },
  ties: { into: 'site', dropped: [], words: 'No Same part? answers or prices of the job’s own to move.' },
  on_hand: { holds: true, words: 'The parts on hand add up: 500 from JP9001 and 3 already on JP9002 read 503 after.' },
  before: { from: planCounts({ places: 3, containers: 40, retired_containers: 4, movements: 120, container_moves: 2, photos: 30, lines_on_hand: 50, parts_on_hand: 500 }), to: planCounts({ places: 1, containers: 2, movements: 1, lines_on_hand: 1, parts_on_hand: 3 }) },
  after: { from: planCounts({}), to: planCounts({ places: 3, containers: 42, retired_containers: 4, movements: 121, container_moves: 2, photos: 30, lines_on_hand: 51, parts_on_hand: 503 }) },
  notes: { from: 'Materials on site moved to JP9002 …', to: 'Materials on site moved here from JP9001 …' },
  next: 'A phone that still has JP9001 open on the On site tab should open JP9002 instead.',
}
