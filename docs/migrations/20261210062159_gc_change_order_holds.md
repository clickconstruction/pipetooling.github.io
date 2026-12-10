# 20261210062159_gc_change_order_holds.sql (2026-12-10, v2.9656)

The scope lines an unsigned change order holds, and the record of one the office let start ([v2.9656](../recent-features/v2.9656.md), punch list #507, PR 1a).

## Why

An RFI holds the scope lines it is about, and a submittal does the same. A change order that is not signed held nothing, so its work read clear to run and a crew could build what nobody agreed to pay for. The owner's picks of 2026-12-08: an unsigned change order holds the lines it changes, and the office may let the work start unsigned with a reason kept.

## What it adds

- **`gc_change_order_holds`**: the scope lines a change order holds, in `gc_rfi_holds`' shape.
  - `change_order_id` and `scope_item_id`, the pair as the key, each letting go with its row.
  - A change order with no row here holds nothing, which is a credit or a paper change.
- **`gc_change_order_hold_lifts`**: one row for a change order the office let start before the customer signed.
  - `lifted_on` is the company's day (`app_today()`).
  - `lifted_by` is the account, and `lifted_by_name` is the name as it read that day.
  - `reason` is what the office typed, never blank.
- **`gc_draft_change_order(project, draft)`**, restated from its only definition (`20261008110000`). One addition: the draft's `holds`, a list of scope line ids, kept after the change order is made.
- **`gc_set_change_order_holds(change order, lines)`**: replaces what the change order holds with the set given. It answers nothing.
- **`gc_let_change_order_start(change order, reason)`**: the **Let it start** press. It answers nothing.

## What a reader should know

- **Safe for the client already live.** Both tables are new and the live client reads neither. The live client sends no `holds`, and a draft with none takes the path it took before.
- **The screens came after.** Ticking lines and the hatched bar are v2.9660. The row's count of days and its two presses are v2.9672, the Dashboard's line v2.9674, the two portals' words v2.9675, and our own crew's read v2.9678 (`20261210131700`).
- **A hold is a row beside the change order, never a column of it.** So a tick on a sent change order changes nothing the customer was sent, and `gc_change_orders_keep_what_went` is not asked. That trigger is on `gc_change_orders` alone and this file leaves it as it was.
- **Ticks may change while the change order is a draft or sent.** Once it is signed or declined `gc_set_change_order_holds` refuses in words.
- **The rows stay after the answer.** Whether a hold still counts is read from the change order: a draft or a sent one with no lift holds its lines, a signed one's work is free, and a declined one's hold has lifted. The rows are then the record of what it held.
- **A lift is one row a change order, and it stays as written.** A second press is refused in words with the first one's day and name, as a second send is. Nobody signed in updates or deletes a lift.
- **The lift has a table of its own.** A row of `gc_schedule_moves` needs a bar's four dates and makes a schedule version, and letting work start moves no bar.
- **Every held line is a scope line of the change order's own job.** The check is the one `gc_add_rfi` makes of an RFI's holds. A line of another job, or a value that is not an id, is refused with *A change order holds only this job's work.*, and the draft goes with the refusal.
- **`holds` that is absent, null, empty or not a list means none.** A list may repeat a line or carry a blank, and each line is kept once.
- **The two drafts the office starts elsewhere take no `holds`.** `gc_draft_change_order_from_request` and `gc_draft_change_order_from_message` are as they were. Their drafts are ticked afterwards through `gc_set_change_order_holds`.
- **A deleted change order takes its holds and its lift with it.** Only a draft can be deleted. A deleted scope line takes its holds too. A deleted account leaves the lift and empties `lifted_by`.
- **`gc_draft_change_order` keeps its security mode, its `search_path`, its grants and its return value.** Its comment gains one sentence.

## Who may do what

| Caller | Reads both tables | `gc_draft_change_order` with `holds` | `gc_set_change_order_holds` | `gc_let_change_order_start` |
| --- | --- | --- | --- | --- |
| Signed out (`anon`) | no grant | no grant | no grant | no grant |
| The money team (dev, leader, controller) | yes | the new id | done | done |
| The rest of the office team (assistant, estimator) | yes | refused by the table's policy, as before | refused, *Only the money team says what a change order holds.* | refused, *Only the money team lets a change order's work start before it is signed.* |
| Anyone else signed in | nothing | refused, as before | refused, the same words | refused, the same words |
| Training (read-only) | by their role | refused by the fences, as before | refused, *A training account cannot say what a change order holds.* | refused, *A training account cannot let a change order's work start.* |
| Digital twin | by their role | refused by the fence, as before | refused, *A digital twin cannot say what a change order holds.* | refused, *A digital twin cannot let a change order's work start.* |

The policies are `gc_change_order_holds_money` and `gc_change_order_hold_lifts_money`, every verb on `gc_money_team()`, and `gc_change_order_holds_office_read` and `gc_change_order_hold_lifts_office_read`, `FOR SELECT` on `gc_office_team()`. The four fences apply to both tables. `authenticated` has no UPDATE, DELETE or TRUNCATE on `gc_change_order_hold_lifts`. All three functions are `SECURITY INVOKER`, so the policies are their gate, and the two new ones say the refusal in words first. EXECUTE is for `authenticated`, none for `anon` or `PUBLIC`.

`gc_let_change_order_start` also refuses, in words, a blank reason, a change order that is not there, one that is signed or declined, one that holds no line, and a second press.

## Checks

`npm run test:pg:gc-owner-billing` now runs `supabase/tests/gc_owner_billing/97_change_order_holds.sql`, and applies this file twice. It needs Docker, so its first run against the whole schema is the PR's.

Before the PR the file ran twice on a throwaway local Postgres 15 over stub tables, and the scenario passed its 53 checks there. The stubs were `gc_change_orders` as its migration writes it, the change order functions of `20261008110000`, and short stand-ins for the users table, the two team functions and the fences. A stub is not the app's schema and Postgres 15 is not 17, so the bed on the PR is the first real run.

## Locks

Two `CREATE TABLE` statements with foreign keys take a brief lock on `gc_change_orders`, `gc_scope_items` and `users`. `lock_timeout` is 3 seconds, so a push at a busy moment fails fast and is run again. The four fence calls create only what is missing, on the two new tables alone.

## Push

Pushed 2026-12-10 with `bash scripts/db-push.sh`, after the PR merged. The dev seat's ledger, read the same day, holds `20261210062159` among 1598 applied versions, against 1598 files on main. The rule the push went by:

- The dry run must list `20261210062159_gc_change_order_holds.sql`.
- Any other file on the list is a reason to stop and ask.

The live client calls none of the new names, so the push waits on nothing. PR 1b (v2.9660) reads both tables and calls `gc_set_change_order_holds`, and v2.9672 calls `gc_let_change_order_start`, so the push came before either merged.

## Verify after the push

- `npm run check:migration-drift` reads aligned.
- Both tables exist with row security on, and each has its two policies.
- `gc_set_change_order_holds(uuid, uuid[])` and `gc_let_change_order_start(uuid, text)` exist, with EXECUTE for `authenticated` and none for `anon`.
- A count of each table reads 0: nothing fills them until PR 1b.
- Drafting a change order in the app still works as it did.

`src/types/database.ts` was regenerated after the push, in its own PR (#11262).
