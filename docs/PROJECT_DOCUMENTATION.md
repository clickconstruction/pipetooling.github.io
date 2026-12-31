# PipeTooling Project Documentation

**What this is** — the deep technical reference for PipeTooling: database schema (~55 core tables + the jobs-ledger family summary), RLS patterns, authentication and authorization mechanics, database functions, client code patterns, known gotchas, and deployment. New to the project? Read [AI_CONTEXT.md](./AI_CONTEXT.md) first (30 seconds), then come back here.

**When to read it** — adding or changing tables, writing RLS, debugging access issues, learning the architecture, or looking up an established pattern (retry wrapper, mutex, RLS-recursion avoidance).

**Where depth lives** — this file stays at the schema/pattern layer. Feature behavior is summarized in [Key Features](#key-features) as one paragraph per surface with pointers; the detail lives in each surface's `*_ARCHITECTURE.md` map plus `grep docs/RECENT_FEATURES.md` for version history. Roles → [ACCESS_CONTROL.md](./ACCESS_CONTROL.md) (authoritative). Bids → [BIDS_SYSTEM.md](./BIDS_SYSTEM.md). Edge functions → [EDGE_FUNCTIONS.md](./EDGE_FUNCTIONS.md). Migrations → [MIGRATIONS.md](./MIGRATIONS.md). Terms → [GLOSSARY.md](./GLOSSARY.md). Incidents → [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) and [docs/runbooks/](./runbooks/).

---
file: PROJECT_DOCUMENTATION.md
type: Technical Reference
purpose: Deep technical reference — schema, RLS, auth, DB functions, client patterns, gotchas; feature surfaces route to specialist docs
audience: Developers, AI Agents, Technical Staff
last_updated: 2026-12-26
key_sections:
  - name: "Database Schema"
  - name: "Authentication & Authorization"
  - name: "Key Features"
  - name: "Development Workflow"
  - name: "Common Patterns"
  - name: "Known Issues & Gotchas"
  - name: "Quick Reference"
---

## Table of Contents
1. [Project Overview](#project-overview)
2. [Tech Stack](#tech-stack)
3. [Architecture](#architecture)
4. [Database Layer Improvements](#database-layer-improvements)
5. [Database Schema](#database-schema)
6. [Authentication & Authorization](#authentication--authorization)
7. [Key Features](#key-features)
8. [File Structure](#file-structure)
9. [Development Workflow](#development-workflow)
10. [Deployment](#deployment)
11. [Common Patterns](#common-patterns)
12. [Known Issues & Gotchas](#known-issues--gotchas)
13. [Future Development Notes](#future-development-notes)
14. [Quick Reference](#quick-reference)
15. [Getting Started for New Developers](#getting-started-for-new-developers)
16. [Contact & Support](#contact--support)

---

## How to read this doc

- The **Database Schema** section documents roughly **55 of the ~770 tables** — the core project/workflow/people/materials/bids tables — plus a summary of the `jobs_ledger` family. For any other table, grep [RECENT_FEATURES.md](./RECENT_FEATURES.md) for the version that introduced it.
- **Key Features** sections are deliberately surface-level: one paragraph per surface with pointers. Follow the pointers for depth; do not re-add feature detail here — it drifts.
- Prefer the specialist docs when they exist: [ACCESS_CONTROL.md](./ACCESS_CONTROL.md) for role permissions, [BIDS_SYSTEM.md](./BIDS_SYSTEM.md) for bids, [EDGE_FUNCTIONS.md](./EDGE_FUNCTIONS.md) for the ~210 Edge Functions, [MIGRATIONS.md](./MIGRATIONS.md) for schema history, and [RECENT_FEATURES.md](./RECENT_FEATURES.md) for the per-version changelog.

---

## Project Overview

**PipeTooling** is a web application designed for Master Plumbers to track plumbing work across multiple projects and crews. The key innovation is that it allows tracking work for crews that don't have direct access to the site.

### Core Use Case
A Master Plumber can:
- Manage customer information
- Create projects with custom workflow steps
- Assign work to crew members (even those without accounts)
- Track progress through workflow stages
- Inspect and approve/reject work
- Send bills upon approval
- Use templates to standardize workflows

### Key Differentiators
- **Plain text workflow steps**: Maximum flexibility - any step can be described in plain text
- **Crew tracking without accounts**: People can be assigned to work without having user accounts
- **Role-based access**: Owners, Masters, Assistants, and Subcontractors have different permissions
- **Template system**: Reusable workflow templates for common job types
- **Notification subscriptions**: Users can subscribe to stage notifications
- **Calendar view**: Visual calendar showing assigned work
- **Checklist**: Recurring checklist items (weekly by day(s), days-after-completion) with push notifications; items due today shown on Dashboard. **Header Task** (global add modal, the *New task window* since v2.7085, see the Glossary): **subcontractor**, **helpers**, and **estimator** match office paths where **[`headerTaskDispatchEstimatorEligible.ts`](../src/lib/headerTaskDispatchEstimatorEligible.ts)** allows; RLS uses **`can_define_task_style_checklist_items()`** plus ownership helpers (**`checklist_item_created_by_auth_user`**, **`checklist_instance_parent_item_created_by_auth_user`**) so field-created tasks save without policy recursion (**RECENT_FEATURES.md** v2.450). **Links**: Titles can include placeholders `[1]`, `[2]`, etc. mapped to URLs in `checklist_items.links`; Add/Edit modal has Links section; `ChecklistTitleWithLinks` renders clickable links. **Multi-assignee**: Add/Edit modal assigns to one or more users via checkboxes; junction tables `checklist_item_assignees` and `checklist_instance_assignees`. **Progress on a card** (punch list #273): the Add/Edit windows' **Done when…** fold writes the `task_criteria` lines a card is done by, ticked one at a time on the card (`task_criteria_checks`, a `criterion` event; v2.6595); a one-off's box is a **ring** with a percent and a *Where does it stand?* sheet (`checklist_instances.percent_complete`, `TaskRing` / `TaskPercentSheet` over `lib/taskProgress.ts`, a `progress` event; v2.6597) on Today, Today's Still open list and the Dashboard's My Inbox, while a repeating card keeps its tick; the Roadmap's task card sets the % from its dock and every stage count adds the open tasks' percents (*2.5 of 6*, `stageFraction` / `fractionWords`; v2.6598); the writer's **Asks for a photo at the finish** switch (`asks_for_photo`, v2.6601) and the Drive **Tasks folder** the photo sweep files a card's photos under; the ground is migration `20261106230000_task_cards_progress` (v2.6592) with `lib/taskCriteria.ts` and `lib/taskPhotos.ts`. **Place** (punch list #328, v2.7058 to v2.7067): a task may carry a named point and a photo of the spot, set where the task is given, read on its card with **Directions**, and drawn on a map at the top of Today (**Where my tasks are**) and over the Review board (**Where the open tasks are**); see the Glossary → *Place (on a task)*. **Review tab** (roles with **Manage**): **Outstanding by person** (filters, table, reminders, expandable rows) appears first; below that, **`ChecklistReviewInboxes`** — **Task Dispatch** and **Estimator Inbox** cards (open then closed; hidden for assistants). **Roadmap** tab (tech tree, `?tab=roadmap`, `roadmap=<uuid>`): multiple named graphs in **`checklist_tech_tree_roadmaps`** with **`roadmap_id`** on **`checklist_tech_tree_groups`**; membership in **`checklist_tech_tree_roadmap_members`** (viewer/editor). Tasks and edges remain **`checklist_tech_tree_group_tasks`**, **`checklist_tech_tree_edges`**, **`checklist_tech_tree_task_assignees`** (`ChecklistTechTreeTab`, `ChecklistTechTreeRoadmapBar`, `ChecklistTechTreeRoadmapMembersModal`). v2.408 — roadmap picker, **New roadmap**, **Members** modal; URL sync; RLS scopes read/edit by roadmap (staff/primary bypass). v2.407 — when the graph has groups, a floating **canvas** icon row (`ChecklistTechTreeMapActionIconButtons`) provides **enter full screen**, **Organize**, **Add group**, **Edit tasks** (reorder for editors), **Show all** / **Collapse all**; an empty graph keeps **Add group** / **Edit tasks** as text in the roadmap toolbar; full-screen mode shows the same icons in the overlay header with an icon-only **exit** (`.checklistTechTreeExitFs` in `index.css`), not duplicated in the corner. **Forward** (*FWD* until v2.7533; the office's since v2.6758): a press on each task of Today and Review that hands it to one other person; since v2.7548 it is the same task with its thread, place and photos (`task_hand_on`), no longer a retitled copy with the original deleted. **Today and the doer's tools** (punch list #369, v2.7533 to v2.7551): Next · Then · Done today over the **Still open** list, with **⋯ More** on a task for the person doing it; see the Glossary → *Today (Checklist tab) and the doer's tools*. Manage tab shows comma-separated assignees; **Manage** also has a full-width **Search by title or assignee** (client-side filter on the loaded table; composes with **Filter by assignee**). **Scheduled reminders** (dev-only): Per-item reminder time (CST) and scope (today only / today+overdue); pg_cron invokes `send-scheduled-reminders` every 15 minutes to notify assignees with incomplete tasks. **Per-task mute**: Users who receive notifications for a task (notify_on_complete_user_id or creator when notify_creator_on_complete) can mute that specific task via inline bell-off icon on Checklist Today, Manage, Dashboard; Settings shows Muted Tasks list; `send-checklist-notification` skips when recipient has active mute for that checklist_item_id.

---

## Tech Stack

### Frontend
- **React 18.3.1** - UI framework
- **TypeScript 7.1.2** - Type safety: its native compiler runs `npm run typecheck` and the build's check; TypeScript 5.6 stays installed for eslint and the scripts that read source through the compiler's API
- **Vite 5.4.10** - Build tool and dev server
- **React Router DOM 6.28.0** - Client-side routing

### Backend
- **Supabase** - Backend-as-a-Service
  - PostgreSQL database
  - Authentication (email/password)
  - Row Level Security (RLS) policies
  - Edge Functions (Deno runtime)
  - Real-time subscriptions (people_hours for Pay/Hours sync; clock_sessions for Hours tab pending; user_pinned_tabs for Dashboard pins; the private force-reload broadcast for Global Reload, which anyone signed in hears and only a dev can send since v2.8532)

### Hosting
- **GitHub Pages** - Static site hosting
- **GitHub Actions** - CI/CD pipeline

### Key Dependencies
- `@supabase/supabase-js` - Supabase client library
- **`recharts`** - Charting for **Quickfill → Prospects** team activity (30-day **Marked + Updated** lines; see **`RECENT_FEATURES.md`** v2.382)

---

## Architecture

### High-Level Architecture
```
┌─────────────────┐
│  GitHub Pages   │  (Static hosting)
│   (Frontend)    │
└────────┬────────┘
         │ HTTPS
         ▼
┌─────────────────┐
│   Supabase      │
│  ┌───────────┐  │
│  │ PostgreSQL │  │  (Database with RLS)
│  └───────────┘  │
│  ┌───────────┐  │
│  │   Auth     │  │  (Email/password auth)
│  └───────────┘  │
│  ┌───────────┐  │
│  │  Edge Fns  │  │  (Deno functions)
│  └───────────┘  │
└─────────────────┘
```

### Data Flow
1. User interacts with React frontend
2. Frontend calls Supabase client (`supabase.from()`, `supabase.auth`, `supabase.functions.invoke()`)
3. Supabase enforces RLS policies based on user role and relationships
4. Edge Functions handle privileged operations (user creation, deletion, impersonation)
5. Database stores all data with proper relationships and constraints

### Client-Side Routing
- All routes except `/sign-in`, `/accept-invite`, `/reset-password`, `/reset-password-confirm` and the customer/sub-facing public pages are protected (there is no self-service sign-up route — removed v2.2837)
- `ProtectedRoute` component checks authentication
- Role-based navigation hiding (subcontractors see limited nav)
- The header's search box (⌘K) opens any page, tab, window, Settings card or guide the role may open, from the gated index `src/lib/search/doors.ts` (GLOSSARY → *Go anywhere*)
- Client-side redirects enforce role restrictions

**Public Routes**:
- `/sign-in` - Sign in page
- `/dev-login` - Dev-only auth bypass (always signs in as `robert@douglasmining.com` — v2.1517; only when `import.meta.env.DEV`; requires `VITE_DEV_LOGIN_SECRET` and Edge Function `DEV_LOGIN_SECRET`). See `EDGE_FUNCTIONS.md` → dev-login.
- `/accept-invite` - Invite landing page (set a password once; a session that did not arrive via the invite sees "You're already set up" — v2.2837)
- `/reset-password` - Request password reset
- `/reset-password-confirm` - Confirm password reset (from email link)

---

## Database Layer Improvements

The application underwent comprehensive database layer improvements to address systematic issues with data integrity, transaction handling, and maintainability. These enhancements make the system more robust and reliable.

### Automatic Timestamp Management

**Problem**: Manual `updated_at` sets throughout the codebase were error-prone and inconsistent.

**Solution**: Database triggers automatically set `updated_at` on all UPDATE operations.

**Implementation**:
- Created trigger function: `update_updated_at_column()`
- Applied BEFORE UPDATE triggers to 20 tables
- Removed 9 manual timestamp sets from frontend code

**Tables with automatic timestamps**:
- bids, customers, projects, material_parts, purchase_orders
- workflow_steps, material_templates, supply_houses, users
- And 11 more tables

**Usage**: No code changes needed - timestamps are set automatically:
```typescript
// This automatically sets updated_at
await supabase.from('customers').update({ name: 'New Name' }).eq('id', id)
```

---

### Cascading Updates

**Problem**: Changing a customer's master user didn't update their projects, causing data inconsistency.

**Solution**: Trigger automatically cascades master user changes to all related projects.

**Implementation**:
- Trigger: `cascade_customer_master_update` on customers table
- Function: `cascade_customer_master_to_projects()`
- Automatically updates `projects.master_user_id` when `customers.master_user_id` changes

**Example**:
```sql
-- Update customer master
UPDATE customers SET master_user_id = '<new_user>' WHERE id = '<customer_id>';
-- All projects for this customer automatically update their master_user_id
```

---

### Data Integrity Constraints

**Problem**: Invalid data could be inserted (negative prices, duplicate parts in templates, etc.).

**Solution**: Database-level constraints prevent invalid data at the source.

**Constraints Added**:

1. **Positive Quantities**
   ```sql
   ALTER TABLE purchase_order_items
   ADD CONSTRAINT purchase_order_items_quantity_positive
   CHECK (quantity > 0);
   ```

2. **Non-Negative Counts**
   ```sql
   ALTER TABLE bids_count_rows
   ADD CONSTRAINT bids_count_rows_count_non_negative
   CHECK (count >= 0);
   ```

3. **Non-Negative Prices**
   ```sql
   ALTER TABLE material_part_prices
   ADD CONSTRAINT material_part_prices_price_non_negative
   CHECK (price >= 0);
   ```

4. **Unique Parts per Template**
   ```sql
   CREATE UNIQUE INDEX material_template_items_unique_part_per_template
   ON material_template_items (template_id, part_id)
   WHERE item_type = 'part';
   ```

**Benefits**:
- Database rejects invalid data before it can corrupt the system
- Clear error messages guide developers
- Business rules enforced consistently

---

### Atomic Transaction Functions

**Problem**: Multi-step operations could fail partway through, leaving partial/corrupted data.

**Solution**: Database functions with automatic transaction rollback.

#### Available Functions

**1. `create_project_with_template`**

Creates a project with workflow and steps atomically.

```typescript
const { data, error } = await supabase.rpc('create_project_with_template', {
  p_name: 'New Project',
  p_customer_id: customerId,
  p_address: '123 Main St',
  p_master_user_id: userId,
  p_template_id: templateId,
  p_notes: 'Optional notes'
})
// Returns: { project_id, workflow_id, success }
```

**Benefits**:
- All-or-nothing: if template steps fail, project isn't created
- No orphaned projects or workflows
- Single network round-trip

---

**2. `duplicate_purchase_order`**

Duplicates a PO with all items as a draft atomically.

```typescript
const { data, error } = await supabase.rpc('duplicate_purchase_order', {
  p_source_po_id: sourcePoId,
  p_created_by: userId
})
// Returns: { new_po_id, items_copied, success }
```

**Benefits**:
- Guaranteed complete copy or nothing
- No partial duplicates if item copying fails
- Resets price confirmation status

---

**3. `copy_workflow_step`**

Copies a step and updates sequence numbers atomically.

```typescript
const { data, error } = await supabase.rpc('copy_workflow_step', {
  p_step_id: stepId,
  p_insert_after_sequence: 2  // Insert after position 2
})
// Returns: { new_step_id, new_sequence, success }
```

**Benefits**:
- No gaps in sequence order
- Atomic sequence number updates
- Consistent workflow state

---

**4. `create_takeoff_entry_with_items`**

Creates takeoff entry with multiple items atomically.

```typescript
const { data, error } = await supabase.rpc('create_takeoff_entry_with_items', {
  p_bid_id: bidId,
  p_page: 'A',
  p_entry_data: { item_type: 'pipe', item_size: '2"' },
  p_items: [
    { quantity: 10, location: 'Floor 1', notes: 'Main line' },
    { quantity: 5, location: 'Floor 2', notes: 'Branch' }
  ]
})
// Returns: { entry_id, items_created, success }
```

**Benefits**:
- Complete entry or nothing
- No orphaned entries without items

---

### Error Handling Utilities

**Location**: `src/utils/errorHandling.ts`

Provides utilities for resilient database operations:

**1. Retry Logic**
```typescript
import { withRetry, withSupabaseRetry } from '@/utils/errorHandling'

// Automatically retries on transient failures
const data = await withSupabaseRetry(
  () => supabase.from('users').select('*'),
  'fetch users',
  { maxRetries: 3, initialDelay: 1000 }
)
```

**1b. Classification (v2.2843)** — every `DatabaseError` carries `kind: 'network' | 'server' | 'unknown'` plus `code`, `status`, `operationName`, `serverMessage`, decided by class, never by message text. `formatErrorMessage` / `formatPostgrestOrUnknownError` render the offline copy only for `network`; `server` errors render a sentence by code family (`42501` → "You don't have access to this <thing>.", `22P02` / `PGRST116` → "This link points to something that doesn't exist any more.", else "Couldn't load <thing>: <server message>"); retries happen only for `network` and transient server codes / 5xx / 429. Mapping table + console `[error-class]` line: `docs/TROUBLESHOOTING.md` → "No connection" section. Since v2.5898 (punch list #184, sweep D, PR 1) `formatErrorMessage` also reads the **plain result object** that `if (error) throw error` throws — postgrest-js builds a `PostgrestError` only under `.throwOnError()`, so before it every such throw fell to the caller's fallback whatever the server said — by the same rule: `code` / `status` classified by `classifyResultError`, the offline copy for `network`, the `42501` and `22P02` / `PGRST116` sentences, and any other server reason after the caller's fallback (*Could not save the note: duplicate key value…*) or alone when none was given; a codeless object reads by its message, a wordless one as the fallback. `UNEXPECTED_ERROR_MESSAGE` is exported so a caller can tell the default from its own words; PR 2's codemod rewrites the `e instanceof Error ? e.message : '…'` ternaries onto the formatter, and `checkSupabaseError` with an operation name stays the rule for new code. Since v2.5898 `formatErrorMessage` reads a plain-object result error (what `if (error) throw error` throws) by the same rules, and since v2.5935 the caller's own sentence leads the class sentence or the server's reason for a plain object and for an Error with a code (`describeCodedFailure`); since v2.5935 every staff screen renders a failure through it (the public pages and portal cards were skipped by the codemod, and since v2.5965 read `lib/portal/portalFailure.ts` instead), and `npm run check:error-words` (`scripts/codemods/error-reason-sweep.mjs --check --changed`) refuses, on the lines a PR writes, `e instanceof Error ? e.message : …`, an unbound `catch {}` that toasts a literal after a Supabase call, and a network decided by `/fetch/` on the message; a re-run of the script sweeps older code.

**2. Error Checking**
```typescript
import { checkSupabaseError } from '@/utils/errorHandling'

const result = await supabase.from('users').select('*')
checkSupabaseError(result, 'fetch users')  // Throws on error
// Safe to use result.data here
```

**3. Delete Chains**
```typescript
import { executeDeleteChain } from '@/utils/errorHandling'

await executeDeleteChain([
  {
    operation: () => supabase.from('items').delete().eq('parent_id', id),
    description: 'delete child items'
  },
  {
    operation: () => supabase.from('parent').delete().eq('id', id),
    description: 'delete parent'
  }
])
// All operations succeed or all fail with detailed error
```

**Features**:
- Exponential backoff retry strategy
- Detects transient vs. permanent errors
- Comprehensive error messages
- Custom `DatabaseError` class

---

### TypeScript Type Safety

**Location**: `src/types/database-functions.ts`

Type-safe interfaces for all database functions:

```typescript
import type { 
  CreateProjectWithTemplateParams,
  CreateProjectWithTemplateResult 
} from '@/types/database-functions'

// Full type safety and IntelliSense
const params: CreateProjectWithTemplateParams = {
  p_name: 'Project',
  p_customer_id: customerId,
  // ... TypeScript ensures all required fields
}

const result = await supabase.rpc<CreateProjectWithTemplateResult>(
  'create_project_with_template',
  params
)
// result.data is typed: { project_id, workflow_id, success }
```

---

### Migration Files

All improvements are captured in versioned migration files:

1. **`add_updated_at_triggers.sql`** (157 lines)
   - 20 automatic timestamp triggers
   - Reusable trigger function

2. **`add_cascading_customer_master_to_projects.sql`** (40 lines)
   - Customer-to-project master cascade
   - Automatic relationship maintenance

3. **`add_data_integrity_constraints.sql`** (77 lines)
   - 4 check constraints
   - 1 unique index
   - Data cleanup for duplicates

4. **`create_transaction_functions.sql`** (373 lines)
   - 4 atomic transaction functions
   - Full rollback support

---

### Testing

**Verification Queries**:
```sql
-- Verify triggers exist
SELECT tgname, tgrelid::regclass 
FROM pg_trigger 
WHERE tgname LIKE 'update_%_updated_at';

-- Verify constraints exist
SELECT conname, conrelid::regclass, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conname LIKE '%_positive' OR conname LIKE '%_non_negative';

-- Verify functions exist
SELECT proname, pg_get_function_arguments(oid)
FROM pg_proc
WHERE proname IN (
  'create_project_with_template',
  'duplicate_purchase_order',
  'copy_workflow_step',
  'create_takeoff_entry_with_items'
);
```

---

### Backward Compatibility

**All changes are backward compatible**:
- Existing frontend code continues to work unchanged
- Database functions are optional enhancements
- Triggers and constraints are transparent to application code
- No breaking changes to APIs or behavior

**Gradual Adoption**:
- Continue using existing patterns
- Adopt database functions when refactoring
- Error handling utilities available for new code

---

## Database Schema

### Job case reviews

The append-only job_issue_entries history can include a dated review_source.
Only the review service accesses job_review_memory, keyed by reader, job and slot.
See [shared job review](./migrations/20261215015631_shared_job_review.md).

### Core Tables

#### `public.users`
- **Purpose**: User accounts with roles
- **Key Fields**:
  - `id` (uuid, PK) - the person's id everywhere; since v2.6511 it need not have an `auth.users` row behind it (`users_id_fkey` dropped). `login_attached_at` (timestamptz, nullable) says whether a sign-in is attached — NULL is a worker with no login; set by the auth triggers and the service role only
  - `email` (text, nullable since v2.6511 — a worker with no login has none; `users_login_has_email` requires one when a login is attached; unique where present)
  - `name` (text, nullable)
  - `role` (enum `user_role`, 9 active values: `'dev' | 'master_technician' | 'assistant' | 'subcontractor' | 'estimator' | 'primary' | 'superintendent' | 'helpers' | 'controller'`; legacy `'owner'`/`'master'` values remain in the enum but are unused — see `20250101000000_baseline.sql` and `20260714210000_add_user_role_controller.sql`)
  - `last_sign_in_at` (timestamptz, nullable)
  - per-user switches, all DB-guarded (`users_guard_privileged_columns`): `read_only` (training mode), `is_sample` (View as), `team_prospects_access` / `estimator_prospects_access` (Prospects), `needs_supervision` (v2.3611 — a helper or sub who cannot be left to run a job; the coverage rule for job-days), `clock_carries_past_midnight` (v2.9869 — the app opens a new session at 12:00 AM after the 11:59 PM close, off for everyone)
- **Relationships**: Referenced by `customers.master_user_id`, `people.master_user_id`, `people.account_user_id` (`ON DELETE RESTRICT` since v2.6530: a users row with a People record is archived, never deleted) and `notification_history.recipient_user_id` (since v2.6519 it points here, not at `auth.users`, so a notice reaches a person with no login; the cascade stands)
- **RLS**: 
  - Users can read their own record
  - Masters/devs can see all assistants
  - Users can see masters who have adopted them (via `master_adopted_current_user()` function)
  - Viewing masters and their assistants can see sharing masters (via `can_see_sharing_master()` - enables "Created by [name]" for shared people)
  - Estimators can see master_technician and dev users (for Customer Owner dropdown in Add Customer modal)
  - Uses `SECURITY DEFINER` functions to avoid recursion in RLS policies
- **Helper Functions**:
  - `public.is_dev()` - Checks if current user has dev role (avoids recursion)
  - `public.master_adopted_current_user(master_user_id UUID)` - Checks if master adopted current user (avoids recursion)
  - `public.can_see_sharing_master(sharing_master_id UUID)` - True if current user (or their master) is viewing_master for that sharing_master
  - `public.is_estimator()` - Checks if current user has estimator role

#### `public.customers`
- **Purpose**: Customer information
- **Key Fields**:
  - `id` (uuid, PK)
  - `master_user_id` (uuid, FK → `users.id`) - **The master who owns this customer**
  - `name` (text)
  - `address` (text, nullable)
  - `contact_info` (jsonb, nullable) - Contains `{ phone: string, email: string }`
  - `date_met` (date, nullable) - Date when customer was first met
  - `archived_at` (timestamptz, nullable) / `archived_by` (uuid, FK → `users.id`, ON DELETE SET NULL) - **Soft archive** (v2.736, migration `20260718172650`): non-NULL `archived_at` hides the customer from the Customers list by default (Show archived toggle + badge) and from pickers that link new jobs/estimates/bids/projects; existing links keep working and display is unchanged. Archive/Unarchive is in the Edit customer form (dev/master/assistant-like) with a confirm modal; kernel `src/lib/customerArchive.ts`. No RLS change — same-row UPDATE under existing policies.
- **RLS**: 
  - SELECT: Users can see customers where `master_user_id` matches their ID, they're a dev/master, they're in `master_assistants`, they're in `master_shares`, or they're an **estimator** (estimators can see all customers, for Bids GC/Builder dropdown only; they cannot access `/customers` page)
  - INSERT: Estimators can insert customers only when `master_user_id` is set to a valid master (dev or master_technician); see migration `allow_estimators_select_customers.sql`
  - DELETE: Masters can delete their own customers (`master_user_id = auth.uid()`), devs can delete any customer
- **Special Features**: 
  - **Quick Fill**: Expandable block (collapsed by default) with a "Quick Fill" button next to the "New customer" title; when expanded, paste tab-separated data (name, address, email, phone, date) and click "Fill Fields" to auto-fill the form
  - **Master selection**: Assistants, devs, and **estimators** (when creating from Bids Add Customer modal) must select a master when creating customers
    - Assistants: Can only select from masters who adopted them
    - Devs: Can select from all masters in the system
    - Estimators: Can select from all masters when creating from the Add Customer modal in Bids (they cannot access `/customers` page)
    - Masters: Automatically assigned as customer owner
  - **Master can be updated**: When editing, masters and devs can change the customer owner
  - **Customer owner displayed** in customer list

#### `public.projects`
- **Purpose**: Project records
- **Key Fields**:
  - `id` (uuid, PK)
  - `customer_id` (uuid, FK → `customers.id`)
  - `master_user_id` (uuid, FK → `users.id`, nullable) - **The master who owns this project**
  - `name` (text)
  - `description` (text, nullable)
  - `status` (enum: `'active' | 'completed' | 'on_hold' | 'awaiting_start'`)
  - `housecallpro_number` (text, nullable) - External system reference (separate from `project_number`)
  - `project_number` (text, default `''`) - **Auto-assigned short identifier** (e.g. `'42'`). Filled on INSERT by the `projects_set_project_number` trigger from `projects_project_number_seq` when the column is null / blank; manual values are honored verbatim. Editable from Edit Project as the first form field (free-text, blank allowed, warn-but-allow duplicates). Displayed as **`Project #N`** via [`formatProjectNumberLabel`](../src/lib/projectNumberLabel.ts) on the Edit Project modal, Projects list rows, Workflow chip (`Project #N · {name}`), and Dashboard subscribed stages line (`Project #N: {name}`). See **GLOSSARY.md** → **Project Number**, migration **`20260519170221`**, **`RECENT_FEATURES.md`** **v2.557**.
  - `plans_link` (text, nullable) - URL to plans
  - `address` (text, nullable) - Project address (can differ from customer address)
  - `street_name` (text, nullable) - Street name (for future use)
  - `project_type` (text, nullable) - Project type (for future use)
- **Sequence + Trigger** (for `project_number`):
  - `projects_project_number_seq` — org-global sequence (single counter for the whole table; matches `bids_bid_number_seq` pattern)
  - `set_project_number_if_empty()` — plpgsql function called by `projects_set_project_number` BEFORE INSERT FOR EACH ROW; assigns `nextval(...)` only when `NEW.project_number IS NULL OR trim(...) = ''`
  - Sequence is pinned to `MAX(project_number) + 1` after backfill so the next insert never collides with a backfilled row
- **RLS**: 
  - SELECT: Users can see projects they own OR projects from masters who adopted them
    - Assistants can see **all projects** from masters who adopted them (not just assigned stages)
    - Migration: `supabase/archive/verify_projects_rls_for_assistants.sql` ensures correct policy
  - INSERT: Assistants, masters, and devs can create projects; project owner automatically matches customer owner
  - UPDATE: Assistants, masters, and devs can update projects they own or from masters who adopted them (project owner cannot be changed; `project_number` is editable per **v2.557**)
  - DELETE: Only devs and masters can delete projects
- **Special Features**: 
  - Address auto-fills from customer but can be overridden
  - Active stage displayed in project list
  - Project owner (master) displayed in project list and workflow page
  - **Projects page master/superintendents display**: Each project row shows Master badge (blue) and Superintendents with access (adoption + project assignment) as badges
  - **Projects page linked jobs**: Each project row shows linked jobs (from `jobs_ledger.project_id`); "Create Job" link opens New Job form with project pre-filled
  - **Project owner automatically matches customer owner** - cannot be changed or selected separately
  - Clicking project name navigates to workflow page (not edit page)
  - **Assigned Superintendents**: Devs, masters, and assistants can assign superintendents to projects via Workflow page; see `project_superintendents` table

#### `public.project_superintendents`
- **Purpose**: Junction table for project-level superintendent assignment
- **Key Fields**:
  - `project_id` (uuid, FK → `projects.id` ON DELETE CASCADE)
  - `superintendent_id` (uuid, FK → `users.id` ON DELETE CASCADE)
  - `created_at` (timestamptz, nullable)
- **Primary Key**: `(project_id, superintendent_id)`
- **RLS**: Devs, masters, assistants can SELECT/INSERT/DELETE for projects they can access (`can_access_project_row`); superintendents can SELECT rows where they are assigned; since v2.9649 the GC office team (`gc_office_team()`) also reads, adds and removes rows on a project that has a `gc_projects` row (`ACCESS_CONTROL.md`)
- **Purpose**: Superintendents gain access to specific projects via assignment (in addition to adoption via `master_superintendents`); UI on Workflow page

#### `public.project_workflows`
- **Purpose**: Workflow instances for projects
- **Key Fields**:
  - `id` (uuid, PK)
  - `project_id` (uuid, FK → `projects.id`)
  - `template_id` (uuid, FK → `workflow_templates.id`, nullable)
  - `name` (text)
  - `status` (enum: `'draft' | 'active' | 'completed'`)
- **RLS**: Users can see workflows for projects they have access to

#### `public.project_workflow_steps`
- **Purpose**: Individual steps in a workflow
- **Key Fields**:
  - `id` (uuid, PK)
  - `workflow_id` (uuid, FK → `project_workflows.id`)
  - `template_step_id` (uuid, FK → `workflow_template_steps.id`, nullable)
  - `sequence_order` (integer)
  - `name` (text) - **Plain text step description**
  - `step_type` (enum: `'delivery' | 'count' | 'work' | 'inspection' | 'billing' | null`)
  - `assigned_to_name` (text, nullable) - **Person assigned (may not be a user)**
  - `inspector_name` (text, nullable)
  - `scheduled_start_date` (timestamptz, nullable)
  - `scheduled_end_date` (timestamptz, nullable)
  - `started_at` (timestamptz, nullable) - **Can be set via "Set Start" button with date/time picker**
  - `ended_at` (timestamptz, nullable)
  - `status` (enum: `'pending' | 'in_progress' | 'completed' | 'rejected' | 'approved'`)
  - `percent_complete` (integer, nullable, **CHECK 0-100**) - **v2.559** Optional 0-100 progress estimate. NULL = "not tracked" (the default; the column is brand new so most rows will be NULL until users start filling it in). Editable from three surfaces: the **Forecast Specific gutter** (`%` column, edit gate **`dragEdit && canAlignStages(myRole)`**), the **Forecast Specific stage detail modal** header (`Complete [N] %`, edit gate `canEditExpectedDates(myRole)` — **v2.559**), and the **Workflow expanded stage card** (`Complete: [ N ] %` row, edit gate `canManageStages || s.assigned_to_name === currentUserName`). All surfaces parse input through shared `parsePercentCompleteInput.ts`, which maps **empty / non-numeric / explicit `0` / anything that clamps or rounds to 0 (e.g. negatives, `0.4`)** to `null` — typing `0` clears the cell (a 0% estimate is functionally identical to "not tracked"). **v2.562** — Forecast Specific gutter commits apply an optimistic **`pendingPercentByStageId`** overlay, call **`refreshStages()`** after a successful write, and blur focused gutter inputs when **Edit** toggles off so values are not lost on unmount. Migration `20260519214147_add_percent_complete_to_project_workflow_steps.sql`.
  - `inspection_notes` (text, nullable)
  - `rejection_reason` (text, nullable)
  - `assigned_skill` (text, nullable)
  - `notes` (text, nullable) - General notes for the step (visible to all users)
  - `private_notes` (text, nullable) - **Private notes visible only to owners and master_technicians**
  - `notify_assigned_when_started` (boolean, default false)
  - `notify_assigned_when_complete` (boolean, default false)
  - `notify_assigned_when_reopened` (boolean, default false)
  - `notify_next_assignee_when_complete_or_approved` (boolean, default true) - Cross-step notification
  - `notify_prior_assignee_when_rejected` (boolean, default true) - Cross-step notification
  - `approved_by` (text, nullable) - Name of person who approved
  - `approved_at` (timestamptz, nullable) - When approval occurred
- **RLS**: 
  - Owners and masters can see all steps
  - Assistants and subcontractors can only see steps where `assigned_to_name` matches their name
- **Special Features**:
  - Steps can be re-opened after completion/approval/rejection
  - Approval tracking shows who approved and when
  - Cross-step notifications notify adjacent step assignees
  - **Action Ledger** at bottom of each card shows complete history
  - **Private Notes** section for owners/masters only
  - **Line Items** within private notes for financial tracking

#### `public.workflow_templates`
- **Purpose**: Reusable workflow templates
- **Key Fields**:
  - `id` (uuid, PK)
  - `name` (text)
  - `description` (text, nullable)
- **RLS**: Only owners can CRUD templates

#### `public.workflow_template_steps`
- **Purpose**: Steps within a template
- **Key Fields**:
  - `id` (uuid, PK)
  - `template_id` (uuid, FK → `workflow_templates.id`)
  - `sequence_order` (integer)
  - `name` (text)
- **RLS**: Only owners can CRUD template steps

#### `public.master_assistants`
- **Purpose**: Junction table tracking master-assistant adoption relationships
- **Key Fields**:
  - `master_id` (uuid, FK → `users.id`) - Master who adopted the assistant
  - `assistant_id` (uuid, FK → `users.id`) - Assistant who was adopted
  - `created_at` (timestamptz, nullable)
- **Unique Constraint**: `(master_id, assistant_id)` - Composite primary key
- **RLS**: 
  - Masters can manage their own adoptions (adopt/unadopt assistants)
  - Assistants can read who adopted them
  - Devs can read all adoptions
- **Purpose**: Enables assistants to access customers and projects from masters who have adopted them

#### `public.master_shares`
- **Purpose**: Junction table tracking master-to-master sharing relationships
- **Key Fields**:
  - `sharing_master_id` (uuid, FK → `users.id`) - Master who is sharing their jobs
  - `viewing_master_id` (uuid, FK → `users.id`) - Master who can view the shared jobs
  - `created_at` (timestamptz, nullable)
- **Unique Constraint**: `(sharing_master_id, viewing_master_id)` - Composite primary key
- **Check Constraint**: Prevents self-sharing (`sharing_master_id != viewing_master_id`)
- **RLS**: 
  - Masters can manage shares where they are the `sharing_master_id` (they control who sees their jobs)
  - Viewing masters can read shares where they are the `viewing_master_id` (to see who shared with them)
  - Devs can manage all shares
- **Purpose**: Enables masters to grant other masters assistant-level access to their customers and projects

#### `public.team_leader_assignments`, `public.team_leader_clock_notify_prefs` — dropped (v2.5088)
- **Gone**: the Team leads list (directed **leader → member** links, and each leader's opt-in for a clock-in/out push) was retired from the UI in v2.3616, when Supervision began reading who supervised whom off the schedule and the clock. Migration `20261010022000` dropped both tables, the `is_team_lead_for_member` / `is_team_lead_for_person_name` / `can_manage_team_leader_assignments` helpers, every RLS and RPC branch that read them, and the report-email lead scope (`report_email_subscription_team_leads`). See [`docs/migrations/20261010022000_drop_team_leader_list.md`](./migrations/20261010022000_drop_team_leader_list.md).

#### `public.people`
- **Purpose**: Roster of people; since punch list #260 every record is linked to a users row (`account_user_id`), with or without a login behind it ([GLOSSARY.md](./GLOSSARY.md) → *Login attached · no login*)
- **Key Fields**:
  - `id` (uuid, PK)
  - `master_user_id` (uuid, FK → `users.id`)
  - `kind` (check constraint: includes `assistant`, `master_technician`, `sub`, `estimator`, `dev`, `primary`, `superintendent`, `helper`)
  - `name` (text)
  - `email` (text, nullable)
  - `phone` (text, nullable)
  - `notes` (text, nullable)
  - `archived_at` (timestamptz, nullable) – when set, person is archived (hidden from roster); can be restored
  - `account_user_id` (uuid, FK → `users.id`, `ON DELETE RESTRICT` since v2.6530) – the users row this record is. `add_worker` makes both in one transaction (v2.6514) and `backfill_users_for_people` gave the older records theirs (v2.6517); the trigger `people_needs_users_row` (v2.6530) refuses a signed-in insert or unlink that leaves it NULL, while a write with no caller may, so the two records the backfill skipped stand until the desk's Link account joins them (People → Users counts them above the filter chips, v2.6529). The `NOT NULL` waits on that count reading zero
  - `start_date` / `end_date` (date, nullable) – the current employment stint, edited on the People **Employment** tab (`20260713120000_time_off_paid_kind_people_employment_dates.sql`). Since v2.6481 every stint is kept in `employment_stints` (one row a stretch, written only by the trigger `people_stints_follow_dates`): a return (the end cleared with a new start on or after the old end) opens a new stint, and any other change moves the current one; every reader keeps reading this pair
- **RLS**: Users can only see/manage their own roster entries; devs can see all entries and can update/delete any people (via `20260211210000_allow_devs_update_delete_people.sql`); shared access via `master_shares` (viewing master and their assistants can see shared people)

#### `public.logbook_shares`
- **Purpose**: one row a teammate the office showed their own logbook (v2.6483, punch list #255, `docs/migrations/20261104120000_logbook_shares.md`): `user_id` (PK → `users.id`), `shown_by`, `shown_at`. The Licenses audience inserts and deletes it from the strip on `/logbook/:userId`; the teammate reads their own row. `my_logbook()` (SECURITY DEFINER on `auth.uid()`) answers NULL without a row and, with one, the caller's approved closed hours, their licenses and current teammates' supervising licenses for the signer line, which `/my-logbook` draws; see [PEOPLE_TABS_ARCHITECTURE.md](./PEOPLE_TABS_ARCHITECTURE.md) → *licenses*.

#### `public.license_targets`
- **Purpose**: one row a person and trade (v2.6626, punch list #255, `docs/migrations/20261107050000_license_targets.md`): `target_class` + `target_amount` (the license worked toward and the board's own number, overriding the seeded ladder; set or null together) and `opening_amount` + `opening_source` (the hours, or HVAC months, worked before the clock started, and where they came from). The Licenses audience writes it from the **Goals** block on People → Licenses or **Edit the goal** on `/logbook/:userId` (`LicenseTargetWindow`); the teammate reads their own row. `week_card_data()` (so `my_week()` and the Monday email) and `my_logbook()` answer it as `targets`; `goalsFor(held, targets)` in `src/lib/logbook/logbook.ts` ignores a target at or below the license held.

#### `public.labels` / `public.people_labels` / `public.user_labels`
- **Purpose**: Master-scoped label catalog (`labels.master_user_id` → `users.id`) and many-to-many links from roster rows (`people_labels.person_id`, `people_labels.label_id` → `labels.id`) or from accounts (`user_labels.user_id`, `user_labels.label_id` → `labels.id`) when no roster row exists. Stable `slug` per master (`UNIQUE (master_user_id, slug)`) for filters (e.g. peer cohorts).
- **Integrity**: `BEFORE INSERT OR UPDATE` trigger on `people_labels` requires `people.master_user_id` = `labels.master_user_id`. `user_labels` uses `enforce_user_labels_scope_master`: tagged user must be in scope for the label’s master (self master/dev, assistant/superintendent adoption, or `people` email match under that master).
- **RLS**: `user_can_read_labels_for_master` / `user_can_write_labels_for_master`; read scope aligns with roster visibility (incl. `master_shares`, superintendent adoption); writes for dev, owning master, or assistant on that master. Junction rows use join + write helper.

#### `public.clock_sessions`
- **Purpose**: User clock-in/clock-out sessions. Approved sessions merge into `people_hours`. Used by Dashboard Clock In/Out button and People Hours tab pending section.
- **Key Fields**:
  - `id` (uuid, PK)
  - `user_id` (uuid, FK → `users.id` ON DELETE CASCADE)
  - `clocked_in_at` (timestamptz, required)
  - `clocked_out_at` (timestamptz, nullable) - null = session still open
  - `work_date` (date, required) - derived from clock-in date (local timezone)
  - `notes` (text, required) - "What are you working on?"
  - `job_ledger_id` (uuid, nullable, FK → `jobs_ledger.id` ON DELETE SET NULL) - Optional job for job-level hour reporting
  - `bid_id` (uuid, nullable, FK → `bids.id` ON DELETE SET NULL) - Optional bid for pre-job work; mutually exclusive with job_ledger_id
  - `clock_in_lat`, `clock_in_lng` (numeric, nullable) - GPS at clock-in
  - `clock_out_lat`, `clock_out_lng` (numeric, nullable) - GPS at clock-out
  - `clock_in_away_answer` (text, nullable; `supply_house` | `shop` | `on_my_way` | `elsewhere`) - what the person tapped when a clock in away from the job asked where they are (v2.9659, punch list #504)
  - `clock_in_accuracy_m`, `arrived_accuracy_m` (numeric, nullable) - the phone's own error in meters for the clock-in place and the I'm here place (v2.9659)
  - `approved_at` (timestamptz, nullable)
  - `approved_by` (uuid, FK → `users.id`, nullable)
  - `rejected_at` (timestamptz, nullable)
  - `rejected_by` (uuid, FK → `users.id`, nullable)
  - `revoked_at` (timestamptz, nullable)
  - `revoked_by` (uuid, FK → `users.id`, nullable)
  - `quick_add_minutes` (smallint, nullable; `5…30` in fives, v2.3655) — `NULL` = an ordinary punch; a value = a **quick add**: a self-reported block an office person added after the fact through `add_quick_time()` (its length, which the row's times must keep matching). `origin` stays `user_punch`, so every reader that branches on `origin` treats it as ordinary clocked time. Set only by that RPC (`clock_sessions_guard_quick_add`)
  - `origin` (`user_punch` | `salary_schedule`) - salary rows are created/closed by `sync_salary_clock_sessions_for_day` / `sync_salary_clock_sessions_for_user_day` (not by the Clock In button)
  - `carried_from_session_id` (uuid, nullable, FK → `clock_sessions.id` ON DELETE SET NULL, v2.9869) — on a session the app opened at 12:00 AM for a person whose clock carries past midnight, the session the 11:59 PM close shut; null on every session a person punched or typed
  - `salary_segment_index` (smallint, nullable) — **`null`**: one **continuous**-template row for the day **or** canonical single block; **`1`** / **`2`**: **split**-template canonical morning/afternoon slots. Splitting the **continuous** parent in My Time can produce **additional** indexed **`salary_schedule`** rows (**`1..N`**) that are not the same as split-template semantics (see runbook).
- **RLS**: Users SELECT/INSERT/UPDATE own (for clock out); pay-access (approved masters, assistants) SELECT/UPDATE/DELETE all for approval and edit. Inserts from the client must use `origin = 'user_punch'`.
- **Realtime**: Table in `supabase_realtime` publication for Hours tab live updates.
- **RPCs**: `approve_clock_sessions(p_session_ids UUID[])` merges hours into `people_hours` and marks sessions approved; callers without pay access are refused. For sessions with `job_ledger_id`, also creates/updates `people_crew_jobs` (percentages by hours); for sessions with `bid_id`, also creates/updates `people_crew_bids`. `revoke_clock_sessions(p_session_ids UUID[])` subtracts hours from `people_hours` and moves sessions back to Pending; callers without pay access are refused; for sessions with `job_ledger_id`, recomputes or removes `people_crew_jobs`; for sessions with `bid_id`, recomputes or removes `people_crew_bids`.
- **Salary scheduling** (auto **`salary_schedule`** rows): Templates **`salary_work_schedule_templates`** (**`exclude_weekends`** default true) and optional **`salary_work_schedule_day_overrides`**; unpaid **`user_time_off`**, missing template, and excluded-weekend paths delete **non-final** `salary_schedule` rows for the day. Edge **`sync-salary-sessions`** calls **`sync_salary_clock_sessions_for_day`** for the **America/Chicago** calendar date; Settings save triggers **`sync_salary_clock_sessions_for_user_day`**. Core logic: **`salary_sync_one_user_clock_sessions`** — canonical **`salary_schedule`** opens/closes against template windows (**half-open overlap** semantics for **split** mode, **`20270421140000`**); **continuous** days with pending **indexed** `salary_schedule` segments (after splitting the continuous row in My Time) **skip** new NULL-index inserts (**`20270402100000`**), and **`20270516120000`** closes those **open** fragments at **`t_end`** once **`p_now ≥ t_end`**. Older **boundary** migration **`20260404050204`** described mass-closing all origins at block ends—current deployed body differs; authoritative detail in **[`SALARY_CLOCK_SESSIONS.md`](./SALARY_CLOCK_SESSIONS.md)**. Splitting an **indexed** salary slot produces **`user_punch`** children with **`salary_segment_index` null**. **Operator / AI runbook**: [`SALARY_CLOCK_SESSIONS.md`](./SALARY_CLOCK_SESSIONS.md). **Settings UI**: [`SalaryWorkScheduleSettings.tsx`](../src/components/SalaryWorkScheduleSettings.tsx), [`salaryScheduleEndTimeDisplay.ts`](../src/lib/salaryScheduleEndTimeDisplay.ts). Dashboard: **On shift** / **Off shift** — [`ClockInOutButton.tsx`](../src/components/ClockInOutButton.tsx). **`people_pay_config`** self-read for salaried Settings: policy **`Users can read own people pay config row`** (`20270331160000`).

#### `public.user_dashboard_goals`
- **Purpose**: Lines shown in the **My Roles Goals** full-screen gate after the user’s first clock-in of a calendar day when at least one row exists. Managed in Settings by dev, master_technician, or assistant for a chosen user.
- **Key Fields**: `id` (uuid, PK); `user_id` (uuid, FK → `users.id` ON DELETE CASCADE); `body` (text); `sort_order` (int); `created_at` (timestamptz).
- **RLS**: Users SELECT own rows; dev/master/assistant SELECT/INSERT/UPDATE/DELETE all rows (manage any user’s goals).

#### `public.user_daily_goals_ack`
- **Purpose**: Records that the user completed the daily goals checklist for a **calendar day** (`local_date`); prevents the gate from showing again until the next day.
- **Key Fields**: `user_id` (uuid, FK → `users.id` ON DELETE CASCADE); `local_date` (date); `completed_at` (timestamptz). **Primary Key**: `(user_id, local_date)`.
- **RLS**: Users SELECT/INSERT/UPDATE/DELETE own rows only.

#### `public.hours_reviewed`
- **Purpose**: Tracks which person-weeks have been marked as reviewed on **People → Hours** (**Review Hours**). Supports a weekly "hours reviewed" workflow for dev, pay-approved masters, and assistants.
- **Key Fields**:
  - `person_name` (text, NOT NULL)
  - `start_date` (date, NOT NULL) - week start
  - `end_date` (date, NOT NULL) - week end
  - `reviewed_by` (uuid, FK → auth.users.id)
  - `reviewed_at` (timestamptz)
- **Unique**: `(person_name, start_date)` - one review record per person per week
- **RLS**: Same as person_offsets (dev, pay-approved masters, assistants)
- **Usage**: Review Hours modal "Mark as reviewed" checkbox; Hours reviewed ledger on **People → Hours**

#### `public.checklist_items` (key fields)
- **Purpose**: Recurring checklist task definitions. See `checklist_item_assignees` for assignees.
- **Key Fields**: `title`, `links` (text[], URLs for placeholders [1], [2], etc. in title; links[0]=[1], links[1]=[2]); since v2.6592 (punch list #273) `asks_for_photo` (a photo required at the card's finish; `checklist_tech_tree_group_tasks` carries the same); since v2.7117 (punch list #334) `source_tag` (the key of the one thing a page made the card for, such as the Bridge's `payer.<id>`; null on a card written by hand), and on `checklist_instances` `percent_complete` (0 to 100, kept in step with `completed_at` by `a_task_percent_keeps_done` and recounted from the ticks by `task_criteria_checks_recount_aiud`; mirrored onto the roadmap task by `sync_roadmap_task_from_instance`) Since v2.7058 (punch list #328) an optional place, a named point: `place_name`, `place_lat`, `place_lng`, `place_accuracy_m` (the phone's margin, null when the map was dragged), `place_set_by`, `place_set_at`; whole or absent by the table's checks, rules in `src/lib/tasks/taskPlace.ts`. Since v2.7063 a roadmap task (`checklist_tech_tree_group_tasks`) holds the same six columns, and its card reads the place through `roadmap_group_task_id`, as it reads `asks_for_photo`: the made row comes and goes with `sync_roadmap_to_checklist`, so the place is kept where the task is planned. Since v2.7064 both tables hold `spot_photo_path`, the giver's one photo of the spot in the `task-spot-photos` bucket, apart from `task_photos`. Since v2.7340 (punch list #345) both tables hold `painted_map_id`, the painted map the task carries (null with none, set null when the map is thrown away, and held by the trigger `task_painted_map_guard` to a map the writer can open; → `ACCESS_CONTROL.md`, *Painted maps*, A task opens its map).

#### `public.checklist_item_assignees`
- **Purpose**: Junction table for checklist item assignees (many-to-many). Replaces legacy single `assigned_to_user_id` on checklist_items.
- **Key Fields**:
  - `checklist_item_id` (uuid, FK → checklist_items.id ON DELETE CASCADE)
  - `user_id` (uuid, FK → users.id ON DELETE CASCADE)
- **Primary Key**: `(checklist_item_id, user_id)`
- **RLS**: Dev/master/assistant/primary can manage; users can read rows where they are assigned (`user_id = auth.uid()`)

#### `public.checklist_instance_assignees`
- **Purpose**: Junction table for checklist instance assignees (many-to-many). Replaces legacy single `assigned_to_user_id` on checklist_instances.
- **Key Fields**:
  - `checklist_instance_id` (uuid, FK → checklist_instances.id ON DELETE CASCADE)
  - `user_id` (uuid, FK → users.id ON DELETE CASCADE)
- **Primary Key**: `(checklist_instance_id, user_id)`
- **RLS**: Dev/master/assistant/primary can manage; users can read rows where they are assigned
- **Usage**: Dashboard, Checklist, People fetch instances via `checklist_instance_assignees!inner(user_id)`; Today/History filter by assignee

#### `public.task_criteria` · `public.task_criteria_checks` · `public.task_photos`
- **Purpose**: A task card's Done when… lines, their ticks and its photos (punch list #273, v2.6592, `docs/migrations/20261106230000_task_cards_progress.md`). A line sits on the card's definition (`checklist_item_id`) or its roadmap task (`roadmap_group_task_id`), one of the two; a tick is one line on one day row (`checklist_instance_id`, `criterion_id`, who, when); a photo is one shot on a day row (`kind` progress · finish · line, its `percent` or `criterion_id`, the taker, the sizes, `filed_at` and the Drive ids once `photo-save` has filed it under **PipeTooling Tasks**).
- **Storage**: the private bucket `task-photos`, `<instance_id>/<photo_id>.jpg`, 2 MB, images.
- **RLS**: `can_see_checklist_instance(uuid)` and `can_work_checklist_instance(uuid)` (the office, an assignee or the card's writer) gate the ticks and the photos; `can_write_task_criteria(item, task)` gates the lines ([ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → *Task cards: lines, ticks and photos*).

#### `public.counter_tickets` · `public.counter_ticket_pages`
- **Purpose**: A photo of a supply house ticket or a receipt, taken at the counter (punch list #295 PR 1, v2.6812, `docs/migrations/20261109190000_counter_tickets.md`). A ticket is who took it and when, the job it is for (more jobs, or no one job), the PO code it was bought on, a typed total and a note, and how it met its money: the card charge it is matched to (`mercury_transaction_id`, `match_kind` minute · total · asked · picked), another way it was paid, or the bill it became. A page is one picture or PDF of it, with `filed_at` and the Drive ids once `photo-save` has filed it under **Team only › Tickets** in the job's folder. The rules are `src/lib/tickets/` (`ticket.ts` the states and their words, `ticketMatch.ts` how a ticket meets its charge).
- **Storage**: the private bucket `counter-tickets`, `<uploader>/<ticket_id>/<page_id>.<ext>`, 10 MB, pictures and PDFs; the copy stays after the filing.
- **RLS**: the taker, the office and the holder of the card that paid read a ticket; the taker and the office write it; `counter_tickets_guard` holds the taker's limits ([ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → *`counter_tickets`*).

#### `public.delivery_arrivals`
- **Purpose**: The arrival of a delivery, one row a press (punch list #502 PR 3a, v2.9650, `docs/migrations/20261210031118_delivery_arrivals.md`). A row names where its load is kept (`source` wait · order), the schedule's wait and its GC project or the order log's lines, and always the job on the ledger; the instant and the company's day; the answer (`all` · `short`) and what was said to be missing; where the person stood (`lat`, `lng`, `accuracy_m`); the ticket's photo (`ticket_id`, a row of `counter_tickets`); and who pressed, with their name as it was that day.
- **Written by**: `delivery_arrive`, which on **All of it is here** also marks the wait in (`gc_schedule_waits.done_on`) or the lines delivered (`bid_procurement_items.delivered_on`), and `delivery_arrival_set_ticket`. `delivery_loads_for_job` answers a job's loads due today or overdue and not in. Since v2.9684 the arrival sheet, the Job Mode card and Materials → Deliveries call them. Since v2.9699 a row also keeps what landed (`landed_at`, `landed_order_id`, `landed_lines`), written by `delivery_land_order` alone, which the sheet calls since v2.9700, and `office_told_at`, which `notify-job-change`'s kind `delivery_short` claims before it pushes the office about a short load (v2.9701).
- **Recovery** (v2.9751): `pending_inventory` marks a new complete order awaiting a posting and `inventory_stamp` binds the retry to the matched PO and part quantities.
  [Delivery inventory privacy](./migrations/20261216062415_delivery_inventory_privacy.md) clears the legacy `landed_order` label and uses a neutral pending marker.
  [Delivery inventory recovery](./migrations/20261214090343_delivery_inventory_recovery.md) describes the transaction and older records.
- **RLS**: the office and the estimators read every row; a person reads the rows of a job they may take a delivery on (`delivery_can_touch_job`); nobody but a dev writes from the app ([ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → *A delivery's arrival*).

#### `public.scoreboard_months`
- **Purpose**: The Scoreboard's place by month (punch list #466 step 4, v2.9434, `docs/migrations/20261207061500_scoreboard_months.md`). One row a calendar month: the day the count was made, our place, how many plumbers were on the list, our counted permits, every counted permit, and every plumber's place by key. The count is every plumbing permit, twelve months back from the day, all five cities.
- **Written by**: `permit-pull`, as the service role, each morning over the row of the month the day is in, so a finished month keeps its last morning's count.
- **RLS**: the owner and a dev read it; nobody writes from the app ([ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → *The Scoreboard's place by month*).

#### `public.job_build_waits`
- **Purpose**: A Build job marked as waiting, with a reason, so the Bridge's Build desk stops counting it against the crew (punch list #192 write A, v2.8709, `docs/migrations/20261127074500_job_build_waits.md`). One row a wait: the reason picked from six, the person's words, who marked it and when, who lifted it and when. A job holds at most one wait that is not lifted, and its status does not change. When every job left on the Build desk waits with a reason the desk reads *No jobs need action this week.* (`buildSteps.ts`, v2.9778).
- **Written by**: `set_job_build_wait`, for the office alone; each change also writes one line on the job's Activity (`job_activity_events`, `build_wait_marked` and `build_wait_lifted`).
- **RLS**: whoever reads the job reads its wait; nobody writes from the app ([ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → *A Build job's wait*).

#### `public.receipt_requests` · `public.receipt_links`
- **Purpose**: A receipt asked for on a card charge, and the link that takes its photo with no sign-in (punch list #299 PR 1, v2.7101, `docs/migrations/20261113061500_receipt_requests.md`). A request is one row a charge: whose card, when its link was opened and answered, the ticket it became (`counter_tickets`, `source = link`), when it closes, and what the text did (PR 2, v2.7142, `docs/migrations/20261113140000_receipt_texts.md`): the cell texted and when, the reminder, why no text could go, and the tries of a text that was turned away; and the office's Got it (`office_done_at`, `office_done_by`, v2.7148, `docs/migrations/20261113150000_receipt_requests_office.md`); and the office's Text again (`again_at`, `again_by`, `again_count`, v2.8697, `docs/migrations/20261127064100_receipt_text_again.md`). A link is one row a code, the code kept only as its SHA-256, naming the one to ten requests it opens for fourteen days.
- **Written by**: the `receipt-link` function and the `receipt-request` sweep, each as the service role ([EDGE_FUNCTIONS.md](./EDGE_FUNCTIONS.md) → *receipt-link*, *receipt-request*); `receipt_request_ensure` makes a charge's request on the first ask. The office's one write of its own is **Got it**, through `receipt_requests_set_done`; its **Text again** is written by the `receipt-request` function.
- **RLS**: the office and the holder read a request; the office reads a link; nobody writes from the app ([ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → *`receipt_requests`*).

#### `public.in_kind_arrangements` · `public.in_kind_lines` · `public.in_kind_line_payments`
- **Purpose**: One place for work paid in kind (punch list #301 PR 1, v2.6827, `docs/migrations/20261110071633_in_kind_arrangements.md`). A deal is the customer, what is given and a note of the terms; a deal with a schedule also carries its usual credit a month (`monthly_amount`), the whole monthly bill it comes off (`monthly_due`), the name that bill goes out under at the bank (`bank_payee`) and its first month (`starts_on`). The jobs it pays are `jobs_ledger.in_kind_arrangement_id`. A line is one thing given: `given_on`, `amount`, `memo`, the job it counts on as material (`cost_job_id`, null = overhead) and the month it settles (`for_month`; an amount of zero is no credit that month). `in_kind_line_payments` ties a line to the In kind rows it wrote in `jobs_ledger_payments`.
- **Writes**: `in_kind_line_add` places a line on the deal's open bills oldest first through `mark_invoice_paid` / `mark_job_paid` in one transaction (a dry run writes nothing; a bill on Stripe is passed over and returned as held); `in_kind_line_remove` takes it back through `remove_jobs_ledger_payment_and_reconcile` and keeps the row; `in_kind_line_set_cost` moves it between overhead and a job; `in_kind_arrangement_set_jobs` sets the deal's jobs. Kernel: `src/lib/inKind/inKindLedger.ts`.
- **RLS**: the office reads all three; the office writes a deal; nobody writes a line by hand ([ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → *`in_kind_arrangements`*).
- **How they are to work with** (v2.7279, punch list #357): the GC's difficulty rating card after *Pays in kind* on the customer's page (`src/components/customers/GcDifficultyCard.tsx`; a commercial customer, or any with a bid or a GC job; whoever the price list's *who may rate* names saves, since v2.7468 the office, the estimators and the masters, and the database asks the same list), and the **Rated N points** chip beside the GC's name on the Bid Board and the Workbench; since v2.7301 the **Pricing rules** window, opened from a bid's Pricing tab since v2.8781 (`src/components/bids/BidDifficultyPriceModal.tsx`, the price list that says what a point costs and who may rate; the owner and the controller edit, estimators read), the Workbench's **Difficulty · N points · +$X in cost** strip (`BidDifficultyStrip.tsx`, the lines written as Other direct-cost rows when the bid is first costed, pinned in `bid_difficulty`; *Take a line off this bid…*; *rated higher since this was priced*) and the Labor tab's **difficulty** rows; since v2.7358 the master's sheet from a Bid Board row (`src/components/bids/DifficultyRateSheet.tsx`) and the ask at the end of a job, in the job's window and under **Rate GCs after a job** on the Bid Board (`GcDifficultyAsk.tsx`); since v2.7360 **The site**, picked on the bid under the chip (`BidSitePick.tsx`), and the card **What the rating did** under the rating (`src/components/customers/GcDifficultyFeedbackCard.tsx`) ([GLOSSARY.md](./GLOSSARY.md) → *GC difficulty rating*).
- **Screens** (v2.6829): the customer page's **Pays in kind** card (`src/components/inKind/CustomerInKindCard.tsx`, office only) with the ledger window, **Add a line** and the terms window; the money strip's words for a customer who pays in kind (`src/lib/inKind/customerInKindStrip.ts` over `customerMoneyStats`' `scheduledInKind` and `collectedInKind`). The month's window and the Needs you line (v2.6831, `InKindMonthWindow.tsx`, `useInKindCreditsDue`). The page **In kind** at `/in-kind` (v2.6836, `src/pages/InKind.tsx` over `src/lib/inKind/inKindList.ts`), reached from Accounts Receivable. A waiting month on an open deal can be entered early from the ledger (**Enter it early**, v2.6841, `monthEarlyPress`; `monthNotOver` in `inKindMonthChoices.ts`). The chip beside a customer's name (v2.6845, `InKindChip` over `src/lib/inKind/inKindChip.ts` and the one shared read `useInKindStandings` → `inKindStandingIo.ts`, office only, held a minute) shows on the customer's page and the Customers list. There `moneyApart` takes the deal's part out of *Total open balance*, *Owes money* and the row's owes chip, and **In kind (N)** filters (`?inkind=1`). Since v2.6848 the Job window carries the short chip in its title row, and on a job the deal does not pay (`jobIsOffTheDeal`) a strip, `JobInKindStrip`, with **Put it on the arrangement** (`addJobToInKindArrangement`). The strip and Bill Customer read the arrangements of whoever the bill goes to (`jobInKindPayer`, v2.6946): the GC on a job billed to its GC, else the job's customer; the chip stays the named customer's. Bill Customer asks `InKindBillQuestion` on such a job and records a job on the deal in kind (BILLING_FLOWS → Bill Customer). The readers that judge a bill late skip a job with `in_kind_arrangement_id` (v2.6834: `buildPaymentChaseQueue`; `buildBilledPaymentForecast`, which counts it apart as `inKind`; `buildBilledDatesLedger`'s `inKind`; since v2.6931 `buildMoneyWaiting`, which counts it apart too, and the cores of the Payment forecast and Money waiting emails). An In kind payment gets a `pay_speed_exclusions` row by trigger (`20261110081541`).
- **Cost** (v2.6836, `src/lib/inKind/inKindCost.ts`): a live line with an amount counts as overhead on its day (`readOverheadOfficePartsByDay`, source `in_kind`) or, with `cost_job_id`, as that job's material (`fetchJobMaterialsCostSnapshot.inKindLines` → the cost timeline's `in_kind` source, the money table's *Given in kind* row, the profit band; `readOtherJobsPartsByDay`).

#### `public.people_week_email_requests`
- **Purpose**: A scheduled send of The team's week, the Monday email (punch list #273, v2.6603, `docs/migrations/20261106233000_people_week_email.md`; the `people_week` stream in [REPORT_SUBSCRIPTIONS.md](./REPORT_SUBSCRIPTIONS.md)): `requested_by` = `recipient_user_id`, `people_user_ids` (1 to 50), `send_at`, `repeat_weekly`, `sent_at`, `error`, `attempts`. The service-role payload is `get_people_week_payload(recipient, people, week_start)`; the cron `people-week-email` drains due rows.
- **RLS**: insert in one's own name, as one's own recipient, by the office (`is_dev_or_master_or_assistant()`) or with a list of exactly oneself; read requester, recipient or dev; delete a pending row's requester or recipient, or dev.

#### `public.user_checklist_item_mute_preferences`
- **Purpose**: Per-task mute: user mutes completed-task push notifications for a specific checklist item
- **Key Fields**:
  - `user_id` (uuid, FK → auth.users.id ON DELETE CASCADE)
  - `checklist_item_id` (uuid, FK → checklist_items.id ON DELETE CASCADE)
  - `muted_until` (timestamptz, required) - when mute expires; far-future for "forever"
- **Primary Key**: `(user_id, checklist_item_id)`
- **RLS**: Users can SELECT/INSERT/UPDATE/DELETE own rows only
- **Usage**: ChecklistItemMuteModal, Settings Muted Tasks list, `send-checklist-notification` skips when recipient has active mute for that checklist_item_id

#### `public.dev_ignored_checklist_items`
- **Purpose**: Task types a dev has chosen to move to the Ignored section in Recently Completed Tasks
- **Key Fields**:
  - `dev_user_id` (uuid, FK → auth.users.id ON DELETE CASCADE)
  - `checklist_item_id` (uuid, FK → checklist_items.id ON DELETE CASCADE)
  - `ignored_at` (timestamptz, default now)
- **Primary Key**: `(dev_user_id, checklist_item_id)`
- **RLS**: Devs can SELECT/INSERT/DELETE own rows only
- **Usage**: Dashboard Recently Completed Tasks; main section excludes ignored types; collapsible Ignored section with Un-ignore

#### `public.dispatch_group_members`
- **Purpose**: Assistants who receive Task Dispatch push notifications and see the Dispatch inbox on Dashboard. The owner or a dev assigns membership in Settings (the owner since v2.6755).
- **Key Fields**: `user_id` (uuid, PK, FK → users ON DELETE CASCADE) — must be `users.role = assistant` (enforced by trigger)
- **RLS**: SELECT dev or own row (`user_id = auth.uid()`), and `is_master_or_dev()` since v2.6755; INSERT/DELETE `is_master_or_dev()`

#### `public.dispatch_requests`
- **Purpose**: Task Dispatch messages (task text + optional links, same `[1]`/`[2]` placeholders as checklist). **Header** opens [`DispatchTaskModal.tsx`](../src/components/DispatchTaskModal.tsx) (**Send a task to Dispatch** / **What do you need?**). Optional block (no separate “Optional” intro line): **Reference Job or Bid** (full width) with bid **service type tag toggles** matching **Clock In** unified search (shared [`BidServiceTypeSearchToggles`](../src/components/BidServiceTypeSearchToggles.tsx) + [`buildClockBidsSearchParams`](../src/lib/clockBidsSearchParams.ts) for `search_bids_for_clock`); unified search result rows show the same **trade** pills on **jobs** and **bids** when **`service_type_name`** is returned (**`RECENT_FEATURES`** **v2.433**). Then **Attach this location** and **Links** + **[+ add]** in a two-column row; **URL** inputs render **full width** when links exist. **Send to Estimator Inbox** uses the same layout in [`EstimatorTaskModal.tsx`](../src/components/EstimatorTaskModal.tsx) (`estimator-modal-links-label`). Any authenticated user may create a dispatch request (`from_user_id = auth.uid()`). Dev and dispatch group members see open requests on Dashboard and may mark closed; **closing or reopening notifies the requester** (v2.2880: `notify-dispatch-request` `mode: 'closed' | 'reopened'` via [`dispatchRequestClosure.ts`](../src/lib/dispatchRequestClosure.ts) — push + `notification_history` row carrying the note). Requesters see their own rows under **Job Mode → Inbox → My requests** ([`JobModeMyRequests.tsx`](../src/components/jobMode/JobModeMyRequests.tsx), kernel [`myDispatchRequests.ts`](../src/lib/myDispatchRequests.ts)). The Dispatch Mode footer badge counts **open** dispatch + estimator rows only ([`dispatchInboxBadge.ts`](../src/lib/dispatchInboxBadge.ts)); per-viewer dismissal hides closed rows from the list and no longer affects the badge. `JobFormModal` auto-closes a job's open `link_job_pictures` / `add_job_phone` request when that field goes blank→set ([`jobDispatchAutoClose.ts`](../src/lib/jobDispatchAutoClose.ts)). See `RECENT_FEATURES.md` v2.370. **Inbox cards** on Dashboard, Quickfill, and Checklist Review use [`DispatchInboxSection.tsx`](../src/components/DispatchInboxSection.tsx) / [`EstimatorInboxSection.tsx`](../src/components/EstimatorInboxSection.tsx) with [`useNarrowViewport640`](../src/hooks/useNarrowViewport640.ts): at **≤640px** the title stacks above message stats; **closed** rows place **Dismiss** beside stats; muted **Expand for thread** (only when `note_count` > 0 from `dispatch_inbox_note_stats`) sits under **Dismiss** on narrow viewports (**`RECENT_FEATURES`** **v2.452**).
- **Key Fields**: `title`, `links` (text[], same `[1]`/`[2]` pattern as checklist_items), `status` (`open` | `closed`), `closed_at`, `closed_by_user_id`, `closed_note` (text, nullable — required when closing, enforced in app); optional `job_ledger_id` **or** `bid_id` (not both, FKs to `jobs_ledger` / `bids`); `reference_summary` (nullable text, client-set at send time, same “J… · …” / “B… · …” format as Clock In unified search — informational for inbox and push); **`pending_action`** (text, nullable — stable token for in-app action affordances; **`NULL`** for plain text tasks. Known values: **`open_job_from_bid`** (v2.3143 — a won bid's to-do, `bid_id` set; the inbox row's **Open the job** runs `openNewJob({ prefillBidId })`, and the row closes itself once a `jobs_ledger` row carries the bid — kernel [`wonDispatchHandoff.ts`](../src/lib/bids/wonDispatchHandoff.ts), writes [`openJobFromBidDispatchRequest.ts`](../src/lib/bids/openJobFromBidDispatchRequest.ts)); **`pay_terms_from_bid`** (v2.7201, punch list #323 — the pay terms an estimator read on a won bid whose job is already open, `bid_id` set and the terms in `pending_payload.pay_terms`; the inbox row's **Open the pay calendar** opens the window on the bid's job filled in and its save closes the row, **Not a calendar payer** closes it with that answer, `PayTermsRequestActions`, for the roles that set a calendar; terms on a draft ride `pending_payload.job_draft.payTerms` instead — the Glossary's **Pay calendar**); **`link_job_pictures`** — Dashboard My Schedule photo icon → *Add Customer Pictures URL* button on inbox row → **`useJobFormModal().openEditJob(jobId, { jobPicturesLinkHighlight: true })`** scrolls/focuses/flashes the Customer Pictures input; saving a non-empty URL auto-closes any open `link_job_pictures` rows for that `job_ledger_id`. Partial index **`dispatch_requests_pending_action_open_job_idx`** on `(job_ledger_id, pending_action) WHERE pending_action IS NOT NULL AND status = 'open'` makes per-job dedupe a single-seek lookup. See **`RECENT_FEATURES.md`** **v2.556**, **`MIGRATIONS.md`** **`20260519171140_dispatch_requests_pending_action`**) Since v2.6360 (punch list #245) `fixture_id` and `checklist_question_id` name the stage and the check of a `stage_check` request, a check the crew could not answer sent from the stage checklist sheet, with `pending_payload.stage_check` carrying the same facts, the reason and, since v2.6495, the crew's words; the inbox row wears a *Stage check* tag with **Open the job** and **Open the check**, its press opens the check's context window (`StageCheckWindow.tsx`, v2.6495: the card, the thread, **Reply**, **Reply and close**, **Lower priority**, **Not now**), and the row closes itself when the check is settled (v2.6494, migration `20261104170000`; the Glossary's **Stage check (to Dispatch)** entry).
- **Priority** (v2.3246, migration `20260910220000`, both this table and `estimator_requests`): `priority` (`normal` | `high`, CHECK), `priority_changed_at`, `priority_changed_by_user_id`, `last_called_at`, `last_called_by_user_id`; `estimator_requests` also gained `pending_payload jsonb`. Portal requests arrive `high` (`submit-portal-request`); changes go through `set_request_priority(inbox, id, priority, note)` and Call taps through `log_request_call(inbox, id, phone)` — both SECURITY INVOKER (the UPDATE policies decide), both write a thread note in the same transaction. Partial indexes `*_open_high_idx` on `(created_at) WHERE status='open' AND priority='high'`.
- **RLS**: SELECT if author, dev, or dispatch group member; INSERT authenticated as self; UPDATE dev or dispatch member (body columns protected from non-dev by trigger)

#### `public.dispatch_request_dismissals`
- **Purpose**: Per-user dismissals of closed dispatch requests. When a dispatch user dismisses a closed request, it is hidden from their inbox; other users still see it until they dismiss it.
- **Key Fields**: `user_id` (uuid, FK → auth.users ON DELETE CASCADE), `request_id` (uuid, FK → dispatch_requests ON DELETE CASCADE), `dismissed_at` (timestamptz, default now())
- **Primary Key**: `(user_id, request_id)`
- **RLS**: SELECT/INSERT own rows only (`user_id = auth.uid()`)

#### `public.dispatch_request_notes`
- **Purpose**: Chronological thread notes on `dispatch_requests` (Dashboard Dispatch inbox — expand row). Closing the request still uses `dispatch_requests.closed_*`; the UI shows that as the final block after note rows.
- **Key Fields**: `request_id` (uuid, FK → `dispatch_requests` ON DELETE CASCADE), `author_user_id` (uuid, FK → `users`), `body` (text, 1–2000 chars), `created_at` (timestamptz)
- **RLS**: SELECT if the user may read the parent request (author, dev, or dispatch group member); INSERT only when `author_user_id = auth.uid()` and user is dev or dispatch group member (same parent visibility in `WITH CHECK`)

#### `public.people_labor_jobs`
- **Purpose**: Labor jobs from Jobs page (Labor tab); displayed in Sub Sheet Ledger tab on Jobs
- **Key Fields**:
  - `id` (uuid, PK)
  - `master_user_id` (uuid, FK → `users.id` ON DELETE CASCADE)
  - `assigned_to_name` (text, required)
  - `address` (text, default '')
  - `job_number` (text, nullable) - display text only; the sheet's job is `job_ledger_id` (widened off `varchar(10)` in v2.3435)
  - `job_date` (date, nullable)
  - `labor_rate` (numeric(10,2), nullable)
  - `distance_miles` (numeric(6,2), nullable) - round-trip miles for drive cost; editable inline in Sub Sheet Ledger
  - `invoice_link` (text, nullable) - optional URL to subcontractor invoice document; set via **Link Invoice** in New/Edit Sub Labor modal
  - `draw_invoice_id` (uuid, nullable, FK → `jobs_ledger_invoices.id` ON DELETE SET NULL) - the bill the sheet rides on while it is Waiting on customer; see GLOSSARY → *Sub sheet → bill tie*
  - `created_at` (timestamptz)
- **RLS**: Dev, master, assistant, estimator can read/insert/update/delete own jobs; dev can manage any; shared access via `master_shares` for SELECT

#### `public.people_labor_job_items`
- **Purpose**: Fixture rows per labor job; labor hours = count × hrs_per_unit (or hrs_per_unit when is_fixed)
- **Key Fields**:
  - `id` (uuid, PK)
  - `job_id` (uuid, FK → `people_labor_jobs.id` ON DELETE CASCADE)
  - `fixture` (text, default '')
  - `count` (numeric(12,2), default 1)
  - `hrs_per_unit` (numeric(8,2), default 0)
  - `is_fixed` (boolean, default false) - when true, labor hours = hrs_per_unit
  - `labor_rate` (numeric(10,2), nullable) - Labor rate ($/hr) per line item; NULL falls back to job-level rate
  - `sequence_order` (integer, default 0)
- **RLS**: Follows job access (owner or dev or shared)

#### `public.step_subscriptions`
- **Purpose**: User subscriptions to step notifications
- **Key Fields**:
  - `id` (uuid, PK)
  - `step_id` (uuid, FK → `project_workflow_steps.id`)
  - `user_id` (uuid, FK → `users.id`)
  - `notify_when_started` (boolean, default false)
  - `notify_when_complete` (boolean, default false)
  - `notify_when_reopened` (boolean, default false)
- **Unique Constraint**: `(step_id, user_id)`
- **RLS**: Users can only manage their own subscriptions

#### `public.workflow_step_line_items`
- **Purpose**: Private line items for workflow stages (expenses/credits)
- **Key Fields**:
  - `id` (uuid, PK)
  - `step_id` (uuid, FK → `project_workflow_steps.id` ON DELETE CASCADE)
  - `link` (text, nullable) - Optional link to external resources (e.g., Google Sheets, supply house listings)
  - `item_date` (date, nullable) - Optional user-entered date (service/billing); Add/Edit Line Item + table column + clipboard import
  - `memo` (text, required) - Description of the line item
  - `amount` (numeric(10, 2), required) - **Supports negative numbers** for credits/refunds
  - `purchase_order_id` (uuid, FK → `purchase_orders.id` ON DELETE SET NULL, nullable) - Link to purchase order if added from Materials
  - `supply_house_invoice_id` (uuid, FK → `supply_house_invoices.id` ON DELETE SET NULL, nullable) - Link to supply house invoice if added from Materials
  - `sequence_order` (integer) - Order within the step
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: 
  - Devs, masters, and assistants (via master adoption) can read/write line items for projects they can access
  - Uses `can_access_project_via_step()` helper function to optimize performance and prevent timeout errors
  - UI only exposes line items to devs, masters, and assistants (not subcontractors)
- **Special Features**:
  - Aggregated in Ledger at top of workflow page
  - Amounts formatted with commas (e.g., `$1,234.56`)
  - Negative amounts displayed in red with parentheses
  - **Link field**: Optional URL field for external resources (Google Sheets, supply house listings)
    - Auto-formats URLs (adds https:// if missing)
    - Displayed as clickable link icon next to memo in both Ledger and Private Notes sections
    - Opens in new tab with security attributes (`target="_blank"`, `rel="noopener noreferrer"`)
  - **Purchase Order Integration**: Can be linked to finalized purchase orders from Materials system
    - Shows "View PO" button when linked to a purchase order
    - PO details displayed in modal when clicked
  - **Supply House Invoice Integration**: Can be linked to supply house invoices from Materials system
    - "Add Supply House Invoice" button when supply house invoices exist; modal with search by invoice #, supply house name, amount, date, PO #, paid/unpaid
    - Clicking a row adds line item with memo and amount from invoice; links via `supply_house_invoice_id`
    - "View Invoice" button on linked line items opens modal with invoice #, supply house, amount, link
  - Assistants can view Ledger table but cannot see financial totals
- **Migrations**: 
  - `supabase/archive/optimize_workflow_step_line_items_rls.sql` - RLS optimization
  - `supabase/archive/add_link_to_line_items.sql` - Added link field
  - `supabase/archive/add_purchase_order_to_line_items.sql` - Added purchase_order_id field
  - `supabase/archive/migrations-pre-baseline/20260321120001_add_supply_house_invoice_to_line_items.sql` - Added supply_house_invoice_id field
  - `supabase/archive/migrations-pre-baseline/20270329210000_workflow_step_line_items_item_date.sql` - Added optional `item_date`

#### `public.workflow_projections`
- **Purpose**: Project cost projections for entire workflow
- **Key Fields**:
  - `id` (uuid, PK)
  - `workflow_id` (uuid, FK → `project_workflows.id` ON DELETE CASCADE)
  - `stage_name` (text, required) - Stage name for the projection
  - `memo` (text, required) - Description
  - `amount` (numeric(10, 2), required) - **Supports negative numbers**
  - `sequence_order` (integer) - Order within the workflow
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: Only owners and master_technicians can read/write
- **Special Features**:
  - Displayed above Ledger section
  - Amounts formatted with commas
  - Total calculation at bottom

#### `public.email_templates`
- **Purpose**: Runtime-editable wording for outbound emails (transactional, workflow/work-order, customer cover notes, digest subject+intro)
- **Key Fields**:
  - `id` (uuid, PK)
  - `template_type` (text, unique) - 25 types as of v2.2660 (`EMAIL_TEMPLATE_DEFAULTS` in `src/lib/settingsTemplates.ts` is the authoritative list)
  - `subject` (text, required) - Email subject line
  - `body` (text, required) - Email body with `{{var}}` support
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: dev/owner write; **all authenticated users read** since v2.2658 (`email_templates_authenticated_read` — assistants' browsers compose the lien-release/hazmat customer emails; see [`ACCESS_CONTROL.md`](./ACCESS_CONTROL.md))
- **UI**: Settings → Email templates & testing — the **Outbound email catalog** (`SettingsEmailCatalogSection`, registry in `src/lib/emailCatalog.ts`, 30-day send counts from `email_send_log.email_type`) sits above the template card groups (transactional / workflow / work-order / Customer Emails / Digest Emails); the editor has Test Email + **Open as email ↗** preview (v2.2662, `src/lib/emailPreviewHtml.ts`). Wording only — attached documents are never edited here. Wording resolution: `src/lib/emailWording.ts` (client) / `supabase/functions/_shared/emailWordingServer.ts` (server), both fail-soft to built-in copy; see [`EDGE_FUNCTIONS.md`](./EDGE_FUNCTIONS.md) → Email Wording Overrides.

#### `public.project_workflow_step_actions`
- **Purpose**: Action history ledger for workflow steps
- **Key Fields**:
  - `id` (uuid, PK)
  - `step_id` (uuid, FK → `project_workflow_steps.id`)
  - `action_type` (text) - e.g., 'started', 'completed', 'approved', 'rejected', 'reopened'
  - `performed_by` (text) - Name of person who performed the action
  - `performed_at` (timestamptz) - When the action occurred
  - `notes` (text, nullable) - Optional notes about the action
- **RLS**: 
  - Users can read actions for steps they have access to
  - Authenticated users can insert actions for steps they have access to
  - Uses `can_access_step_for_action()` helper function to optimize performance
- **Purpose**: Provides complete audit trail of all step state changes
- **Migration**: `supabase/archive/fix_project_workflow_step_actions_rls.sql`

### Database Functions

#### `public.handle_new_user()`
- **Trigger**: Fires on `auth.users` INSERT
- **Purpose**: Creates corresponding `public.users` record
- **Logic**: Checks `raw_user_meta_data.invited_role` (any of the 9 modern roles) to set initial role, defaults to `'helpers'`; since v2.6511 `ON CONFLICT (id) DO UPDATE` stamps `login_attached_at` and takes the login's address when the auth user was created with an existing row's id (the attach step of punch list #260), so a worker with no login becomes a login without moving anything (migrations `20260702160000_modernize_handle_new_user.sql`, `20261104190000_users_login_attached_at.sql`)

#### `public.detach_login_on_auth_user_delete()`
- **Trigger**: `on_auth_user_deleted` — fires on `auth.users` DELETE (v2.6511)
- **Purpose**: Sets `public.users.login_attached_at` to NULL; the users row and every row pointing at it stay. Before this the cascade through `users_id_fkey` deleted the row and, through `clock_sessions_user_id_fkey`, the person's days

#### `public.add_worker(p_name, p_kind, p_email, p_phone, p_notes, p_start_date)`
- **Purpose**: Adds a person as a users row with no login (`login_attached_at` NULL, role from the kind) and the People record linked to it, in one transaction, for the office roles (`is_office_staff()`); answers `{ user_id, person_id }` (v2.6514, punch list #260, migration `20261104200000_add_worker.sql`). Every "add a person" in the app calls it (People → Users → Add to roster, Hire with no email, the Hiring board, the workflow step form, the sub-sheet form, the work-order assembler, Banking's pickers)
- **Refuses**: nobody signed in or a role outside the office (`42501`); a blank name or a kind outside the roster kinds, `dev` included (`22023`); an address another users row holds (`23505`, naming who holds it)

#### `public.backfill_users_for_people()`
- **Purpose**: Gives every People record with no account a users row with no login (role from the kind, `archived_at` carried, the address where no login holds it) and links it; skips and names a record whose name another users row carries (pay is keyed by name), a `dev`, a blank name; idempotent (v2.6517, punch list #260, migration `20261104210000_people_without_users_backfill.sql`). Runs as the migration and for a dev afterwards; answers `{ linked, skipped_name_held, skipped_dev, skipped }`

#### `public.sync_last_sign_in_at()`
- **Trigger**: `on_auth_user_signed_in` — fires on `auth.users` UPDATE OF `last_sign_in_at`
- **Purpose**: Copies `auth.users.last_sign_in_at` (ground truth for every login mechanism: password, magic link, invite acceptance, imitate) into `public.users.last_sign_in_at`, which the Settings "Last login" column displays (migration `20260703160000_sync_last_sign_in_from_auth.sql`)
- **History**: Replaces the dropped `touch_last_sign_in()` client RPC — SignIn fired it un-awaited microseconds before the post-login hard reload, so the request was aborted on page unload and the column stayed NULL for everyone

#### `public.is_dev()`
- **Returns**: `boolean`
- **Purpose**: Checks if current user has `'dev'` role
- **Usage**: Used in RLS policies to avoid recursion
- **Implementation**: Uses `SECURITY DEFINER` to bypass RLS

#### `public.master_adopted_current_user(master_user_id UUID)`
- **Returns**: `boolean`
- **Purpose**: Checks if the given master has adopted the current user
- **Usage**: Used in users table RLS policy to allow assistants to see masters who adopted them
- **Implementation**: Uses `SECURITY DEFINER` to bypass RLS and avoid recursion
- **Migration**: `supabase/archive/fix_users_rls_for_project_masters.sql`

#### `public.can_access_project_via_step(step_id_param UUID)`
- **Returns**: `boolean`
- **Purpose**: Checks if the current user can access a project via a workflow step
- **Usage**: Used in `workflow_step_line_items` RLS policies to optimize performance
- **Implementation**: Uses `SECURITY DEFINER` to bypass RLS and avoid recursion
- **Migration**: `supabase/archive/optimize_workflow_step_line_items_rls.sql`

#### `public.can_access_step_for_action(step_id_param UUID)`
- **Returns**: `boolean`
- **Purpose**: Checks if the current user can access a step for recording actions
- **Usage**: Used in `project_workflow_step_actions` RLS policies to optimize performance
- **Implementation**: Uses `SECURITY DEFINER` to bypass RLS and avoid recursion
- **Migration**: `supabase/archive/fix_project_workflow_step_actions_rls.sql`

#### `public.claim_dev_with_code(code text)`
- **Returns**: `boolean`
- **Purpose**: Deprecated. Replaced by the claim-dev Edge Function (DEV_PROMOTION_CODE secret), which as of `20260717150000_claim_dev_break_glass.sql` is **break-glass only**: the promotion is refused whenever a usable dev exists (`role='dev'`, not archived, not read-only), read-only callers are always refused, and every attempt (granted or refused) is audited in `claim_dev_attempts` (dev-only SELECT; repeated refusals surface as a dashboard alert). The backing RPC `claim_dev_attempt()` is REVOKEd from PUBLIC/anon/authenticated and granted only to `service_role`, so the Edge Function is its sole caller and all refusals return the same opaque failure.

#### `public.track_price_history()`
- **Trigger**: Fires on `material_part_prices` INSERT and UPDATE
- **Purpose**: Automatically logs price changes to `material_part_price_history` table
- **Logic**: 
  - Calculates `price_change_percent` from old and new prices
  - Handles INSERT (old_price is NULL) and UPDATE (old_price from OLD record) correctly
  - Records `changed_at` (current timestamp) and `changed_by` (current user)
- **Migration**: `supabase/archive/create_price_history_trigger.sql`

#### `public.get_supply_house_price_counts()`
- **Returns**: Table of `(supply_house_id uuid, name text, price_count integer)`
- **Purpose**: Returns price coverage statistics for all supply houses
- **Usage**: Used in the Materials **Price coverage** modal statistics section (titled "Supply Houses" until v2.2903)
- **Logic**:
  - LEFT JOIN to include supply houses with zero prices
  - Counts prices per supply house
  - Sorted by `price_count DESC` (most prices first)
- **Migration**: `supabase/archive/create_supply_house_stats_function.sql`
- **Example Result**:
```sql
supply_house_id | name              | price_count
----------------|-------------------|------------
uuid1           | Supply House A    | 450
uuid2           | Supply House B    | 320
uuid3           | Supply House C    | 0
```

#### `public.get_parts_ordered_by_price_count(ascending_order boolean, filter_service_type_id uuid DEFAULT NULL)`
- **Returns**: Table of `(part_id uuid, price_count bigint)`
- **Purpose**: Returns part IDs sorted by price count, optionally filtered by service type
- **Parameters**:
  - `ascending_order`: `true` for fewest prices first, `false` for most prices first
  - `filter_service_type_id`: Optional; when provided, only returns parts for that service type (Plumbing, Electrical, HVAC)
- **Usage**: Used for server-side sorting in Price Book (click "#" column header); respects selected service type
- **Logic**:
  - LEFT JOIN to include parts with zero prices
  - When `filter_service_type_id` is set, filters to that service type
  - Counts prices per part
  - Sorts by price_count according to parameter, then by name
  - Returns ordered table of part IDs and counts
- **Migrations**: `create_parts_with_price_count_function.sql`, `20260212170000_add_service_type_filter_to_parts_price_count.sql`
- **Frontend Integration**: Frontend fetches parts by ID in correct order for current page; passes `filter_service_type_id` from selected service type

### Service Types Table

#### `public.service_types`
- **Purpose**: Define trade types (Plumbing, Electrical, HVAC, etc.) for categorizing materials and bids
- **Key Fields**:
  - `id` (uuid, PK)
  - `name` (text, required) - Service type name (e.g., "Plumbing")
  - `description` (text, nullable) - Optional description
  - `color` (text, nullable) - Hex color code for UI display
  - `sequence_order` (integer, required) - Display order (lower numbers first)
  - `ledger_job_prefix` (text, nullable) - Shown before **HCP** numbers in the app (e.g. `JP`). **Trimmed** in UI logic. **Null or blank** means use the legacy default **`J`**.
  - `ledger_bid_prefix` (text, nullable) - Shown before **bid #** in the app (e.g. `BP`). **Null or blank** means use the legacy default **`B`**.
  - `billing_only` (boolean, v2.4958) - The type only billing-only jobs carry (GC mode's General contracting). The pickers leave it out (`pickableServiceTypes`, v2.4972); a lookup by id still reads it.
  - `created_at`, `updated_at` (timestamptz)
- **Initial Data**:
  - Plumbing (sequence_order: 1)
  - Electrical (sequence_order: 2)
  - HVAC (sequence_order: 3)
- **Ledger display prefixes (jobs/bids)**:
  - **Migration**: [`20260430201832_service_types_ledger_display_prefixes.sql`](../supabase/archive/migrations-pre-baseline/20260430201832_service_types_ledger_display_prefixes.sql) adds columns and backfills **Plumbing** → `JP`/`BP`, **Electrical** → `JE`/`BE`, **HVAC** → `JH`/`BH`; other rows stay null (**`J`**/**`B`** in the client).
  - **Settings (dev)**: Service type add/edit modal — optional prefix fields with validation (trim, max length, uniqueness across rows).
  - **Client**: [`src/lib/ledgerDisplayPrefixes.ts`](../src/lib/ledgerDisplayPrefixes.ts) — `buildPrefixMap`, `resolveJobPrefix` / `resolveBidPrefix`, `formatLedgerJobLabel` / `formatLedgerBidLabel` (and related helpers used in Clock In, Jobs, Bids, Documents, My Time, push copy, etc.). Many flows load `service_type_id` with rows so labels match the trade.
  - **Search RPCs** (prefix-aware match from **`20260430201832`**): `search_jobs_ledger` and `search_bids_for_clock` return **`service_type_id`** and treat typed queries as **legacy `J`/`B` + digits** or **configured prefix + remainder** when matching `hcp_number` / `bid_number`. Follow-up **[`20260430205318_search_jobs_ledger_service_type_name.sql`](../supabase/archive/migrations-pre-baseline/20260430205318_search_jobs_ledger_service_type_name.sql)** adds **`service_type_name`** on **`search_jobs_ledger`** (JOIN **`service_types`**) for unified-search **trade** pills on job rows; **[`20270518120000_list_assigned_jobs_service_type_name.sql`](../supabase/archive/migrations-pre-baseline/20270518120000_list_assigned_jobs_service_type_name.sql)** adds **`service_type_name`** to **`list_assigned_jobs_for_dashboard`**. Client: **`serviceTypeTagForUnifiedRow`** / **`getBidServiceTypeTag`** in [`unifiedJobBidSearch.ts`](../src/utils/unifiedJobBidSearch.ts) (**`RECENT_FEATURES`** **v2.433**). **v2.2902** ([`20260905220000_search_rpcs_escape_and_numeric_order.sql`](../supabase/migrations/20260905220000_search_rpcs_escape_and_numeric_order.sql)): all three search RPCs (`search_jobs_ledger`, `search_bids_for_clock`, `search_estimates_for_nav`) escape `%` / `_` / `\` in the typed text through the new **`public.escape_like_pattern(text)`** helper (clients keep passing raw text — do not escape twice), and `search_jobs_ledger` orders the effective job number **numerically** (first digit run, desc) under its `LIMIT 50`. **v2.6358** ([`20261102170000_search_jobs_ledger_developments.sql`](../supabase/migrations/20261102170000_search_jobs_ledger_developments.sql)): `search_jobs_ledger` also matches the name of the job's development (`developments.name`, archived ones included), so the header's box finds a job by its development; the Pipeline board's own lean lookup does the same on the client (**v2.6354**, [`leanJobSearch.ts`](../src/lib/jobs/leanJobSearch.ts) reads `developments` by name first and appends `development_id.in.(…)` to the `or` its five flat columns ride).
  - **Crew / detail RPCs**: [`20260430202750_crew_rpcs_service_type_id_for_ledger_prefixes.sql`](../supabase/archive/migrations-pre-baseline/20260430202750_crew_rpcs_service_type_id_for_ledger_prefixes.sql) adds `service_type_id` where needed; [`20260430203800_restore_pct_complete_on_jobs_ledger_detail_rpcs.sql`](../supabase/archive/migrations-pre-baseline/20260430203800_restore_pct_complete_on_jobs_ledger_detail_rpcs.sql) restores **`pct_complete`** on `get_jobs_ledger_by_ids*`, `get_jobs_ledger_by_hcp_numbers*`.
- **Estimates**: **Quote #** still uses the global **`E…`** pattern; trade-specific prefixes apply to **jobs ledger** and **bids** only unless extended later.
- **RLS**:
  - SELECT: All authenticated users
  - INSERT/UPDATE/DELETE: Dev role only
- **Relationships**:
  - Referenced by: `material_parts.service_type_id`
  - Referenced by: `material_templates.service_type_id`
  - Referenced by: `purchase_orders.service_type_id`
  - Referenced by: `bids.service_type_id`
  - Referenced by: `counts_fixture_groups.service_type_id`
- **Foreign Key Behavior**: ON DELETE RESTRICT (prevents deletion of service types in use)
- **Management**: Devs can add, edit, delete (if not in use), and reorder service types in Settings page

### Materials Management Tables

#### `public.supply_houses`
- **Purpose**: Supply house/vendor information
- **Key Fields**:
  - `id` (uuid, PK)
  - `name` (text, required)
  - `phone` (text, nullable) - The main (counter) number. `contact_name` / `email` were dropped in v2.3170 (`20260908*_retire_supply_house_contact_columns`): who to email lives only on `supply_house_contacts` (the reps)
  - `address` (text, nullable)
  - `website_url` (text, nullable) - Order portal / vendor site; shown as **Open website** next to supply house dropdowns (Materials, Bids) and beside phone in the expanded Supply Houses row
  - `notes` (text, nullable)
  - `monthly_payment_day` (integer, nullable) - Day of month (1-31) when payment is typically due; used for Due column in supply house list
  - `vendor_kind` (text, `supply_house` | `insurer` | `rental_yard` | `sub_ledger` | `other`, v2.3172) - Only `supply_house` rows are quoted from, offered by the RFQ / quote pickers, or listed on the estimator's Supply houses tab
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: every Materials reader (dev, master_technician, assistant, estimator, primary, superintendent) reads; writes require `can_manage_supply_house_directory()` (dev, master_technician, assistant, controller, estimator — v2.3167)

#### `public.supply_house_payments` · `public.supply_house_payment_lines`
- **Purpose**: A payment to a supply house as a record of its own, and the bills it paid (v2.7450, `docs/migrations/20261116230000_supply_house_payments.md`)
- **Key Fields**:
  - `supply_house_payments`: `supply_house_id` (FK → `supply_houses.id`, cascade), `paid_on` (date, the day it was sent), `amount` (what was sent), `method` (`card` | `ach` | `check` | `cash` | `other`, nullable), `method_ref`, `receipt_link`, `memo`, `source` (`recorded` | `mark_paid` | `before`), `removed_at` / `removed_by` / `removed_by_name` / `removed_reason`, `created_by` / `created_by_name`
  - `supply_house_payment_lines`: `payment_id` (FK, cascade), `invoice_id` (FK → `supply_house_invoices.id`, cascade), `amount` (above zero on a bill, below zero on a credit memo)
  - `supply_house_payment_events` (v2.7462, `docs/migrations/20261117010000_supply_house_payment_moves.md`): `payment_id`, `supply_house_id`, `kind` (`moved` | `removed` | `restored`), `from_invoice_id` / `to_invoice_id` with the bills' numbers as they read then (NULL is on account), `amount`, `reason`, `note`, `undoes_event_id` / `undone_by_event_id`, `actor_user_id` / `actor_name`; written only by the move, undo, remove and restore functions
- **Bank match** (v2.7471, `docs/migrations/20261117060000_supply_house_payment_bank.md`): `supply_house_payments.mercury_transaction_id` is the Mercury transaction a payment left on, with `bank_matched_at` / `bank_matched_by` / `bank_matched_by_name`; set by `match_supply_house_payment`, cleared by `unmatch_supply_house_payment`, by a change to the amount and by a removal
- **Interest** (v2.7467, `docs/migrations/20261117020000_supply_house_interest.md`): `supply_house_invoices.is_interest` marks a bill as interest or a late fee and `late_invoice_id` names the same house's bill that ran late; such a bill takes no job and no bid, so it stays off every job's cost
- **Rules**: a bill's `is_paid`, `paid_at` and `supply_house_invoices.amount_paid` (what its live payments have put on it; an unpaid bill has `amount - amount_paid` open) are kept true by the lines, in both directions (a by-hand Mark paid makes a payment); what a payment sent past its lines is on account with the house and is stored nowhere else
- **RLS**: office staff only (`is_office_staff()`), all four commands

#### `public.supply_house_service_types`
- **Purpose**: The trades a supply house serves (v2.3173). No rows for a house = serves every trade; the estimator directory's trade chips and the RFQ picker's bid-trade default keep untagged houses visible.
- **Key Fields**: `supply_house_id` (uuid, FK → `supply_houses.id`, cascade), `service_type_id` (uuid, FK → `service_types.id`, cascade), `created_at`; PK on the pair
- **RLS**: the six Materials roles read; writes require `can_manage_supply_house_directory()`

#### `public.material_parts`
- **Purpose**: Parts catalog
- **Key Fields**:
  - `id` (uuid, PK)
  - `name` (text, required)
  - `manufacturer` (text, nullable)
  - `part_type_id` (uuid, FK → `part_types.id`, **nullable** as of v2.591) - Optional part category; a part may have no type
  - `link` (text, nullable) - Product/vendor URL
  - `notes` (text, nullable) - Can include SKU numbers
  - `service_type_id` (uuid, FK → `service_types.id`, required) - Trade category
  - `low_mark` (integer, nullable, 1 to 100,000) - The office's own low mark (punch list #503): on a site the part is low at or under it, whatever the pace of use; null is no mark
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: Only devs and master_technicians can CRUD
- **Filtering**: UI filters parts by selected service type

#### `public.material_part_prices`
- **Purpose**: Prices for parts by supply house
- **Key Fields**:
  - `id` (uuid, PK)
  - `part_id` (uuid, FK → `material_parts.id`)
  - `supply_house_id` (uuid, FK → `supply_houses.id`)
  - `price` (numeric(10, 2), required)
  - `effective_date` (date, nullable)
  - `created_at`, `updated_at` (timestamptz)
- **Unique Constraint**: `(part_id, supply_house_id)` - One price per part per supply house
- **RLS**: Only devs and master_technicians can CRUD
- **Trigger**: `track_price_history()` automatically logs changes

#### `public.material_part_price_history`
- **Purpose**: Historical price change tracking - permanent audit trail
- **Key Fields**:
  - `id` (uuid, PK)
  - `part_id` (uuid, FK → `material_parts.id`, nullable) - ON DELETE SET NULL (preserves history if part deleted)
  - `supply_house_id` (uuid, FK → `supply_houses.id`, nullable) - ON DELETE SET NULL (preserves history if supply house deleted)
  - `old_price` (numeric(10, 2), nullable) - NULL for new prices
  - `new_price` (numeric(10, 2), required)
  - `price_change_percent` (numeric(5, 2), nullable) - Calculated percentage change
  - `changed_at` (timestamptz, required)
  - `changed_by` (uuid, FK → `users.id`, nullable) - ON DELETE SET NULL (preserves history if user deleted)
  - `notes` (text, nullable) - Optional notes about the change
  - `created_at` (timestamptz)
- **RLS**: Only devs and master_technicians can read
- **Data Preservation**: Price history records are **never deleted** - all foreign keys use ON DELETE SET NULL to preserve audit trail even when parts, supply houses, or users are deleted

#### `public.material_templates`
- **Purpose**: Reusable material templates (can contain parts and/or nested templates)
- **Key Fields**:
  - `id` (uuid, PK)
  - `name` (text, required)
  - `description` (text, nullable)
  - `service_type_id` (uuid, FK → `service_types.id`, required) - Trade category
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: Only devs and master_technicians can CRUD
- **Filtering**: UI filters templates by selected service type

#### `public.material_template_items`
- **Purpose**: Items within material templates (supports nested structure)
- **Key Fields**:
  - `id` (uuid, PK)
  - `template_id` (uuid, FK → `material_templates.id`)
  - `item_type` (enum: 'part' | 'template', required)
  - `part_id` (uuid, FK → `material_parts.id`, nullable) - Set if item_type is 'part'
  - `nested_template_id` (uuid, FK → `material_templates.id`, nullable) - Set if item_type is 'template'
  - `quantity` (integer, default 1)
  - `sequence_order` (integer, required)
  - `notes` (text, nullable)
  - `created_at`, `updated_at` (timestamptz)
- **Check Constraint**: Ensures either `part_id` or `nested_template_id` is set based on `item_type`
- **RLS**: Only devs and master_technicians can CRUD

#### `public.purchase_orders`
- **Purpose**: Purchase orders for materials
- **Key Fields**:
  - `id` (uuid, PK)
  - `name` (text, required)
  - `status` (enum: 'draft' | 'finalized', default 'draft')
  - `created_by` (uuid, FK → `users.id`, required)
  - `service_type_id` (uuid, FK → `service_types.id`, required) - Trade category
  - `finalized_at` (timestamptz, nullable) - Set when status changes to 'finalized'
  - `notes` (text, nullable) - Can be added to finalized POs (add-only)
  - `notes_added_by` (uuid, FK → `users.id`, nullable) - User who added notes to finalized PO
  - `notes_added_at` (timestamptz, nullable) - When notes were added
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: 
  - Devs and master_technicians can CRUD
  - Special policy allows updating notes fields on finalized POs (but only when notes is null - add-only)
- **Filtering**: UI filters purchase orders by selected service type
- **Special Features**:
  - Draft POs are editable, finalized POs are immutable (except notes can be added once)
  - Notes on finalized POs show user name and timestamp

#### `public.purchase_order_items`
- **Purpose**: Items within purchase orders
- **Key Fields**:
  - `id` (uuid, PK)
  - `purchase_order_id` (uuid, FK → `purchase_orders.id`)
  - `part_id` (uuid, FK → `material_parts.id`, required)
  - `quantity` (integer, required)
  - `selected_supply_house_id` (uuid, FK → `supply_houses.id`, nullable) - Supply house selected for this item
  - `price_at_time` (numeric(10, 2), required) - Price at time of PO creation/finalization
  - `sequence_order` (integer, required)
  - `notes` (text, nullable)
  - `price_confirmed_at` (timestamptz, nullable) - When assistant confirmed the price
  - `price_confirmed_by` (uuid, FK → `users.id`, nullable) - Assistant who confirmed the price
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: 
  - Devs and master_technicians can CRUD
  - Assistants can update `price_confirmed_at` and `price_confirmed_by` fields only

### Estimates (customer proposals, Approach A)

- **Purpose**: Lightweight quotes sent to customers: draft → **Send** (hashed public token + email; since v2.5594 through **Tell the customer**, which texts the accept link after the email and, since v2.5794, previews the email and the text over the sheet, §22) → customer opens **`/estimate/accept?t=…`** → **accept-estimate** Edge Function records name, consent, IP/UA (`customer_accepted`). Distinct from **`cost_estimates`** (bid takeoff pricing).
- **Table**: `public.estimates` — see migrations [`20260404212052_estimates_approach_a.sql`](../supabase/archive/migrations-pre-baseline/20260404212052_estimates_approach_a.sql) (Approach A), [`20260405003103_estimates_global_estimate_number.sql`](../supabase/archive/migrations-pre-baseline/20260405003103_estimates_global_estimate_number.sql) (global **`estimate_number`**), and [`20260405010252_estimate_customer_experience_defaults_snapshot.sql`](../supabase/archive/migrations-pre-baseline/20260405010252_estimate_customer_experience_defaults_snapshot.sql) (**`customer_experience_overrides`**, **`customer_experience_sent`**). **`estimate_customer_events`** ([`20260406024629_estimate_customer_events.sql`](../supabase/archive/migrations-pre-baseline/20260406024629_estimate_customer_events.sql), [`20260406025757_log_estimate_customer_event_rpc.sql`](../supabase/archive/migrations-pre-baseline/20260406025757_log_estimate_customer_event_rpc.sql), [`20260406033952_estimates_audit_customer_accepted_trigger.sql`](../supabase/archive/migrations-pre-baseline/20260406033952_estimates_audit_customer_accepted_trigger.sql), [`20260406034514_record_estimate_public_link_view_rpc.sql`](../supabase/archive/migrations-pre-baseline/20260406034514_record_estimate_public_link_view_rpc.sql), [`20260412184127_dedupe_record_estimate_public_link_view.sql`](../supabase/archive/migrations-pre-baseline/20260412184127_dedupe_record_estimate_public_link_view.sql)) is an append-only timeline of **public link views**, **accept submissions** and, since v2.5992, the staff's **`good_through_extended`** rows (**`client_ip`** / **`user_agent`** per event when available; **`metadata`** holds e.g. **`had_signature`**, **`repeat_after_accepted`**). **Link views** are inserted by **`record_estimate_public_link_view`** (called from **`get-estimate-for-customer`** while **`sent`**). **First accept** events are inserted by trigger **`estimates_audit_customer_accepted_trigger`** on **`sent` → `customer_accepted`** (copies **`acceptor_ip`** / **`acceptor_user_agent`**). Repeat **`accept-estimate`** posts (**`alreadyAccepted`**) may append via **`log_estimate_customer_event`** from Edge. Staff **`SELECT`** uses the same visibility shape as **`estimates`**. **`job_ledger_id`** links to **`jobs_ledger`** after acceptance; [**`create_job_from_estimate`**](../supabase/archive/migrations-pre-baseline/20260405072854_estimate_create_job_rpc.sql) inserts the job and sets the link atomically (unique when non-null). Status enum **`estimate_status`**. Staff edit only while **`draft`**; **`sent`** / accept transitions use service role in Edge Functions, and since v2.5992 the staff RPC `extend_estimate_good_through` writes a sent row's `valid_until`, `public_token_expires_at` and every `estimate_share_links.expires_at`.
- **`estimate_number`**: Monotonic global **Quote #** per row (`public.estimates_estimate_number_seq` on insert; trigger forbids changing the column after assignment). Gaps in the sequence are possible if draft rows are deleted. List and detail show **Quote #**; canonical staff URL is **`/estimates/{estimate_number}`**. Legacy **`/estimates/{uuid}`** still resolves; the app **`replace`**-navigates to the numeric path when opened by UUID.
- **RLS**: Staff roles aligned with bids/jobs (`user_can_access_estimate`, broad read for estimator/primary/dev/assistant/master like bids). No anon/customer PostgREST access.
- **Edge**: **`get-estimate-for-customer`** (GET), **`accept-estimate`** (POST), **`send-estimate-to-customer`** (JWT + Resend). Optional secret **`ESTIMATE_PUBLIC_ORIGIN`** for link base; else client sends **`public_origin`**. Response may include **`accept_url`** (e.g. when Resend is not configured or for staff copy-open after send).
- **UI**: [`Estimates.tsx`](../src/pages/Estimates.tsx) (list **Quote #** column; **`sent`** detail: **`h1`** with **`# {estimate_number}`** + title; **For** / **Good through** with *· passed* (v2.5992) / **Acceptance page logo** / **Line items** (or **What was offered** on a row that offered 2+ options, v2.5988); **`customer_accepted`** detail: **`#`** + status only (no duplicate title); frozen quote **card** ([`EstimateCustomerDocument.tsx`](../src/components/estimates/EstimateCustomerDocument.tsx) + optional [`EstimateCustomerAttachmentCard`](../src/components/estimates/EstimateCustomerAttachmentCard.tsx)) first, then customer/email (**Customer:** opens [`CustomerSnapshotModal`](../src/components/customers/CustomerSnapshotModal.tsx)), **Customer acceptance**, collapsible **Customer activity** (**`EstimateDetailCustomerActivitySection`** in [`Estimates.tsx`](../src/pages/Estimates.tsx): **`sent`** default expanded, **`customer_accepted`** default collapsed), **Job** block **centered** — **Create job from estimate** (primary blue; since v2.5706 its success first moves the texts that carried the accept link onto the new job, `lib/estimates/estimateTextsTieIo.ts` through `tie_message`, best effort) / link / **Unlink job** (modal; clears **`job_ledger_id` only**); **Customer activity** copy — **“Customer opened quote link”** / **“Customer accepted estimate”**, optional IP / **`(with signature)`**, datetime (refetch on **`window` `focus`** while **`sent`**); since v2.5705 the open, the accept and a customer's decline also land in the customer's Messages thread as the app's event lines, *👀 Dana opened estimate #212.*, *✍️ … accepted estimate #212.* (*Signed.* with a signature), *🚫 … declined*, written by `get-estimate-for-customer` and `accept-estimate` (`_shared/estimateEventLine.ts`, `estimateThreadLine.ts`, keyed once per estimate and kind; a customer with no contact draws none); **`sent`**: **Copy customer link** / **Open customer link** under waiting copy, under it **Extend good-through** (v2.5992: a date with +2 weeks / +30 / +60 days; RPC `extend_estimate_good_through` keeps the link they have; since v2.5997 a tick, on by default once the date passed, mails the stored letter again with the same link through `send-estimate-to-customer` `mode: 'remail'`) and **Download PDF** (v2.5993; on sent and declined rows, and inside Customer experience on accepted ones; files an `estimate_pdf` sent copy, no token in the file); [`EstimateCustomerAcceptLinkButtons.tsx`](../src/components/estimates/EstimateCustomerAcceptLinkButtons.tsx) — when **`sent`**, omitted from the top of **Customer experience**; **Customer experience** collapsible **Email** / **Acceptance page** / **Thank you**; **draft** **Customize customer copy** under preview tabs; **Line item catalog** modal **Insert from catalog** / **Edit book**; public [`EstimateAccept.tsx`](../src/pages/EstimateAccept.tsx) (**`AbortController`** on initial load). Shared body + modal: [`EstimateAcceptBody.tsx`](../src/components/estimates/EstimateAcceptBody.tsx) — **Approve** modal omits **`accept_instructions`**; primary submit centered; **Approve / Submit ≥ 44 px tall** (`primaryBtnStyle` `minHeight: 44`, v2.2907 — was 97×34 at 375 px); the Terms pull-quote with the linked **Terms and Conditions** (v2.2728; lives in `EstimateAcceptBody.tsx` / `EstimateCustomerDocument.tsx` — the separate `EstimateTermsHeaderNotice` was retired); **accepted** staff inline record: disclosure + disabled checked **`accept_checkbox_label`** before **Full name**. [`EstimateCustomerThankYou.tsx`](../src/components/estimates/EstimateCustomerThankYou.tsx) — centered thank-you + **`public/chick.png`**; **Valid through** / **`doc_*`** on document unchanged. Nav: Materials → **Estimates** → Bids (where applicable). See **RECENT_FEATURES** **v2.288**.
- **Mobile / narrow viewport (`≤640px`)**: **`estimatesPageShellCss`** on **`.estimates-page-modern`** (`width: 100%`, **`min-width: 0`**, **`max-width: min(1100px | 900px, 100%)`** via **`estimates-page-shell--list`** vs **`--detail`**, tighter padding **`@media (max-width: 640px)`**); list tables wrapped with **`estimateListTableScrollWrapStyle`** (**`overflow-x: auto`**, **`max-width: 100%`**); **`EstimateListCards`** (**`useNarrowViewport640`**) replaces **`EstimateListTable`** on Ledger / Stages at **`≤640px`** (cards keep thread expand + **`JobThreadNotesPanel`**); Customer experience **Email** HTML preview horizontal scroll + **`estimate-email-html-preview-root`** responsive **`img`**; expanded draft **`CustomerNotesTable`** in **`overflow-x: auto`**; preview shells **`max-width: min(640px, 100%)`**; **[`AcceptHeaderBrandPicker.tsx`](../src/components/estimates/AcceptHeaderBrandPicker.tsx)** **`max-width: min(900px, 100%)`**. See **RECENT_FEATURES** **v2.430**.
- **Customer copy**: Merge order: **`customer_experience_sent`** (frozen when estimate moves to **`sent`**) overrides live merges; else **`app_settings`** keys `estimate_*` (the owner or a dev since v2.6764: [`Settings.tsx`](../src/pages/Settings.tsx) **Estimate customer experience defaults**) plus optional **`customer_experience_overrides`** on the row. Draft **Customize customer copy** groups fields into **Email**, **Acceptance page**, and **Thank you** under each respective preview tab (with **Acceptance** covering both **`doc_*`** quote-document strings and **`accept_*`** accept-form strings); each textarea **shows** merged defaults (builtins plus **`app_settings`**) until staff edits, and **`customer_experience_overrides`** persists only changed keys. Templates support **`{{accept_url}}`**, **`{{title}}`**, **`{{estimate_number}}`** in email subject/body. Shared logic: [`src/lib/estimateCustomerExperience.ts`](../src/lib/estimateCustomerExperience.ts) and [`supabase/functions/_shared/estimateCustomerExperience.ts`](../supabase/functions/_shared/estimateCustomerExperience.ts) (keep in sync). Builtin thank-you body and accept-page footer tagline match **v2.288**; **[`20260412190051_update_estimate_thank_you_body_default.sql`](../supabase/archive/migrations-pre-baseline/20260412190051_update_estimate_thank_you_body_default.sql)** and **[`20260412190601_update_estimate_accept_page_footer_tagline.sql`](../supabase/archive/migrations-pre-baseline/20260412190601_update_estimate_accept_page_footer_tagline.sql)** update **`app_settings`** on existing deploys. Public GET JSON includes **`customer_experience`** (no email fields) for the accept page; **`already_accepted`** **409** includes **`customer_experience`** for thank-you. Legacy **`estimateCustomerEmail.ts`** files are unused by the app; Edge sends **`resolveEstimateCustomerExperience`** output.
- **Customer on draft**: Staff pick a **`customers`** row via [`CustomerSearchCombobox`](../src/components/customers/CustomerSearchCombobox.tsx) (search shows CRM email and phone); **Edit customer** opens the global [`EditCustomerModal`](../src/components/EditCustomerModal.tsx) (same as Customers/Bids); optional **Create new customer** opens [`NewCustomerForm`](../src/components/NewCustomerForm.tsx). **`estimates.customer_id`** is saved on draft. Send uses **`contact_info.email`** when present; if the CRM record has no email, **Send to email (override)** supplies the address for the Edge function—**`customer_email`** on the row may then reflect that override (not the CRM field). Shared display helpers: [`customerContactDisplay.ts`](../src/lib/customerContactDisplay.ts).
- **Email when customer accepts (staff)**: Column **`accept_notify_user_ids`** (`uuid[]`, nullable; [**`20260430213314_estimates_accept_notify_user_ids.sql`**](../supabase/archive/migrations-pre-baseline/20260430213314_estimates_accept_notify_user_ids.sql)). After **`sent` → `customer_accepted`**, **`accept-estimate`** (Edge) emails each eligible **`users.email`** for ids in this array (**`estimate_accept_notify_filter_eligible_user_ids`**). **`NULL`**: never saved for this field—draft detail load in [`Estimates.tsx`](../src/pages/Estimates.tsx) initializes selection to **deduped current user + every `master_technician`** (falls back to self only if the query fails). **`[]`**: explicitly no staff recipients. **Draft UI**: **Notify me** (self) + **Also notify** ([`SearchableMultiSelect`](../src/components/SearchableMultiSelect.tsx); self omitted from the multi list); options ordered **Master technicians → Assistants → Superintendents → everyone else** with small section captions on labeled separators ([`SearchableSelectSeparatorListRow`](../src/components/SearchableSelect.tsx)). Saved **non-null** arrays load as stored. See **RECENT_FEATURES** **v2.434** and **`EDGE_FUNCTIONS.md`** **accept-estimate**.

- **Quick Estimate (field wizard, v2.2293)**: per-user opt-in (Settings → Dashboard & alerts, `user_dashboard_buttons` key `quick_estimate`, default off; roles dev/master_technician/primary/estimator/superintendent/subcontractor); its doors are the **Make change order** square (*Write up a change* until v2.7271) on each Dashboard My Schedule block and a quiet link under the list for another job or new work (v2.4047 — until then a purple Estimate/Change Order header button), the Job window's header icon and the Job Mode card's link (v2.4057); every door but the link passes `initialJobId`, which skips the kind and job screens; the opt-in read is one hook, `useQuickEstimateDoor`; a half-done write-up is offered back on open — `estimates.field_write_up` (v2.4076, the wizard-only marker: started_at, the picked job, phone, free customer, dismissed_at) tells the wizard's drafts from office ones, `quickEstimateResumeCandidate` reads the newest one with content, and the prompt offers pick up / start fresh / leave it for the office; opens [`QuickEstimateWizard.tsx`](../src/components/estimates/QuickEstimateWizard.tsx): schedule-seeded job pick (→ CO + customer), voice-nudged work description + camera photos (`estimate_field_photos` + private `estimate-field-photos` bucket, shown in detail via `EstimateFieldPhotosStrip`), type-first ballpark (lands as a $0 "Field ballpark — to be priced" line), **Send to Dispatch** (stamps `estimates.sent_to_dispatch_at` → amber **With Dispatch** chip on draft rows; inserts a `dispatch_requests` row `pending_action 'review_field_estimate'` with an **Open the draft** link in the Dispatch inbox; adds the author to `accept_notify_user_ids` so acceptance emails them). Kernel [`quickEstimate.ts`](../src/lib/quickEstimate.ts). The wizard never sets `job_ledger_id` (unique per job — reserved for the office's create/apply flows).

### Documents page (`/documents`)

- **Purpose**: Cross-cutting **ledger** views for **Estimates**, **Bids** (*Bid proposals* until v2.6308), **Jobs** and **Supply invoices**, with **Sent copies**, **Photos**, **Painted maps** (since v2.7409, every painted map the reader can open), **Company** and **Where files go** beside them (the Upload placeholder went in v2.6308; it said *coming soon* and nothing else), with shared **Docs | Title | Job | Customer | Status | Total** tables, client-side search, and quick links to edit flows.
- **Routing / tabs**: [`App.tsx`](../src/App.tsx) route **`documents`**; primary tab from **`?tab=`** — `search`, `estimates`, `bid-proposals`, `jobs`, `supply-invoices`, `sent`, `agreements` (v2.7617), `photos`, `painted-maps` (v2.7409), `company`, `where-files-go`, `builder` (v2.7980, a dev only), the row's order since v2.6308 (the ids hold through the renames, so every link and pin still works; `upload` reads as an unknown value and lands on Estimates) ([`documentsPageTab.ts`](../src/lib/documentsPageTab.ts)); since v2.9037 the page draws four tabs, **Records**, **Signatures**, **Photos & maps** and **Company**, each id a pill under its tab (`DOCUMENTS_TAB_GROUPS` in the same file, drawn by [`DocumentsTabRows.tsx`](../src/components/documents/DocumentsTabRows.tsx)), with the ids and every role gate unchanged; legacy `ledger=` query supported. Dashboard pins: [`pinnedTabs.ts`](../src/lib/pinnedTabs.ts).
- **Estimates ledger**: Recent estimates (`draft`, `sent`, `declined`, `customer_accepted`); **Docs** opens **sent** / **customer_accepted** preview modals; **draft** rows show a soft **+** to set **`customer_attachment_url`** (same **Check link** / Save pattern as **Documents** add-link modal). Title links to **`/estimates/{estimate_number}`**.
- **Bids ledger** (*Bid proposals* until v2.6308; the component keeps `DocumentsBidProposalsLedger`): Bids with **`bids_count_rows`** for search; **Docs** — submission document + project **`drive_link`**; **+** when either link is missing (radio when both missing). Lost bids hidden unless the user is searching.
- **Jobs ledger**: **`jobs_ledger`** (recent rows); **Docs** opens **`google_drive_link`** (Customer Files); **+** sets that field; title links **`/jobs?edit=`**; status labels via [`jobsLedgerStatusPipeline.ts`](../src/lib/jobsLedgerStatusPipeline.ts). **Billed** **`jobs_ledger_invoices`** appear as indented child rows (second query by **`job_id`**); click opens **[`DocumentsJobBilledInvoiceModal`](../src/components/documents/DocumentsJobBilledInvoiceModal.tsx)** — **View bill** (Stripe / outside) plus **PipeTooling-layout** PDF preview. **Test reports** (v2.3331) are child rows too — *Sewer Pre-Test Hydrostatic test report · tested Sep 10* with PASS/FAIL and Sent/Draft chips ([`testReportDocumentRow.ts`](../src/lib/jobsDocuments/testReportDocumentRow.ts)); a sent row opens the stored PDF (client signed URL on `job-test-reports`), a draft opens the Test report modal. The page search matches their words.
- **Sent copies** (v2.4573 as *Sent*, the tab's words since v2.6308; the office only): [`DocumentsSentLedger.tsx`](../src/components/documents/DocumentsSentLedger.tsx) — every copy in `sent_documents`, newest first under a heading per day with its count (v2.6310, `sentCopyDayGroups`), each row with a coloured kind tag by `sentKindGroup`, the job or bid it is for as a link (`sentCopyAbout`) and a line opening the copy as it went; a kind-of-paper filter and a search box, both asked of the server, and under the Bills chip one line that leads to **Bills sent** (`/bills-sent`, v2.7049); the rows are the job window's own ([`SentCopyRows.tsx`](../src/components/documents/SentCopyRows.tsx)). The system: [`SENT_COPIES.md`](./SENT_COPIES.md).
- **Agreements** (v2.7617, punch list #376; the office, and since v2.8175 an estimator to read, with their own chips and no press but a signed line's name (v2.8388) and **Find by site…** (v2.8668), punch list #403): [`DocumentsAgreementsTab.tsx`](../src/components/documents/DocumentsAgreementsTab.tsx) over [`agreementsLedger.ts`](../src/lib/documents/agreementsLedger.ts) and `agreementsLedgerIo.ts` — every agreement on file from the `agreements_on_file` view, newest first under a band per month: job contracts, warranties, a GC's own paper, filed signed papers, staff, sub and partner agreements, a person's copy of a paper a job requires with its job (v2.7726), sub work orders and (v2.7625) GC mode's owner contracts, statements of work and trade company agreements, each a line with its kind, name, party, job, state and day; kind and state chips, a find box, **Show more**; a press opens the window that kind already has, and since v2.7932 a paper that waits is sent again, or has its signing link copied, from its own line; since v2.7995 (punch list #403) **Send a paper**'s second window is **Who is it with?** ([`PaperPartyPicker.tsx`](../src/components/documents/PaperPartyPicker.tsx)), which also finds a customer, a supply house and the people on file there and takes someone on no list, and a paper with an outside company is a line under **Outside companies** that says who signs; since v2.7998 **Add to a list** ([`PaperPartyAddToList.tsx`](../src/components/documents/PaperPartyAddToList.tsx)) names someone on no list a customer, a supply house or a person at a company the app keeps, with their paper; **Send a paper** (v2.7937) sends a Contract Book paper to a person from the tab, and **Contract library** (v2.7938) opens People's library in place. Detail in [`DOCUMENTS_PAGE_ARCHITECTURE.md`](./DOCUMENTS_PAGE_ARCHITECTURE.md). Since v2.8013 a waiting staff or sub line says how many reminders by email went and carries **Turn reminders off** / **Turn reminders on** ([`personPaperReminder.ts`](../supabase/functions/_shared/personPaperReminder.ts), [`personPaperReminderIo.ts`](../src/lib/contracts/personPaperReminderIo.ts)); the switch for all, which ships off, is **Settings → People & teams → Paper reminders by email** ([`PaperRemindersSettingsBlock.tsx`](../src/components/settings/PaperRemindersSettingsBlock.tsx)). Since v2.8016 a signed paper of plain words or clauses carries **Open the PDF** on its record (`person-paper-pdf`, [`personPaperPdf.ts`](../supabase/functions/_shared/personPaperPdf.ts)), and the signer is emailed their copy when they sign. Since v2.8348 an outside party's paper that is not signed carries **Take back**, for a dev and the controller since v2.8530 (the leader and a dev before it) ([`paperTakeBack.ts`](../src/lib/documents/paperTakeBack.ts)), and since v2.8354 the list holds every paper that is with an outside party, a W-9 and a certificate among them, and one made and never sent, which reads *not sent* and carries **Send** (`20261123083000_agreements_every_party_paper.sql`). Since v2.8660 (punch list #439) the email window of an outside company's paper carries **Name a site…**, which opens the window **Which site is it for?** ([`PaperSitePicker.tsx`](../src/components/documents/PaperSitePicker.tsx), [`paperSite.ts`](../src/lib/addresses/paperSite.ts)), and since v2.8676 the box **Print the site’s address on the paper** under a named site, off until ticked ([`PaperSiteLine.tsx`](../src/components/documents/PaperSiteLine.tsx), [`paperSitePrint.ts`](../supabase/functions/_shared/paperSitePrint.ts)). Since v2.8665 a job's Documents tab has the section **Papers for this site**, drawn when an outside company holds a paper for the job's address ([`JobDocumentsSitePapers.tsx`](../src/components/jobs/JobDocumentsSitePapers.tsx)). Since v2.8668 the Agreements tab has **Find by site…**, which opens the same window to pick the one site the list shows. Since v2.8669 a development's page has the section **Papers for this site** as well ([`DevelopmentSitePapers.tsx`](../src/components/developments/DevelopmentSitePapers.tsx)). Since v2.8710 **The proof** sits under it ([`SiteProof.tsx`](../src/components/developments/SiteProof.tsx) over [`siteProof.ts`](../src/lib/addresses/siteProof.ts)): the count of the companies that signed, and **Make the packet**, a window whose **Print** hands the list as a page of its own to `printAndFile`. Since v2.8715 the window's **Download** makes the list and the signed copies one PDF in the browser ([`siteProofPdf.ts`](../src/lib/addresses/siteProofPdf.ts), pdf-lib), each copy fetched through `person-paper-pdf`, or through `open-contract-form-pdf` for a signed form since v2.8914 (`proofCopyFunction`), and files it under Sent copies with `how: 'download'`. Since v2.8693 a development's page has the block **Secrecy on this site** ([`SiteSecrecy.tsx`](../src/components/jobs/SiteSecrecy.tsx) over [`siteSecrecy.ts`](../src/lib/addresses/siteSecrecy.ts) and `siteSecrecyIo.ts`), with its Turn on panel in place, drawn once `20261127052337_site_secrecy.sql` is pushed. Since v2.8694 a job in no development has the same block on its Documents tab ([`JobWindowDocumentsTab.tsx`](../src/components/jobs/JobWindowDocumentsTab.tsx), `jobSecrecyDoor`), its site being its address, and a job in a development reads its development's secrecy there with no press. Since v2.8701 **Send a paper**'s email window draws the block under a named site as one question, **Turn on secrecy for this site** or **Only send this one** ([`AgreementsSendPaper.tsx`](../src/components/documents/AgreementsSendPaper.tsx), `mode="offer"`). Since v2.8911 (punch list #453) **Upload a document** stands beside **Contract library**, for a dev alone until v2.8933 and for the office's four roles since (`canUploadDocuments`): [`UploadDocument.tsx`](../src/components/documents/UploadDocument.tsx) over `uploadFile.ts`, `uploadPdf.ts` and `uploadFileIo.ts` takes a PDF or a photo of a page, keeps it as a draft `contract_form_templates` row and opens `FormStudioEditor` on it in place. Since v2.8925 that window is four steps (*Upload · Mark the places · Check · Send*, `uploadedDocument.ts`), and since v2.8929 [`UploadedDocumentsList.tsx`](../src/components/documents/UploadedDocumentsList.tsx) draws **Uploaded documents** over the ledger, one line a document with where it stands.
- **Document builder** (v2.7980, punch list #404; a dev only): [`DocumentsBuilderTab.tsx`](../src/components/documents/DocumentsBuilderTab.tsx) over the registry [`builders.ts`](../src/lib/documentBuilder/builders.ts) — a row a builder with where it stands and an **Open** press; a builder makes one kind of paper from a few settings. The first is the Sub NDA, a flow of eleven steps on a made-up job ([`DocumentBuilderFlow.tsx`](../src/components/documentBuilder/DocumentBuilderFlow.tsx) over the rules in [`documentBuilder.ts`](../src/lib/documentBuilder/documentBuilder.ts)), kept in the database since v2.8005, typed on as a GC sees it and published as revisions (v2.8024), opened by a look-only link (v2.8150) whose card lists who opened it as visitors, the same browser coming back as one row (v2.8884, [`linkVisitors.ts`](../src/lib/documentBuilder/linkVisitors.ts)), and sent to a GC's portal (v2.8151), a send whose email and page block Settings → What customers see draws as samples (v2.8444); every word in it is a placeholder no attorney has read, and a clause is drawn as grey bars → `GLOSSARY.md`, *Document builder*. Since v2.9039 (punch list #456, step 1) the Sub NDA opens on **Which job?** ([`JobFirstBuilder.tsx`](../src/components/documentBuilder/JobFirstBuilder.tsx)), where picking a job opens that job's site and its secrecy papers (v2.9057, card #457), and the editor is the builder's standard words behind one press. Guide: `use-the-document-builder`.
  - The second builder (v2.8007) is **Insurance requirements for subs**: the company's usual sheet and one sheet for each job it runs as the GC, typed on in place ([`FilledBuilder.tsx`](../src/components/documentBuilder/FilledBuilder.tsx) over [`sheet.ts`](../src/lib/documentBuilder/sheet.ts)), every amount a placeholder; a published job's sheet has a link at `/d/<code>` (v2.8008) and is sent onto the job's trades' own pages (v2.8009). Guide: `set-the-insurance-a-jobs-subs-must-carry`.
- **Where files go** (v2.6057, punch list #211, the four office roles, never the estimator): [`DocumentsWhereFilesGo.tsx`](../src/components/documents/DocumentsWhereFilesGo.tsx) over [`whereFilesGoTab.ts`](../src/lib/documents/whereFilesGoTab.ts) and [`whereFilesGoIo.ts`](../src/lib/documents/whereFilesGoIo.ts) — the office's Drive settings through `job-drive-folders`' `settings` / `check` / `set` verbs (`docs/EDGE_FUNCTIONS.md`): the jobs root with its path, owner and folder count, a pasted link's **Check** in `writeCheckWords` and **Move the jobs root here** (a root the app cannot write in is refused, 409 `root_unwritable`); a job's and a bid's folder name as chips with a live example from a real job (`folderName`, `bidFolderName`); the fixed tree (`JOB_FOLDER_TREE`; since v2.6284 under the customer's folder, root › customer › job, placed, moved and renamed by `job-drive-folders`' press and `sweep` through `_shared/jobFolders.ts`); since v2.6288 the customer profile's band carries the customer's folder door (`customerFolderDoor`) and the job form places a new job's folder, and a re-linked job's, at once (`placeJobFolderSoon`) with the up-front / as-needed radio; under the cards **Tidy the folders for N live jobs** (v2.6287: every live job through the `sweep` verb a page at a time, tallied, the held jobs listed with their reasons from `drive_folder_hold`), **Make the folders for N jobs without one** (the desk's `planDriveFolderBackfill` with the tab's words, run job by job past failures), **Check a job's folder** (a job the live list does not hold, a paid one, looked up among every job by number or name once the typing rests, `findWhereFilesGoJobs`, v2.6073), **Check N pasted folders** and the amber held line; since v2.6564 a **Fleet folder** card after the People card (`FleetCard`: **Make the Fleet folder** behind a confirm naming the account, `makeFleetFolder` → the function's `make: 'fleet'`, Open in Drive once set, or the paste-and-check path), the folder the machines' check photos file under (v2.6556). A name change reaches every live job's folder the next time the sweep looks at it (`APPLIES_FROM_NOW_WORDS`), within a week or at once on **Tidy the folders**. Since v2.6601 (punch list #273 PR 4a) **The Tasks folder** card after the Fleet one: **Make the Tasks folder** (`makeTasksFolder`, `job-drive-folders` `make: 'tasks'`, *PipeTooling Tasks* beside the Jobs folder in the app's Shared Drive) or a pasted link checked for the write, the `drive_tasks_folder_id` setting `photo-save` files every task card's photos under. Guide `set-where-a-jobs-files-go`.
- **Where files go → Signed contracts** (v2.7647, punch list #377, the same four roles): [`WhereFilesGoContractsCard.tsx`](../src/components/documents/WhereFilesGoContractsCard.tsx), a card after the tree that counts the signed job contracts in Drive, waiting and held, files the waiting ones on one press and lists each held one with its reason. The Contract window's signed rail carries the same paper's **Drive** line (`ContractDriveBlock.tsx`, v2.7645).
- **Photos** (v2.6270, punch list #232, everyone who opens the page; the rows scoped by each table's policy and the ledger's): [`DocumentsPhotosTab.tsx`](../src/components/documents/DocumentsPhotosTab.tsx) over [`lib/photos/uploadedPhotos.ts`](../src/lib/photos/uploadedPhotos.ts) and the `uploaded_photos` view (v2.6264) — every photo uploaded to the app, newest first by day: a report's, a Tally box's, a stage checklist's, since v2.6363 a job photo with its words (the **Job photos** chip; [GLOSSARY.md](./GLOSSARY.md) → *Job photos*), since v2.6635 a task card's photo (the **Task cards** chip, punch list #273: no job, the card's title as the caption and *At 75%* / *The finishing photo* / *Done when… …* where the job would read, the chip's door Checklist → Today, and **Set the Tasks folder** when the sweep waits on it), since v2.8215 a bid's photo for whoever can read the bid (the **Bid photos** chip, punch list #306 PR 9: the bid where the job would read, the chip's door the Bid Board on that bid), and for the office and the estimator a picture on a text or an email, each row with its thumbnail, caption, job and customer, source chip (a door to the report's card, the box on the Tally or the thread), who took it, the time (since v2.6375, punch list #247 PR 3, the file's own `DateTimeOriginal` read from the JPEG's head before the shrink when it is sane against the upload, else the upload's; `src/lib/photos/photoTakenAt.ts`; the upload moment stays in `created_at` on a report photo and a checklist answer, while a Tally box photo keeps the camera's time alone, and since v2.6453 a job photo takes it through the same shot-tile engine, its press kept in `added_at`) and the sizes, and the Drive line in the row's own words (*In Drive · Open ↗*, *On its way*, *Not in Drive yet* with the sweep's reason, *Still on a phone*); a search box and the source and where chips asked of the server, **Show more** by a hundred, and the viewer ([`UploadedPhotoViewer.tsx`](../src/components/documents/UploadedPhotoViewer.tsx)) with Previous and Next and the doors. A photo put in Drive by hand is in the job window's strip, not here. Guide `find-every-photo-that-was-uploaded`.
- **Find a file** (v2.6305, the office, on the Search tab under the job and bid search): [`FindAFile.tsx`](../src/components/documents/FindAFile.tsx) over [`findAFile.ts`](../src/lib/documents/findAFile.ts) and `findAFileIo.ts` — every job's and bid's Drive files by the words inside them through `drive-link`'s `search` (Drive's own full-text index over the jobs root's Shared Drive, folders left out, at most 30 hits, asked once the typing pauses and two letters are in), each hit under the job or bid whose folder holds it (`groupByHome`) with its folder path, the day and the size (`hitMetaWords`), a job's group offering **Open the job**; a completed search with no matches shows an `EmptyState`.
  If Drive fails after the index answers, **Search incomplete** appears with **Retry** alongside any index hits.
  If both searches fail, the reason appears with **Try again**.
  A phone photo has no words to find, and a file just added may take Drive a minute to index. Since v2.6306 each hit draws the line where the words appear with the words bold (`excerptParts`, `excerptNote`; a scan says *Matched inside the scan.*, a big file *Too big to read here.*). Since v2.6319 (punch list #240 PR 1) the box asks our own **file index** first — since v2.6338 through `drive-link`'s `search_index`, which answers `search_file_index` (thirty hits, the words marked in the row's headline, `headlineToExcerpt`) or, once `GEMINI_API_KEY` is set, `search_file_index_meaning` by the words and the meaning — with Drive's search filling in behind it (ahead of it when the index found files by meaning alone), and the count line says which answered (*3 files say “rock clause”, from our index.* / *…, from Drive.*); the index's OCR, meaning and reconcile step are [DOCUMENTS_PAGE_ARCHITECTURE.md](./DOCUMENTS_PAGE_ARCHITECTURE.md) → Find a file. Guide `find-a-file-when-you-do-not-know-where-it-is`.
- **Add-link modal**: [`DocumentsAddDriveLinkModal.tsx`](../src/components/documents/DocumentsAddDriveLinkModal.tsx); **Check link** uses [`checkGoogleDriveAttachmentUrl`](../src/lib/checkGoogleDriveAttachmentUrl.ts) (Edge **`check-estimate-attachment-url`**; Google Drive/Docs hosts only).
- **Layout**: No visible page title; visually hidden **`h1`**; tabs and full-width search sit tight under the app header ([`Documents.tsx`](../src/pages/Documents.tsx)).
- **Access**: Same route guards as other office pages — see [`layoutRouteAccess.ts`](../src/lib/layoutRouteAccess.ts) and nav in [`Layout.tsx`](../src/components/Layout.tsx) (Documents nav link for estimator, primary, dev, master, assistant; superintendents may open **`/documents`** via URL if allowed by **`SUPERINTENDENT_PATHS`**).

### Robot Review before Counts

A suggested reply and confidence appear with the question. The RFI dialog lets the estimator explore the evidence, answer, count and pricing consequences and external wording separately. Quick RFI uses the existing bid queue on the estimating tabs. The comparison keeps the original robot quantities, manual entry and reviewed history.
The [drawing viewer](BIDS_SYSTEM.md#robot-review) can open a separate Count Tooling tab and ask Astra for a second look.

Sealed comparisons use separate estimate sessions and keep saved answers in human review.
Fable estimates eligible plumbing bids independently at Extra High after Astra identifies the PDF.
Robot Review opens separate CountTooling canvases for available marks after the source PDF matches the saved estimate.
Ask Fable too starts the same work early.
Prices needed shows the missing items, quantities and sheet references while the total stays on hold.
The comparison groups matching entries and units and saves private review choices alongside the original estimates.

[Robot Review](BIDS_SYSTEM.md#robot-review) puts the next action beside visit history and groups the evidence and private drafts under Plans and scope and Follow up.
Its picker alone adds the Bid Board stages, visible open questions and an [estimator recap](migrations/20261230224855_robot_review_recap.md).
Opening a preview preserves unread changes.
[Assisted plumbing review](migrations/20261230170628_assisted_plumbing_review.md) sets the new-bid default and exposes current checkpoints and answers through the assigned estimator’s existing access check.

[Paused takeoffs](migrations/20261230184402_astra_hold_detail.md) can resume from a verified count after the estimator checks the issue.
[Review history](migrations/20261230183150_robot_review_return.md) keeps the last viewed work and a private decision history per assigned estimator and bid.

### Astra fixture review

[Automatic pickup](migrations/20261214174501_astra_auto_pickup.md) lives on the dedicated seat. Automatic runs record their origin and can await assignment. The bid stores the end-only choice alongside its robot mode. Since v2.9760 a run is a whole plumbing bid, the counts, the takeoff and the price ([full bid notes](migrations/20261214204145_astra_full_bid.md)), read in **Compare full robot bid**.

The private `astra_runs.count_start` records worksheet fingerprints at request time.
The private `astra_runs.count_log` records the estimator’s decisions without altering the original result.
The [draft source preview](migrations/20261214204502_astra_review_sources.md) opens cited pages in place and keeps the original sheet separate from worksheet edits.
[astra_counts](migrations/20261214082811_astra_counts_review.md) handles the assigned estimator’s comparison and single fixture edits.

### Bids Management Tables

**See [BIDS_SYSTEM.md](./BIDS_SYSTEM.md) for complete Bids system documentation including all tabs, workflows, and features.**

#### `public.bids_gc_builders`
- **Purpose**: GC/Builder entities for bids (legacy; prefer linking bids to `customers` via `bids.customer_id`)
- **Key Fields**:
  - `id` (uuid, PK)
  - `name` (text, required)
  - `address` (text, nullable)
  - `contact_number` (text, nullable)
  - `email` (text, nullable)
  - `notes` (text, nullable)
  - `created_by` (uuid, FK → `users.id`, required)
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: Devs and masters can CRUD; assistants have full access (see `allow_assistants_access_bids.sql`)
- **Migrations**: `create_bids_gc_builders.sql`, `allow_assistants_access_bids.sql`

#### `public.bids`
- **Purpose**: Main bids table (Bid Board)
- **Key Fields**:
  - `id` (uuid, PK)
  - `drive_link` (text, nullable) - Project folder link
  - `plans_link` (text, nullable) - Plans link from project folder
  - `gc_builder_id` (uuid, FK → `bids_gc_builders.id` ON DELETE SET NULL, nullable) - Legacy GC/Builder
  - `customer_id` (uuid, FK → `customers.id` ON DELETE SET NULL, nullable) - Customer (GC/Builder); same list as Customers page
  - `project_name` (text, nullable) - **Required in UI**
  - `bid_number` (text, nullable) - Short identifier (e.g. "456"); auto-generated for new bids; displayed as B456 in search and clock displays; editable only by dev/master/assistant
  - `address` (text, nullable)
  - `gc_contact_name` (text, nullable) - Project contact person for this bid
  - `gc_contact_phone` (text, nullable) - Project contact phone for this bid
  - `gc_contact_email` (text, nullable) - Project contact email for this bid
  - `bid_due_date` (date, nullable)
  - `bid_due_time` (time, nullable) - Optional time-of-day the bid is due; wall-clock as entered, no timezone math (`20260713153000_bids_bid_due_time.sql`)
  - `bid_date_sent` (date, nullable)
  - `bid_date_sent_attested_at` (timestamptz, nullable), `bid_date_sent_attested_by` (uuid, FK → `users.id` ON DELETE SET NULL) — when/how bid “sent” was confirmed in the attestation modal
  - `bid_date_sent_ack_email_at` / `bid_date_sent_ack_email_by`, `bid_date_sent_ack_phone_at` / `bid_date_sent_ack_phone_by`, `bid_date_sent_ack_honesty_at` / `bid_date_sent_ack_honesty_by` — per-checkbox acknowledgment timestamps and users (FK → `users.id` ON DELETE SET NULL)
  - `submitted_to` (text, nullable) - Submitted to: name, phone, email (architect/engineer or via GC); used in RFI
  - `outcome` (text, nullable) - `'won' | 'lost' | 'started_or_complete'`
  - `loss_reason` (text, nullable) - Why bid was lost (when outcome is 'lost')
  - `bid_value` (numeric(14, 2), nullable)
  - `agreed_value` (numeric(14, 2), nullable)
  - `profit` (numeric(14, 2), nullable) - Projected maximum profit
  - `estimated_job_start_date` (date, nullable) - When outcome is won; shown in New/Edit modal and Won table
  - `distance_to_office` (numeric(10, 2), nullable) - Distance from office in miles (used for driving cost calculation)
  - `last_contact` (timestamptz, nullable)
  - `notes` (text, nullable)
  - `created_by` (uuid, FK → `users.id`, required)
  - `estimator_id` (uuid, FK → `users.id` ON DELETE SET NULL, nullable) - Estimator user assigned to this bid
  - `service_type_id` (uuid, FK → `service_types.id`, required) - Trade category
  - `selected_takeoff_book_version_id` (uuid, FK → `takeoff_book_versions.id` ON DELETE SET NULL, nullable) - Selected takeoff book version
  - `selected_labor_book_version_id` (uuid, FK → `labor_book_versions.id` ON DELETE SET NULL, nullable) - Selected labor book version
  - `selected_price_book_version_id` (uuid, FK → `price_book_versions.id` ON DELETE SET NULL, nullable) - Selected price book version
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: Devs, masters, assistants, and estimators have full access (see `allow_assistants_access_bids.sql`, `allow_estimators_access_bids.sql`)
- **Filtering**: UI filters all bid tabs by selected service type
- **Special Features**: 
  - GC/Builder field uses `customers` table as primary source (searchable combobox)
  - Legacy `gc_builder_id` retained for backward compatibility
  - Clicking GC/Builder name opens modal with customer details and all bid statuses
  - "Save and start Counts" button in New Bid modal
- **Migrations**: `create_bids.sql`, `add_bids_customer_id.sql`, `split_bids_project_name_and_address.sql`, `add_bids_estimated_job_start_date.sql`, `add_bids_gc_contact.sql`, `add_bids_estimator_id.sql`, `add_bids_loss_reason.sql`, `add_bids_outcome_started_or_complete.sql`, `20260231000000_add_bids_submitted_to.sql`, `20260320120000_add_bid_number_to_bids.sql`, `20260320120002_bid_number_auto_generate.sql`, `20260320120004_prevent_estimator_primary_edit_bid_number.sql`, `20260327201115_bid_date_sent_attestation.sql`, `allow_assistants_access_bids.sql`, `allow_estimators_access_bids.sql`

#### `public.bids_count_rows`
- **Purpose**: Fixture and count rows per bid (Counts tab)
- **Key Fields**:
  - `id` (uuid, PK)
  - `bid_id` (uuid, FK → `bids.id` ON DELETE CASCADE, required)
  - `fixture_or_tiein` (text, required) - Fixture or tie-in name
  - `count` (integer, required, CHECK count >= 0) - Quantity
  - `plan_page` (text, nullable) - Plan page reference
  - `sequence_order` (integer, required, default 0)
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: Access follows parent bid; devs, masters, assistants, estimators
- **Migrations**: `create_bids_count_rows.sql`, `add_bids_count_rows_page.sql`, `add_data_integrity_constraints.sql`, `allow_assistants_access_bids.sql`

#### `public.bids_submission_entries`
- **Purpose**: Submission and follow-up entries per bid (Submission & Followup tab)
- **Key Fields**:
  - `id` (uuid, PK)
  - `bid_id` (uuid, FK → `bids.id` ON DELETE CASCADE, required)
  - `contact_method` (text, nullable)
  - `notes` (text, nullable)
  - `occurred_at` (timestamptz, required, default now())
  - `created_at` (timestamptz)
- **RLS**: Access follows parent bid; devs, masters, assistants, estimators; since v2.6509 `bid_log_message_in(p_bid_id, p_message_id, p_words)` (`20261104181239`, SECURITY DEFINER behind `follow_up_press`) writes the *came in by email* line for the whole office team, the controller included
- **Migrations**: `create_bids_submission_entries.sql`, `allow_assistants_access_bids.sql`

#### `public.cost_estimates`
- **Purpose**: Cost estimates for bids (Cost Estimate tab)
- **Key Fields**:
  - `id` (uuid, PK)
  - `bid_id` (uuid, FK → `bids.id` ON DELETE CASCADE, unique)
  - `labor_rate` (numeric(10,2), nullable) - Hourly labor rate
  - `driving_cost_rate` (numeric(10,2), default 0.70) - Rate per mile for driving
  - `hours_per_trip` (numeric(10,2), default 2.0) - Hours per trip for driving calculation
  - `created_at`, `updated_at` (timestamptz)
- **RLS**: Devs, masters, assistants, estimators have full access
- **Driving Cost Formula**: `(Total Man Hours / Hours Per Trip) × Rate Per Mile × Distance to Office`
- **Migrations**: `create_cost_estimates.sql`, `add_cost_estimate_driving_cost_fields.sql`

#### `public.job_budgets`
- **Purpose**: The job's direct-cost budget with a provenance (v2.3297, Burn against the bid): a snapshot of the linked bid's estimate, or a typed budget; no row = Burn assumes price × (1 − target)
- **Key Fields**:
  - `job_id` (uuid, PK, FK → `jobs_ledger.id` ON DELETE CASCADE)
  - `kind` (text, `bid` | `typed`)
  - `bid_id` / `bid_version_id` (FK → `bids` / `bid_versions`, nullable)
  - `labor_hours`, `labor_rate`, `labor_usd`, `materials_usd`, `subs_usd`, `other_usd` (equipment + permits + waste + other + driving + travel), `total_direct_usd` (numeric)
  - `completeness` (jsonb: `rows_total`, `rows_with_hours`, `rate_set`, `materials_source`, `usable`)
  - `taken_at`, `taken_by` (FK → `users`), `note`
- **RLS**: reads mirror `jobs_ledger`; writes via `can_write_job_budget(job_id)` (dev, assistant-like, master technician)
- **Written by**: `snapshot_job_budget_from_bid(job, bid)` (links + snapshots `bid_estimate_breakdown(bid)`), `set_typed_job_budget(…)`, `clear_job_budget(job)`; candidates from `suggest_bids_for_job(job)`
- **Migrations**: `20260911175025_job_budgets.sql`

#### `public.cost_estimate_labor_rows`
- **Purpose**: Labor hours per fixture for cost estimates
- **Key Fields**:
  - `id` (uuid, PK)
  - `cost_estimate_id` (uuid, FK → `cost_estimates.id` ON DELETE CASCADE)
  - `fixture_name` (text, required)
  - `rough_in_hrs` (numeric(10,2), default 0)
  - `top_out_hrs` (numeric(10,2), default 0)
  - `trim_set_hrs` (numeric(10,2), default 0)
  - `is_fixed` (boolean) - fixed hours for the line, not × count (Old's checkbox; mirrors `kind = 'task'`)
  - `kind` (text, `fixture` | `task` | `sub`, default `fixture`; v2.3291) - a sub line carries none of our field hours
  - `unit` (text, `each` | `per_100ft`, default `each`; v2.3291) - per 100 ft reads count ÷ 100 × hours
  - `source` (text, nullable: `book` | `alias` | `typed` | `robot`; v2.3291) - where the hours came from; NULL = written before v2.3291
  - `source_note` (text, nullable; v2.3291) - the entry and book, or what was learned on which bid
  - `sequence_order` (integer)
  - `created_at` (timestamptz)
- **RLS**: Follows parent cost_estimate access
- **Reading the hours**: `src/lib/bids/laborRowHours.ts` (`laborRowMultiplier`) is the one rule — sub 0, task/fixed 1, per 100 ft count ÷ 100, else count
- **Migrations**: `create_cost_estimate_labor_rows.sql`, `20260911161857_labor_rows_kind_unit_source.sql`

#### Takeoff Book Tables

**Purpose**: Standardized mappings from fixture names to material templates and stages

##### `public.takeoff_book_versions`
- **Key Fields**:
  - `id` (uuid, PK)
  - `name` (text, required)
  - `created_at` (timestamptz)
- **RLS**: dev, master_technician, assistant, estimator (full CRUD)
- **Migrations**: `create_takeoff_book_versions.sql`

##### `public.takeoff_book_entries`
- **Key Fields**:
  - `id` (uuid, PK)
  - `version_id` (uuid, FK → `takeoff_book_versions.id` ON DELETE CASCADE)
  - `fixture_name` (text, required)
  - `alias_names` (text[], nullable) - Array of alternative names for case-insensitive matching
  - `sequence_order` (integer)
  - `created_at` (timestamptz)
  - **UNIQUE** `(version_id, fixture_name)`
- **RLS**: dev, master_technician, assistant, estimator (full CRUD)
- **Migrations**: `create_takeoff_book_entries.sql`, `add_takeoff_book_entries_alias_names.sql`

##### `public.takeoff_book_entry_items`
- **Purpose**: Multiple (Template, Stage) pairs per takeoff entry
- **Key Fields**:
  - `id` (uuid, PK)
  - `entry_id` (uuid, FK → `takeoff_book_entries.id` ON DELETE CASCADE)
  - `template_id` (uuid, FK → `material_templates.id` ON DELETE CASCADE)
  - `stage` (text, required) - 'Rough In', 'Top Out', 'Trim Set'
  - `created_at` (timestamptz)
- **RLS**: dev, master_technician, assistant, estimator (full CRUD)
- **Migrations**: `add_takeoff_book_entry_items.sql`

#### Labor Book Tables

**Purpose**: Standardized labor hours for fixtures across plumbing stages

##### `public.labor_book_versions`
- **Key Fields**:
  - `id` (uuid, PK)
  - `name` (text, required)
  - `service_type_id`, `is_robot` (the trade's one book since v2.3596 — the 🤖 Robot Default the robot seeds and people correct; the human books folded into it)
  - `archived_at` (timestamptz, nullable; v2.3596) - a folded human book, hidden from every picker
  - `proposed_multiplier` / `proposed_by` / `proposed_at` / `proposed_note` (v2.3596) - an estimator's calibration proposal until a leader confirms it (v2.3597)
  - `created_at` (timestamptz)
- **RLS**: dev, master_technician, assistant, estimator (full CRUD); the UI gate is `laborBookRights` (v2.3597 — nobody names or deletes a book any more)
- **Migrations**: `create_labor_book_versions_and_entries.sql`, `20260830180000_robot_books.sql`, `20260919014218_fold_labor_books_into_robot.sql`

##### `public.labor_book_entries`
- **Key Fields**:
  - `id` (uuid, PK)
  - `version_id` (uuid, FK → `labor_book_versions.id` ON DELETE CASCADE)
  - `fixture_type_id` (uuid, FK → `fixture_types.id` ON DELETE CASCADE)
  - `alias_names` (text[], nullable) - Array of alternative names for matching
  - `rough_in_hrs` (numeric(10,2), required)
  - `top_out_hrs` (numeric(10,2), required)
  - `trim_set_hrs` (numeric(10,2), required)
  - `unit` (text, `each` | `per_100ft`, default `each`; v2.3291) - footage entries carry hours per 100 ft
  - `kind` (text, `fixture` | `task`, default `fixture`; v2.3291) - a task is fixed hours for the line
  - `origin` (text, `robot` | `human`; v2.3596), `robot_rough_in_hrs` / `robot_top_out_hrs` / `robot_trim_set_hrs` (the robot's own numbers, kept under a human override), `set_by` (FK users) / `set_at` / `set_note` (who last set the hours by hand and why) - the *Hours from* chip; the BEFORE trigger `labor_book_entries_provenance` stamps a person's change and keeps a twin's write from replacing it
  - `sequence_order` (integer)
  - `created_at` (timestamptz)
  - **UNIQUE** `(version_id, fixture_type_id)`
- **RLS**: dev, master_technician, assistant, estimator (full CRUD)
- **Entry Creation**: Input field with autocomplete; auto-creates fixture types if they don't exist; *Reads as* and *Hours are per* selects (v2.3291)
- **Migrations**: `create_labor_book_versions_and_entries.sql`, `add_labor_book_entries_alias_names.sql`, `20260911161857_labor_rows_kind_unit_source.sql`, `20260919014218_fold_labor_books_into_robot.sql`

#### Price Book Tables

**Purpose**: Standardized pricing for fixtures across plumbing stages

##### `public.price_book_versions`
- **Key Fields**:
  - `id` (uuid, PK)
  - `name` (text, **unique**, required) - Unique constraint ensures no duplicate version names
  - `created_at` (timestamptz)
- **RLS**: dev, master_technician, assistant, estimator (full CRUD)
- **Migrations**: `create_price_book_versions_and_entries.sql`, `add_unique_constraint_to_price_book_versions.sql`

##### `public.price_book_entries`
- **Key Fields**:
  - `id` (uuid, PK)
  - `version_id` (uuid, FK → `price_book_versions.id` ON DELETE CASCADE)
  - `fixture_type_id` (uuid, FK → `fixture_types.id` ON DELETE CASCADE)
  - `rough_in_price` (numeric(10,2), required)
  - `top_out_price` (numeric(10,2), required)
  - `trim_set_price` (numeric(10,2), required)
  - `total_price` (numeric(10,2), required)
  - `sequence_order` (integer)
  - `created_at` (timestamptz)
  - **UNIQUE** `(version_id, fixture_type_id)`
- **RLS**: dev, master_technician, assistant, estimator (full CRUD)
- **Entry Creation**: Input field with autocomplete; auto-creates fixture types if they don't exist
- **Migrations**: `create_price_book_versions_and_entries.sql`

##### `public.bid_pricing_assignments`
- **Purpose**: Persist fixture-to-price-book-entry assignments for margin analysis
- **Key Fields**:
  - `id` (uuid, PK)
  - `bid_id` (uuid, FK → `bids.id` ON DELETE CASCADE)
  - `count_row_id` (uuid, FK → `bids_count_rows.id` ON DELETE CASCADE)
  - `price_book_entry_id` (uuid, FK → `price_book_entries.id` ON DELETE CASCADE)
  - `price_book_version_id` (uuid, FK → `price_book_versions.id` ON DELETE CASCADE)
  - `is_fixed_price` (boolean, default: false) - When true, revenue = price (ignores count)
  - `created_at` (timestamptz)
  - **UNIQUE** `(bid_id, count_row_id)`
- **RLS**: Access controlled via bid access policies
- **Fixed Price Feature**: Allows flat-rate pricing without count multiplication (useful for permits, delivery fees)
- **Migrations**: `create_bid_pricing_assignments.sql`, `add_fixed_price_to_pricing_assignments.sql`

##### `public.counts_fixture_groups`
- **Purpose**: Configurable quick-select groups for adding count rows in Bids (Counts tab)
- **Key Fields**:
  - `id` (uuid, PK)
  - `service_type_id` (uuid, FK → `service_types.id` ON DELETE CASCADE)
  - `label` (text, required) - Group label (e.g., "Bathrooms", "Kitchen")
  - `sequence_order` (integer)
  - `created_at` (timestamptz)
- **RLS**: All authenticated users can read; devs and, since v2.6764, estimators insert/update/delete
- **Migrations**: `create_counts_fixture_groups.sql`
- **Usage**: Managed in Settings → Counts Quick-adds; used by NewCountRow in Bids to populate fixture quick-add buttons per service type

##### `public.counts_fixture_group_items`
- **Purpose**: Individual fixtures within a quick-add group
- **Key Fields**:
  - `id` (uuid, PK)
  - `group_id` (uuid, FK → `counts_fixture_groups.id` ON DELETE CASCADE)
  - `name` (text, required) - Fixture name (e.g., "1/2 Bath", "Kitchen Sink")
  - `sequence_order` (integer)
  - `created_at` (timestamptz)
- **RLS**: All authenticated users can read; devs and, since v2.6764, estimators insert/update/delete
- **Migrations**: `create_counts_fixture_groups.sql`

### Jobs Ledger Family (summary)

The jobs pipeline postdates the schema sections above; its column semantics are summarized here (their one schema home). Behavior lives in [JOBS_TABS_ARCHITECTURE.md](./JOBS_TABS_ARCHITECTURE.md), [BILLING_FLOWS.md](./BILLING_FLOWS.md), and [GLOSSARY.md](./GLOSSARY.md).

#### `public.jobs_ledger`
- One row per job; `status` runs waiting → working → ready_to_bill → billed → paid via the `update_job_status` RPC. A forward move by the office on the Pipeline to Working, Ready to Bill or Billed opens **Tell the customer** over the board while the homeowner flow's step is set to Asks in Settings → Flows (v2.5627, punch list #123; `tellCustomer/moveOffer.ts`, `JobsStagesTab`'s `askAfterMove` on the move hook's `followMovedJob` notice; a move back asks nothing).
- Every status change is audited in `job_status_events` (single-writer trigger since v2.1435).
- `revenue` is the canonical job total; `payments_made` is a trigger-maintained cache of payment rows. A lien claim is not `revenue − payments_made`: since v2.4969 every lien reader takes `lien_billed_open()`, what the sent bills still owe, under the payment rule since v2.5093 ([`20261010024000_lien_claim_follows_the_rule.md`](./migrations/20261010024000_lien_claim_follows_the_rule.md)) ([`20261009150000_lien_claim_is_billed.md`](./migrations/20261009150000_lien_claim_is_billed.md)).
- `hcp_number` and `click_number` combine into the effective job number (HCP wins when both are set). `prior_numbers text[]` (v2.6226, `docs/migrations/20261031020000_job_prior_numbers.md`) keeps the numbers a job answered to before (`'HCP 550'`, `'C# 543'`): `migrate_job_ledger_costs_and_delete` fills it from a combined-away source and, since v2.8570, the dev seat's `plan_job_update` adds a number the job itself gave up (the Edit Job form does not), `search_jobs_ledger` matches it so every picker finds a job by an old number, the Pipeline's number chip carries them in its title and the Development page's job line ends *also 550 · 549* (`src/lib/jobs/priorNumbers.ts`; guide *combine duplicate jobs*).
- `last_work_date` is trigger-maintained from approved clock sessions; the manual `last_bill_date` column was retired in v2.1154 (nothing reads or writes it).
- `collections_at` / `collections_by` / `collections_note` — the ordinary billed route uses `set_job_collections_flag`. Edit Job also supports explicit lien and dispute reviews at any stage through `job_collections_resolution` and `collections_process`. Payment clears the process. See the rules in [BILLING_FLOWS.md](./BILLING_FLOWS.md) → *Collections*, the term in [GLOSSARY.md](./GLOSSARY.md) → *Collections*.
- `uncollectible_at` / `uncollectible_by` / `uncollectible_reason` (v2.4782) — the Uncollectible mark on a Collections job: `set_job_uncollectible` with a required reason; in no owed total (v2.4784), off the Lien desk (v2.4788), the stamped band under Collections (v2.4792); the term in [GLOSSARY.md](./GLOSSARY.md) → *Collections*.
- `kind` (v2.6329, punch list #238, `docs/migrations/20261102043000_job_kind.md`) — the job's own kind, `service` or `project`, nullable: the office's press on the New Job / Edit Job **Kind** control, or a price New Job saw before any work that no other signal keeps, which `src/lib/jobs/jobKind.ts` reads before the signals (`billing_only`, a price before any work, `bid_id` / `project_id`, Stage Plan rows, an HCP number); the chip beside the job window's name and on every Pipeline row, the ⋯ menu's kind filter; the term in [GLOSSARY.md](./GLOSSARY.md) → *Job kind*.
- `billing_only` (v2.4958) — a job that only carries bills (GC mode's billing job). Triggers refuse it on `clock_sessions`, `job_schedule_blocks` and `jobs_ledger_team_members`, `search_jobs_ledger` leaves it out unless `include_billing_only`, and the crew lists and Pipeline's Working column leave it out (v2.4972); see [BILLING_FLOWS.md](./BILLING_FLOWS.md#billing-only-jobs-v24958).
- FKs: `customer_id` (required before billing), `gc_customer_id` (optional GC link), `development_id` (optional job grouping), `project_id` (job's `master_user_id` synced to project owner), `service_type_id`. The two `customers` FKs make bare embeds ambiguous — always name the FK (PGRST201).
- Link columns: `google_drive_link` (customer files), `job_pictures_link`, `job_plans_link`.

#### Child tables
- `job_places` · `job_containers` · `job_container_moves` · `job_material_movements` · `job_box_photos` (v2.6039, punch list #209, `docs/migrations/20261029010000_materials_on_site.md`) — what is in the cages and boxes a crew leaves on a big job site, as a ledger of movements: a container stands in a place, every delivery, move, use, return, count or Can't find is one append-only row, on hand is the sum and a count resets a line. `job_containers.code` (generated, the id's first eight hex characters) is the short address a label's QR carries (`prts.co/b/<code>` → `/b/:code`, a route outside the sign-in since v2.6797: signed out it is the public box page `box-read` answers: the box's name and how to reach the office, and since v2.7379 nothing of what is inside, never the job or a name). Gate: `on_site_can_touch_job(job_id)` (see `ACCESS_CONTROL.md`). `created_by` on a new container or place is filled from `auth.uid()` by the `BEFORE INSERT` trigger `on_site_fill_created_by` (v2.6456, `docs/migrations/20261103143000_on_site_small_fixes.md`). An agent writes the same presses through the dev MCP's `dev_on_site_write` (v2.6367, `SECURITY INVOKER`, `docs/migrations/20261102100000_dev_on_site_write.md`) and reads the job through `read_on_site`; a whole job's rows counted under the wrong job move to the right one through `on_site_carry_job` alone, behind the dev seat's `dev_on_site_move_job` (v2.6808, `docs/migrations/20261109160000_on_site_move_job.md`), the office's `on_site_move_job` for the roles that may combine two jobs (v2.7305, `docs/migrations/20261115040000_on_site_move_job_office.md`) and the whole-job combine, and a new ledger row or box photo takes its container's job. The later tables: `sticker_runs`, `box_stickers`, `box_sticker_events` and `job_container_names` (v2.7072, `docs/migrations/20261113020000_box_stickers.md`), `on_site_part_ties` (v2.7076, `docs/migrations/20261113040000_on_site_part_ties.md`), `on_site_prices` (v2.7159, `docs/migrations/20261113160000_on_site_prices.md`; the source `book` since v2.7216, `20261113233000`) and `job_part_renames` (v2.7212, `docs/migrations/20261113230000_on_site_part_renames.md`, the one update of a ledger row, its typed name, by the row's triggers); since v2.7240 `job_material_movements.recorded_at` and the triggers that say which columns a teammate may change (`docs/migrations/20261114013000_on_site_teammate_guards.md`); the dev seat's `dev_on_site_rename` (v2.7241, `docs/migrations/20261114050000_dev_on_site_rename.md`); since v2.7265 a move or a combine carries a job's part renames, sticker runs and own ties and prices too (`docs/migrations/20261114070000_on_site_carry_job_renames_ties_prices_runs.md`); the box name rule, the trigger `job_containers_name_rule` with `on_site_next_box_name` (v2.7276, `docs/migrations/20261114100000_box_name_rule.md`); `sticker_runs.names` and `box_stickers.box_name`, a run that names its boxes (v2.7312, `docs/migrations/20261115050000_sticker_run_names.md`); `job_containers.description`, a person's words for what is in a box (v2.7354, `docs/migrations/20261115210000_box_line.md`); `place_sticker_range`, a range of named stickers put on their boxes in one call (v2.7406, `docs/migrations/20261116153000_place_sticker_range.md`); the surface's map is `docs/MATERIALS_ON_SITE_ARCHITECTURE.md`.
- `stage_checklist_templates` · `stage_checklist_answers` (v2.6077, punch list #164, `docs/migrations/20261029210000_stage_checklists.md`); since v2.6563 (punch list #237 PR 2, `docs/migrations/20261106040000_stage_checklist_signature.md`) a template carries `needs_signature` and an answer the six signature columns (`signed_at`, `signed_by`, `signer_printed_name`, `signer_signature_mode`, `signer_signature_storage_path`, `signed_answer_hash`), the void (`voided_at`, `voided_by`, `voided_by_name`, `void_why`) and one live row per stage and question (`stage_checklist_answers_live_idx`); `stage_checklist_records` (v2.6571, PR 3, `docs/migrations/20261106050000_stage_checklist_records.md`): one row per job stage and version, `record_id` `CL-<job number>-<n>` counted per job, `state` filed · amended, `filed_at` the last answer's stamp, the `snapshot`, the counts, the amend stamp and reason, and the PDF's name, Drive id and standing, written only by `stage_checklist_record_settle` and `amend_stage_checklist_record`; `retired_why` and `retired_by_name` on a company template taken off (v2.6581, PR 4, `docs/migrations/20261106130000_stage_checklist_company_authoring.md`). The rules in [GLOSSARY.md](./GLOSSARY.md) → *Stage checklist items*.
- `job_expected_hours` (v2.6321, punch list #242, `docs/migrations/20261102041411_job_expected_hours.md`) — the leader's or the office's expected hours for a project, set in the open: one row per change, append-only (`hours`, `from_hours`, `set_by` + `set_by_name`, `set_at`, `why`, `cleared_at` + `cleared_by` + `cleared_by_name`); the row with no `cleared_at` is the target the Projects board and the superintendent's phone read, written only through `set_job_expected_hours` / `clear_job_expected_hours`. Never touches `job_budgets`. Gates: [ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → *Expected hours*.
- `report_photos` (v2.6083, punch list #189 PR 5b, `docs/migrations/20261029220000_report_photos.md`) — one row per shot taken on the camera-first Leave report: the job, the report once saved (`report_id`, null while the form is open), the stage it shows (`fixture_id`), the caption it is named by, the sizes before and after the shrink, where it waits (`storage_path` in the `report-photos` bucket) and where it landed (`drive_file_id`, `filed_at`) or why not (`fail_why`, read on the report card as *not in Drive yet*). The words and the sweep in [GLOSSARY.md](./GLOSSARY.md) → *Report photos*. Gates: [ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → *Report photos*. — a checklist per stage: the office's questions for Rough In, Top Out and Trim Set, and the crew's answers on each job's stage (`fixture_id`), with the photo a question asks for waiting in the `stage-checklist-photos` bucket until the photo sweep files it in Drive, or named by `report_photo_id` when a field report's photo answers it (v2.6219, `docs/migrations/20261031150000_checklist_answer_report_photo.md`). The kind is read from the stage's name; the strict rule and the words in [GLOSSARY.md](./GLOSSARY.md) → *Stage checklist*. Gates: everyone signed in reads the questions, the office writes them; a job's answers go by `can_report_stage_progress(job_id)` (see `ACCESS_CONTROL.md`).
- `stage_checklist_templates`, items on the job (v2.6328, punch list #237 PR 1, `docs/migrations/20261102050000_stage_checklist_job_items.md`): a row with `job_id` and `fixture_id` is an item added for one job's stage by whoever authors on the job (since v2.6347 the estimator on a job they priced too, `stage_checklist_may_author`), `created_by_name` the adder's name and `retired_by` who took it off; the trigger `stage_checklist_templates_stage_on_job` holds the stage to the job. `plan_sheet` and `why` (v2.6347, punch list #237 PR 1b, `docs/migrations/20261102084500_stage_checklist_skips_and_authors.md`) are what the add box takes beside the words; `promoted_from` on a company row names the job item it was added to the company's list from (`promote_stage_checklist_item`, which since v2.6494 marks its retire so an open stage check on the item closes as *Added to the company's list*); `reorder_stage_checklist_items` writes `sort_order` for a stage's own checks; the trigger `stage_checklist_templates_adder_only_retires` holds an adder to the retire's own columns, and since v2.6494 `stage_checklist_templates_close_stage_check` closes an open stage check sent to Dispatch when the item is taken off, as `stage_checklist_answers_close_stage_check` and `stage_checklist_skips_close_stage_check` do on an answer and a skip (the Glossary's **Stage check (to Dispatch)**).
- `stage_checklist_skips` (v2.6347): a company question left off one job's stage: the job, the stage (`fixture_id`), the question, `why`, `skipped_by` and `skipped_by_name`, `skipped_at`; `put_back_at` and `put_back_by` close the row, which stays. One live row per stage and question (`stage_checklist_skips_one_live_idx`); a trigger holds the stage to the job and the question to a live company row.
- `jobs_ledger_fixtures` — Specific Work lines: `name`, `count`, optional `line_unit_price`, optional `line_description` (scope text for that row's Stripe invoice line), `sequence_order`. Stage Plan (v2.3083): `stage_kind` (`order` / `any` / NULL = plain; default `any`) and `shared_with_gc` (the eye) — the line item is the stage; see GLOSSARY → Stage kind / Draw / The eye. A job opened from a won bid can take its stage lines at the win (punch list #397, `src/lib/bids/jobStagesFromBid.ts`).
- `jobs_ledger_invoices` — billing lines; `is_primary_rtb_bundle` marks the primary remainder from `ensure_single_ready_to_bill_invoice_for_job`; Stripe rows carry `stripe_invoice_id` / `hosted_invoice_url`; external sends record `external_send_channel`.
- `jobs_ledger_payments` — payments; nullable `invoice_id` ties a payment to one invoice line (whole-job payments leave it null).
- `jobs_ledger_materials` / `jobs_ledger_team_members` — job material-cost rows; assigned team (read by the dashboard RPCs).
- `jobs_ledger_thread_notes` — append-only per-job thread; the `jobs_ledger_thread_note_stats` RPC feeds board previews.
- `day_book_queue_snapshots` (v2.3736) — what a dev or controller's Dashboard counted as still waiting on a day (`kind` ∈ deposits · contracts · billing, `n`, `taken_at`, `taken_by`; PK `(day, kind)`, the last look of the day wins), written by `record_day_book_queue(p_day, p_counts)` (dev · controller) from the Needs You card's own figures and, since v2.3801, the Ready to Bill stage's count (`billing`), read by the Day book's queue beside the approvals it reconstructs. RLS select: dev, controller; no client insert.
- `schedule_block_events` (v2.3726) — the schedule's ledger: one row per `job_schedule_blocks` add / move / reassign / remove (`change`, `old` / `new` window + assignee, `block_id`, `job_id`, `bid_id`, `assignee_user_id`, `work_date`), stamped `actor_user_id = auth.uid()` by SECURITY DEFINER triggers (`job_schedule_blocks_to_ledger`); NULL actor = a service-role or backfill write. RLS select: dev, payroll access, or your own rows; no client insert. Read by the Day book's *Updated the schedule* line.
- `job_schedule_blocks` — dispatch windows per assignee and `work_date` (4:00–20:00 Central, 30-minute minimum); `shared_block_group_id` ties linked legs so time/note stay in sync; jobs only (no `bid_id`).


### Foreign Key Relationships
```
users (id)
  ├── customers.master_user_id
  ├── people.master_user_id
  ├── projects.master_user_id
  ├── master_assistants.master_id
  ├── master_assistants.assistant_id
  ├── master_shares.sharing_master_id
  └── master_shares.viewing_master_id

customers (id)
  ├── projects.customer_id
  └── bids.customer_id

projects (id)
  ├── project_workflows.project_id
  ├── project_superintendents.project_id
  └── jobs_ledger.project_id

project_workflows (id)
  └── project_workflow_steps.workflow_id

workflow_templates (id)
  ├── project_workflows.template_id
  └── workflow_template_steps.template_id

workflow_template_steps (id)
  └── project_workflow_steps.template_step_id

users (id)
  └── step_subscriptions.user_id

project_workflow_steps (id)
  ├── step_subscriptions.step_id
  ├── project_workflow_step_actions.step_id
  └── workflow_step_line_items.step_id

project_workflows (id)
  └── workflow_projections.workflow_id

users (id)
  ├── purchase_orders.created_by
  ├── purchase_orders.notes_added_by
  └── material_part_price_history.changed_by

supply_houses (id)
  ├── material_part_prices.supply_house_id
  └── material_part_price_history.supply_house_id

material_parts (id)
  ├── material_part_prices.part_id
  ├── material_part_price_history.part_id
  ├── material_template_items.part_id
  └── purchase_order_items.part_id

material_templates (id)
  ├── material_template_items.template_id
  └── material_template_items.nested_template_id

purchase_orders (id)
  ├── purchase_order_items.purchase_order_id
  └── workflow_step_line_items.purchase_order_id (ON DELETE SET NULL)

bids_gc_builders (id)
  └── bids.gc_builder_id (ON DELETE SET NULL)

users (id)
  ├── bids_gc_builders.created_by
  ├── bids.created_by
  └── bids.estimator_id (ON DELETE SET NULL)

takeoff_book_versions (id)
  ├── takeoff_book_entries.version_id (ON DELETE CASCADE)
  └── bids.selected_takeoff_book_version_id (ON DELETE SET NULL)

takeoff_book_entries (id)
  └── takeoff_book_entry_items.entry_id (ON DELETE CASCADE)

material_templates (id)
  └── takeoff_book_entry_items.template_id (ON DELETE CASCADE)

labor_book_versions (id)
  ├── labor_book_entries.version_id (ON DELETE CASCADE)
  └── bids.selected_labor_book_version_id (ON DELETE SET NULL)

price_book_versions (id)
  ├── price_book_entries.version_id (ON DELETE CASCADE)
  └── bids.selected_price_book_version_id (ON DELETE SET NULL)

bids (id)
  ├── bids_count_rows.bid_id (ON DELETE CASCADE)
  ├── bids_submission_entries.bid_id (ON DELETE CASCADE)
  ├── cost_estimates.bid_id (ON DELETE CASCADE)
  └── bid_pricing_assignments.bid_id (ON DELETE CASCADE)

cost_estimates (id)
  └── cost_estimate_labor_rows.cost_estimate_id (ON DELETE CASCADE)

bids_count_rows (id)
  └── bid_pricing_assignments.count_row_id (ON DELETE CASCADE)

price_book_entries (id)
  └── bid_pricing_assignments.price_book_entry_id (ON DELETE CASCADE)

service_types (id)
  └── counts_fixture_groups.service_type_id (ON DELETE CASCADE)

counts_fixture_groups (id)
  └── counts_fixture_group_items.group_id (ON DELETE CASCADE)
```

**Important**: When deleting, respect foreign key order:
1. `step_subscriptions` (references steps)
2. `project_workflow_step_actions` (references steps)
3. `workflow_step_line_items` (references steps)
4. `purchase_order_items` (references purchase_orders and parts)
5. `material_template_items` (references templates and parts)
6. `material_part_price_history` (references parts and supply_houses)
7. `material_part_prices` (references parts and supply_houses)
8. `project_workflow_steps` (references workflows)
9. `project_workflows` (references projects)
10. `purchase_orders` (references users)
11. `material_templates` (no dependencies)
12. `material_parts` (no dependencies)
13. `supply_houses` (no dependencies)
14. `counts_fixture_group_items` (references counts_fixture_groups)
15. `counts_fixture_groups` (references service_types)
16. `bids_count_rows` (references bids)
17. `bids_submission_entries` (references bids)
18. `bids` (references customers, users, bids_gc_builders)
19. `bids_gc_builders` (references users)
20. `projects` (references customers)
21. `customers` (references users)

---

## Authentication & Authorization

### Authentication Flow
1. User signs in via `SignIn.tsx` (accounts are created by invitation — `invite-user` → `/accept-invite` — or by a dev via `create-user`; the self-service `/sign-up` page was removed in v2.2837)
2. Supabase Auth handles email/password authentication, the emailed sign-in link the page offers after two failed tries and, while the project's Google provider is on, **Continue with Google** (v2.8670; [`ACCESS_CONTROL.md`](./ACCESS_CONTROL.md) says why it opens the same account)
3. `handle_new_user()` trigger creates `public.users` record
4. `useAuth()` hook provides current user state
5. `ProtectedRoute` redirects unauthenticated users to `/sign-in`, keeping the page they asked for, which `SignInRoute` opens after the sign-in (v2.7182; a path on this site, good for an hour — `src/lib/signInReturnAddress.ts`)

### Password Management
- **Password Reset (Forgot Password)**:
  - Not linked from the sign-in page (the owner's call, v2.2330): recovery goes through the office, and after two failed tries the page offers an emailed sign-in link
  - Route: `/reset-password` - Request password reset email
  - Route: `/reset-password-confirm` - Set new password after clicking email link
  - Uses `supabase.auth.resetPasswordForEmail()` to send reset email
  - Uses `supabase.auth.updateUser()` to set new password
- **Change Password**:
  - Available in Settings page for all authenticated users
  - Requires current password verification
  - Validates new password (minimum 6 characters, must match confirmation)
  - Uses `supabase.auth.updateUser()` to update password

### User Roles

**[ACCESS_CONTROL.md](./ACCESS_CONTROL.md) is authoritative for role permissions** — full per-role sections, the page-access matrix, feature matrices, and redirection rules. The per-role detail that used to live here had drifted (it predated estimator access to `/customers`, the controller role, and more); do not re-add it. One-line orientation:

- `dev` — full access; user management, impersonation, templates. `claim_dev_with_code` is break-glass only since v2.706 (refused while a usable dev exists; attempts audited in `claim_dev_attempts`).
- `master_technician` — owns customers/projects; adopts assistants and shares with other masters (Settings → People & accounts).
- `assistant` — assistant-level access to adopting masters' data; no financial totals.
- `controller` — assistant-like plus `has_payroll_access()` (costs without pay admin).
- `subcontractor` — assigned stages/jobs only.
- `helpers` — subcontractor-like; cannot send jobs to billing.
- `estimator` — bids/materials/estimates specialist; optional per-service-type restriction (`estimator_service_type_ids`); since v2.5646 (punch list #129) one of **the job's people** on a job opened from their bid (`is_job_people`: the office, the job's account manager, the bid's estimator or account manager), who write down and read the customer's word on paying (§6) and read the job's money through the won bid (§13), never a `jobs_ledger` row.
- `primary`, `superintendent` — field-leadership roles; see their ACCESS_CONTROL.md sections (since v2.5655 the SECURITY DEFINER paid verbs hold a primary to the job's people's jobs too, the ones they account-manage or sold).

Prefer capability helpers (`is_dev()`, `is_assistant()`, `has_payroll_access()`) over per-role checks — see [ADDING_A_NEW_ROLE.md](./ADDING_A_NEW_ROLE.md).

### Row Level Security (RLS) Patterns

#### Common Pattern: Master-Assistant Adoption and Master Sharing
Policies check if user owns the resource OR a master who owns it has adopted them OR a master who owns it has shared with them:
```sql
master_user_id = auth.uid()  -- User owns it
OR EXISTS (
  SELECT 1 FROM public.users 
  WHERE id = auth.uid() 
  AND role IN ('dev', 'master_technician')  -- User is a master/dev
)
OR EXISTS (
  SELECT 1 FROM public.master_assistants
  WHERE master_id = master_user_id
  AND assistant_id = auth.uid()  -- A master who owns it has adopted this assistant
)
OR EXISTS (
  SELECT 1 FROM public.master_shares
  WHERE sharing_master_id = master_user_id
  AND viewing_master_id = auth.uid()  -- A master who owns it has shared with this master
)
```

**Note**: Shared masters receive assistant-level access (can see but not modify, cannot see financial totals).

This pattern is used in:
- `customers` table: Assistants can see customers from masters who adopted them
- `projects` table: Assistants can see projects from masters who adopted them

#### Owner-Only Operations
```sql
EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'dev')
```

#### User's Own Data
```sql
user_id = auth.uid()
```

### Impersonation Flow
1. Dev/Master/Assistant clicks "imitate" button (Settings or People → Users)
2. Frontend calls `login-as-user` Edge Function with `redirectTo`:
   - **Settings**: `http://localhost:5173/dashboard` (for local dev)
   - **People → Users**: `https://pipetooling.com/dashboard` (for production)
3. Edge Function records the imitation in `user_imitations` (v2.6290: it opens none it cannot record, and My email refuses the session it opens), then generates magic link for target user
4. Frontend stores original session in `localStorage` (key: `'impersonation_original'`) so it survives reloads
5. Browser redirects to magic link URL with tokens in hash
6. AuthHandler component processes tokens and sets session
7. User is redirected to dashboard as the target user
8. **Restore session**: **[`Layout.tsx`](../src/components/Layout.tsx)** (desktop nav, not mobile) shows a short **Back** button with **`title="Back to my account"`** and an **`aria-label`** that names returning to the original signed-in account; **[`Settings.tsx`](../src/pages/Settings.tsx)** impersonation banner uses the full label **Back to my Account**. Both call **`leaveViewAsHere`** (`impersonationExit.ts`): **`setSession`** with the stored tokens, then **`impersonation_original`** cleared; a swap that is refused signs this browser out and lands on the sign-in page.

**Restrictions**:
- No one can impersonate a dev
- Assistants cannot impersonate masters (assistants may impersonate assistants, subcontractors, estimators)

**Production (pipetooling.com)**: For imitate to work on production, configure Supabase Auth:
- **Authentication** → **URL Configuration**
- **Site URL**: Set to production URL (e.g. `https://pipetooling.com`)
- **Redirect URLs**: Add `https://pipetooling.com/**` and `http://localhost:5173/**`. Both are needed for Settings (localhost) and People (pipetooling.com) imitate flows.

**Back-button safeguards**: When impersonating, the app clears the magic-link hash from the URL immediately (before async work) to prevent back-button issues. A `pageshow` handler reloads on bfcache restore; a `popstate` handler redirects to dashboard when the user hits back.

---

## Key Features

One paragraph per surface: what it is, its main tables, and where the depth lives. **Do not add feature detail here** — per-version history belongs in [RECENT_FEATURES.md](./RECENT_FEATURES.md) (grep it) and per-surface mechanics belong in the linked specialist doc. Role gates for every surface: [ACCESS_CONTROL.md](./ACCESS_CONTROL.md).

### 1. Customer Management
`Customers.tsx` — customer list with search, create/edit (assistants and devs pick an owning master; masters own their own; estimators may create with a master assigned), Quick Fill paste-import, clickable contact/map icons, per-row lifetime value + "$ Top customers" sort (`?sort=value`, v2.1780), delete (master/dev only). Since v2.5767 a row's chips sit on two lines — what they have (projects, bids, open jobs, notes) over where the money stands (*owes $N*, the last touch, and **pays in ~30d** from `get_billed_customer_pay_speeds`, read once per list for the office roles, `lib/customers/customerRowPaysIn.ts` — the Pipeline's and the Bid Board's spread). Clicking a name opens the Customer Hub; the ✎ pencil opens the edit modal. Tables: `customers` (`contact_info` JSONB, `date_met`, `master_user_id` owner). History: grep RECENT_FEATURES.md for "customer".

### 1a. Customer Hub
`CustomerDetail.tsx` at `/customers/:id` (Customer Hub train, v2.1775–v2.1780) — the dedicated page per customer, tab in `?tab=`: **Profile** (money strip — lifetime value/open balance + aging/pays-in, with the **Pay calendar** line under it since v2.7024 (`PayCalendarLine` opens `PayCalendarModal` through `usePayCalendarModal`; the same line sits in the Customer Profile window)/estimates won — open-jobs panel, Activity feed of all job events with Money/Jobs/Notes filters), **Estimates**, **Jobs** (full history incl. paid, payment progress bars), **Invoices** (all `jobs_ledger_invoices` across their jobs with channel/status/aging and a reconciled lifetime footer). Read surface — mutations go through the existing Job Detail / Bill Customer / Pipeline flows, except the Profile tab's **Agreements** card (v2.4301, office roles): each signed paper filed for their jobs with the jobs it covers, *Change the jobs…*, *Take it off…* and *Add one* (GLOSSARY → **Signed paper for several jobs**), and since v2.8162 (punch list #403) the papers that are with the customer under *Papers with this customer*, which an estimator reads as a card of their own ([`PartyPapers.tsx`](../src/components/contracts/PartyPapers.tsx), as a supply house's window lists its own under **Papers**; GLOSSARY → **Party and signer**); for the office, the **Pays in kind** card (v2.6829, punch list #301; GLOSSARY → **In kind arrangement**); and, since v2.8302 (punch list #307) for the people who research permits, the **Permits** tab (`?tab=permits`, [`CustomerPermitsTab`](../src/components/customers/CustomerPermitsTab.tsx); which tabs a role has is `customerDetailTabs` in [`customerDetailTabs.ts`](../src/lib/customers/customerDetailTabs.ts), and a tab a role does not hold reads as Profile): the bid window's **What we can see about** panel from the customer's side (`BidGcPermits` with no current bid, this row read with every other customer row of the same keyed name), so the jobs priced for them with what the city shows on each address, then the names a city lists that are tied to this customer, with **Take back** and **Find their names on permits**, writing `builder_customer_answers`. The names were a card on Profile from v2.6886; a **Names on permits** line stands there now and opens the tab. The tab strip is one row that slides on a phone (`ScrollableTabStrip`). Merging a duplicate customer (Edit Customer, `merge_customers`, SECURITY DEFINER) carries every reference to the row that goes since v2.8324 (migration `20261123040000`): every foreign key to `customers`, read off the catalog, and the five references with none (a portal page view, a legal matter's `c:` payer key, a word ask's GCs, an open dispatch or estimator request's payload), where it once moved bids, jobs, estimates, projects, people and the call logs by name. Where two rows may not both hold a thing (a portal address, an active link, a week's statement mark) a rule says which stands and every dropped row is kept in `deleted_records_archive`; two rows that each hold a legal matter are refused; the window lists what moves and what each rule does before the merge ([`CustomerMergePlan`](../src/components/customers/CustomerMergePlan.tsx) over [`customerMergePlan.ts`](../src/lib/customers/customerMergePlan.ts)). Kernels: `src/lib/customers/` (`customerProfileStats`, `customerActivityFeed`, `customerInvoiceRows`, `customersListLcv` — all unit-tested); since v2.2862 the money rules inside them (open balance, lifetime billed, collected) are the shared bill-truth kernel `src/lib/billing/billTruth.ts`, so the Profile strip, the Invoices footer and the `/customers` chips agree with the Pipeline / Dashboard by construction (GLOSSARY → **Bill truth**). The quick-peek `CustomerProfileModal` (v2.1322) shares the same fetch + stats kernels; its **Timeline** view (v2.4813, punch list #97) draws the customer's whole story from `fetchCustomerTimeline` + `buildCustomerTimeline` and opens from the Pipeline (a customer's or GC's name, a search chip), this page's **Timeline** button and `?customerTimeline=<id>` (v2.4815; GLOSSARY → **Customer timeline**). The phone's **Customer summary sheet** ([`CustomerSummaryModal.tsx`](../src/components/dispatchMode/CustomerSummaryModal.tsx), opened over the list in [`DispatchModeCustomers.tsx`](../src/components/dispatchMode/DispatchModeCustomers.tsx) at `/dispatch-mode/customers` — the phone dock's Customers slot — and Job Mode's `/job-mode/customers`) is the hub's small sibling: the customer's name, every property with its `customer_addresses.note` in full (primary first; kernel `lib/customers/customerSummaryProperties.ts`, which also decides who gets the Edit door), tappable contacts, the billed line and the cross-job feed, with **Edit customer** (the app-wide editor, for the roles whose RLS updates customers) and **Open record** (this page) since v2.5831; since the same version this page's primary address shows its note beside it as the extras always did.
- `/developments/:id` - Development page: one site's bids and jobs as one unit in six looks (History, Jobs & bids — *Pieces* until v2.6206 — Money, Plans, Questions, and since v2.6371 Photos: the site's uploaded photos as one row scrolled sideways with a day tick, a job picker and the source chips, punch list #247; since v2.6373 the same photos are History lines by their own time, folded by job, person and hour, with a **Photos** chip), then Trips (v2.7661) and Schedule (v2.8006) at the strip's end on a site that has them, opened from the house line on a bid or a job and, since v2.6201 (the desk's rows) and v2.6204 (the phone's), from the development name on a Pipeline row (v2.6040; guide `see-everything-on-a-development`); History's composer folds behind **Write a line** with a searchable About (v2.6205), Jobs & bids shows a Costs column to a dev or a controller (v2.6215), Money has a second view, the **Scoreboard** (v2.6407, punch list #250: the site's nine totals as the column heads over a row per job, folded to Earned · Cost · Profit; dev and controller read all nine, a master or an assistant hours, days and earned (no Days for a master without payroll approval, since v2.6457; `ACCESS_CONTROL.md` → Development page); since v2.6457 an open job lists who put what in, each row filling Cost with a share bar, the viewer's rows gold; since v2.6467 a line under *Right now* names one job worth a look; since v2.6558 two chip rows above the board cut it by job, part of the site or person and window it to all time, this month or 90 days (`lib/developments/scoreboardCuts.ts`, both kept on the device per development; the window is offered only where the clock's days read, and the print stays whole-life); since v2.6534 **Print cost summary** under the board, for a dev or a controller, opens the board's figures and the rows behind them as a print page — the tiles, a row per job, who put it in, the parts by bucket and by payee, the supply invoices, the other charges with the estimates marked, what the card total leaves out — through `openHtmlPrintWindow`, `lib/developments/costSummaryPrint.ts`) and, for a dev or a controller alone, a third view, the **Timeline** (v2.6493, punch list #257: the Job Summary's cost chart over the whole site, every job's charges merged on one red line with the cash position in green, the tooltip naming the job behind each step, chips narrowing the chart to one or more jobs; since v2.6498 the overhead day share as the amber band on top of cost, true cost at its top edge; since v2.6499 value created on the opt-in right axis, every job's newest percent times its price summed, and **Print or save as PDF** under the chart, the chart's own SVG in a print window), the Plans look reads the site by part since v2.6302 (punch list #239: each part's current set, older sets folded, as-builts, the chips for parts with no set and jobs that follow no plans yet (a billing-only job or a service call is left out and named with its reason, v2.6351), + Part and + New set; the per-link memo line of v2.6207 went with the old card; each set's *What changed* line sits under its memo, v2.6356) and, since v2.7494 (punch list #367), by date in a second view: a chart of every drawing set on the date on its sheets, one lane per part, with the bids, the crews' days and the kept History lines on one axis, a dated list under it and a landscape print (`DevelopmentPlansByDate.tsx` over `lib/plans/plansByDate.ts`; the switch *By part* / *By date* is remembered per device; since v2.7499 every item of it opens a card with its details and the page's own presses, `PlansByDateItemCard.tsx` over `lib/plans/plansByDateCards.ts`; since v2.7500 a bid's promised schedule is a lane on it, typed as a start and an end on Edit Bid's Schedule row or in `BidScheduleSheet` from the bid's card, rules in `lib/bids/bidSchedule.ts`; since v2.7501 a set carries a sheet count, typed in `PlanSetForm` or from the set's card, and the view adds *Sheets in hand*) and Questions is two Ask presses over one table per lane (v2.6214); the Job window and the Bid window draw the record's own *Questions on this job* / *Questions on this bid* with **Ask the estimators** / **Ask Dispatch** (v2.6052, `RecordQuestions.tsx`); a confirm window before every pairing write and before **Put the N in** (v2.6051, v2.6046); an estimator reads it through `list_development_overview` with no money shown (v2.6053); the head's GC contact is set in a sheet that writes onto the site's bids (v2.6379, the Gray Fox spike). Since v2.6533 (punch list #268) the Jobs & bids look's head carries **Print the material location report** for the office roles: one Letter paper of every cage and box across the site's jobs, by job, by location or, since v2.7079, by part, printed to PDF (guide `print-the-material-location-report`). Since v2.7074 (punch list #330) the Jobs & bids head also offers **Open the site’s materials** to the office door: `/materials?tab=on-site&site=<id>`, every part across the site's jobs on one screen (`SiteMaterialsView.tsx` over `lib/materials/siteRollup.ts`; map in `MATERIALS_ON_SITE_ARCHITECTURE.md`).
  - **Trips**, a seventh look on a site that has a trip or is far from the shop (punch list #379, v2.7661): days at the site kept apart from the hours on its jobs → `GLOSSARY.md`, *Trip*.
  - **Change orders**, a look after Jobs & bids on a site that has a change order (punch list #491, v2.9549): every change order on the site's bids and jobs in one list, what needs a person first, since v2.9556 the GC desk's change orders on the site's jobs under **From the GC desk**, read only, and since v2.9579 where a change order on a job stands with its bills, with **Bill it** → `GLOSSARY.md`, *Change order (Estimates)*.

- **Development window** (v2.8766): the house line under a bid on the Bid Board, in the Bid window, in the Job window (v2.8782) and on a Pipeline row opens the development in a window over the page instead of leaving it, a read-first look with one press on to the page ([`DevelopmentWindow.tsx`](../src/components/developments/DevelopmentWindow.tsx), hosted by `DevelopmentWindowHost` in the Layout → `GLOSSARY.md`, *Development window*).
- On that page every blue job number that opens a job is a `JobChip`: resting the pointer on it floats a card with the job's full name, address and details from the rows the page read, keyboard focus or a phone's press and hold shows the same card, and the press still opens the job (v2.6353, `src/lib/developments/jobHoverCard.ts`; `GLOSSARY.md` → Development page).
- The History card's header carries a round **?** before its search box, *What the marks mean*, which opens the legend window: fifteen rows in the chips' own order, each a mark, a name and one line on what the line records, from the one table the feed's badges read too, so the list and the legend cannot drift (v2.6361, `src/lib/developments/historyLegend.ts`, `HistoryLegendWindow.tsx`; `GLOSSARY.md` → Development page).

### 2. Project Management
`Projects.tsx` — three tabs: **Overview** (project list with color-coded stage summary and card-rail pills linking jobs/bids/estimates), **Job History** (`?tab=job-history` — Gantt of working jobs from approved clock sessions, Expanded/Compact lane packing, per-day crew-count cells with a day-detail modal), and **Forecast** (`?tab=forecast` — forward-looking stage Gantt from `project_workflow_steps` scheduled + actual dates, Specific and All Steps sub-tabs, drag editing, `%` complete). Tables: `projects`, `project_workflows`, `project_workflow_steps`. Depth: [PROJECTS_FORECAST_TABS_ARCHITECTURE.md](./PROJECTS_FORECAST_TABS_ARCHITECTURE.md) (Forecast → Specific map); history: RECENT_FEATURES.md v2.548–v2.562.

A **GC project** (GC mode, `/gc`) is a `projects` row too, so it shows here for the office: tagged **GC** (the `gc_projects(project_id)` embed), and its row opens it on GC projects through `gcProjectHref` (`src/lib/gc/links.ts`), never on a workflow (v2.4846). Edit project's delete says it also takes the GC project's trades, scope lines, sets and questions.

### 3. Workflow Management
`Workflow.tsx` (~4.4k lines) at `/workflows/:projectId` — the stage-by-stage project interface: step cards with status actions (Set Start / Complete / Approve / Send Back / Re-open), roster-autocomplete assignment, expected dates + `%` complete (feeds Projects → Forecast), tech/office notes, line items with PO and supply-house-invoice links, projections-vs-ledger financials, per-step action ledger, and notification subscriptions. Tables: `project_workflow_steps`, `workflow_step_line_items`, `workflow_projections`, `project_workflow_step_actions`, `step_subscriptions`. Depth: [WORKFLOW_PAGE_ARCHITECTURE.md](./WORKFLOW_PAGE_ARCHITECTURE.md), [WORKFLOW_FEATURES.md](./WORKFLOW_FEATURES.md); per-role behavior: ACCESS_CONTROL.md.

Opening the page only reads (v2.7838): a project with no workflow draws an empty state, *No workflow on this project yet.*, and **Start a workflow** is the press that makes it, shown to the roles the insert policy admits, dev, master, assistant and controller (`workflowFindStep` and `canStartWorkflow`, `src/lib/workflow/workflowStart.ts`). A read that fails names what could not be loaded and then its reason (`workflowReadFailure`, `src/lib/workflow/workflowReadWords.ts`, v2.7887). A GC project gets no plumbing workflow: the finder (`findWorkflow` on the open, `ensureWorkflow` on the **Start a workflow** press, `useWorkflowStepsEngine.ts`) reads `gc_projects` with the workflows and, for a GC project, makes none and the page says where it lives (v2.4846). Before, any door into `/workflows/<id>` filed a GC project as a draft plumbing workflow on load.

### 4. Template System
`Templates.tsx` (the owner or a dev since v2.6763) — CRUD for workflow templates and their ordered steps; templates seed workflows at project creation. Tables: `workflow_templates`, `workflow_template_steps`.

### 5. People Roster
`People.tsx` — six group tabs with a second row of views (v2.2811; map in `src/lib/people/peopleTabGroups.ts`): **People** (Users · Subs · Person · Spending · Who's where · Utilization, v2.6708: each person's drawn week against the clock, `docs/GLOSSARY.md` → *Utilization*), **Pay** (Hours · Payroll `?tab=pay_stubs` · Offsets · Employment · Overhead), **Paperwork** (Contracts · Licenses (each teammate's logbook toward the next license, with its board printout and license edit, at `/logbook/:userId` since v2.6472, and shown to the teammate at `/my-logbook` since v2.6483) · Writeups · HR, the dev's **person file** since v2.6392: one Timeline of everything on record about a person, Evidence as dated records filed in Drive (or linked there, v2.6541; a counsel-only record kept in the app alone, v2.6554), the Documents — the summary and the narrative, edited in place since v2.6610, and the named documents beside them since v2.6614, punch list #277, since v2.6547 **By theme** (the record one theme at a time, once the catalog has a theme) and since v2.6543 **Matter** (the analysis for counsel on the person, drawn from the Legal desk's own pieces) and since v2.7107 **Case** (a case's open items by number and its log, punch list #315); `docs/HR_FILES.md`), **Fleet & Housing** (Vehicles, with the **Machines** board above the trucks since v2.6557, punch list #270: a machine is a `vehicles` row with `kind = machine`, its template by kind and size, its place a possession by job, its gauges, its label (`/m/:code` opens the check for any signed-in role that can read the machine, v2.9739) and its rental (Ours or Rental on **+ Add a machine** since v2.6586, `components/machines/RentalFields.tsx`; a rental booked before its agreement number shows the tech's photo of the paper on the card with **Type it off the photo** since v2.6580, punch list #271); `src/components/machines/MachinesSection.tsx` over `lib/machines/`; the templates by kind and size are edited at Settings → Jobs, bills and liens → **Machine templates** since v2.6561, `components/settings/MachineTemplatesSettingsCard.tsx` over `lib/machines/templatesIo.ts` · Housing), **Review** (Review · Scoreboard — since v2.6666 the superintendents against their baselines for a month, punch list #234 PR 4 · Scores — since v2.7325 the team's two numbers against the hurdle, the field's gross profit per paid hour and the estimators' gross profit won above the hurdle, punch list #360 PR 1, read on the server by the edge function `team-scores` since v2.7365, guide `read-the-team-scores`, [GLOSSARY.md](./GLOSSARY.md) → *Scores* · Day book, its one home since v2.9833 · Activity), **Feedback**. `?tab=<view key>` is unchanged; the group is derived from the view. **Spending** (`?tab=spending`, v2.4602, office roles) is card spend by person for a period, read through `list_card_charges_window` and added up by `lib/people/spendingRollup.ts` with the Job window's card rule. Tables: `people` (+`account_user_id`, the users row every record has since punch list #260, with or without a login), `people_pay_config`, `people_hours`, `people_crew_jobs` / `people_crew_bids`, `clock_sessions`, the `pay_stubs` family, `hours_reviewed`, `people_teams`. Identity is `person_id`-keyed; name text is legacy ([PERSON_IDENTITY_PLAN.md](./PERSON_IDENTITY_PLAN.md)). Depth: [PEOPLE_TABS_ARCHITECTURE.md](./PEOPLE_TABS_ARCHITECTURE.md) (page map), [PEOPLE_REVIEW_TAB_ARCHITECTURE.md](./PEOPLE_REVIEW_TAB_ARCHITECTURE.md), [PEOPLE_CONTRACTS_OVERHEAD_TABS_ARCHITECTURE.md](./PEOPLE_CONTRACTS_OVERHEAD_TABS_ARCHITECTURE.md), [SALARY_CLOCK_SESSIONS.md](./SALARY_CLOCK_SESSIONS.md) (salary semantics, 8/0 rule), [CREW_PNL_DATA_FLOW.md](./CREW_PNL_DATA_FLOW.md), [TIME_AND_ZONES.md](./TIME_AND_ZONES.md). The Person desk's **Hours & approvals** section carries the same **Hours statements** cards and press since v2.6097 (punch list #212, the job picked instead of the person; cards since v2.6428); the section is the Jobs page's (§6). The two rows of tabs are drawn by [`PeoplePageTabRows`](../src/components/people/PeoplePageTabRows.tsx) since v2.8288, and on every phone since v2.9895 each is one scrolling line (`lib/people/peopleTabRows.ts`), the page's title left to the top bar under the new phone layout and undrawn with it off (`GLOSSARY.md` → *New phone layout*, the one-line tab rows).

### 6. Jobs Page

`EstimatorJobs.tsx` is a separate estimator-only view at `/estimator-jobs` with a list of related jobs, next visit, per-person last work dates, shared notes and expiring Site access.
The office job window and Job Mode share `components/jobHandoff/Handoff.tsx` and retain their existing thread controls.

`Jobs.tsx` — the jobs pipeline. Tabs: Reports | **Pipeline** (the Stages board, default; since v2.5750 the stage bar's right end carries the Lien desk's gavel and the Legal Desk's scales (a link to `/legal-desk` since v2.5936, punch list #182) while Collections has rows (the gavel first since v2.5763; v2.5750 had put the scales first), and the ☰ Section tools menu a Collections row, and since v2.5990 the ⋯ tools menu a row under the Lien desk's (the board's one door on Mobile cards), for the collections roles, `JobsStagesJumpStrip.tsx`, `jobs/stagesSectionToolsMenu.ts`; the contract strip's **Their paper…** sheet, `jobs/TheirPaperSheet.tsx` (v2.6698, punch list #173: a GC's own form signed by us and not countersigned, recorded as it is with who signed, whether they rely on it and its key terms; the Contract window draws a band for it); the Legal desk itself, `jobs/legal/LegalDesk.tsx` on its page `/legal-desk` (`pages/LegalDeskPage.tsx`, punch list #182: a page since v2.5894, every door to it since v2.5936, `LegalDeskModal.tsx` with its window frame until v2.5941; on a phone the list, then one account at a time) (the header, the rail and the sheets; since v2.5852 its tabs draw from `legal/LegalDeskPacketTab.tsx` (since v2.6413, punch list #212 PR 4, the Evidence tab's *Proof the work happened* carries [`LegalEvidenceStatementsBand.tsx`](../src/components/jobs/legal/LegalEvidenceStatementsBand.tsx) under each job — its signed hours statements, **Ask <name>…** per worker, **Add to evidence** through `lib/legal/hoursStatementEvidence.ts`, and the gap jobs said as such; the packet's `evidence[].statements` / `workers` / `beforeTheApp` and the exhibit *Signed hours statements* come from `useLegalPacketData.ts`'s read of `hours_statements`), the With-the-firm panels from `legal/LegalDeskFirmPanels.tsx`, and the pills, doors, tables and styles they share from `legal/legalDeskShared.tsx`; since v2.5847 with **Run it in house…** for the office — stage `in_house`, an Offers log and questions for counsel open before any release, punch list #172), opens with six tabs since v2.5851 — Narrative · Account · Paper · Evidence · **With the firm** (Fees & steps until v2.5851) · **Timeline** (since v2.5800; since v2.5851 the one line, with the Record of contact as its **Said** lane and *What we did, in order* on its Did and Paper lanes, lane chips Said · Did · Paper · Planned, `timelineInLane`; the portal keeps its own Record of contact tab; since v2.5892 the line reads first and the composer is one collapsed **Add to the timeline** door after the lane chips, the day deciding plan or event and the nearest open deadline offered as one question, `legal/legalTimeline.ts`'s `composerKind` and `composerDeadlineSuggestion`); since v2.6210 (punch list #220) the office **swears a statement** from the Evidence tab's *Sworn statements* strip or the composer's **Swear a statement…**: `legal/LegalAffidavitWindow.tsx` drafts an affidavit before a notary or an unsworn declaration (who swears it from the roster or a typed witness, with the full name as on their ID since v2.6238, the day it is about, the county on the venue line from `app_settings.office_county`, the paragraphs, the record check beside the day from `useStatementRecordCheck`), saved as a kind `statement` entry on the Said lane through `legal_statement_add` / `_update` (migration `20261031040000`); since v2.6211 **Print ▾** in the window (and **Print** on the row) saves a changed draft first and opens the paper in a light frame inside the window with the three faces — the whole paper, the statement alone, the signing page alone — **Print** calling the frame's own print on every device and **Save as PDF** beside it, each print noted on the row through `legal_statement_print` (`LegalStatementPrintSheet.tsx`, `lib/legal/statementPrint.ts`); a declaration asks for the declarant's details at print time and never saves them; since v2.6212 **File the signed copy…** (`LegalStatementFilePanel.tsx`) takes the scan through `addLegalMatterDocument` onto Evidence on the signing day and marks the statement signed through `legal_statement_sign` (the incident day confirmed, *as printed* or *changed by hand*, whose paper), the Timeline row opening the scan and landing on Evidence, the Evidence row's ⋯ offering *The statement on the Timeline*; since v2.6276 (punch list #230 PR 5) the Evidence tab's **From the job's messages…** (`legal/LegalEvidenceFromMessagesWindow.tsx` over `lib/legal/evidenceFromMessages.ts` and `evidenceFromMessagesIo.ts`) puts the email conversations on the account's jobs and their bids, and the app's own sends, on the matter as one `.eml` per email through the same `addLegalMatterDocument`, each row naming its Messages line (`legal_matter_documents.source_message_id`) and opening it from its ⋯ as *The line in Messages*; since v2.6213 a new statement may **start from the business-records form** (Tex. R. Evid. 902(10)(B), `lib/legal/businessRecords.ts`: the standing, the page count and the Evidence rows picked rewrite the rule's six paragraphs until edited by hand); kernel `lib/legal/affidavitPaper.ts`, guide *swear a statement on a collections account*: every entry and document on one dated line around today with the planned steps the office, the firm and the dev MCP add, and since v2.5836 the events the office records after the fact (**Record what happened**, kind `event`, with the Evidence documents that prove it; the Narrative tab's **Insert the events**; since v2.5920 each gap under *Before this goes to an attorney* takes **Answer…** — one line and an optional Evidence document, `legal_matter_gap_answers`, `lib/legal/legalGapAnswers.ts` — so the count line reads *N to fix · N to know about · N answered*, and since v2.5923 the Narrative tab's **Insert the answers** pastes them under *What the office already answered* and the firm's Paper tab draws them), and since v2.5842 the lien clock's deadlines as read-only diamonds from the Paper tab's own timelines, with **Record it…** to the Lien window and a planned step's **Serves the deadline** tie (`meta.deadline_key`) that reads *after the deadline* in red, `legal/LegalTimelinePanel.tsx` over `lib/legal/legalTimeline.ts`, mirrored read-only on the firm's portal; **Paper** carries **Supply houses** since v2.5835 (punch list #175: the Lien window's card for every job in the account that bought materials, `LienJobSuppliers.tsx` over `lib/jobs/lienJobSuppliers.ts` through `lib/legal/legalSuppliers.ts`, read only while the tab is open), and the Account tab's property table, the firm's and both prints carry the owner of record's mailing address; Fees & steps closes on **What goes to the firm** since v2.5761, a fold per exhibit lettered the way the firm's packet letters it (`lib/legal/exhibitDetail.ts`); the header carries a failed read that retries on its own since v2.5780 (and carried a full screen button from then until the window left with v2.5941) (`lib/legal/legalTablesRead.ts`), **Accounts · Map** since v2.5784 (the Map, `legal/LegalDeskMapView.tsx`: every Collections case on the county map with the firm covering each county and a county's cases on a card that opens the account on the desk; since v2.5984 one column on a phone with *Who covers what* under the map, `stacked`, and the phone list's **Map** writes `/legal-desk?view=map`), and since v2.5792 the account's firm read from its county (`lib/legal/firmForAccount.ts`, a switch on a two-county account, **Mark attorney ready** held with its reason when no firm covers it) with **Firms…** over the desk for the owner or a dev (`LegalFirmsWindow.tsx`; the owner since v2.6756); the Lien desk's sent footer offers **Send a courtesy notice** since v2.6261 (punch list #231: the plain reminder by email and text before the lien, `LienCourtesyWindow.tsx` over `lib/jobs/lienCourtesyNotice.ts` and `lienCourtesyIo.ts`; [GLOSSARY.md](./GLOSSARY.md) → *Courtesy notice*; since v2.6594, punch list #274, one courtesy goes and after a week of silence **Send the attorney’s letter ▸** leads — letter two's name on every screen since v2.6591 — and since v2.6611 a partial payment pauses the reminders, the footer and the To do row offering **Record what they promised…**; from v2.6574 until v2.7332 a pressed step on To do's rails opened a step brief and sorted the list, six parts for a first-week employee since v2.6594, the Reminders brief drawing the picked notice's dated timeline since v2.6596; since v2.7332 the Board tops To do in the rails' and the lien month strip's place, [GLOSSARY.md](./GLOSSARY.md) → *The Board*), and its awaiting footer on any screen that is not the job's master's takes his **signing code** since v2.5791 (set under Settings → Your account, v2.5788, `user_sign_codes` and `sign_lien_desk_item_with_code`; [LIEN_DESK_ARCHITECTURE.md](./LIEN_DESK_ARCHITECTURE.md)); who may do what is [ACCESS_CONTROL.md → Legal desk and legal matters](./ACCESS_CONTROL.md#legal-desk-and-legal-matters-v23293-v23313)) | **Team** (v2.2974: the crew board — jobs × days, clocked hours against the dispatch plan, Board/Ledger; `JobsTeamTab` over `lib/teamBoard.ts`; was Team Labor) | **Subs** (v2.2927: Work Orders + Sub Labor folded into one tab with a Pay / Work switch that opens on Pay since v2.9865, and a third view, **Ledger**, for the roles who see Work: every sub payment by date or by sub, with one sub's statement, `SubPaymentsLedger`, which People → Subs mounts too under its Roster | Ledger switch; the Pay view and People → Subs open `SubPapersWindow` for a sub's statement of account and a sheet's work statement, see [GLOSSARY.md](./GLOSSARY.md) → *Sub papers* — `JobsSubsTab` over `JobsSubsWorkView` (was `JobsWorkOrdersTab`) and `JobsSubLaborTab`; since the sub labor train of 2026-11-15 (v2.7383–v2.7420, punch lists #346 and #347) a sheet names the one person it pays, a teammate's own sheet is owed, and the Job window's Costs tab draws *subs on this job* (`jobs/JobSubsOwedBlock.tsx`), `GLOSSARY.md` → *Sub sheet: whose it is*; stages = line items with a window, `job_stage_windows`; **Stage Plan** v2.3083–v2.3134: the line item's `stage_kind` (In order / Any time since v2.3696; null = a discount row) and `shared_with_gc` (the eye) set on the Bill tab, the Edit tab's Stages read-out + customer drawer, draws follow stages, the GC portal's *Where the job is* card; v2.2819: sub work orders board + assembler, `WorkOrderAssemblerModal`; v2.2865–v2.2867: every row is a sub sheet — `buildWorkOrderBoard` + the seven-dot `SheetRail`, groups by rail position, handshake tiles, Link-to-a-job door; v2.2829: the job window's **Sub work order** fact row + View bill strip via `JobWorkOrderStrip`, and the Needs You `work-orders-unpriced` item) | Crew P&L (the owner or a dev since v2.6757) | Parts | **Materials** (v2.6043, punch list #209: the office side of the cages and boxes on a job site, `JobsMaterialsTab.tsx`; the job window's Materials tab is `JobWindowMaterialsPanel.tsx`; since v2.6406 the container list ends with a *Retired · N* fold whose rows offer **Bring back G4**, withheld with its reason when a live box on the job carries the stencil (`materials/RetiredBoxesFold.tsx` over `lib/materials/unretire.ts`; the phone's retire toast carries Undo for a minute); since v2.6366 **Print the manifest** beside Print labels prints one Letter page per container picked to laminate and hang on it — the QR code, the two dates, what is in it, ruled lines for the pen — `materials/ManifestPrintModal.tsx` over `lib/materials/containerManifest.ts`, opened on one box by `?manifest=<container id>`; since v2.7272 **Print future stickers** beside Print labels and the **Runs** fold under the boxes (`materials/PrintStickersModal.tsx`, `StickerRunsFold.tsx`; a run that names its boxes since v2.7391, and **These are on boxes** on its row since v2.7406, `StickersOnBoxes.tsx`); since v2.7303 one press that retires every empty box of the job (`lib/materials/retireAll.ts`); since v2.7305 **Move everything on site to another job…** under the boxes and on the desk's site row (`materials/OnSiteMoveJobModal.tsx` over `on_site_move_job`); since v2.7310 the desk's **Open a job** is a list with a search (`lib/materials/deskJobPick.ts`); since v2.8282 **Add a part** on each live box's card and on the Edit window's empty Contents tab opens the Tally's own sheet (`tally/AddPartSheet.tsx`) and writes the Tally's row (`lib/materials/addPart.ts`), and a box just added is scrolled into view; since v2.8284 the sheet opens with choices and has quantity chips and **Add 40 and another part**, a part put into an empty line is counted as it goes in (`addPartRows`), **How many** in Add a container gives a new box its first part, and on a phone each box is one row (`tally/OnSiteBoxRow.tsx`) that opens the Tally's box screen and comes back) | Job Summary (since v2.5745 a search finds the job whatever the Show, Worked in and Budget chips and the HCP # floor say, and a line under the controls says which stepped aside, `jobs/jobSummaryLedgerView.ts`, `jobSummarySearchWins.ts`; since v2.6445 (punch list #254, PR 3) the ledger's **Charges** and **Premium** columns — the job's crew-days at the rate card or its rule plus its materials at the markup, with the office's adjustments, and the contract price's stand against them — and the **Charges window** behind a Charges cell (`src/components/charges/ChargesWindow.tsx` over `lib/charges/`, the adjustments in `job_charge_adjustments`); since v2.6670 (punch list #52 follow-up) **Print cost breakdown** counts card charges as the table does — a charge also on a supply-house invoice counted under the invoice, never twice — and prints ⛽ Fuel & gas as its own line inside Parts cost, `jobsDocuments/jobSummaryCostBreakdown.ts`) | Inspections. Jobs move waiting → working → ready_to_bill → billed → paid; billing runs through the Bill Customer modal (Stripe hosted invoice / HouseCall Pro record-only / Physical PDF + email). **Contracts** (Contract Desk, v2.2679–v2.2681): every row carries a contract-coverage chip (`job_contracts` + e-signed estimates + signed bid-room proposals, kernel `lib/jobs/jobContractCoverage.ts`); the `JobContractModal` sends the agreement (email / link / text / in person), a contract or, for a homeowner since v2.6398, a warranty they initial and sign (`job_contracts.kind`, `GLOSSARY.md` → *Warranty in place of a contract*), and the customer signs at `/contract/sign?t=…`. **The customer in the job window** (residential R2, v2.5443): for the office team, **Note · Text · Email** sits over the job window's note box (`JobCustomerBox.tsx` through `JobThreadNotesPanel`'s `customerBox`, guide `text-a-customer-from-the-job`). Text and Email draw the reply box with its quick replies, tied to the job, in the customer's orange, and a text waits until `TEXTS_ON`; since v2.5629 the strip opens on the lines for the job's stage under **For this stage**, and since v2.5628 a line's `{bill}` fills with the pay page of the job's newest bill billed through Stripe (`billing/billLink.ts`); since v2.5637 a `/` typed in the box lists the quick replies above it by keyboard (punch list #126, a line's own `/` word since v2.5638, `quickReplies/slash.ts`, `shortcut.ts`), and `/bill` (v2.5642) or `/estimate` (v2.5643) lists the customer's own papers, a pick putting in a line about that paper with its amount and link (punch list #127, `messages/papers.ts`, the fills since v2.5641). Job activity shows the customer's calls, texts and emails in orange with a **Customer** pill (cut 10, v2.5365, and to the techs since v2.5471), the Pipeline row's activity box shows a bill emailed to the customer as an unnumbered **Sent** line (v2.5633; every Stripe send and resend since v2.5634's trigger on `jobs_ledger_invoice_stripe_email_sends`; since v2.5636 a paper bill emailed again, a demand letter and a lien notice too, each a line in the job's trail from 20261019030000, which also logs contract reminders outside the box), and the speech bubble beside the customer's name opens the customer's door over the window (§22). **The customer's word on paying** (punch list #129, v2.5646–v2.5651 and v2.5655): the Pipeline's promise sheet is **Write down their word** since v2.5648 (`SetPromisedPayDateModal` with a switch — a day they will pay by, or that they say they paid with the method, the day and the amount; `job_payment_promises.kind`, a claim written by `add_job_payment_claim`, which never marks the job paid nor touches the board's date; the company-wide reads answer promises only, the per-job `list_job_payment_promises_for` both kinds), open to the office and **the job's people** (`is_job_people`, v2.5646: the job's account manager, the bid's estimator or account manager; a job opened from a won bid carries the bid's account manager, else its estimator, as its Account Man on the team, `bidImportAccountMan`, which the office unticks in the New Job form if that is wrong); the office meets a claim at the bank deposit it fits ([Key Routes](#key-routes) → `/accounts-receivable`, v2.5650), and a claim with nothing landed in a week comes back to who heard it on the Dashboard's Needs you (§8) and in amber on the won bid's money line (§13) ([GLOSSARY.md](./GLOSSARY.md) → *Account Man (job)* and the payment-promise entry). Tables: the `jobs_ledger` family (see [Jobs Ledger Family](#jobs-ledger-family-summary)), `people_labor_jobs` (+items) for Sub Labor, `inspections`. Depth: [JOBS_TABS_ARCHITECTURE.md](./JOBS_TABS_ARCHITECTURE.md) (page map), [JOBS_STAGES_TAB_ARCHITECTURE.md](./JOBS_STAGES_TAB_ARCHITECTURE.md), [JOBS_JOB_SUMMARY_TAB_ARCHITECTURE.md](./JOBS_JOB_SUMMARY_TAB_ARCHITECTURE.md), [JOBS_MODALS_ARCHITECTURE.md](./JOBS_MODALS_ARCHITECTURE.md) (Sub Labor form + Job Detail), [JOB_FORM_MODAL_ARCHITECTURE.md](./JOB_FORM_MODAL_ARCHITECTURE.md) (New/Edit Job), [BILLING_FLOWS.md](./BILLING_FLOWS.md) + [SEND_RECORD_INVOICE_MODAL_ARCHITECTURE.md](./SEND_RECORD_INVOICE_MODAL_ARCHITECTURE.md) (billing), [SCHEDULE_DISPATCH_ARCHITECTURE.md](./SCHEDULE_DISPATCH_ARCHITECTURE.md) (dispatch + schedule blocks). Since v2.6272 (punch list #232, PR 3) the job window's **Documents** tab carries a **Photos** section after the folders ([`JobDocumentsPhotos.tsx`](../src/components/jobs/JobDocumentsPhotos.tsx) over `lib/photos/jobPhotosLine.ts`: the folder's count line, *15 in Drive · 1 on its way · the newest Nov 1*, read through `job-photos` as the strip under the address is, the door to the strip's own viewer until v2.6368 (punch list #244) and since then the door to the **Job photos** window with **Add a photo** beside it (loaded on the press through `JobPhotosWindowLazy.tsx` since v2.6449); a job with no folder says so, points at **Make the job's Drive folders** above it and still offers **Add a photo**, since the first photo makes the folder; every photo across every job is Documents → Photos & maps → Photos). Since v2.6298 (punch list #239, PR 2) the tab holds a **Plans** section, first on the tab since v2.6791 (before Job folders until then) ([`JobPlansSection.tsx`](../src/components/jobs/JobPlansSection.tsx) over `lib/plans/planSets.ts` and `planSetsIo.ts`: *Building from* with its memo and the replaced line, *Older sets* with **Build from this set**, *Our as-builts*, **+ New set** for the office roles and **Add our as-built** for everyone on the job (since v2.6345 with **Photos or a PDF**, filed one by one into the set's own **Plans › <set name>** folder through `plan-set-files`, **Make its folder** on a set with no link; since v2.6356 each set's *What changed* line under its memo, **Write what changed** on one that followed another with nothing written), a job inside a development with no part offered *Pick the part it builds from*, and the amber notice when another part of the site carries a set; the database's trigger mirrors the current set's link onto `job_plans_link`, so the Job tab's *Open plans* follows; [GLOSSARY.md](./GLOSSARY.md) → *Plan sets by part (Jobs)*). Since v2.6299 the same tab lists what the job's folders hold between Job folders and Photos ([`JobDocumentsFolderFiles.tsx`](../src/components/jobs/JobDocumentsFolderFiles.tsx) over `lib/jobs/jobFolderFiles.ts` and `jobFolderFilesIo.ts`: the five folders of `JOB_FOLDER_TREE` and the job folder's loose files, read live through `job-photos` → `files`, five rows a folder with where each came from, *and N more in Drive*, an empty or not-yet-made folder saying so, a held job its hold's words), and since v2.6303 **Add a file** beside each Job folders row ([`JobDocumentsAddFile.tsx`](../src/components/jobs/JobDocumentsAddFile.tsx) over `lib/jobs/jobFolderAddFile.ts`, the roles of `canMakeJobDriveFolders`) puts a file from this computer into that row's own folder — the job folder, Plans or Customer Pictures — through `drive-link` → `put`, up to 10 MB; the Pipeline row's **Job folder** icon after Share (v2.6301, `StagesJobFolderButton` in [`StagesRowActionButtons.tsx`](../src/components/jobs/StagesRowActionButtons.tsx), both desktop tables and the phone cards' ⋯ sheet) opens the job window on this tab through `openEdit`'s `initialTab: 'documents'`, amber with a folder and grey without, a ⌘-click opening the folder in Drive. Since v2.6097 (punch list #212, PR 2) the same tab carries **Hours statements** (since v2.6450 for a dev and the controller alone — payroll data, Diane's call of 2026-11-02 — tagged *Controllers and devs only* beside the heading and drawn for no one else) — [`HoursStatementsSection.tsx`](../src/components/jobs/HoursStatementsSection.tsx) listing every signed hours statement on the job, since v2.6428 a card a statement (the worker as its title, or the job on the person's desk; Record · Period · Saved as label · value lines; **Print** · **Open**, and a signed one's **Open the signed PDF**, small at the right of the title while the card is 360px or wider and across its foot on a phone, `.hsCard` in `index.css`; a four-column table until then, which neither home was wide enough for: the desk pane is 600px at every desktop width and the job window about 556px), from `hours_statements` (`record_id` `HS-<job number>-<n>` counted per job, the period, `with_pay`, `kind` clock · sheet · schedule, `stated_days`, the gap, the window's read as `snapshot`, `state` draft · printed · sent · signed, `contract_document_id` the signed Contract Form's copy since v2.6411, `matter_document_id` the copy on the legal matter since v2.6413; migration `20261030030000`, the gate `can_touch_hours_statement`) with **Print** again from the snapshot, **Open**, and on a signed row **Open the signed PDF** (`open-contract-form-pdf`), and **Hours statement… · N people clocked here** opening [`HoursStatementModal.tsx`](../src/components/jobs/HoursStatementModal.tsx): who, the span, the pay switch (on for whoever sees the window) and the stated-block switch, the line under the span and the held line for a session waiting for approval, the paper as the preview (PR 1's kernel and print, `src/lib/people/hoursStatement*.ts`, the record id's kernel `hoursStatementRecord.ts`), **Save a draft** and **Print** (which saves, stamps the id and files nothing), and since v2.6411 (PR 3) **Send for signature…** (the statement drawn as its own Contract Form by `hours-statement-signing`, then the link by email, by text, copied, or **Hand the phone to <name>** through [`HoursStatementSendSheet.tsx`](../src/components/jobs/HoursStatementSendSheet.tsx)), **Sign here now** (that last channel in one press, `/contract/accept?…&inperson=1`), **File a signed scan…** ([`HoursStatementScanSheet.tsx`](../src/components/jobs/HoursStatementScanSheet.tsx), the paper path) and **Open the signed PDF** on a signed one; the Glossary's **Signed hours statement** entry has the paper, `ACCESS_CONTROL.md` who may make one (since v2.6446, punch list #251, the window's **Charged to the customer, not paid to the worker** switch makes the *Statement of hours charged* from the person's crew-days at the rate card or the job's rule, saved with `basis` and listed as *hours charged*), `CONTRACT_FORMS.md` → *A form drawn per record* the signing. Since v2.6447 (punch list #254, PR 2) **Statements of charges** sits under it — [`StatementsOfChargesSection.tsx`](../src/components/charges/StatementsOfChargesSection.tsx) listing every Statement of charges on the job from `job_charge_statements` (`record_id` `SC-<job number>-<n>` per job, the period, the window's read as `snapshot`, the labor, materials, charged and premium figures beside it (the premium null while any day prices at nothing, v2.6461), `state` draft · printed; migration `20261103100000`, the gate `can_touch_hours_statement(false)`) with **Print** again from the snapshot and **Open**, and **Statement of charges… · N people, M material lines** opening [`StatementOfChargesWindow.tsx`](../src/components/charges/StatementOfChargesWindow.tsx): the span defaulted to the job's first and last day, the job's rule shown and pointed at the Charges window, the markup line, the **Office copy** and **Name the imported days** switches, the span's counts (since v2.6461 `crewSpanWords`, *N not priced yet* in place of *0 crew-hours*) and the charged total, on a fresh statement `UnchargedCallout` naming who counts as nobody, counting only the days a standing would fix (a dev with the links to each desk and to *Who counts as what*, anyone else with the words to ask one, v2.6484), the paper beside as the preview (`src/lib/charges/statementOfCharges.ts`: `cutJobChargesToPeriod`, `chargeStatementWords`, `buildChargeStatementHtml` office · customer), **Save the statement** and **Print** (which saves it as printed); a saved statement opens frozen on its snapshot. The job window's Edit tab ends on **Charging the customer** (v2.6448, [`JobFormChargingRow.tsx`](../src/components/jobs/JobFormChargingRow.tsx), a fact row last in `JobFormEditFactRows.tsx` on an existing job): the job's rule for its labor and its own markup, saved on the job as you pick through `saveJobChargeRule`, the same four columns the Charges window's strip writes. The row of tabs is [`JobsPageTabStrip`](../src/components/jobs/JobsPageTabStrip.tsx) over [`jobsPageTabs`](../src/lib/jobs/jobsPageTabs.ts) since v2.8288, the tabs a role has in the row's order, and under the new phone layout it is one scrolling line with the page's title left to the top bar (`GLOSSARY.md` → *New phone layout*, the one-line tab rows).

`LienDeskPage.tsx` — the ⏱ Lien desk as a page at `/lien-desk`, four views since v2.7219, **To do · By date · By paper · By job** (on a computer since v2.7784 the last three tabs read **Date · Paper · Job**, each still named By date, By paper and By job to a screen reader and on a phone), with **Monthly notices · Lien affidavits · Retainage notices** under By paper, on the title line beside the views since v2.7789 where a computer's line has room and on a second row where it does not (since v2.7332 To do opens on **the Board**, the month as two columns of bins with a chip per job and four tiles, `jobs/LienBoard.tsx` over `lib/jobs/lienBoard.ts`, and the page's title opens To do at the Board from any view, and since v2.7465 on a computer that title is the first tab, *⏱ Lien desk · N to do*, a phone keeping the title on its own row over a first tab that reads *To do · N*; since v2.7333 every chip and every job number is a zoom to the paper's stage, since v2.7334 the Dashboard's Needs you card carries the Board's four dots and a master has one press for the affidavits that wait, and since v2.7708 that press and every batch press stand on the title line of the bin they empty, the band under the tiles and the master's own Board retired; [GLOSSARY.md](./GLOSSARY.md) → *The Board*) (punch list #182, v2.6777; the desk itself is `jobs/LienDesk.tsx` since v2.6781; on a phone its header is one row with a **More** sheet, `LienDeskMoreSheet.tsx`, since v2.7200 — `LienDeskModal.tsx` with a `frame: 'page'` prop for the two PRs between — no overlay, no ✕, no full-screen toggle, the page's **← Back** before the title, and every change of view, notice and pile told to the page, which writes it to the address through `lib/lien/lienDeskRoute.ts` — `?tab=`, `&job=`, `&pile=`, the one-shot `&records=` and, since v2.7328, the one-shot `&run=<item id>&mail=1`, which opens the run on that notice's Mailed box from the code on the run's printed sheet, `&property=<property record id>`, the property card (v2.7488), and the one-shot `&scans=1`, Add the stamped scans (v2.7524), and since v2.7964 the one-shot `&copies=<job id>&to=owner|contractor` or `&copies=1`, Filed liens: copies to mail on one envelope's number box or on its list, from the codes on the copies' dividers and mail sheet; on a phone (`layout: 'stacked'`, v2.6781) the Notices list is the whole desk until a notice is open, a notice opens as its own history entry, and **← Notices** returns to the list; since v2.7238 an affidavit and a retainage notice open the same way with **← Affidavits** and **← Retainage**, and since v2.7234 a To do row opens its job as its own screen, `LienDeskJobScreen.tsx`, closed by Back). The page reads for itself what the Pipeline used to hand the window: the desk's rows (`useLienDeskData`, the full read), the work months, the letterhead, the signers (each with his role since v2.7395, so a signing line previews the signer's full name through `lienSignatureNameFor`), the By date rows through `lib/jobs/lienCalendarRows.ts` (the kernel the board's `lienRunwayFor` and `lienCalendarRows` read too, via `hooks/useLienCalendarRows.ts`) and the firm's matters for counsel's sign-off; it mounts a job's Lien window, Put a GC on notice and Records for an owner over itself, and opens Edit job and the job window through their app-wide contexts. `Jobs.tsx` sends `?liendesk=` and `?ownerrecords=` here with `replace` (`lienDeskRedirect`); the board's deep-link hook no longer answers either. Since v2.6780 every door is the page's address: the stage bar's gavel is a `Link` (`StagesLienDeskShortcut` takes `to`), the ☰ row, the ⋯ menu, the Collections header, the forecast's Send notice… (`StagesBilledMoneyModals`' `onOpenLienDesk`), the Lien window's next-step door, the Dashboard's lines (`lib/needsYouDoors.ts`), the lien month card (dropped in v2.8342), the Materials held line (`lib/materials/heldLienLine.ts`), the AR chip (`lienArChipHref`), the Development page, the Legal desk's Paper door, the search and dev doors, the push helpers (`supabase/functions/_shared/lienApprovalPush.ts`, `lienDeskStatus.ts`: `notify-lien-approval` and `send-lien-desk-summary` redeployed) and the guides; the `LienDeskModal` and `LienOwnerRecordsModal` mounts, the `lienDesk` state and the `openLienDesk` handle left `JobsStagesTab`, which keeps `useLienDeskData`'s light read for the counts and the rows' chips. The window frame left with v2.6781 (PR 3).

**Payoffs on the Lien desk** (v2.8504, punch list #435 piece 1): a row above the desk holds `LienPayoffs.tsx`, one line with what waits on a release and **Someone paid ›**, which opens a window of every live filed affidavit under its place, each with one sentence and the one press that comes next (record the payment on the Bill tab, make the release on the Lien window's Release of record tab, then the county); the rule is `lienPayoff.ts`, the reads `lienPayoffIo.ts`, and `/lien-desk?payoffs=1` opens the window. **The release knows its lien and its day at the county** (v2.8508, piece 2): the Lien window's Release of record tab releases the filed lien it is on (a job with two asks *Which lien*), holds its print and save while the job's sent bills still owe unless a reason is typed under *Release it anyway…*, starts the payment date on the last payment's day, saves one release a lien with the affidavit it names, and takes the county's stamp as two values changed in place, *Recorded on* and *Instrument number* (`lienReleaseOfRecord.ts`); no migration. **One check over many bills** (v2.8510, piece 3): *One check for this place ›* on a place in Payoffs opens the check pane (`LienPayoffCheck.tsx`), which takes the check's amount, number and day, places it on the liened bills first and oldest first, shows the check, placed and left, and records one `mark_invoice_paid` a ready bill, holding a part payment on a Stripe bill for the bill's own window (`lienPayoffCheck.ts`, `lienPayoffCheckIo.ts`); Payoffs also shows money open at the place on a job with no lien. **No release before the bank** (v2.8525, punch list #437 piece 1): a check has cleared once the bank has posted it and the day the bank names has come (`checkCleared.ts`, read by `checkClearedIo.ts` from `mercury_transactions`); until then a paid lien waits on a step of its own with no release press, the Release of record tab holds its print and save unless a reason is typed, the check pane does not record the check, and a place says when a check for exactly what pays its liens off is at the bank and when it is ready to record; no migration. **The payoff card** (v2.8632, punch list #435 piece 4): each open place in Payoffs carries five stops (money recorded, check clears, releases, recorded at the county, copies sent) over one line for today, the day a release was asked for in writing as a value changed in place with the due day ten days on, and *The bank confirmed the funds ›* for a leader, a controller or a dev, which lets a release go before the bank's day; both facts live in the affidavit row's `fields`, one per lien (`lienPayoffCard.ts`, `lienPayoffFields.ts`, `lienPayoffCardIo.ts`); no migration. **A check that comes back knows its releases** (v2.8639, punch list #435 piece 6): Accounts Receivable's returned-check case lists each filed lien on the check's jobs under *Liens on this money* as none printed, printed (*Do not record*) or recorded (*Released, money came back*), finds a check typed once in Payoffs by its number, and Payoffs and the Release of record tab hold a saved release while the bank says its check came back (`payoffReturned.ts`, `payoffReturnedIo.ts`, `useReturnedCaseLiens`); it read only until v2.8662's mark, no migration. **The releases ride the run** (v2.8648, punch list #435 piece 5): the run's *Releases* card under *Out the door* lists every saved release under the act it is on, prints the ready ones for the notary in one press and holds a short or returned-check one with the reason, and takes the notary's day and the copies' day as values in place; the three facts live in the release row's `fields`, the payoff card's third and fifth stops read them, and a place stays open until its copies are out (`lienReleaseRun.ts`, `lienReleaseFacts.ts`, `lienReleaseRunIo.ts`, `LienRunReleases.tsx`); no migration. **The returned check's mark** (v2.8662, punch list #435): the returned-check case's *Hold N releases on the Lien desk* keeps the check and the day it came back on each saved release (`fields.moneyCameBack`), so Payoffs, the Release of record tab and the run keep the release held after the payment is taken off, until a later payment has cleared (`releaseMarkHolds` in `payoffReturned.ts`); no migration.

**The Lien window's Retainage tab** (v2.9276, punch list #486): `LienInstrumentsModal` has a fifth paper tab, **Retainage**, third after the § 53.056 notice and on every job. `LienRetainageTab.tsx` over `lib/jobs/lienRetainageTab.ts` reads the § 53.057 notice (where it stands, its days, the retainage held, who it goes to, a mailed one's copies) and writes nothing; its doors go to the Lien desk's Retainage list while that list holds the job (`lien_retainage_standing`, v2.9298), to Edit Job on the row that holds a missing fact, and to the page as it was mailed. A retainage row's **Lien window ›** on the Lien desk opens it. Guide `file-a-lien-and-never-miss-its-deadlines`.

**Lien desk, To do** (v2.9825).
Clear through scopes the Board, run and actions together.
Users can search authorized jobs and documents across dates.
End of day separates recorded steps from missing proof and lists responsibilities and exclusions.
Download rechecks eligible packets before saving one printable HTML file without changing the desk.

**The Lien desk's run, its first step** (v2.8474, punch list #362 step 5): on To do, one line over the list under the Board opens **Get it right**, the checklist of every paper due by the first tile's day that cannot print as it stands, each with its To do row's own press and **Leave out** ([`LienGetItRight.tsx`](../src/components/jobs/LienGetItRight.tsx) over `src/lib/jobs/lienGetItRight.ts`; its place in the frame is `LienGetItRightHost.tsx`, its read and writes `useLienGetItRight.ts`). A left-out paper is a row in `lien_run_left_out` with the reason, who and when (`lienLeftOut.ts`), and the next run asks about it again. The words are in the Glossary under *The Board*, who may press in `ACCESS_CONTROL.md`.

**The Lien desk's run, its one print** (v2.8536, punch list #362 step 6): the checklist's second card, **Print the run**, prints every paper of the run that is right as one stack, the notices' packet, a divider page, then the affidavits' batch ([`useLienRunPrint.ts`](../src/components/jobs/useLienRunPrint.ts) over `src/lib/jobs/lienRunPrint.ts`, `lienRunStack.ts` and `lienRunPacket.ts`). It is live for what is right and names what it held; a paper left out of the run never prints from it.

**The Lien desk's run, changed since printed** (v2.8593, punch list #362 step 7): over **Print the run** a card **Changed since printed** names each printed paper of the run that would say another thing today, with when it printed, by whom, and each statement that moved with the value printed and the value now. A printed notice is read against the bills as they stand. A right affidavit whose newest print says the same today is left out of the run's print, and a line under the press says how many; the Board's **Print N for notarization** still prints it. Since v2.8595 each paper has three presses: **Reprint this one** (a notice opens in the run window), **It stands as printed**, kept in `lien_print_stands` with who, when and what had changed, for that one change, with **Take back**; and **Take it out of the run**, the run's own Leave out. A paper that stands is listed under **Stands as printed**, and an affidavit that stands does not print again with the run. Only the lien office sees it. Kernels `lienPrintSworn.ts` and `lienRunPrinted.ts`, the read `lienPrintsIo.ts`, the hook `useLienRunPrinted.ts`.

**The Lien desk's run, out the door** (v2.8634, punch list #362 step 8): once a paper of the run has printed, the checklist's third card, **Out the door**, lists the printed notices still to mail with **Enter mail numbers · N**, which since v2.8658 opens the run window on those notices alone, and the printed affidavits still to file a county clerk at a time, each with **Record the filing ›** into its job's Lien window, over a tally of what printed and what is left (`src/lib/jobs/lienRunOut.ts`, drawn by `LienGetItRight.tsx`). Since v2.8631 the three steps across the checklist count what each press will take (`lienGetItRightWithFacts`). The words are in the Glossary under *The Board*.

`BillsSent.tsx` — **Bills sent** at `/bills-sent` (punch list #327, v2.7049): every bill that left the company, one line a send, newest first under a band per day. The page is the gate (`canOpenBillsSent`, the sent copies' own readers, through `pageGate`) and a heading; the list is `components/billing/BillsSentLedger.tsx`, the rules `src/lib/billing/billsSent.ts`, the reads `billsSentIo.ts`. It writes nothing and adds no table: a line is a `sent_documents` row of a bill-like paper with the bill's amount (`jobs_ledger_invoices`), the job's words and, for a statement, its own row's total (`gc_statement_emails`) beside it. Since v2.7052 the sends that kept no copy are lines too (the send log `jobs_ledger_invoice_stripe_email_sends`, a Housecall Pro bill's own stamp, a pay-link text in `messages`), and `billsSentGaps` lists the bills with no send on record. Since v2.7053 each email line says whether it arrived, from `bill_send_marks(p_ids)`, a definer read over `email_send_log` for the copies the caller can read. Since v2.7055 `?bill=<id>` draws one bill's record in place of the list (`billsSentRecord`), with a print of it (`billsSentRecordHtml`); since v2.8451 a record opened from a day of By day paid carries that day and its chip in the address and goes back to them (`billsSentRecordPath`, `billsSentRecordBack`). Since v2.7056 **Print** and **Download CSV** take what the list shows out of the app (`billsSentListHtml`, `billsSentCsv`, the file named for its chip since v2.8447, `billsSentCsvFileName`); neither files a sent copy. Since v2.7057 the page writes a record made by hand, `recordBillByHand`: a `sent_documents` row of kind `bill_by_hand` filed from **Say how it went…** on a bill with no send on record. Since v2.7166 the ways that form offers are the rows of `bill_hand_ways` (`src/lib/billing/billHandWays.ts`, punch list #340), with the four the form began with kept in code for a read that is refused. Since v2.7167 they are chips (`components/billing/BillHandWays.tsx`): **＋ Add a way** types a new one in the form and **Edit list** opens the window *How a bill went: the list* (rename, move, take off, bring back). Since v2.7349 the form opens on the day the bill was made (`byHandDayOffered` over `BillsSentGap.billedYmd`); since v2.7350 it files one `sent_documents` row for each ticked bill of the same customer through the same `recordBillByHand`, going on past a refusal (`byHandOthers`, `byHandOutcome` over `batchOutcomeWords`); since v2.7351 it reads the record back before the press (`byHandReadBack`, the recorder's name from `useAuth`'s `profileName`). The path is pinnable since v2.7129 (`PINNABLE_PATHS` in `lib/pinnedTabs.ts`), and at 640 px and under a bill's send is a card whose whole face opens the bill's record (v2.7130, `PhoneLine` over `billsSentPhoneWords`). Since v2.7146 **Bills sent** at the end of the Billed Awaiting Payment header's row on Jobs → Pipeline is a link to it, with the same row in the ☰ Section tools menu, both drawn for the page's own four roles. Since v2.8333 (punch list #422) each bill's line says who has paid: `billsSentIo.ts` reads the payment rows of the bills on the page (`jobs_ledger_payments` by `invoice_id`, all or nothing), `src/lib/billing/billsPaid.ts` turns them into one state a bill (`billPaidState`: paid, part paid or open, the newest payment's day and its way through `paymentSourceFromFacts`), and the line draws it as a stamp under the amount (`billsSentPayWords`), with a second line on each day's band (`BillsSentDay.back`), a **Not paid** tile (since v2.8492 everything still out, the bills on the list and the open bills with no send on record, with the two parts under it as presses and the age of the oldest, `billsSentOut`) and the chips **Not paid** and **Paid**; `billsSent.ts` imports `billsPaid.ts` by type alone, so the job kernels stay out of the first bundle. Since v2.8343 the page has a second view behind a switch, **By day paid** (`?view=paid`, `components/billing/BillsPaidByDay.tsx`): `billsPaidIo.ts` reads the payments whose `paid_on` falls in a month (`readBillsPaid`, this month back to the Sunday that began the week) with their bills, jobs and first sends, `billsPaidDays.ts` turns them into lines, a month grid (`billsPaidMonthCells`), a picked day's deposit groups (`billsPaidDayGroups`) and the chips by way of paying (`billsPaidHowOf`), and `readStripePayout` asks `get-stripe-payouts` for the next payout; the day, the month and the chip ride in the address, the list is not read while the second view shows, and the looks the two views share live in `components/billing/billsSentLook.ts` (a phone's 44 px chip and line press since v2.8450, `chipStyle` and `linePress`, and the tile row since v2.8457, `tileRow`). Since v2.8416 the printed month (`billsPaidMonthHtml`) opens with the month's grid (`billsPaidMonthGridHtml` over `billsPaidMonthCells`) and each month step names the month it opens (`billsPaidStepLabel`); since v2.8425 `readBillsPaid` answers `sentTo`, the first send's recipient by bill, which names a payment's line; since v2.8426 `readStripePayout` answers through `billsPaidPayoutOf` and never throws; since v2.8493 `readDepositsOnNoBill` reads the bank deposits that landed and are on no bill yet through the Money in bar's own reads and rule (`lib/moneyInDepositsLoad.ts`, `lib/moneyInDeposits.ts`), best effort, and a picked day names them in one quiet line under **All** (`billsPaidNoBillLine`), never added to a figure; since v2.8524 the shared read never asks the bank from before the org's start date (`moneyInDepositsReadFrom`) and `readDepositsOnNoBill` answers *unread* when the org's deposit setting does not read; since v2.8445 both views hold a test row to one rule, `isBillsTestRow` (`lib/billing/billTestRows.ts`). Since v2.8540 a dev who shows ZZ test jobs (`useZzTestJobsHidden`) reads the test bills with no send on record in a box of their own under the yellow box, each row with **Say how it went…** (`billsSentTestGaps`), and since v2.8559 `readBillsSent` hands over the bills made in Stripe's test mode with their `stripeMode`, so that box holds them too. Since v2.8561 a dev reads **Delete…** under *Taken off* in **Edit list** for a test way no bill was recorded with (`billHandWayDelete.ts`, `billHandWayDeleteIo.ts`), and since v2.8564 **Delete this record…** under a by-hand line of a test bill's record (`ByHandRecordDelete.tsx` over `byHandRecordDelete.ts`).

**The Development page's Schedule look** (v2.8006, punch list #382, PR 5): [`DevelopmentScheduleCard.tsx`](../src/components/developments/DevelopmentScheduleCard.tsx), the last look on the strip, drawn on a site where the reader is on the desk of a job with a stage line (`useSiteStartChecks`). A banner says what the customer owes us and how far they have moved, and since v2.8946 it says the day they were asked and offers no **Ask** press while every answer owed was asked for in the last two days (`siteBanner`, on the stage card's own `ASKED_FRESH_DAYS`); under it is one card a stage ahead, sorted by trouble, with a dot, a head of the part and the stage that names the job too where another card shares both (`lib/startChecks/scheduleCardHead.ts`, v2.8906), our days, the ready bar and its list (`ReadyMarks`), one sentence and one press that opens the stage, named by what comes next and **Open** when that has no name of its own (v2.8072); one tap on the ready bar opens its list and the next press shuts it, and a list that would pass the screen's right edge is pulled left (v2.8081). `?look=schedule` lands on it. Since v2.8360 the card says *Reading the schedule…* while the first read is out, where it drew nothing. Since v2.8111 (PR 11) two word presses sit over the cards: **Show it on a line of time** opens `ScheduleTimeLine` (`lib/startChecks/timeLine.ts`: a row a stage with its bar, their days as diamonds, the day we decide, today and the days moved, shut until asked for; on a site where no stage has a day to draw it opens an `EmptyState` from `TIME_LINE_WORDS.nothing`, v2.8140), and **Print the days they gave**, for whoever may set the notice, prints `movedSheetHtml` through `printHtmlInNewWindow`.

**The Documents tab's Before we start** (v2.8003, punch list #382, PR 4): [`JobDocumentsStartChecks.tsx`](../src/components/jobs/JobDocumentsStartChecks.tsx) above the stage checklists, for the job's desk; since v2.8918 `JobModeDetailsSection.tsx` mounts the same section for a superintendent in Job Mode's job details, under **Is it as told?** and loaded only for that role (`seat="jobMode"`: the stages ahead alone, nothing on a job with none, and only once the job's row is read), since the database lets him press Go or Hold and no other screen opens for the role. Each stage line is a line with its ready bar and opens to `StartCheckStage`: four lines with their values in place (our days, the day they say ready, the notice, the day we decide), then **Still open** and **Has a yes**. The GC's page shows the bullets on them once the job's own switch and each bullet's eye are on (v2.8018, `gcPage.ts`, `PortalStartChecks.tsx`, `_shared/startChecksPortal.ts`). A bullet of ours says where it is read from (v2.8015): a hand tick, or the order log, Trips or the city's permits (`startCheckReaders.ts`, `startCheckReadersIo.ts`, the permit read fetched when asked for from `startCheckPermitsIo.ts`, `useStartCheckReads`). The tables are `start_check_*` (`docs/migrations/20261120033820_start_checks.md`), the rules `src/lib/startChecks/`, and the guide `say-what-must-be-true-before-a-stage`. Since v2.8366 a `Stage` holds every arrival (`arrivals`, oldest first) and a bullet's *said No on site* line names the arrival that said it (`noOn`), where the newest arrival alone was read and an earlier No's line was not drawn. Since v2.8367 the stage's red *Not as told* sentence (`stageStanding`) holds only while a No stands on a bullet with no yes since, and names that bullet and the arrival that said it, where it held until one of ours answered again.

**The Documents tab's Stage checklists** (v2.6328, punch list #237, PR 1; the walks' additions v2.6347, PR 1b; the signature v2.6563, PR 2; the record v2.6571, PR 3; the company's list written here v2.6581, PR 4): [`JobDocumentsChecklists.tsx`](../src/components/jobs/JobDocumentsChecklists.tsx) after the hours statements. Each stage that takes a checklist with its standing, then the named groups *The company's questions*, *Skipped on this job* and *Added for this job*: every answer with the person's name and time, the note and where the photo is, *open* for what is unanswered, a check's plan-sheet chip and why, **+ Add a check for …** with the box staying open, **Skip on this job** and **Put it back**, ▲ ▼ on the job's own checks, the two-press **Add to the company's list** and the two-press take off, and for the office (PR 4) the add box's *Where the check goes* pick (**This job** / **Every Trim Set in the company**, `allowCompany` on `AddCheckBox`), **Use as the company's Trim Set list** under *Added for this job* (`promoteJobList`: the per-item promote run past a refusal, the held checks named under the group head in `batchOutcomeWords`' shape), **Take off the company's list** with a reason (`retired_why`, migration `20261106130000`) and ▲ ▼ on the company's order (`StageChecklistCompanyIo` in `stageChecklistIo.ts`); a signature item wears *needs a signature* until signed and *signed* with the mark after, and an answer taken back reads under its question as a *Taken back* line. The Glossary's **Stage checklist items** entry has the rules, `ACCESS_CONTROL.md` who may add. **Needs a signature** (v2.6563, PR 2): the toggle beside *Asks for a photo* on every add box (`AddCheckBox`) and on each Settings row; on the phone sheet Yes, No or Not here on such a question opens [`ChecklistSignatureSheet.tsx`](../src/components/stageChecklists/ChecklistSignatureSheet.tsx) over `SignatureTypeOrDrawInput`, the gravity words, the name, the mark, the note and the agreed line, whose **Sign and save** writes the pick and the signature in one press through the outbox (`checklist-sign`, `landChecklistSign`); the signed row's open view (`LockedRow`) has no presses and **Take it back** with its reason (`lib/jobs/stageChecklistSignature.ts`; guide `sign-a-checklist-answer`). **The record** (v2.6571, PR 3): a stage files itself as `stage_checklist_records` at the last answer (the database's trigger, `CL-<job number>-<n>`); the sheet then reads as paper (`FiledPaper` in `StageChecklistSheet.tsx`, the record line with **Open in Drive**, the rows from the snapshot with the mark, the foot, nothing to press), the section's chip reads *Filed · CL-1042-1* with the record line and a *Versions:* line, **Amend** (two presses, a reason) opens the stage again as the next version with *Amending v1 · 3 of 6* on the chip, and **Print the checklists** beside the heading draws every stage on light paper through `printAndFile`, a copy kept under Sent from this job as `stage_checklists` (`lib/jobs/stageChecklistRecord.ts`; the PDF by `photo-save`; guide `read-a-filed-stage-checklist`). **The Pipeline row's checklist door** (v2.6362, punch list #246 PR 1): [`StagesChecklistDoorButton`](../src/components/jobs/StagesRowActionButtons.tsx) in the row's icon strip under Edit, after the plans icon, toned by the job's standing across its stages (`lib/jobs/pipelineChecklistDoor.ts` over the board's marks: amber with *3/6* while a question is left, green once filled, grey with no question yet, not drawn on a job with no stage that takes a checklist), the same door as a *Checklists* line with the count on the phone cards' ⋯ sheet, and the amber stage name under the bar as a press; it opens [`PipelineChecklistSheet.tsx`](../src/components/stageChecklists/PipelineChecklistSheet.tsx) beside the row, every stage with its chip and the strip's own rows inline, so the office answers in place, adds a check, skips and takes off from the board, and **Open on the job** goes to this Documents section for the rest; since v2.6551 (PR 2, the card closed) the board's search bar carries the **Checklist left · N** chip after the hidden-groups chip ([`JobsStagesCommandBar.tsx`](../src/components/jobs/JobsStagesCommandBar.tsx) over `checklistLeftChip`), the count of jobs with a question left, a display filter that narrows the sections to them while pressed (guide `see-every-checklist-on-the-pipeline`). On the phone sheet (`StageChecklistSheet.tsx`) the open row's quiet **Send to Dispatch** (v2.6360, punch list #245 PR 1) opens `StageCheckDispatchSheet` on top, and the row wears *With Dispatch* while the request is open; the Dispatch inbox's **Open the check** opens the window with that sheet on the crew's row. Since v2.6495 (PR 2b) the row draws Dispatch's newest reply under the chip, *Dispatch: “…” · Jo · 2 min ago*, and a pick, a skip or a take off on that row reads the request again, since it closes itself (v2.6494), and pushes the sender the closing note when someone else settled it; the inbox row's press opens [`StageCheckWindow.tsx`](../src/components/stageChecklists/StageCheckWindow.tsx), the card and the thread with **Reply**, **Reply and close**, **Lower priority**, **Not now** and the two doors (guide `answer-a-check-the-crew-sent`). Since v2.6553 (PR 3, the card closed) a check with Dispatch reads on the job itself: this section's row wears the *With Dispatch* chip with Dispatch's newest reply (read once through the io's `dispatch.open`, dropped by a Take off or a Skip), the Pipeline's stage name a `⚑` in the box's place (`StagesStageBar.tsx`; the board's read in `JOBS_STAGES_TAB_ARCHITECTURE.md`), and the question under *Questions on this job* the *Stage check* tag (`DevelopmentSideCards.tsx`'s `QuestionRow`).

**The Documents tab's Papers with the plans** (v2.6313, punch list #239, the papers train): [`JobPapersSection.tsx`](../src/components/papers/JobPapersSection.tsx) over `lib/papers/papers.ts`, under the Plans section's sets. The papers under the set each goes with, *Owed to us*, **Keep a paper**, **We are owed a paper** and **It came**, the question a paper raised handed to the estimators' or Dispatch's inbox, and the History line shown before the press. The Glossary's **Plan sets by part (Jobs)** entry has the rules; guide *keep the papers with the plans*.

**The Documents tab's Papers before this job opens** (v2.7646, step 2 of seven): [`JobDocumentsRequiredPapers.tsx`](../src/components/jobs/JobDocumentsRequiredPapers.tsx) over `lib/jobs/jobPapers.ts` and `lib/jobs/jobPapersIo.ts`, drawn for the office roles (`isOfficeRole`) after the Contract section. The office picks papers from the Contract Book and saves; the button names its count and the line under it counts who the save reaches (`job_papers_roster`'s people). Below sit the saved papers with **Take off**, a line asking whoever saved to sign their own, and the roster of each person against each paper with **Copy the signing link** (`job_paper_start`, then `send-contract-for-signature` in link mode). A chip in the job window's head counts the papers (`JobPapersChip`). Until the database lock lands, `lockStageNote` says on the screen that the prompt is the only lock. The database side is `docs/migrations/20261117220000_job_required_papers.md`. Since v2.8553 a GC's proposal of stricter settings waits under its paper's row with **Take it** and **Decline…**, whose reason is required since v2.8601 (`declineWhy`, and `required` on `usePromptDialog`) ([`JobPaperProposalCard.tsx`](../src/components/jobs/JobPaperProposalCard.tsx) over `lib/contracts/jobPaperProposal.ts` and `lib/jobs/jobPaperProposalsIo.ts`; `docs/migrations/20261125023655_job_paper_gc_proposals.md`). Since v2.8571 a form takes the tick **This is the GC's own form**, beside its line in the picker, on its unsaved row and on its required row, where it saves in place (`canBeGcOwn` and `GC_OWN_FORM` in `jobPapers.ts`, `readGcOwn` and `setGcOwn` in `jobPapersIo.ts`; `docs/migrations/20261125180000_job_paper_gc_own.md`).

**A job's settings for a paper built from settings** (v2.8184, punch list #389 step 4): picking such a paper in **Add a paper**, or **Settings** on its row, opens [`JobPaperSettingsWindow.tsx`](../src/components/jobs/JobPaperSettingsWindow.tsx) over `lib/contracts/jobPaperFlow.ts` and `lib/jobs/jobPaperSettingsIo.ts`. The first time it is the Document builder's walked flow (`DocumentBuilderFlow` with a `host`), fed from the Contract Book entry's settings list, and its review requires the paper. After that it is one page of sliders whose button says who signs again. Since v2.8533 the page also carries **What the GC sees**: the count alone, the count and each sub business with its day (where every paper starts), or those and every signer by name. It saves through `job_paper_set_gc_view` (`lib/jobs/jobPaperGcView.ts`) and marks the GC's page, never the paper, so nobody signs again.

**The papers prompt** (v2.7652, step 3 of seven): a job the signed-in person still owes a paper on opens as a prompt, never as the job. `useJobsClosedToMe` reads `jobs_closed_to_me()` once for the tab and every surface follows it: `JobDetailModalProvider` draws [`JobPapersGateModal`](../src/components/jobs/JobPapersGateModal.tsx) in place of `JobWindowModal` or `DetailJobModal`, Job Mode's card draws [`JobPapersGate`](../src/components/jobs/JobPapersGate.tsx) in place of `JobModeDetailsSection`, and `ClockInOutButton` turns a press on a closed job aside to the prompt. **Read and sign** makes the caller's copy (`job_paper_start`), mints the link (`get-contract-signing-link-for-self`) and leaves for `/contract/accept`; the thank-you's **Back to the job** returns through `jobPapersReturnIo.ts` and the provider reopens the job. For every role but the office and the primary, Job Mode's rail, `DispatchModeSchedule`, the Calendar and the clock-in picker show a closed job by its number and a lock (`useJobsLockedInLists`). The Needs you line **Papers to sign** (`job-papers`, `job_papers_needing_me()`) opens `JobPapersWaitingWindow`. A read that fails closes no job: the database lock of step 4 is what holds behind the prompt. Four more surfaces follow the lock since 2026-11-29: the header's search opens the prompt for a field login's locked job (v2.8866, `HeaderGlobalSearch.tsx`), Job Mode's card reads **Papers to sign** for a clock whose job is locked (v2.8874, `lib/jobMode/clockJobInHand.ts`), Schedule Dispatch's job week draws the signing card where its read of the job fails for a paper (v2.8877, `jobReadFailedForPapers`), and a job window that finds no job offers the four field roles **Check again** (v2.8879, `lib/jobs/jobNotFound.ts`).

**The sub's page** (v2.7675, step 6 of seven): a sub with no login signs on their own page before a job's address and scope show. [`SubPortal.tsx`](../src/pages/SubPortal.tsx) draws one [`SubPortalJobPapersCard`](../src/components/subPortal/SubPortalJobPapersCard.tsx) per job in the reply's `job_papers`, at the top of *Your jobs right now*, in place of that job's sheet and offer cards: **Work on J…**, the papers and their state, **Read and sign** on the first one not signed (`submit-sub-portal` kind `sign_job_paper`), and one money line per held-back sheet and offer. The words are `subJobPapersCardView` in `lib/subPortal/subPortalJobPapers.ts`, in English and Spanish, over the prompt's own `jobPapersGateView`. Held-back rows carry `papersFirstJobId`; *Your days* shows them with their dates, the job's number and *Papers to sign first*. The signing page's thank-you reads **Back to your page** for a sub's page (`jobPapersBackLabel`). The lock itself is in the two functions: [`docs/EDGE_FUNCTIONS.md`](./EDGE_FUNCTIONS.md) → sub-portal.

**Job photos** (v2.6365, punch list #244): the **Photos** camera on every Pipeline row, right after the Job folder icon (`StagesPhotosButton` in [`StagesRowActionButtons.tsx`](../src/components/jobs/StagesRowActionButtons.tsx); the phone cards' ⋯ sheets carry a *Photos* line), opens the **Job photos** window ([`JobPhotosWindow.tsx`](../src/components/photos/JobPhotosWindow.tsx) over `lib/photos/jobPhotoNotes.ts`): the job's photos by day with their words, a search, the source chips, and **Add a photo** with *What does this show?* and the stage chips, the press *Add N photos to the job* writing `job_photo_notes`; the Job Mode card's **Photos · N** line and the job window's Documents tab open the same window for the field (v2.6368); after an add the window keeps a line that shares or downloads the new photos (v2.9562) or makes a link to them (v2.9573, punch list #501), and lists the job's links under **Shared from this job**. Since v2.9596 **Select** beside the search box turns ticks on in the grid and the window's foot becomes the bar with both presses on the picked photos (`lib/photos/jobPhotoPick.ts`), and an open photo has **Share this photo**. Since v2.9606 the office team has a third press under the link press, **Send 2 photos to a contact…**, which opens Messages' send window to the job's customer: a text carries one link to the photos and an email carries each photo itself, read by its row, filed in Drive or not (v2.9608; `JobPhotosSendPress.tsx` over `lib/photos/jobPhotoSend.ts`). Since v2.9708 (punch list #497, PR 1) **Mark it** under a new photo's tile opens **Show where** ([`PhotoMarkSheet.tsx`](../src/components/photos/PhotoMarkSheet.tsx) over `lib/photos/photoMarks.ts`), where a finger draws on the photo, and **Keep it and tell the job** (**Keep it** before v2.9711) makes a marked copy, a `job_photo_notes` row of its own that names its original in `marked_of` and rides the photo's tile. [GLOSSARY.md](./GLOSSARY.md) → *Job photos*.

### 6a. Job Parts Tally
`JobTally.tsx` at `/tally` — the **On site** tab (v2.6041, punch list #209, `TallyOnSiteTab.tsx`; since v2.6927 it and Jobs → Materials' job view draw `BoxPhotoRefileStrip` while the job's box photos are on their way to its Drive folder after a combine or a move, [`MATERIALS_ON_SITE_ARCHITECTURE.md`](./MATERIALS_ON_SITE_ARCHITECTURE.md)): what is in the job's cages and boxes as a ledger of presses, Put in from Unsorted, Used, Move to…, Can't find, Ask for more (v2.6742 as Short, renamed v2.7873: a Job Parts Tally request for more of the part, with a draft purchase order for a book part), the Count this box walk, Photo, since v2.7824 **Take from G12** at the bottom of a box's screen (a photo of the box as found, what was taken, a photo after, as one run: `takeRun.ts`), the site map, the box's line for what is in it with **Say it better** (v2.7348, punch list #351: the app's line from the parts until a person's own words, `boxLine.ts`), **Edit** beside a box's name (v2.7179: its name, its kind and its where line, since v2.7199 its place and since v2.7348 **What is in it**, `EditBoxForm.tsx`; the same press on each box of Jobs → Materials, where the box's name opens it too; the window is `BoxTabs.tsx`, a **Cage** tab and a **Contents** tab with their histories, and since v2.7212 **Fix the name** under a typed part on Contents), and behind a box's **More** (v2.7873; under its parts before) the presses that print that box's label or, since v2.6366, its manifest (since v2.6852 in the tab for every role, where they opened the office page before; the search's This job · Every job and **Scan a label** the same release), and since v2.7298 (punch list #329 PR 3) the **Sticker is new** sheet a reserved sticker's scan opens, which puts the sticker on a box the site has or on a new one (`StickerNewSheet.tsx` over `stickerPlace.ts`, the write `place_sticker`), with **These are on boxes** under the boxes since v2.7406 for a range of named stickers in one press (`StickersOnBoxes.tsx`, `place_sticker_range`) (`src/lib/materials/`, the store over `job_containers` and `job_material_movements`); field parts entry per job (the **Choose job** sheet both tabs share since v2.6114, punch list #216, `TallyChooseJobSheet.tsx`: a search on top over `lib/tally/chooseJobSearch.ts`, every typed word landing somewhere and lit where it landed, number hits first, a customer hit showing the customer line; **Recent** under it from `lib/tally/recentJobs.ts` over the viewer's clock-ins, else their sorted purchases, three with Show N more to ten; then All jobs with its count), fixture-only send-to-office pricing, and the Transactions tab (linked Mercury debit-card purchases with job-split assignment; a clock-out gate nags unlinked ones). For office roles the tab opens on **Team** (v2.4654, `TallyTeamQueue`): the team's unsorted card charges as one card per person per day, the day in words, the likely job first and nothing picked until the sorter taps, *Sort the day* through the staff split RPC and **Undo** through the same RPC with no rows (v2.5107), and for payroll-access roles a **pay bar** per card that marks its Cash App sends payroll (v2.5118); **My card** (`?view=mine`) is the holder's own table. Depth: [JOB_TALLY_ARCHITECTURE.md](./JOB_TALLY_ARCHITECTURE.md).

**Where is it?** (v2.7575, punch list #372): on the On site tab's box screen the **Where is it?** tile (the middle chip until v2.7873) opens a sheet that says where the box stands, shows its pin on the site from above, and offers **Show where I am**, **Directions**, **I found it** and **Move the pin by hand** (`components/materials/WhereIsBox.tsx`). Jobs → Materials has the same body as the third tab of a box's window. The detail is in `MATERIALS_ON_SITE_ARCHITECTURE.md`.

**A box's own screen** (v2.7873, punch list #398): a box open on the On site tab is the box's name with **More**, its parts as closed rows with their numbers, four tiles that each say their own fact (**Count G12**, **Photo**, **Add a part**, **Where is it?**), its photos and takes, and **Take from G12**. A tap on a part opens **Used**, **Move to…**, **Can't find** and **Ask for more**, which read Short before. **More** holds Edit, Say it better, Move, the two prints, the label code and Retire (`components/tally/OnSiteBoxScreen.tsx` over `lib/materials/boxScreen.ts`). The detail is in `MATERIALS_ON_SITE_ARCHITECTURE.md`.

**Photo of a ticket** (v2.6815, punch list #295 PR 2): under the tabs, on every tab, one blue press takes a photo of a supply house ticket or a receipt (`components/tickets/TicketPress.tsx`). The camera comes first, and the sheet *Which job is this ticket for?* after the shot (`TicketSheet.tsx`): a PO code made for the person today, the job clocked in now, the day's other jobs, **Another job…**, **Not for one job**, **Pick the job later**, with **+ Another page**, **Retake**, **+ total** and **+ note**. **My tickets** on the Transactions tab lists a person's tickets with where each stands, and a row opens the ticket (`MyTickets.tsx`, `TicketWindow.tsx`: Change the job, Add a page, Remove this ticket). A ticket saved with no signal is kept on the phone and sent by itself. Since v2.6818 the match is written by whichever screen runs first and the office's Team queue shows the ticket on its charge with a **Tickets** tab for the rest; since v2.6821 the Job Mode card has the same press as a line, an office charge line has **+ Ticket** for a paper handed in, and Add invoice's *Start from* offers a tech's account ticket. The rules are `src/lib/tickets/`; the tables are `counter_tickets` and `counter_ticket_pages` ([GLOSSARY.md](./GLOSSARY.md) → *Counter ticket*).

### 6b. Quickfill
`Quickfill.tsx` at `/quickfill` — the office daily loop: ordered sections (warnings, hours approval, banking sorting, crew jobs/bids, billing reminders, schedule, prospects, inboxes, and more), each with "mark up to date" tracking in `quickfill_section_marks` (+ `quickfill_section_mark_events`), whose **Mark history** window reads a station's habit since v2.5819 (the tiles, eight weeks of cells, the habit line and, for the stations whose boxes write a row a tick, the boxes band; `QuickfillSectionMarkHistoryModal.tsx` over `lib/quickfill/markHistory.ts`, v2.5817), opened by the chart icon and since v2.5826 by the *Last marked* and *last look* words (`QuickfillLastMarkedDoor`). On a desk the page has three views since punch list #147, **Page · Focus · Roller** (`lib/quickfill/views.ts`, `?view=`, kept per person on the device): Focus folds a station with nothing open to one line (v2.5778), the Roller is the phone round's screen on a desk with Previous, a strip of dots and the Board as its index (v2.5787, `QuickfillRollerStrip.tsx`, `QuickfillBoard.tsx`), and the Roller is the default for anyone who has not picked since v2.5813 (`QUICKFILL_DEFAULT_VIEW`). Depth: [QUICKFILL_ARCHITECTURE.md](./QUICKFILL_ARCHITECTURE.md). **Field photos → Drive** (v2.2300, [`QuickfillFieldPhotoHandoverSection`](../src/components/quickfill/QuickfillFieldPhotoHandoverSection.tsx)): Quick Estimate field photos waiting in the `estimate-field-photos` bucket, grouped per estimate oldest-first, each card wearing its age (*Nd in storage*, red past 7 days) and the count reaching the mark on a collapsed strip (v2.5888, `fieldPhotosAge.ts`) — the office downloads them, files them in the customer's Google Drive folder, and pastes the folder link, which records `estimate_photo_handover` and deletes the photos from app storage (kernel [`fieldPhotoHandover.ts`](../src/lib/quickfill/fieldPhotoHandover.ts)). **Property kinds** (v2.4727, [`QuickfillPropertyKindsSection`](../src/components/quickfill/QuickfillPropertyKindsSection.tsx)): one row per unpaid property whose kind is not set, lien-clock rows first, the address a Google Maps door, a hint on the switch from the GC / the customer's type / the job's words, the pick the Pipeline badge's own write (kernel [`propertyKinds.ts`](../src/lib/quickfill/propertyKinds.ts)). **Percent complete** (v2.5764, [`QuickfillPercentCompleteSection`](../src/components/quickfill/QuickfillPercentCompleteSection.tsx)): one card per open job whose ticked stages or paid money disagree with its % done, drawn from the Pipeline row's own models, the card's bar the slider for the % since v2.5805 ([`QuickfillPercentBarSlider`](../src/components/quickfill/QuickfillPercentBarSlider.tsx), stage ends as stops), Save the Pipeline box's own write and **Dismiss for one week** a `quickfill_item_snoozes` row shared by the office (kernel [`percentComplete.ts`](../src/lib/quickfill/percentComplete.ts)); off the page from v2.5774's squash (2026-10-23) until v2.5789 restored its `Quickfill.tsx` lines. The **Needs you** station (`QuickfillNeedsYouSection`) reads every office source the Dashboard's card reads through one hook and one door table since v2.5771 (`useNeedsYouInputs`, `needsYouDoors.ts`; the gates and what Quickfill holds back are named in `lib/needsYouSources.ts`, §8), and since v2.5774 the card has a third view there, **Fill them in**, a deck that clears a line's rows one at a time with a few fields each, lost bids with no reason first, then the vehicles missing a record (v2.5775, the Vehicles tab's own rows), the jobs that bought with no job account (v2.5776, the house roster's states) and the contracts out for signature a week (v2.5777, the Contract window's three doors, with no Undo) (`NeedsYouFillInDeck`, `lib/needsYou/fillIn.ts` and a `fillIn<Kind>.ts` kernel each; punch list #146); the **Job accounts** move window is on both since v2.5723. **Physical inbox** (v2.5818, punch list #158) is the tray on the office desk as a clarify deck: a paper typed once with the day it came, one press to decide it (Done · Trash · File it · Task · Ask, and since v2.5821 Waiting for and Someday, which park it in a fold under the deck, and since v2.5825 Comes back, which makes a kind that arrives every month a repeating Checklist task listed under the deck as one of the tray's routines), the count the undecided paper with its age, the Mark writing the day in words as its note, the wrapper's Mark snapshotting it (`QuickfillPhysicalInboxSection`, `office_inbox_papers`, `lib/quickfill/physicalInbox.ts`). **Messages** (v2.6098, punch list #178: the round's second station, Follow up's lanes with their counts and doors, each person once, carrying Needs you's Customers line and Today's sends; the **Texts** station of v2.5816, punch list #157, folded under its lanes) reads Messages instead of asking for a note: three bands narrowed to texts — **Needs a reply** (the queue's rows whose landing line is a text, **Reply** into the thread, **Call** the one `CallButton`, **Answer all ›** opening Messages' Answer all desk through `?answer=all`), **Not delivered** (today's and yesterday's texts Quo marked bad, **Call them** or **Send it as an email**) and **Went out today**, the receipt — and the Mark writes its note from the rows (`QuickfillTextsSection` over `lib/quickfill/textsLedger.ts` + `textsLedgerIo.ts`, the hook `useQuickfillMessages` at page level since v2.6098, `useQuickfillTexts` before it; v2.5823's rule that left a customer's text to the Texts station retired with the station). **Email** (punch list #159, five PRs) reads Gmail's own labels per shared box and per person with the metadata-only scope, senders, subjects and dates and never the words: the tables and kernels (v2.5814, `email_box_watch` · `email_box_threads` · `email_box_days`, `lib/emailIn/`), the `gmail-count` sweep every 15 minutes while `email_count_on_v1` is on (v2.5820), the two Settings cards (v2.5824, §9), the station itself (v2.5827, `QuickfillEmailSection` over `lib/quickfill/emailStation.ts` + `emailStationIo.ts`: one row per label with Gmail's count, the oldest age, the threads past the limit oldest first with a door into Gmail, what moved since the last look, **Read again**, and by hand with the reason while the switch is off or no box is counted yet) and the trend in its Mark history window, a bar a day for four weeks per label and two weeks day by day with the days nobody looked (v2.5828, `EmailStationTrend.tsx` over `lib/quickfill/emailTrend.ts`). Since v2.5830 Focus draws a station's body in one place whether folded or open and `focusBucket` folds on the last settled count (`keepFocusCounts` in `lib/quickfill/views.ts`), after a fold-and-remount loop read 1,765 requests in 3 s on 2026-10-24.

### 6c. Moneyfill
`Moneyfill.tsx` at `/moneyfill` (dev, the owner and the controller since v2.6763) — financial queues worked to zero (bank-transfer attribution), kept off the assistants' daily loop. Queues link to the existing fix surface, never a second editor: **Card charges not split to jobs** → per-row **Sort in Banking → By spender** opens `/banking?tab=sorting&q=<counterparty>` (v2.2849). History: RECENT_FEATURES.md v2.1378.

### 7. Calendar View
`Calendar.tsx` — month grid of the signed-in user's assigned stages, bids, prospect callbacks and promised bid calls (call-again days, v2.4426), planned dispatch blocks, recorded clock time, and salaried-workday / time-off layers, plus the My Day single-day card. At 640 px and under a day's cell says a count in words and a tap lists the day under the grid (v2.9446, `lib/calendarMonthCellWords.ts`, `components/calendar/CalendarPhoneDay.tsx`). All times Central. Tables read: `project_workflow_steps` (+ `project_workflows`, `projects` for names), `bids`, `prospect_callbacks`, `job_schedule_blocks`, `clock_sessions`, `attendance_incidents`, `users`, `people_pay_config`, `user_time_off`, `salary_work_schedule_templates`, `salary_work_schedule_day_overrides`. Depth: [CLOCK_SURFACES_ARCHITECTURE.md](./CLOCK_SURFACES_ARCHITECTURE.md), [SALARY_CLOCK_SESSIONS.md](./SALARY_CLOCK_SESSIONS.md); history: grep RECENT_FEATURES.md (v2.558 wave).

### 8. Dashboard
`dashboard/DashboardYourPeopleSection.tsx` — **Team's open tasks** (punch list #273, PR 3c, v2.6600): under My Inbox for the office roles (`useDashboardYourPeople` over `lib/dashboardYourPeople.ts`), one row per person with an open one-off card, the ring on their newest-moved card (`TaskRing`), *moved today* / *moved Wed* / *stuck 32 days* on Review's own age rule (`ONE_OFF_TASK_AGE`), **🔔 Remind** through `send-checklist-notification` and **Open Review**; since v2.6603 **✉ Get this every Monday** opens `checklist/PeopleWeekSheet.tsx`, the Monday email of their week with the rows' people picked (`docs/DASHBOARD_SECTIONS_ARCHITECTURE.md` row 6b).

`dashboard/DashboardProjectsStrip.tsx` — Projects on the leader's Dashboard (punch list #242, PR 6, v2.6352): under Money in in `DashboardFinancialsSection`, for `dev` and `master_technician`, a closed line in Money in's frame (the counts from `paceCounts`, the worst project from `worstWords`) pressed open to the board's `ProjectCard`s over the same `useProjectsBoard` read, which asks for a day's dollars only while open; the choice is kept per device (`dashboard-projects-open`). Since v2.7885 (punch list #397 PR 5) `Dashboard.tsx` also draws it for a `superintendent`, above Recent reports, read only.

`jobMode/JobModeArrivalCheck.tsx` — **Is it as told?** on Job Mode (punch list #382, PR 10, v2.8110): the crew's look on arrival, the first thing in the job's details (`JobModeDetailsSection`). It reads `start_check_arrival_state` and draws nothing unless a stage whose days have come has a bullet on them none of ours has seen. Each bullet has a **No**, the one send is **Yes, all as told** or **Tell Dispatch: N things not as told**, and the card then says what it kept. Since v2.8136 a send that is refused reads the list again, so the card shows what is true now or leaves, and a later read that fails keeps the card that is up. Since v2.8173 the short Job Mode page draws the card above **Open this job** (`DashboardJobModeCard`), and passes the details `arrivalAbove` so they draw no second one. The words and the Dispatch payload's reader are `lib/startChecks/arrival.ts`; the answer is kept by `start_check_arrive` (`docs/migrations/20261120100000_start_check_arrive.md`). A No reaches the Dispatch inbox as a stage check with **Open the list**, which opens the job window on Documents (`openJobDetail({ initialTab: 'documents' })`). Guide *say whether a site is as we were told*. Since v2.8245 a first read the app refuses is said on the card with its reason and no Retry (`OfflineRetryPanel`), while a first read lost to the signal stays silent. Since v2.8360 the io awaits the push to the dispatchers' phones and answers `pushed`, and a No whose push failed says *The line is in the inbox, but no phone rang. Call Dispatch too.* on the card. Since v2.8368 the send carries the ids of the bullets the card showed (`p_shown`, `docs/migrations/20261123100000_start_check_arrive_shown.md`) and the door marks those alone, so a card older than the list never marks a bullet it did not show.

`jobMode/SuperintendentCard.tsx` — the superintendent's line on Job Mode (punch list #242, PR 4, v2.6335): for a superintendent whose current or next job is a project, his project's pace above the job's details — the headline, the pace strip (`jobMode/PaceStrip.tsx`) with the real days and the stages, the target the office set, the money when it leads, the proof and the one move with **Set the %** (the Dashboard's stepper) and **Open the checklist** (the next stage with a question left, `StageChecklistSheet`) — from `list_project_board` and `projectPace` (`lib/jobs/projectsBoard.ts`), the same read and assembly the Projects board stands on; a tapped day opens in hours, since that read carries no wages. Mounted in `DashboardJobModeCard` beside `JobModeDetailsSection`. Since v2.6665 (punch list #234 PR 2) the line reads the planned finish frozen at award (*Planned finish Nov 14. At this pace, Nov 11.*), and since v2.6666 (PR 4) the card carries his month's score under the proof line — *Scored this month: 42 h under the baseline · 1 day ahead of the plan · bonus $213*, or *Not scored yet this month: no office sign-off on the percent yet.* — his own row of `superintendent_scores`, no wage. Since v2.6737 the proof line is the office's sign-off (*Signed off by the office at 25% on Nov 8*, the crew's percent provisional until then) and the hours in count the subs' sheet hours, and since v2.6776 the budget is the hours frozen at award (*70 h budget ◆ from the bid, frozen at award*), all off that read.
Since v2.7797 (punch list #396) its face is the headline, the stages as a rail ending in the finish day (`jobMode/PaceRail.tsx`, rows from `lib/jobMode/paceCard.ts`; since v2.7910 `paceRailStages` folds every bid line that is not a stage into one last row, **Other work**), the hours bar and **Set the %** on the stage in hand; the strip, the target, the money, the proof and the score sit behind **How this is figured**.
Since v2.8048 (punch list #406) the face is `jobMode/PaceReadingFace.tsx` over `lib/jobMode/paceReading.ts`: the name **Job pace**, a headline in hours (since v2.8720 *Money spent is ahead of the work.* in amber when the money leads and the hours do not), **Hours used** and **Work done** as two bars with the gap hatched, an amber question with **Still 40%** (`lib/jobMode/paceStillIo.ts`) when the percent is older than the hours, and the fold **What is this?**; the rail spreads the job's percent by price (`paceStagePrices`) and its press carries no number. Since v2.8122 `DashboardJobModeCard` also mounts it for the next stop when the card has no job of its own, clocked in with no job linked or onto a bid (`lib/jobMode/paceNextStop.ts`), and the face names that stop on one line, *Next stop: PLUM 1044 · Maple Court*.

`Dashboard.tsx` — the role-adaptive home: **My numbers** (v2.9657, punch list #506 — up to six tiles right under Needs you, each a number a page already works out, with which way it moved and a press that opens its page; **Change** on its head opens the sheet `DashboardMyNumbersChange`, where one press adds a number or takes it off, since v2.9665; `DashboardMyNumbers` over `lib/dashboard/myNumbers.ts`, → GLOSSARY *My numbers*), Clock In/Out with unified job/bid search and dispatch quick-picks, the team clock strip (approve / assign / My-Time day editor), **My crew** (v2.3613 — for anyone who supervised a job-day: reports owed with the report door, the crew's hours read-only; RPC `get_supervised_days_payload`; v2.3614 Rate my crew), **My Team** (v2.3616 — its roster is the crew the viewer supervised this week; approve controls for dev / pay-approved masters / the office only), Ready to Bill / Billed lists for staff, assigned- and superintendent-job cards, My Bids, inbox cards (since v2.6600, punch list #273, the office's **Team's open tasks** right under My Inbox: one row per person with an open one-off card, the card that moved last with its ring, moved or stuck on Review's age line, **Remind**; `DashboardYourPeopleSection`, row 6b of the Dashboard map), alert banners (stale tally, unallocated deposits, lost-bid reasons), the **Needs you** card (one hook and one door table draw it here and on Quickfill since v2.5771, `useNeedsYouInputs` and `needsYouDoors.ts`; each line's home is its surface's section, the **Customers** and **Today's sends** lines §22's, and the two under the kicker **Money on your bids** §13's: *N jobs you sold have money open* (`money-on-my-bids`, v2.5651, `useMyMoney` over `list_my_money_strip`, red when a day they named has gone by, opening the Money lens) and *A customer said they paid, and nothing landed* a week on (`paid-claims-stale`, v2.5650, `useMyStaleClaims` over `lib/jobs/paidClaims.ts`, for whoever heard it — the won bid for an estimator, the Pipeline for the office); for the office the **Job accounts** line, the current invoices a house would still move onto a job account and when the soonest window closes (`job-account-window`, v2.5723, `count_supply_house_move_window()`, also on Quickfill, opening §11's worked list); and the robots' lines (§13): *The robots have not made a round since …* for the owner and devs and *The robot is blocked on bNNN …* for the bid roles (v2.5734, `bids/robotSilence.ts`), *The robot answered your question on bNNN* for the asker (v2.5737, opening the Plans panel), *The robot found N fixtures on <bid>* for the estimator of a bid set Beside me whose fixtures wait on her check (v2.9552, `bids/robotFixturesNeedsYou.ts`, opening the bid on Counts)), and the Job Mode / Dispatch Mode phone shells (Job Mode's **Message the customer**, on since v2.5505, and its big button **On my way** / **I'm here** since v2.5573, with the tech's bio as a second text the first time since v2.5590 (since v2.6560 the I'm here sheet's last stop and the clock-out review's stop before its retry panel ask after each machine on the job's day, `MachineArrivalStop` / `ClockOutMachinesStop` in `components/machines/MachineStops.tsx`, and the day rail's job rows carry `RailMachineStops`; since v2.6559 the card's details carry a line per machine placed on the job, `JobModeMachinesLine` under the stage checklists), and on a phone its **press bar** pinned above the tab bar since v2.5905 — Turnaway, % done and Clock out over Leave report and the day's press, `lib/jobMode/pressBar.ts` — §22 and the Glossary's **Job Mode** and **Bio (a tech's)** entries; since v2.6584 the customer's words strip and since v2.6589 the **Your week** card on the Job Mode home and above Your record on the full page, `DashboardCustomerWordsStrip` and `DashboardYourWeekCard`, punch list #255, the Glossary's **Your week** entry, with the week said once as a sheet after the week's last clock-out since v2.6606, `YourWeekSheet` dealt by `ClockInOutButton`). Tables: `clock_sessions`, `jobs_ledger` (via RPCs), `user_dashboard_goals`, checklist tables. Depth: [DASHBOARD_SECTIONS_ARCHITECTURE.md](./DASHBOARD_SECTIONS_ARCHITECTURE.md) (section map), [MY_TIME_DAY_EDITOR_MODAL_ARCHITECTURE.md](./MY_TIME_DAY_EDITOR_MODAL_ARCHITECTURE.md), [CLOCK_SURFACES_ARCHITECTURE.md](./CLOCK_SURFACES_ARCHITECTURE.md). A leader whose **Dashboard view** is **Short** gets the short Dashboard in place of all of it (v2.7466, punch list #365; an early return after Job Mode's, `DashboardShortView.tsx`, the view read by `useDashboardView`; the Glossary's **Short Dashboard** entry), and the People desk gains a **Dashboard view** section where the office sets it (`PersonDeskDashboardViewSection`), for a leader or, since v2.7749, a superintendent, who with Job Mode on gets the short Job Mode page (v2.7752, punch list #384; `JobModeShortPage.tsx`, the Glossary's **Job Mode, short** entry).

Under Needs you, for the assistant and the controller, sits the **Waiting on** card (`DashboardWaitingOnLeaderCard.tsx` over `lib/dashboard/waitingOnLeader.ts`, read by `useWaitingOnLeader`; v2.7568, punch list #365, PR 2): the lines only the leader can clear, each lien row with **Remind**, and one press for the leader's signing code; the Glossary's **Waiting on card** entry.

Under the four Financials cards, for dev, master, assistant and controller, sits the **Money in** bar (`DashboardMoneyInStrip.tsx` over `lib/moneyInWeek.ts` and `lib/moneyInWeekLoad.ts`, with the deposit rule and its reads in `lib/moneyInDeposits.ts` and `lib/moneyInDepositsLoad.ts`, punch list #191, v2.5955): closed by default to one line (Came in · Still expected · Last week still out, a red RETURNED pill when a check came back), pressed open to the week line: the drawer shelf of checks typed in but not yet at the bank, last week's leftovers as an amber column, Monday to Friday and a weekend cell with every payment a chip on its day (landed, at the bank, they say it's sent, their word, a pace guess, came back, and the Stripe payout drawn but never summed), each chip a door to the job, Accounts Receivable or Banking. It reads the Accounts Receivable window's own lists, pending Mercury deposits, the Collect pile, open claims and `get-stripe-payouts`; every dollar sits in one place (v2.5937); an **In kind** payment (v2.6816, `lib/jobs/inKindPayment.ts` — a credit given instead of money, picked in the Record a cash or check payment window or typed in a payment line's Type box, with a memo saying what was given) pays its bill down like any payment but is never a chip here and never on Accounts Receivable's recorded-payment candidates (`list_unlinked_payments_for_bank_payments` leaves it out). A *Their word* or *Pace · a guess* chip on a job is a pen: it opens the Payment Chase's *Write down their word* (`SetPromisedPayDateModal` with `quickDays`, the next three weekdays and next Monday, and `contextLine`), saving through `add_job_payment_promise`; a bank, drawer, claim, landed or Stripe chip takes none. Weeks run Monday–Sunday (`weekMondayContaining`); open or closed is kept per device (`dashboard-money-in-open`); on a phone the days stack and only days with money, and today, show; Dispatch Mode home carries it too. Guide *see what money is coming in this week*.

Inside Money in, under the open bar's head, for the same four, sits the **Checks** card (`dashboard/DashboardHeldChecks.tsx` over `lib/jobs/heldCheck.ts` and `lib/jobs/heldCheckIo.ts`, punch list #437 piece 3, v2.9350): a check deposit nobody has held, with the open bills it fits to the cent and the press that holds it for them, and one line a hold when the bank answers (cleared, late, could not be read, came back). It draws nothing with no check to hold and nothing to say, and the shut bar says *Checks · N*. Needs you carries the same checks as one line (`held-checks`, `heldChecksNeedsYou`): one check with its own press, several as a count whose press opens the card in a window (`dashboard/HeldChecksWindow.tsx`), where since v2.9485 the card draws bare, with no border and no label of its own, so the window is the one frame. Both doors share one read (`lib/jobs/heldChecksShared.ts`, `hooks/useHeldCheckFacts.ts`) and one set of presses (`dashboard/useHeldCheckPresses.tsx`). **The hold** is `dashboard/HoldCheckWindow.tsx`: the bank's facts, one line a bill under *Open* and *Holds*, three totals, and *Let it go…* on a hold that exists. Payoffs (`LienPayoffs.tsx`) says where a held check is on a lien whose bills it covers and offers no payment press there.

### 9. Settings
`Settings.tsx` — grouped tabs in four zones, role-filtered (`getZonedSettingsGroups`, `src/lib/settingsGroups.ts`, v2.2088): **You** (Your account, Your dashboard), **Company** (Jobs, bills and liens (since punch list #261, v2.6516, its 29 cards under six headings by the question a person brings (28 until v2.9667 added **Clock in away from the job**, a dev's, `OffLotMilesSettingsBlock.tsx`; 27 until v2.7888 added **Trips**; 26 until v2.6656, punch list #234 PR 1b, added **Line budgets** — the company's splits per stage kind, the cost rate and the target margin, the owner's, `LineBudgetSettingsBlock.tsx`; 29 until v2.6631, PR 2, moved HCP reconcile to Data & recovery, Sub portal · pay schedule to People & teams and the office's county to Company), every card folded to its name and a line, a jump strip of the headings pinned while the page scrolls, every card on an anchor that opens it; the kernel is `src/lib/settings/jobsBillingGroups.ts`), Bids & materials, People & teams (since v2.6666 **Superintendent bonus**, the share of the labor kept a superintendent is paid, dev and master, `SuperintendentBonusSettingsBlock.tsx`), Emails & reports, What customers see, What the team sees (v2.4142; the owner or a dev since v2.6753), What everyone sees (dev, v2.5963: every screen as every role in sealed frames on an invented company, punch list #194), Contracts & terms, Contracts and clauses (the office team, v2.5285), Phone and texts (the office team, v2.5311), Flows (the office team, v2.5323), Company (since v2.6959 **Our names on plumbing permits**, the names a city lists that are us, the owner's with a dev, `PermitOurNamesSettingsCard.tsx`, punch list #307)), **System** (Dev doors (a dev, v2.5882: every door only a dev or the controller can open today, each a link, from the kernel `src/lib/settings/devDoors.ts`; punch list #188 is the audit with a call per door), Difficulty criteria (a dev, v2.7275, punch list #357: the scales a GC is rated on, their rungs and sentences, published as versions a rating and a priced bid pin to; `DifficultyCriteriaCard.tsx` over `src/lib/bids/difficultyCriteria.ts` and `difficultyEditor.ts`; [GLOSSARY.md](./GLOSSARY.md) → *GC difficulty rating*), Usage (since v2.5897 with a Guides panel over the `guide_opened` rows, which guides open and through which door, and since v2.5903 the error lines people meet by family and code over the `error_shown` rows, punch list #187), Data & recovery, Email templates & testing, Digital twins & samples, Advanced, Activity logs), **Help** (Guides, Release notes, How fast a change ships (the office team, v2.6399: how long a change has been taking from its pull request opening to the app, from the `ship-pace` cron's row; [GLOSSARY.md](./GLOSSARY.md) → *How fast a change ships*)): profile, **Push me** (v2.6026, punch list #141 PR 2: each person's own days and hours for pushes, in the Push Notifications card under Your account, one row in `user_push_hours`; since v2.6029, PR 3, the reply push holds a push outside them and the office hears at once when the holder is off), user management (dev), email templates, org toggles in `app_settings`, My email schedule ([REPORT_SUBSCRIPTIONS.md](./REPORT_SUBSCRIPTIONS.md)), and Contracts & terms — every customer-facing contract text as an index with its history, reviews and the customer's sample page, and since v2.5313 a row for each paper the office adds to a flow under *Papers on the flows* ([GLOSSARY.md](./GLOSSARY.md) → *Contracts & terms*). Contracts and clauses holds the papers our trade partners sign built from clauses, each clause for everyone or for the trades named on it, with Edit, Retire, History, *Preview per trade* and *Build a paper from clauses*; an office change waits under its clause for the owner, a controller or a dev (the owner since v2.6762), who also see it on the Dashboard's Needs you. A copy of such a paper is signed on `/contract/accept` as its clauses, in English or Spanish, at the revision the page showed, and keeps them (`clause_versions`) for the signed record (v2.5294) ([GLOSSARY.md](./GLOSSARY.md) → *Contracts and clauses*). What customers see ends with **Reviews** (`SettingsReviewsBlock.tsx`, v2.5946, punch list #185): the company's Google review link the review page asks a customer to post on (`app_settings.google_review_link_v1`, the owner or a dev sets it), this month's asks, answers, average stars, Google presses and low answers called, and the five newest answers, each opening the customer's thread; then **Customer page** (`SettingsCustomerPageBlock.tsx`, Messages cut 8d, v2.5322): the three switches on each job on a customer's portal, and every sentence of ours on a GC job's page in English and Spanish, by where it shows, which the office team changes ([GLOSSARY.md](./GLOSSARY.md) → *Customer page (shape B)*). Phone and texts holds **Who gets a new message** (`PhoneAndTextsSettingsSection.tsx` over `messages/assignRule.ts` and `assignRuleIo.ts`): the rule (`whoGetsIt`) as a table with the seats' names for the office team, and a seat picker of the office team for the owner or a dev, saved to `app_settings.messages_assign_rule_v1`; under it, for the owner or a dev, **Quo connection** (`QuoConnectionCard.tsx` over `QuoConnectionContext.tsx`, `quo/connection.ts` and `connectionIo.ts`, v2.5718): Quo's API key pasted once into Vault through `quo-config`, shown as its last four characters with when it was saved and by whom, and Quo's own numbers and members read once for the two cards under it ([GLOSSARY.md](./GLOSSARY.md) → *Quo connection*); then **Company phone seats** (`QuoSeatsSettingsSection.tsx` over `quo/seatsCard.ts` and `seatsCardIo.ts`, cut 5) matches each of Quo's workspace users, picked from Quo's members since v2.5718 (the `US…` id small under the pick, **Type it by hand** for one Quo does not list, the id typed as before without a key), to the teammate who answers on it, read by the office team and saved by the owner or a dev to `app_settings.messages_quo_seats_v1`, which `quo-send` and `quo-webhook` read ([GLOSSARY.md](./GLOSSARY.md) → *Who gets a new message*). First since v2.5538, for the owner or a dev, **Send texts** (`TextsSwitchSettingsCard.tsx` over `quo/textsSwitch.ts` and `textsSwitchIo.ts`, v2.5440): the switch that lets the office text from the company number, `app_settings.messages_texts_on_v1`, turned on after a confirm and read by the send window and `quo-send` ([GLOSSARY.md](./GLOSSARY.md) → *Send texts*). Under it since v2.7142, for the same two roles, **Text a receipt link when a card charge posts** (`ReceiptTextsSettingsCard.tsx` over `tickets/receiptText.ts` and `receiptTextsIo.ts`, punch list #299 PR 2): the receipt text's own switch, `app_settings.receipt_texts_v1`, off as it ships, turned on after a confirm for everyone with a card or for the person pressing alone, with who it texts and since when read back from the row ([GLOSSARY.md](./GLOSSARY.md) → *Receipt text*). Then, for the owner or a dev, **Read bids@** (`EmailReaderSettingsCard.tsx` over `messages/emailReader.ts` and `emailReaderIo.ts`, v2.5380): the `gmail-sync` reader's switch, `app_settings.gmail_sync_on_v1`, turned on after a confirm, and how the reader is doing in words from `gmail_sync_state`'s `last_ok_at` and `last_error` ([GLOSSARY.md](./GLOSSARY.md) → *Read bids@*). Then, for the owner or a dev, **Mail the app counts** (`EmailCountSettingsCard.tsx` over `emailIn/countCard.ts` and `countCardIo.ts`, v2.5824, punch list #159): the switch for the `gmail-count` sweep (`email_count_on_v1`), the limit in days, the shared boxes and the people whose labels Quickfill's Email station counts (`email_box_watch`), each with its labels, what the last count found, its health and its own switch, and the one lead who sees every person's rows (`email_count_lead_v1`) ([GLOSSARY.md](./GLOSSARY.md) → *Mail the app counts*). Your account also holds **Mail Quickfill counts** (`MyMailCountCard.tsx`, v2.5824) for a person on that list: their labels, what is kept, who sees it and their own switch. Your account also holds **Your bio** (`YourBioCard.tsx` over `lib/bio/bio.ts` and `bioIo.ts`, v2.5587) for the people who press On my way, primaries, helpers and the office team: the office's lines about them as a customer gets them, with a Say it / Don't say this switch a line saved through `bio_line_say` ([GLOSSARY.md](./GLOSSARY.md) → *Bio (a tech's)*). Your account also holds **My way** (`MyWayCard.tsx`, `tell_customer_prefs`, v2.5597) for the office team: per Tell the customer moment, *Ask me first* or *Send it and show me the receipt*. Your account also holds **Your signature on an email** (`SignatureCard.tsx` over `lib/messages/signature.ts` and `signatureIo.ts`, v2.6038, punch list #207 PR 1) for the office team: the name and the cell from the account, the title (`users.title`) and two lines of their own (`users.signature_lines`, migration `20261028230000`), drawn under the words of every email sent from Messages with nothing after them, and *As it goes* showing the lines as the email carries them. Under it sits **Your card and footer** (`YourCardCard.tsx` and `PhotoRingSheet.tsx` over `lib/brandKit/`, v2.6943, punch list #313) for everyone but a subcontractor: a person's email footer and business card drawn from their own facts and photo (`drawKit` over the look the owner chose), with the photo placed in its ring on a sheet, the name on the card (`users.card_name`) and the title, *Download the picture* and *Copy the picture* for the footer, and *Download the print file* and *Download a sheet of ten* for the card; the presses stay dead until there is a photo, and the card says why. Since v2.6951 it carries a *Look* row when the owner offers more than one look (`lib/brandKit/looks.ts`: the same layouts in other colours), and the owner switches looks on and off and sets the default on Settings → People & teams → *Card and footer looks* (`CardLooksCard.tsx`, the owner's card and a dev's since v2.7139, `approvesCardLooks`, over the `app_settings` row `card_looks_v1`). Since v2.6956 it also carries a *Card size* row under *Business card* when the owner offers more than one size (`lib/brandKit/sizes.ts`: the card's back with a larger photo or larger words, in any look), and the same owner's card switches sizes on and off under *Card sizes* (the row `card_sizes_v1`). The office opens the same card for a teammate from People → Users, a row's menu, *Card and footer…* (`CardAndFooterWindow.tsx`), and *Cards and footers* there lists the team, makes a card for everyone ready and names who is held (`TeamCardsWindow.tsx` over `lib/brandKit/team.ts`). For a master or a dev it also holds **Your signing code** (`LienSignCodeCard.tsx`, v2.5788, `#settings-lien-sign-code`): four to six digits he sets himself, kept salted in `user_sign_codes` and checked in the database, which the Lien desk takes on anyone's screen (§6). Depth: [SETTINGS_TABS_ARCHITECTURE.md](./SETTINGS_TABS_ARCHITECTURE.md). Data & recovery also holds the **Draft bills on paid jobs** sweep (v2.2846; the controller's with a dev since v2.6766, Retire behind the job's number): never-sent draft bills sitting on Paid-in-Full jobs, retired as audited deletes into Recently deleted. Flows holds the steps each customer, trade partner, architect, residential customer, sub and candidate goes through (the five flows of `flows/editorKinds.ts` since v2.5498, the candidate's the sixth since v2.5812; since v2.5712 the tab opens on the flow `?kind=` names, `kindFromParam`, and since v2.5796 on the step `?step=` names with its Call script open, the Tell the customer receipt's door), by lane, with what finishes each step, whose move it is, its nudge (**Off · Offers · Sends** per step since v2.5595), its call script (v2.5596) and its papers. Every change is tried on everyone before Save, which writes it all at once, with History, Removed and How it is going beside it ([GLOSSARY.md](./GLOSSARY.md) → *Flows*). Jobs, bills and liens also holds **Stage checklists** (`StageChecklistSettingsCard.tsx`, v2.6077, punch list #164; read-only since v2.6581, punch list #237 PR 4) for dev, master and assistant-like roles: the company's questions for Rough In, Top Out and Trim Set, which the crew answers on the phone, read back from the job's Documents tab where they are written now, each with the job it came from, and the ones taken off with their reason ([GLOSSARY.md](./GLOSSARY.md) → *Stage checklist*), and **Photos** (`ReportPhotoSizeSettingsBlock`, v2.6083, punch list #189): the long edge a report photo is shrunk to, Small 1200 · Medium 1600 (the default) · Large 2400, saved on the pick by a master or a dev and read by the assistants ([GLOSSARY.md](./GLOSSARY.md) → *Report photos*), and since v2.6210 (punch list #220) **The office’s county for sworn statements** (`OfficeCountySettingsBlock.tsx`: the one row `app_settings.office_county`, seeded *Guadalupe*, the office roles may change it under the migration's key-scoped policy), the county the Legal desk's Swear a statement window starts its venue line on. Bids & materials' **Bid Cover Letter Defaults** (`BidCoverLetterDefaultsSettingsBlock`) also holds the company's default sales tax rate for bids since v2.5653 (`app_settings` `bid_tax_rate_pct_v1`, seeded 8.25), which a bid's own Tax % box on Takeoffs saves over as `bids.tax_rate_pct` (§13). Digital twins & samples lists the live twins, each row ending since v2.5741 with **Archive** (the twin's live keys revoked, then `archive-user`; never a hard delete) and an *N archived* fold under the fleet with **Restore** (`TwinArchivedFold.tsx` over `twins/fleetArchive.ts`), and under the Sample accounts card the walk tester's line (`WalkTesterLine.tsx`, v2.5738, §22). People & teams carries, since v2.6545 (punch list #269), **Themes on the record** (dev, [`LegalThemesSettingsBlock.tsx`](../src/components/settings/LegalThemesSettingsBlock.tsx)): the catalog of plain-words names for the patterns to find again across a person's record, each with what counts, counsel's words, its live mark count and the proof behind the marks, edited in place and retired never deleted (`legal_themes`, `legal_theme_marks`; [HR_FILES.md](./HR_FILES.md) → Themes on the record). Jobs, bills and liens carries, since v2.6441 (punch list #254), **Rates charged by crew** and **Markup on materials** (dev, [`RatesChargedByCrewSettingsBlock.tsx`](../src/components/settings/RatesChargedByCrewSettingsBlock.tsx), [`MaterialsMarkupSettingsBlock.tsx`](../src/components/settings/MaterialsMarkupSettingsBlock.tsx)): the company's rate for a crew's hour by who was out, its master-with-a-helper row on the v2.6431 key `app_settings.hourly_charge_rate_v1` ($285.00 to start, never the wage a worker is paid; the **Rate charged for an hour** card that held it alone, v2.6431 to v2.6446, is gone), and the markup over cost on materials, the card ending since v2.6461 on **Who counts as what** ([GLOSSARY.md](./GLOSSARY.md) → *Crew-day and the rate card by crew*); a job's own rule sits in `jobs_ledger.charge_rule`, its flat rate in `jobs_ledger.hourly_charge_rate`, set on the job window's Edit tab or in the Charges window.

Between Company phone seats and Read bids@, Phone and texts holds **Inboxes** (`BoxesSettingsCard.tsx` over `messages/boxesCard.ts` and `boxesCardIo.ts`, residential R6, v2.5495): the team inbox and the bids inbox, each with who it is for, its email address, and its phone kept as `(NNN) NNN-NNNN` with its Quo number id, one **Quo number** pick from Quo's numbers since v2.5718 (the `PN…` id small under it, **Type it by hand** for one Quo does not list, both typed as before without a key), read by the office team and saved by the owner or a dev to `app_settings.messages_boxes_v1`; an empty field keeps today's company number or bids@, and nothing reads the row until the two inboxes are switched on (guide `set-up-the-two-inboxes`). Since v2.5916 (punch list #186) **Model keys** (`ModelKeysSettingsCard.tsx` over `src/lib/models/modelKeys.ts` and `modelKeysIo.ts`) sits under Inboxes for the owner or a dev: a language model's API key pasted once into Vault through `model-config`, shown back only as its last four characters, when and by whom, so the report form's **Talk it through** drafts the report through `report-draft`; since v2.5991 **Test the key** asks Claude one short question with it and shows *The key works* or Anthropic's own reason.
**Reply push** (`ReplyPushSettingsCard.tsx` over `messages/replyPushSwitch.ts` and `replyPushSwitchIo.ts`, v2.5484) sits after Read bids@ in Phone and texts, for the owner and a dev: the switch for R5's minute reply push, `app_settings.messages_reply_push_on_v1` (`REPLY_PUSH_ON_KEY` in `messages/notifyPlan.ts`), turned on after a confirm and off without one, with what it means in words. Guide `turn-on-the-reply-push`. Under it, **Office hours** (`OfficeHoursSettingsCard.tsx` over `messages/officeHoursCard.ts`, v2.5709, punch list #140 PR 1): the days the office is in and when it opens and closes, saved into `app_settings.messages_office_hours_v1` by the owner or a dev with the tech's hour and the after-hours number kept, the line read by everyone else on the page (guide `turn-on-the-reply-push` → *Set the office hours*). Under it, **Missed calls** (`MissedCallReplyCard.tsx` over `messages/missedReplyCard.ts` and `missedReplyCardIo.ts`, v2.6018, punch list #195 PR 2): the switch **Text back a missed call** (off as it ships, a confirm when it turns on) and the three lines `quo-webhook` texts a caller nobody answered (in office hours, after hours, with a voicemail; v2.6012, `quo/missedReply.ts`, `app_settings.messages_missed_call_reply_v1`), the gates in one sentence, and **Last texts back**, the last ten `missed_call_replies` with what went or why nothing did, each naming the caller from the record the thread names — the customer, the trade partner, the roster, the lead — else the number (`claimWho`, v2.6036); the owner or a dev sets it, everyone else reads. Guide `text-back-a-missed-call`. Last, **Reminders the app offers** (`RemindersSettingsCard.tsx` over `messages/remindersCard.ts` and `remindersCardIo.ts`, v2.5720), for the owner and a dev only: every step whose reminder the app can text, across the flows as saved and under its flow's name, each with Settings → Flows' own control **The app and this reminder** (Off, Offers, Sends) over the one setting `messages_nudge_app_sends_v1` through the Flows tab's io (`flows/appSendsIo.ts`), and the text the morning run would send under it; the switch card's Reminders door on Messages lands on it (`#settings-phone-texts-reminders`). Guide `offer-the-apps-reminders`.

The Developer group's dev-only blocks end with **Docsmit · certified mail from the app** (`DocsmitDevSettingsBlock`, v2.5387): the connection's secrets to Vault through `mail-config` (the password hashed in the browser), the `docsmit_*` switches in `app_settings`, **Test the connection** and **Poll now** (`docs/DOCSMIT_LIEN_RUN_PLAN.md`).

### 10. Notifications
Workflow step-change emails: per-step flags plus `step_subscriptions`, sent non-blocking by the `send-workflow-notification` edge function using `email_templates` (variables like `{{project_name}}`, `{{stage_name}}`); recipients matched from `people`/`users`. Depth: [EDGE_FUNCTIONS.md](./EDGE_FUNCTIONS.md); scheduled report/email streams are a separate system: [REPORT_SUBSCRIPTIONS.md](./REPORT_SUBSCRIPTIONS.md).

### 11. Materials Management
`Materials.tsx` — tabs in three named groups (v2.6851): Plan (Parts Book | Assembly Book | PO Builder) · Purchase (Purchase Orders | PO Generator | Supply houses (AP invoices, with **Search every bill** over them since v2.8409, `BillSearch.tsx`) | Held for suppliers | What we buy, the bills' lines added up, the office and since v2.8850 an estimator, v2.7114) · Track (On site, with Scan a label, Print labels and, since v2.7272 for the roles that may print a run, Print future stickers as presses; on a phone since v2.8282 Track's name opens On site for a role whose Track holds it alone and the presses are a scan icon and a print icon, whose Print sheet is `MaterialsPrintSheet` over `lib/materials/printSheet.ts` | Deliveries, every job's loads by the day each is due with the late one first, the office and an estimator, v2.9642, `MaterialsDeliveriesTab.tsx` over `lib/materials/deliveriesByDay.ts`, `deliveryLoads.ts` and `deliveryLoadsIo.ts`, and since v2.9684 the hour a load came, who said a short one is missing what, and **It's here** opening the arrival sheet `DeliveryArrivalSheet.tsx` over `lib/materials/deliveryArrival.ts`, which the Job Mode card's *On this job now* line opens too, and since v2.9700 the sheet lands an order's parts in the job's Unsorted place where the load's typed number is one purchase order's whole name, `lib/materials/deliveryLanding.ts`). Tables: `material_parts`, `material_part_prices` (+ history via the `track_price_history()` trigger), `material_templates` (+items, nestable), `purchase_orders` (+items), `supply_houses`, `supply_house_invoices`, `material_po_generator_entries` — schema details above under Materials Management Tables. `supply_part_codes` (v2.6901, `20261111020000`) keeps each supply house's own number for a part: *Their numbers* under a part's prices (`PartHouseNumbers.tsx`, in the Parts Book's and Takeoffs' price windows) and the **House numbers** window on the Parts Book (`HouseNumbersWindow.tsx`), with **Codes with no part** beside it since v2.7121 (`CodesWithNoPartWindow.tsx`, the office roles: the bills' codes no part carries yet, most dollars first, each with the matcher's offer and **This is it** to teach it), read by the part matcher `src/lib/materials/partMatch.ts`, which also draws *Already in the book* on the Add Part form (v2.6898). **Paste a price** (v2.6903, `QuickPriceWindow.tsx`; since v2.6908 the second item of **Price sheet ▾** on Takeoffs and, since v2.6920, on the Parts Book, and *A price from a quote or a call…* above *Their numbers* in both price windows) files one row from a quote or a call through `price_row_file`: kernels `src/lib/materials/priceSheet/pastedRow.ts` (text to rows, no model) and `rowCard.ts` (a row as a card). **Price sheet ▾** on the Takeoffs title row and, since v2.6920 with no bid, on the Parts Book (v2.6908, `PriceSheetDoor.tsx`) reads a dropped or pasted quote into `supply_papers` / `supply_paper_groups` / `supply_paper_lines` and opens it in `PriceSheetPanel.tsx`, a drawer beside the takeoff: kernels `sheetText.ts` (a PDF's text layer), `sheetHouse.ts` (which house, and the sheet's number and days) and `sheetPlan.ts` (every row in one bucket, each fixture's add-up check). Since v2.6916 the panel places a filed fixture on the bid (`sheetFixtures.ts`: the bid's row by tag, the assembly reused or made, the bundle price; `PriceSheetTakeoff` is what `BidsTakeoffTab` lends it). **Duplicate Materials** (`/duplicates`, `Duplicates.tsx`) merges two copies of a part since v2.6921: *Keep this one* calls `merge_material_parts`, *Same model number* groups by `sameModelGroups`, and *Not the same part* writes `material_part_distinct_pairs` (`src/lib/materials/mergeParts.ts`). `supply_house_invoices.credits_invoice_id` (v2.5035, `20261010004500`) pairs a credit with the invoice it credits: a self-reference set null on delete, on a credit only (`supply_house_invoices_credits_invoice_check`), and the `supply_house_invoices_credit_pair_guard` trigger refuses another house's invoice. Since v2.5723 `?tab=supply-houses&list=movable` opens the move window's worked list, the door of the Dashboard's and Quickfill's **Job accounts** line (§8). Since v2.6095 (punch list #179) a bill's PDF or picture can fill the Add invoice window's fields: `bill-read` reads it (`supply_bill_reads` logs every fill), the row keeps the read in `supply_house_invoices.bill_read` with `bill_attachment_id` naming the thread file (`20261030010000`), the switch `bill_read_on_v1` is on (`20261030020000`), and `?tab=supply-houses&house=<id>&bill=<attachment>` is the thread's *Record this bill* door ([GLOSSARY.md](./GLOSSARY.md) → *Supply-house bill capture*). Since v2.6819 (punch list #298) a bill's lines are rows: `supply_papers` + `supply_paper_lines` with the view `supply_purchase_lines` (`20261109170000`), written at Save of a filled bill and from the row's **Look** window through `supply_paper_save` / `supply_paper_accept` (`20261109210000`), and since v2.6882 by the `bill-lines-sweep` edge function from the PDF a typed bill links (holds in `supply_bill_holds`, `20261110230000`); the row's **Lines** cell says *adds up*, the gap, or *counted as read by …* ([GLOSSARY.md](./GLOSSARY.md) → *Supply house bill lines*). Since v2.7088 (punch list #334 PR 5) an expanded house's card leads with its bills (`materials/SupplyHouseBillsCard.tsx`, kernel `src/lib/materials/supplyBillGroups.ts`): up to four summary numbers, the bills in groups by due day, and a **Mark paid** on each bill that changes the row in place; **Job accounts** folds under them, and `?tab=supply-houses&house=<id>&due=<YYYY-MM-DD>` lands on that due day's group. Depth: [MATERIALS_TABS_ARCHITECTURE.md](./MATERIALS_TABS_ARCHITECTURE.md). The **Price coverage** button/modal (named "Supply Houses" until v2.2903) reports how many parts carry a price at each supply house. Parts Book opens with **What your materials cost** (v2.4391), a card that tracks what the parts you bid with cost against February.

### 12. Action History & Audit Trail
`project_workflow_step_actions` — append-only ledger of step state changes (who, when, action type, notes), rendered on each Workflow step card. Deletion capture is a separate system — see §19.

### 13. Bids Management
The [robot question RFI modal](recent-features/v2.9749.md) uses the bid’s existing RFI queue for review, delivery and replies.

**Estimating Insights** (v2.9956) opens from Consolidated and links plumbing outcomes to labels, reported values, a comparison plot and map.
The same bid opens from a pin or a result list.

`Bids.tsx` — the estimating pipeline: Bid Board (+ the 🤖 group tab, v2.2527 — the Robot Board, a mirror of the human board with a robot column since v2.3222, and Audits, the robot-feedback review lane (v2.2517: quick links, twin questions, sectioned notes, receipts; tables `bid_audits`/`bid_audit_notes`), as lenses; the robot's envelope opens at send, v2.3222), Followup, Unsent/Working Kanban, Counts → Takeoff → Cost Estimate → Pricing (price-book versions, margins) → Cover Letter → Submission, plus RFI / Change Order / Lien Release. **[BIDS_SYSTEM.md](./BIDS_SYSTEM.md) is the authoritative doc** for all tabs, workflows, and integrations; component maps: [BIDS_TABS_ARCHITECTURE.md](./BIDS_TABS_ARCHITECTURE.md), [BIDS_TAKEOFF_TAB_ARCHITECTURE.md](./BIDS_TAKEOFF_TAB_ARCHITECTURE.md), [BIDS_PRICING_LABOR_TABS_ARCHITECTURE.md](./BIDS_PRICING_LABOR_TABS_ARCHITECTURE.md), [BID_SUBMISSION_FOLLOWUP_TAB_ARCHITECTURE.md](./BID_SUBMISSION_FOLLOWUP_TAB_ARCHITECTURE.md). Core tables: `bids`, `bids_count_rows`, `bids_submission_entries`, `cost_estimates` (+labor rows), `price_book_versions`/`price_book_entries`, `bid_pricing_assignments` — schema details above under Bids Management Tables. **Money on my bids** (punch list #129, v2.5646–v2.5651 and v2.5655; guide `see-where-a-job-you-bid-stands-on-money`): the job's people (`is_job_people` — the office, the job's account manager, the bid's estimator or account manager; §6) read a job's money through the bid it came from, with no `jobs_ledger` row. Under a won bid's **Job** block sits the **money line** (`BidMoneyLine.tsx` over `lib/bids/bidMoneyLine.ts` and `list_bid_money_strip`, v2.5647: the job's stage, what is still open on its bills by the AR page's own bill truth, the customer's last word with who heard it; quiet, amber with money open and no word or a claim with nothing landed in a week, red past the word, green when paid) with its doors — **Send the pay page** (the Pipeline row's customer sheet on Text or Email with the bill's pay page as `{bill}`), the customer's speech bubble (their door), **Write down their word** (v2.5648, §6's promise sheet on the job) and **Trail** (v2.5651, `BidMoneyTrail.tsx` over `lib/bids/bidMoneyTrail.ts`: the bills, the payments, every live word and the job's lines in Messages, newest first). The Followup bar's seventh pill **Money** (`?tab=money`, `BidsMoneyLens` over `lib/bids/moneyLens.ts`) lists every won job with money open in chase order, each row the money line in its compact form, *Only my bids* on by default for an estimator or a primary, over one `list_bid_money_strip` read for the board's won bids in `useBidBoardScope`; the Dashboard's **Money on your bids** lines are §8's. **The price breakout** (punch list #128, closed 2026-10-29; its folder `to-dos/bid-price-breakout/` is deleted, the mock-up and the prototype in git history at the deleting commit): Pricing costs labor at the bid's own `cost_estimates.labor_rate`, else the crew rate (`effectiveLaborRate` in `Bids.tsx`, v2.5652, the strip's revenue hover saying so), and the sales tax rate is the bid's own `bids.tax_rate_pct`, saved from the Takeoffs Tax % box, null for the company default set on Settings → Bid Cover Letter Defaults (`lib/bids/bidTaxRate.ts`, v2.5653), counted in the Workbench's cost total since then. **The robots' rounds** (punch list #142, v2.5730–v2.5737, v2.5751, v2.5753; [twins/HANDOFF.md](./twins/HANDOFF.md) → Day-to-day operation): a Mac that stays on makes a round every five minutes (the Console's **Copy rounds kickoff**, `docs/twins/kickoffs/rounds-operator.md`), its heartbeat saying in words where the robot is (`twin_runs.progress`); the Bid Board says a live bid's robot in one line of words and a bar of five under the bid's name (`lib/bids/robotLine.ts` over `robot_progress()`, `RobotLineView`, punch list #468 step 3), a press on the words opening the status sheet with *Read the run* and *Leave this one to me*, a bid left to a person reading *Left to you* and a sent bid keeping its line while a robot is live on it; the Console's first card is **Rounds**, each key alive, quiet or asleep with **Stop the rounds** (`robot_agents()`); the Queue and the dispatcher read one rule (`_shared/shadowEligibility.ts`, v2.5753); and the **Plans** button at the end of the bid-detail tab row, while the tab holds a bid, opens the Plans panel (`BidPlansPanel.tsx`): the plans answer first from `bids_plan_pages` (written by the robot's `put_plan_text` or once by the opener's browser; `lib/bids/planText.ts`), **Ask the robot to look** files a `bid_plan_questions` row the next round answers with the sheets it cites and never a count before send, and **Make this an RFI** makes a `bids_rfis` row. The Dashboard's robot lines are §8's; the guide `use-the-robots-and-the-new-bid-tools-as-an-estimator` gathers it all for an estimator (v2.5743, its cards since v2.5747) ([GLOSSARY.md](./GLOSSARY.md) → *Round (robots)*, *Robot icon*, *Console*, *Plans panel*).

### 14. Integration Features
Clickable addresses (Google Maps), `mailto:`/`tel:` links, and `#step-{id}` deep links into Workflow — used across Dashboard, People, and step cards.

### 15. Banking (`/banking`)
`Banking.tsx` — Mercury (Ledger, By spender, By category accounting labels, Accounting rules/suggestions) and Stripe (Invoices, Data) products; org-wide label and rule tables (`mercury_drag_sort_labels`, `mercury_accounting_label_rules`), transaction attribution, and job splits. Each Approvals card says the day the charge was made since v2.5804 (`mercuryChargeDayPhrase`), and the **Account nicknames** window (a dev's and, since v2.6761, the controller's) shows each Mercury account with Mercury's own name, kind and balance, its numbers and newest lines since v2.5806 (`lib/banking/accountFacts.ts`). The dev-only **Cost batches** tab (v2.6115, `?tab=cost_batches`, `BankingCostBatchesTab.tsx` over `lib/costBatches/`) lists every cost batch with Revert, filtered to one job on request; the move itself is made on the job window's Costs tab (`JobWindowCostMovePanel` → `CostMoveModal`, `src/components/costBatches/`) ([COST_BATCHES.md](./COST_BATCHES.md)). Since v2.7352 the Ledger tab's lines say when they paid a sub and offer the match to an open one (`banking/BankLineSubPayment.tsx` over `useBankLineSubPayments`; `GLOSSARY.md` → *Sub payments ledger*). Depth: [BANKING_TABS_ARCHITECTURE.md](./BANKING_TABS_ARCHITECTURE.md); capability grants: ACCESS_CONTROL.md → Banking attributors.

### 16. Map (`/map`)
`Map.tsx` — Leaflet map of jobs/bids/estimates with a geocode cache (`address_geocodes`, `geocode-address-batch` edge function; an address no service could place is kept in `address_geocode_misses` and not asked again while the miss stands), polygon draw, and a geocode review modal. Access: dev / master / assistant / controller / estimator. History: grep RECENT_FEATURES.md for "Map". **The first view** (v2.4791) is the office: the anchor diamond with its 25 / 50 mile rings and the Bid Board map's home fit; **Fit all** frames every pin and the office; a pin more than 300 miles from the office is drawn but never fitted and is listed under the map by address with its count and distance (`src/lib/map/mapPageFirstView.ts`). Since v2.4796 the page draws on the shared `PinsMapCanvas` (with a `children` slot for its draw tool, court layer and fly-to; since v2.7809 inside `PinsMapFrame` on its Leaflet half, which adds **Satellite** and **Time** on the map that is already up, so the drawn area and the layers stay through a press): a clicked pin's card carries Open and Directions, a phone shows the card as a bar under the map, and the wheel scrolls the page until the map is clicked (`src/lib/map/mapPagePins.ts`). Since v2.4802 a pin is colored by status — a job by its Pipeline section with the Collections ring, a bid by its Bid Board section with the due ring, an estimate violet — and the chips over the map are the key and the switches with counts, Paid / Lost / Estimates off by default, with a per-device **Cluster** toggle (`src/lib/map/mapPageSections.ts`, `mapLayerFilter.ts`). Since v2.4804 the map draws **one pin per address** (the count as a badge, the liveliest record's color, the most urgent ring) and a **rail** replaces the table — the filter box, the selected place's card with Open per record and Directions, the three distance bands from the office as filters, the places nearest the office with a hover pulse — while the drawn area filters the map and the rail (`src/lib/map/mapPagePlaces.ts`, `src/components/map/MapPageRail.tsx`). Since v2.4805 a line under the map counts the records with no map location and the addresses far from the office and opens the **address sheet** (`MapAddressSheet`: no address, not found with the geocoder's reason, far with a Google re-check; `src/lib/map/mapPageUnplaced.ts`); the geocoding list left the header and the Debug corner is gone — Review geocodes is reached from the sheet. Since v2.4807 a **Precincts** chip draws the court areas for every viewer without the mode, and a place's card names its justice court from the layer. The refresh train (v2.4791 → v2.4807) is closed; its plan and mock-up live in git history (`to-dos/README.md`, the closure line).

**Court areas** (v2.4769): the toolbar's **Court areas** toggle, for the office cohort, opens a mode in which the polygon tool draws a justice precinct instead of a filter; the shape is named (county, the county's own precinct label, a label, where it was drawn from) and saved to `court_areas`; every active area draws on the map with its name, and the panel under the map lists them by county with Rename and Remove and says how many pinned addresses sit inside a drawn area, outside every area, or on a line. Since v2.4770 the panel's **Classify now** puts every property record in its precinct from the areas through `court-precinct-nightly`, which also runs each night at 06:20 UTC: it writes `customer_addresses.jp_precinct` / `jp_precinct_source` / `jp_precinct_note` (a point within 100 m of a line reads *2 or 3 — on the line*), a precinct typed by hand on the property record wins over the map, and since v2.4778 a record with no county takes the area's (`county_source = 'map'`). A county's published precinct lines load with `scripts/import-court-areas.ts` (dev-run; hand-drawn areas are never touched).

**Painted maps** (punch list #345, v2.7202 the tables, v2.7211 drawing by hand): not a page of their own, and on the Map page only as a layer. A painted map is lines and places on a job or a development (`painted_maps`, `painted_map_lines`, `painted_map_places`; → `GLOSSARY.md`, *Painted map*). It shows as one line under the address in the job window's top band ([`JobPaintedMapsStrip`](../src/components/paintedMap/JobPaintedMapsStrip.tsx), on every tab), with **＋ Paint a map** beside it; the same strip sits on the Job Mode card (`JobModeDetailsSection`) and, the maps alone, on the On my way sheet, and `DevelopmentPaintedMapsStrip` puts the site's maps and each lot's under a development's address. The line asks through [`paintedMapDoor`](../src/lib/paintedMap/paintedMapDoor.ts) and the one host in the Layout ([`PaintedMapHost`](../src/components/paintedMap/PaintedMapHost.tsx)) answers with the start sheet or [`PaintedMapWindow`](../src/components/paintedMap/PaintedMapWindow.tsx), a portal at `PAINTED_MAP_WINDOW_Z`. [`PaintedMapCanvas`](../src/components/paintedMap/PaintedMapCanvas.tsx) is Leaflet over the view from above with a Streets switch, and since v2.7990 it mounts `PaintedMapGoogleCanvas` in its place for a saved map opened to be read, and since v2.8236 for every use but Time and a picture (a walk v2.8212, a place v2.8235, a line by hand v2.8236), when the browser key is set and Google has not failed on the page (→ `GLOSSARY.md`, *Painted map*); it draws a line by hand (a press adds a corner, a drag moves one, a held press places one) and the magnifying glass that rides above a dragging finger on a phone. Walking a line (v2.7220) is [`usePaintedWalk`](../src/hooks/usePaintedWalk.ts): `watchPosition` while the bar says *Painting*, the screen held on with the Wake Lock API, a pause whenever the page leaves the screen, and the walk kept in the phone's own storage until it is saved or thrown away. The rules are pure kernels in `src/lib/paintedMap/` (the line's geometry, a walk turned into a line, the walk's own state and its pauses, the draft's moves and Undo, the rows and the words). **Share** (v2.7223) opens [`PaintedMapShareSheet`](../src/components/paintedMap/PaintedMapShareSheet.tsx): a link made by the `painted-map-link` function on the first press that sends it (no **Make a link** step since v2.7790, punch list #394: `paintedMapShare.ts` says which presses are drawn and which one leads), to text from the person's own phone (**Text it from my phone…**, the phone's Messages with the words written), to text to the job's customer from the company's number (**Text the customer…**, v2.7338, named **Text it…** until v2.7790: the office team on a map that is on a job, the customer's box through `ContractTextDoor`, words in `paintedMapText.ts`), to copy, to hand to the phone's own share sheet or to show as a code to scan, and **End this link now**. The link opens [`PaintedWay`](../src/pages/PaintedWay.tsx) at `/way/:code`, a public page outside the Layout that draws the map on the same canvas, with **Directions to the start** and **Show where I am**. Under each line's length the page says how the line was made in one sentence (v2.7408, `wayLineUnderWords` in `paintedWay.ts`). The function can also keep who opened a link (`way.open` and `way.here`, v2.7413, into `painted_map_link_visits`, v2.7411) (→ `EDGE_FUNCTIONS.md`, *painted-map-link*). Under the link the sheet offers a copy (v2.7225, [`PaintedMapCopies`](../src/components/paintedMap/PaintedMapCopies.tsx)): **Make a picture** draws the view from above, the lines and the numbered places on a canvas (`paintedMapPicture.ts` for where each tile and point lands, `paintedMapPictureIo.ts` for the drawing) and hands the image to the phone's share sheet or to Downloads; **Print, or save as a PDF** builds one Letter page that carries its own pictures (`paintedMapPrint.ts`) and files it through `printWhenReadyAndFile` (`docs/SENT_COPIES.md`). **A .kml file** and **A .gpx file** (v2.7226) write the lines and places for another map from the pure `paintedMapFiles.ts`. The header's search (v2.7227) holds a window door, **Paint a map** (`/dashboard?paintMap=1`), and a *Painted maps* group with one door a map (`/dashboard?paintedMap=<id>`, [`paintedMapSearch.ts`](../src/lib/paintedMap/paintedMapSearch.ts), read by `loadPaintedMapsForSearch` when the box opens); the host reads either key on any page and takes it off the address. The start sheet opened with no job opens on the person's next or last job when the app knows one (`pickerGuess`, v2.7915 and v2.7933), else on **Which job is it for?**; a map started with **Paint now and pick the job later** offers **Pick the job it is for** over that same picker (`PaintAMapJobPicker`), and a saved map on no job offers **Put it on a job…**. As a layer (v2.7228): [`PaintedMapsLayer`](../src/components/paintedMap/PaintedMapsLayer.tsx) is a child of any react-leaflet map, fed by [`usePaintedMapsLayer`](../src/hooks/usePaintedMapsLayer.ts), which reads one job's maps or every map only while its layer is on. The Map page turns it on with the **Painted maps** chip beside Precincts (`MapPageView`), and `OnSiteMap` takes it as `painted` from the job window's Materials tab and the phone's site map. In the job window's Documents tab (v2.7393): a **Painted maps** section after the plans lists the job's maps and its development's ([`JobDocumentsPaintedMaps`](../src/components/jobs/JobDocumentsPaintedMaps.tsx)), each a door to the live map; a printed copy stays under *Sent from this job*. On the Documents page (v2.7409): a **Painted maps** tab, `/documents?tab=painted-maps`, lists every map the reader can open with where it is, what is on it and who painted it ([`DocumentsPaintedMapsTab`](../src/components/documents/DocumentsPaintedMapsTab.tsx)). On a task (v2.7342 with a place, v2.7363 and v2.7364 by itself): a task window's Where row has a **Map** press ([`TaskMapField`](../src/components/checklist/TaskMapField.tsx)) that opens the sheet **A map for this task**, to pick a painted map or paint a new one (v2.7366), the Roadmap's Add task window and a roadmap task's card picking only (v2.7368), and the task's card draws the map ([`TaskMapBlock`](../src/components/checklist/TaskMapBlock.tsx)) → `GLOSSARY.md`, *Painted map*. Since punch list #392 the Dashboard's top row carries **Paint a map** ([`PaintAMapPress`](../src/components/paintedMap/PaintAMapPress.tsx), v2.7859), a save draws the Saved band with **Text it from my phone…** ([`PaintedMapSavedBand`](../src/components/paintedMap/PaintedMapSavedBand.tsx), v2.7866), and every map is started on a job through **Which job is it for?** ([`PaintAMapJobPicker`](../src/components/paintedMap/PaintAMapJobPicker.tsx), v2.7868), which also serves **Change the job**, **Put it on a job…** and **Move it to another job…**. Access: whoever can open the job, or reads a task that carries the map (`ACCESS_CONTROL.md`, *Painted maps*). Guide: `paint-a-map`.

### 17. Prospects (`/prospects`)
- **Page**: [`Prospects.tsx`](../src/pages/Prospects.tsx), which opens on **Overview** (v2.8767, punch list #450, `?tab=overview`, [`ProspectsOverview`](../src/components/prospects/ProspectsOverview.tsx) over `lib/prospects/funnelOverview.ts`: the page as three funnels of four steps with their counts, the ratio between two steps and a press for each); since v2.8776 its top row is **Overview**, **Jobs**, **Hires** and **Subs**, each funnel with its four steps in a row under it (`FunnelStepRow`, `prospectsPillRow`), and the surfaces below, top-level tabs of their own until v2.8770, are those steps:
  - **Customers** — the sales-lead pipeline, with sub-tabs **Follow Up**, **Prospect List**, **Convert**, and **Activity** (renamed from **Team** in v2.708; per-user/per-day marked+updated activity tables). Since v2.5559 (punch list #110) the deck finds three kinds of company through the top row — **Customers**, **Jobs to GC** (an owner, developer, architect or owner's rep with a job we could build as the GC) and **Subs** (a trade company for the bench) — one `prospects.kind` with each kind's facts (`source`; a sub's trades, range and language; a lead's role), its own last press (**Add to the bench ✓** opens the bench's Add a company filled from the card, `gc_add_company`; **Asked us ✓** opens Add customer) and its own Prospect List and Activity; Convert stays on Customers. Kernels `src/lib/prospects/prospectKinds.ts`, `subsLane.ts` (the bench's needs, v2.5560) and `gcLeadLane.ts` (a lead's jobs in `prospect_jobs`, Asked us ✓ → New project, v2.5561); every other reader keeps to its kind (v2.5563). Since punch lists #113 and #117 (v2.5578–v2.5585, v2.5600–v2.5606): a lane's deck is its own on a refresh (`laneLoad.ts`), one double line over every home a company can already have (`companyDouble.ts`), a lead's job edited in place, the two windows fit the screen and ask before a touched one closes, a ZZ company stays out of every non-dev lane, and the person we call comes first (`personBlock.ts`: `is_person`, title, cell and language on every kind; **May we text?**, which `quo-send` waits on; a sub pasted from Google Maps with its license and Maps link; the person carried into Add customer and the bench). Since punch list #148 the Subs lane opens on **What GC mode needs right now** (v2.5782, `gcNeeds.ts`: each trade short of quotes or of bench companies, with a door from the need to the bench, the subs here or Add a sub) and Jobs to GC's strip names the projects bidding now (v2.5785); since punch list #153 the Subs lane carries the path onto the bench as a strip (To call → Called → Talked → On the bench → Quoted, read and never stored, `subsStages.ts`), the Prospect List by trade with **For** the project a set of plans is for (v2.5807), the **Board** sub-tab, one column a trade with **Call the top 3 →** running Follow Up as a run (v2.5808, `SubsBoard.tsx`, `callRun.ts`), a drag that pins a card and Call first · Normal · Later on every sub (v2.5809, `prospect_trade_ranks`, `prospects.priority`), and the sub that says yes asked on the project's job as it lands on the bench (v2.5810, `benchAsk.ts`). Lead warmth, fit status (`prospect_fit_status`), callbacks, and copy templates feed the Calendar and the Quickfill **Prospects** section.
  - **Hiring** (`?tab=team`; labelled Team until v2.1253, and since v2.8776 the Decide, Contact and Ours steps under **Hires**) — the **prospective-hires board** ([`TeamProspectsTab`](../src/components/prospects/TeamProspectsTab.tsx)): candidate cards in `team_prospects` with roles in `team_prospect_roles` (`20260717190000`, `20260717230000`), including per-source success tracking (v2.715). Access is per-user via `users.team_prospects_access` (`20260717250000_team_prospects_access_flag.sql`, helper `user_has_team_prospects_access()`, v2.714) — prospects-staff role alone is not enough. Since v2.5812 a candidate has a flow (Screening call, Qualifications, Try-out, Hired or passed, read from the board's row by `flows/candidateLoad.ts`), and its **Qualifications** step notes a level from 0 to 3 in plumbing, electrical and HVAC, the license and where they drive in from (`trade_levels`, `lib/hiring/tradeScale.ts`, `QualificationsWindow.tsx`), the same scale a sub's coming-on lane carries. The **Try-out** stage (v2.3627) holds trial helpers; each card carries the tally and the nudge (v2.3715 — `team_prospect_trial_tally()` read into `src/lib/hiring/trialTally.ts`; *Keep trying* stamps `trial_deferred_at / _by`). A column can be **shared** with an account that has prospects staff access but not the switch (v2.3798 `team_prospect_role_shares` + `user_hiring_shared_role_ids()` in the policies; v2.3802 the header's ⋯ → *Share with…*, `ShareColumnDialog`, and the *Hiring columns shared with them* line on the person desk's Extra access row (v2.4348; it was in Settings → Active accounts); v2.3805 the share holder's tab — the Hiring pill, the **Hires** pill since v2.8776, opens for a share (`useMyHiringShares`) and the board renders `shared`, trimmed by `src/lib/hiring/sharedHiringTab.ts`).
  - **Permits** (v2.6782, punch list #292, `?tab=permits`; labelled Research and keyed `?tab=research` until v2.6787, which the page still accepts) — the permit ledger ([`ProspectsResearchTab`](../src/components/prospects/ProspectsResearchTab.tsx) over [`permitResearch.ts`](../src/lib/research/permitResearch.ts)): a city's building permits and project applications from `permits` (each city's open-data feed, five cities since v2.6861, pulled nightly by `permit-pull`), newest first, each with who pulled it and the **Plumber** cell, which since v2.6785 names a plumber only when a plumbing permit on the same number or address was pulled under a name other than the applicant's and else reads *on file, no plumber named* or *none yet* (`plumberWords`; `research_permits` replaced in place, `20261109100000`; since v2.7922 a San Antonio plumbing permit at the address counts only from the same applicant, because that city issues a project's plumbing permit on the project's own number and another tenant's permit was closing jobs, `permit_address_plumbing_counts`, `20261119063000`; since v2.7935 a permit left uncounted is said under *none yet* and on the skim card, `nearbyPlumbingWords` over `research_permits_v3`, `20261119073000`; since v2.8295 every read that pairs a plumbing permit with a building permit (the skim's and the ledger's plumber and his day, a builder's open count, the permits said as *at this address, not counted*, Market's first plumbing day and Builders' plumber) counts only the building's own plumbing permit, a general plumbing permit or a plumbing type with no qualifier, through `permit_is_building_plumbing` beside each `kind = 'plumbing'` in `research_permits`, `_v2`, `_v3`, `_v4` and `research_builders` (`20261122230500`), the rule `plumbingTypeOf` already read a bid's window by, so a lawn sprinkler, gas or sewer permit no longer closes a building as **Has a plumber**; since v2.7966 Builders draws its plumber column only where some builder's permits name one, `cityNamesPlumbers`, and a caught-up skim in a quiet city says what stopped, `caughtUpWords`; since v2.9263, punch list #465 step 1, Builders reads every city at once, *All five cities* on the tab's picker and the one the list opens on, through `research_builders_v2` (`loadBuildersOf`), and draws each name's share of the dollars declared and of the permits as a dark and a light bar, green for a name that is ours and grey for one not ours yet, with headings that sort and the chips Everyone, Ours and Not ours yet, `builderShare.ts`; since v2.9266, step 2, a name on Builders opens the company's profile in place of the list, [`PermitBuilderProfile`](../src/components/prospects/PermitBuilderProfile.tsx) over `builderProfile.ts`, on the address `view=builders&builder=<key>`, with its open jobs and where each stands read by `loadBuilderStanding`, and the builder's sheet opens from the page's **Mark, kind and ties**; since v2.9277 the card of who pulled it and, over Market, the builder's sheet carry **Everything they are working on** to that page, the Overview's Identify box a second quiet press, *See who is building*, `OVERVIEW_DOORS.builders`, and a customer's Permits tab links a tied name to the page, `BidGcTiedNames`'s `pageLinks`, as the page's *Us and them* links back; since v2.9322, step 4, a switch over the list, **Companies** or **People**, turns it to the people who file the permits, [`PermitPeople`](../src/components/prospects/PermitPeople.tsx) over `builderPeople.ts`, read through `research_builder_contacts` (`loadBuilderContacts`) and split with `contactParts`, on the address `view=builders&who=people`, and a person's name opens their page, `&person=<key>`, one row a company they file for); one **Decide…** press per row opens [`PermitDecideSheet`](../src/components/prospects/PermitDecideSheet.tsx) — Pursue (Approach them until v2.6830; makes a lead with *A permit* as its source, on the deck `leadDeck` picks from **They are**: a general contractor is a `customer` prospect with the permit in its notes, an owner or an architect a `gc_lead` prospect with the permit as a `prospect_jobs` row; every one was a `gc_lead` until v2.6907, and `loadLeadDecks` tells a row's lead door which deck to open), Investigate (with a look-again day), Pass, Has a plumber — each with a reason, kept in `permit_verdicts`. Open to the office and every estimator (`user_can_research_permits()`); an estimator without `estimator_prospects_access` lands here and sees no calling-deck tabs. Since v2.6784 a **Map** view ([`ResearchMapCard`](../src/components/prospects/ResearchMapCard.tsx) over the Bid Board's pins canvas, in the shared `PinsMapFrame` with Satellite, Streets and **Time** since v2.7802) draws the lens as pins, a group of pins names what it holds since v2.8745 (*N permits here*, with *jobs* on the Jobs map, *bids* on the Bid Board's and *pins* for a map that names nothing; `clusterTitle` in [`clusterPins.ts`](../src/lib/map/clusterPins.ts)), a word under each name reads our bid history with it (`research_contact_history`, `20261109080000`; an open lead of that name on either calling deck reads **on the deck** since `20261111043500`; its bids are the ones the one rule counts since `20261121152000`, v2.8181), and the taken lens opens with **Who wins what**. Since v2.6830 (punch list #302) the tab opens on **Skim** ([`PermitSkimDeck`](../src/components/prospects/PermitSkimDeck.tsx) over [`permitSkim.ts`](../src/lib/research/permitSkim.ts)): one permit at a time with no date window, best first, two answers (Investigate writes `look`, Pass writes `not_for_us`), held a few seconds so Undo can take one back, with a street view and a map across the top of the card and a swipe on a phone since v2.6833 ([`PermitSkimLook`](../src/components/prospects/PermitSkimLook.tsx), [`permitLook.ts`](../src/lib/research/permitLook.ts)); and the four verdicts read **Investigate, Pass, Pursue, Has a plumber** on every screen, the place a permit waits in reading **Investigating** (Keep and Kept until v2.6879; the stored value is `look` throughout) (Look into it, Not for us, Approach them and Already taken before it). Since v2.6835 a strip counts where every permit is — **Skim, Investigating, Pursuing, Closed** ([`permitBuilders.ts`](../src/lib/research/permitBuilders.ts), [`PermitPlaceList`](../src/components/prospects/PermitPlaceList.tsx)): an Investigate can be handed to a person (the bar asks *Investigating. Who?*), a permit under Investigating closes on **Pursue…** (what for, who follows up) or **Not pursuing…** ([`PermitCloseOutSheet`](../src/components/prospects/PermitCloseOutSheet.tsx)), the city box lists the cities the pull reads, San Antonio, Austin (v2.6859) and New Braunfels, San Marcos and Seguin (v2.6861) ([`permitCities.ts`](../supabase/functions/_shared/permitCities.ts), the browser remembering the last one, and on a phone's Skim riding on the strip as a chip after the magnifier since v2.6905, each city's row reading its newest permit day or, since v2.7880, *quiet since* the day the city's own source stopped while our pull still runs clean ([`permitQuiet.ts`](../src/lib/research/permitQuiet.ts) over `usePermitCityQuiet`, more than 7 days back, 10 for San Antonio's weekly rhythm); a card's county, appraisal district, city permit search and deed search come from [`permitCityDoors.ts`](../src/lib/research/permitCityDoors.ts), and every city's county parcel record is read for the owner of record since v2.6912 (each county by house number and street name, then by the permit's point, in [`permitParcels.ts`](../supabase/functions/_shared/permitParcels.ts) and [`permitLookup.ts`](../supabase/functions/_shared/permitLookup.ts), Bexar at the point since v2.6978 and by number and street name since v2.6991; since v2.6974 an Austin permit's lot is asked first by the county id the permit carries, at Travis or, since v2.6984, at Williamson for Austin over the county line; since v2.6980 a neighbouring county's layer is asked at the point when the city's own county holds nothing there; the order of the questions and how long each answer is kept: [EDGE_FUNCTIONS.md](./EDGE_FUNCTIONS.md) → *permit-lookup*); a building's sheet offers **Open this permit at the city** when the feed's row carries the city's own page, `permitOwnPage`); the magnifier at the start of the strip is **Find a permit** ([`PermitFindPanel`](../src/components/prospects/PermitFindPanel.tsx), [`permitFind.ts`](../src/lib/research/permitFind.ts), v2.6892): one search over every list and every city, the other cities read one at a time; Closed also reads **On a map**, every permit on the chip as a pin; Closed has a search, **Put back** and, on a pass or a drop, **Investigate** for anyone; every card and sheet reads the permit's history from `permit_verdicts` ([`permitHistory.ts`](../src/lib/research/permitHistory.ts), v2.6850); **Second look** ([`permitSecondLook.ts`](../src/lib/research/permitSecondLook.ts), v2.6843) deals what someone else passed through the same deck in `second` mode, opened from the grey *N passed* segment joined to the Skim chip, once per permit, a second pass written with an `sl_` reason code; **Builders** ([`PermitBuilders`](../src/components/prospects/PermitBuilders.tsx) over `research_builders`) lists every name on permits, read a page at a time past the API's 1,000 rows like the skim's own read (`fetchAllRows`, v2.6924), as far back as the records go, a year at most, every count saying the day the records start ([`permitReach.ts`](../src/lib/research/permitReach.ts) over `permit_pulls.since`, v2.6857) and a **Read back to …** press reading a step further as history, flagged `permits.backfilled` and kept off the skim (v2.6873, `20261110224035`), with a Good or Avoid mark that shows on the skim card, and since v2.6963 an **Our bids** count that adds the bids of the customers someone tied the name to, since v2.8138 and v2.8147 only the bids of two years with no practice bid, the rule Market's table counts by ([`ourBids.ts`](../src/lib/research/ourBids.ts), on the database `research_bid_counts` and `research_bid_party_key`) ([`builderAnswers.ts`](../src/lib/research/builderAnswers.ts), `useBuilderAnswers`, read once for the list) and a sheet section **Our customer under this name** ([`BuilderNameTies`](../src/components/prospects/BuilderNameTies.tsx)) with each tie, whose word it is, **Take back**, *Same company?* and **Tie to a customer**; and [`PermitCountStrip`](../src/components/prospects/PermitCountStrip.tsx) reads the month's count (`permit_funnel`). **Market** (v2.7978, punch list #405, [`PermitMarket`](../src/components/prospects/PermitMarket.tsx) over [`permitMarket.ts`](../src/lib/research/permitMarket.ts) and `usePermitMarket`, on the address as `view=market`) is the view beside Builders that says what the permits mean for us: every company we priced a job for in two years with our bids, our wins and the commercial permits its names pulled in twelve months in every city (`bidCompanies`: a bid under its customer's name and the old builders list's, practice bids and a bid platform's bucket left out, the permits each city's `research_builders` count under the company's key or a name a person tied to it), what that reads as, **Tie a name** on a customer with no permit on record opening Find their names on permits, a name on a row opening the builder's sheet, and **the clock** (`marketClocks`), the quarter marks of the days from an application to its permit, read off `permits` with the history rows (since v2.8260 a line under it says how many applications of the twelve months still wait and how many of those were filed over six months ago, `applicationsWaiting` and `clockWaitingNote`), or from a building permit to the plumber's permit where the city names plumbers (since v2.8254 to the job's first plumbing permit, `plumber_first_permit_on` off `research_permits_v4`, `20261122032000`, where it ran to the newest); since v2.7993 it leads with **Call this week** ([`PermitCallList`](../src/components/prospects/PermitCallList.tsx) over [`permitCallList.ts`](../src/lib/research/permitCallList.ts)): five builders with three or more commercial jobs in twelve months, a job being one name's rows of one day at one address since v2.8112 (`marketJobs`), never an Avoid or a name said to file for others, each with its reasons as tags and no score (`callRows`: since v2.8112 a name with a building word first, `saysItBuilds`, then a name that reads as a company, then a job open now, then picking up or new and busy, then never bid), chips over it, **Pursue** making the lead the skim makes through the kept permit's own sheet, **Not for us**, and either answer kept append-only in `builder_call_answers` (`20261120031349`) so the name leaves the list for everyone until its day to look again, and since v2.8112 until it has applied for a new job after the answer (`backWithNewJob`), and **Put back** undoes it, and since v2.8121 each row's **Ask for** block ([`PermitAskFor`](../src/components/prospects/PermitAskFor.tsx) over [`builderLookups.ts`](../src/lib/research/builderLookups.ts)) shows what a one-time lookup found about the name, the kind of company, an office phone and a person to ask for, each with its page and day out of `builder_lookups` (`20261120120000`), grey as looked up and not checked until a person presses **Checked**, off the row on **Wrong**, the presses append-only in `builder_lookup_checks`, a looked-up kind tagging the name and ordering it only once checked (`lookupOrder`) and never removing it; and beside the clock **Who holds the work**, drawn only where the permits name plumbers, under it **Who holds the work, by company** (v2.9325, punch list #465 step 5, [`PermitMarketHolders`](../src/components/prospects/PermitMarketHolders.tsx) over [`builderHolders.ts`](../src/lib/research/builderHolders.ts)), the ten companies with the most dollars declared over all five cities with Builders' two bars and its *ours*, and **How much is being built** by month, kind and size ([`PermitMarketShape`](../src/components/prospects/PermitMarketShape.tsx) over [`permitMarketShape.ts`](../src/lib/research/permitMarketShape.ts)), all counted over a city's year of commercial permits read off `permits` with the history rows (`loadMarketPermits`, the pages after the first asked together). Since v2.6828 an address opens **The building** ([`PermitBuildingSheet`](../src/components/prospects/PermitBuildingSheet.tsx) over [`permitPublic.ts`](../src/lib/research/permitPublic.ts)): the permit with every field the feed sent (`permits.raw`), the county's parcel, every permit on the address and the doors to the city's record and the county clerk's deeds; the Who pulled it card lists the name's other permits and opens the state's franchise tax search; and a round **G** ([`GoogleSearchPress`](../src/components/prospects/GoogleSearchPress.tsx)) beside a name or an address opens a Google search in a new tab. Guide `research-permits-for-work-to-bid`. Since v2.6866 (punch list #307) a bid's Edit window reads the same permits by the bid's own address: **This site** under Location ([`BidSitePermits`](../src/components/bids/BidSitePermits.tsx)) and **What we can see about** the GC under its card ([`BidGcPermits`](../src/components/bids/BidGcPermits.tsx)), over [`bidSite.ts`](../src/lib/research/bidSite.ts), [`bidSitePanel.ts`](../src/lib/research/bidSitePanel.ts) and the read `bid_site_permits` (`20261110220345`); guide `see-what-the-city-has-on-a-bids-address`. Since v2.6870 the Bid Board carries the same read as a chip on each undecided bid's row (`useBidPermitNews`, [`bidPermitNews.ts`](../src/lib/research/bidPermitNews.ts)). Since v2.7941 the news lines are a lens on Followup, **Permit news** ([`BidsPermitNewsLens`](../src/components/bids/BidsPermitNewsLens.tsx)). There each line is answered in `bid_permit_answers` (`20261119130000`), and a sent bid's plumbing line opens the board's own outcome through **We lost it…** ([`BidBoardNewsMarkLost`](../src/components/bids/BidBoardNewsMarkLost.tsx)). Until v2.7941 the lines were the strip **Permit news on your bids** above the board's sections. Since v2.6872 the site's lead permit asks once who the city lists on it ([`BidNameQuestion`](../src/components/bids/BidNameQuestion.tsx); *Same company?* since v2.6963 when one name begins the other), the answers kept append-only in `builder_customer_answers` (`20261110223054`) and folded by [`nameAnswers.ts`](../src/lib/research/nameAnswers.ts), and the GC's panel lists the names tied to it ([`BidGcTiedNames`](../src/components/bids/BidGcTiedNames.tsx)). Since v2.6886 a person links a customer to its names on permits: **Find their names on permits** ([`FindNamesSheet`](../src/components/bids/FindNamesSheet.tsx), from the GC's panel and the customer page's **Names on permits** card) suggests names with their reasons over [`nameLikeness.ts`](../src/lib/research/nameLikeness.ts), a phone or a web domain the name shares with the customer among them since v2.8308 (`permit_name_contact_matches`, migration `20261122233000`, read through `loadNameContactMatches`; **Compare** lists the phones and web domains each side holds), and Builders carries **Looks like a customer** ([`PermitLookAlikes`](../src/components/prospects/PermitLookAlikes.tsx)), whose count the Dashboard's Needs you card carries since v2.6962 (*N names on permits look like a customer*, **Answer them** opening `/prospects?tab=permits&view=builders&looks=1`, [`permitsLink.ts`](../src/lib/research/permitsLink.ts)); the app ties nothing on a likeness. Since v2.9196 (punch list #464, `permitBand.ts`) every card on the skim sits in one of three bands, **We want it**, **Acceptable** or **Likely not a fit**, with three presses over the deck. Since v2.9231 under the sheet, how many times the answers of the last 30 days and the sheet disagreed and one paragraph a pattern (v2.9332, punch list #464 step 5, [`PermitSheetLessons`](../src/components/prospects/PermitSheetLessons.tsx) over [`sheetLessons.ts`](../src/lib/research/sheetLessons.ts)); the press **What we want** over a deck opens the sheet the bands are read against ([`PermitSheetPanel`](../src/components/prospects/PermitSheetPanel.tsx), `?sheet=1`, also opened from the Overview's Identify box): a line a subject and a column a band, each of its seven numbers changed in place with a line that counts what the change would move on the skim in every city before it is kept, a refusal in words, an **Undo**, and **Changes**, the record of who changed what, all kept append-only in `permit_sheet_changes` and folded by `permitSheet.ts` over today's rules (`TODAYS_SHEET`). Since v2.9258 the skim's **Likely not a fit** band carries a box with one press, *Pass 11 of 13* (`permitBandPass.ts`): it passes the band's permits one row each with the code `likely_not_a_fit` and the line that put each there, holds back a permit whose builder or size line reads *We want it* with its reason, names a row that failed, and its **Undo** puts every passed permit back. Since v2.9259 the sheet's picks are changed in place too: a kind of work is a `choice` value moved to another band (`sheetKindInserts`, the lists that change kept as one insert by `keepSheetChanges`, refused when it would leave *We want it* with no kind), and the **Never** line is switched on or off. Since v2.9447 (punch list #464 step 4) a skim card a robot read ahead carries a violet chip, *Read by a robot* with the time, one violet line under *Watch for* and the list **The robot's read**, each fact with its source and *Could not find* last ([`PermitNote`](../src/components/prospects/PermitNote.tsx) over `researchNote.ts`, read by `researchNoteIo.ts` from `permit_research_notes`), and a line under the three bands says how many the newest run read in every city (`permit_research_runs`).
  - **State roll** (v2.8198, punch list #411, `?tab=roll`) — the state's public roll of licensed plumbers kept for our counties, and since v2.8202 for our own people's license numbers wherever they live ([`StateRollTab`](../src/components/prospects/StateRollTab.tsx)), shown to the Hiring switch (`users.team_prospects_access`) alone. **Our own** (v2.8233, [`StateRollOwn`](../src/components/prospects/StateRollOwn.tsx), `?tab=roll&roll=own`) lays each plumbing license we hold beside the state's row of the same number and rank, with **Use the state's date**, for a person who may also open People → Licenses; its rule is [`ownLicenses.ts`](../src/lib/licenseRoll/ownLicenses.ts), and since v2.8783 its two chips, *Needs a look* and *Matches*, are Everyone's `RollChip` ([`StateRollChip.tsx`](../src/components/prospects/StateRollChip.tsx), with `LIT_LINE` and `filterHeight` in `stateRollFilterLook.ts`), 30 px on a desk and 44 px under 640 px, the lit one in the blue tint. **Everyone** (v2.8390, `roll=everyone`, `StateRollEveryone`) is the kept roll searched by name or number, its head two lines and a desk row one since v2.8765 (→ `GLOSSARY.md`, *State roll*). The third view is **Pulls** (`roll=pulls`): what is kept, a card a state file with when it was last read and what that read changed, and **Pull 4 files**, which pulls the four weekly files in turn through `license-roll-pull` (the apprentice file, read for our own numbers since v2.8202, has no card and runs on its Monday job alone). The roll's rule is [`_shared/licenseRoll.ts`](../supabase/functions/_shared/licenseRoll.ts); the view's lines are [`rollPulls.ts`](../src/lib/licenseRoll/rollPulls.ts). No home address, home phone or email is kept, and since v2.8771 a responsible master's row keeps the company phone and address the state's file lists (the four `license_roll` columns v2.8769 added, `20261128180500_license_roll_business_contact`).
- See [ACCESS_CONTROL.md](./ACCESS_CONTROL.md), [PROSPECTS_TABS_ARCHITECTURE.md](./PROSPECTS_TABS_ARCHITECTURE.md), and [RECENT_FEATURES.md](./RECENT_FEATURES.md) (v2.708–v2.715) for details.

### 18. Read-only training mode
- A dev (or a controller, or a pay-approved master) can flag any user `users.read_only` (People → Users → Account's Training box or the person desk's **Training mode** row, any role since v2.704; nobody can flag or clear their own account). The user browses everything their role can see, but all writes are blocked.
- The person desk also carries the tech's **bio** (v2.5587, `personDesk/sections/PersonDeskBioSection.tsx`, section id `bio` after Field, over `lib/bio/bio.ts` and `bioIo.ts`): for the office team on a primary, a helper or an office member, the office's lines about them in the company's words with the Spanish beside each, the bio as a customer gets it, the count against 320 characters, *No Spanish yet* and *turned this off* marks, Edit, Remove and **Add a line** with six resume-shaped prompts, saved through `edit_bio_line` ([GLOSSARY.md](./GLOSSARY.md) → *Bio (a tech's)*).
- The person desk's *No login* banner and the Users row's ⋯ share one **invite window** (v2.9262, `people/InviteAsUserModal.tsx` over `lib/people/inviteWindow.ts` and `inviteWindowIo.ts`): a dev's **Invite as user** opens it, it draws the invitation with its From, To and Subject from the saved template before anything is sent, its To line takes a new address, and one press restores an archived roster row, saves the address and sends, in that order, with the button naming each act; an archived row whose employment ended is sent to **Bring back…**; since v2.9293 (finding 871) the press is offered only on a roster row with no `users` row, and the window holds for a person who has one and names **Attach a login**.
- The person desk's way back is **Bring back…** (v2.6523, punch list #256, `personDesk/PersonDeskBringBackModal.tsx` over `lib/people/bringBack.ts` and `bringBackFacts.ts`): on an archived desk whose roster row has an end date, on the Status row, in the header's ⋯ menu and on People → Users → Archived's two lists, one window takes the day back, restores the login and the roster row together, clears the end date and sets the start, so the `people_stints_follow_dates` trigger opens a new `employment_stints` row beside the old one, with the rows time away made stale; End employment archives the account by its id since the same version; since v2.6550 the roster behind the desk follows at once (the Users tab reloads on the desk's `changeKey`) and the window's Wage row reads the wage typed under Change… (`withWageChange`); since v2.6590 an Away note's countdown raises the Needs you **Away** line on the day and every day after, whose **Bring back…** opens the desk with the window up (`&flow=bring_back`) ([GLOSSARY.md](./GLOSSARY.md) → *Bring back (the person desk)*).
- The person desk's **Access & account** draws, for a users row with no login (punch list #260), a **Login** row with **Attach a login…** for a dev (v2.6518: `create-user` with `user_id`, so the sign-in lands on the person's own id; since v2.7901 by the sign-in email or by **Set a password now**, which sends no email), and on the Sign-in row **Remove the login…** (v2.6532, `detach-login`: the sign-in, any password and the push devices go, the person and every row that points at them stay); its Hours section offers a dev **Import days…** (v2.6531, punch list #265: a job number and one day a line through `import_clock_sessions`, the answer drawn line by line, `lib/people/importDays.ts`; guide `charge-by-crew` → *Import the days the app never recorded*). The rules are in [ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → *A users row need not be a login*; the page map in [PEOPLE_TABS_ARCHITECTURE.md](./PEOPLE_TABS_ARCHITECTURE.md).
- Enforcement is two layered, idempotent helpers that migrations re-run after CREATE TABLE: `apply_read_only_write_blocks()` (restrictive RLS policies; `20260713090000_read_only_training_mode.sql`) and `apply_read_only_stmt_blocks()` (`read_only_block_stmt` statement trigger that also stops SECURITY DEFINER RPCs; `20260717000000_read_only_all_roles_and_rpc_block.sql`).
- Anonymous public flows (estimate/contract accept) are unaffected — `is_read_only()` is false without a JWT. See [ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → Read-only training mode.

### 19. Deleted-records archive, restore, and bulk-deletion alerts
- **Archive**: `deleted_records_archive` captures every deleted row (payload, `deleted_by`, `deleted_at`, `table_name`, `group_key` bundling a cascade into one logical deletion) across ~86 covered tables. Migrations `20260716120000` (core), `20260716150000` (bids coverage), `20260716230000` (tier 2), `20260717210000` (people), `20260906000000` (bid rooms + revisions + events, v2.2908), `20261008070000` (a bid's quoted costs, stage splits and submittal ticks, v2.4861), `20261010015000` (the Division 22 ledger, v2.5056).
- **Restore**: `list_deleted_records()` / `restore_deleted_records()` RPCs power the dev "Recently deleted" UI with one-click restore, including FK-cycle handling (`20260716180000_deleted_records_restore.sql`, `20260716210000_deleted_records_restore_fk_cycles.sql`).
- **Alerts**: `list_bulk_deletion_alerts()` (`20260717120000_bulk_deletion_alerts.sql`) is a read-side aggregate over the archive that surfaces deletion bursts (measured in bundles, not rows) on the dev dashboard.
- See [MIGRATIONS.md](./MIGRATIONS.md) and [RECENT_FEATURES.md](./RECENT_FEATURES.md) (v2.695–v2.704) for details.

### 20. GC projects (`/gc`)
`GcProjects.tsx` — GC mode, where we are the general contractor and trades quote to us; the real build of the design spike on branch `spike/gc-mode` (`to-dos/gc-mode/`). The page lists each GC project on a card whose head (v2.5544, to-do #108's shape D, PR 1: `GcCardHead.tsx` over `cardHead.ts`) says the name and the stage, a facts line (the address, the size, the customer and the architect from the board, and the stage's own day: *bid due Sat Oct 24, 10 days left*, *start Mon Nov 2, in 19 days*, *started Mon Sep 14*, *lost Oct 3*) and the doors as three grouped sets, the job's, the work's and the money team's, each door with the fact that says whether to open it (*Questions about the plans · 1 open*, *Daily log · 2 missed*, *Bill day · 5 of 7*); the card then runs, in the order the office asks about a job, the verdict band and The clock (v2.5545; its weeks run Sunday to Saturday since v2.5558, each week's dates centred on a hairline the width of its squares since v2.5562), **The trades** (v2.5547), **The plans** (v2.5550, PR 4: the heading says the newest set and its day, the sheets and sections and the count of sets by `plansWords`; under it the set's link with who can open it and Check again, and the Drive folder) and the foot (*When the bid ends*: the outcome strip as plain buttons, so only Next is blue on a card), and holds New project's windows in `src/components/gc/` (the Board's and the money team's follow below): **New project** (`gc_create_project`), **A new set of plans came in** (`gc_issue_plan_set`; its **Who hears it** step, v2.4940, emails each company asked to quote through `gc-trade-email`, kind `plans`, for a dev (`canSendGcTradeEmail`), and records `gc_plan_set_sends`), **The plans**, **Questions about the plans** (`gc_record_question`, `gc_answer_question`, the `gc-plan-question-email` function), the **scope book**, and, for the money team on a won job, **Change orders** (Owner Billing's O3-ui, `GcChangeOrders.tsx`: draft, send, the customer's answer and the percent done through `gc_draft_change_order`, `gc_send_change_order` and `gc_answer_change_order`; since Messages cut 4b a draft the office started from a customer's message carries a line back to it, opening the thread at that message, and **Price it** through `gc_price_change_order` (v2.5340) (an answer pressed in their portal reads *in their portal*, with a decline's one-line reason, v2.5025), the send emailed to the customer to sign by reply when its tick **Email it to the customer now** is on, through `gc-customer-email` (v2.4999), laid over the board's projects by `withChangeOrders`; since v2.9660 (punch list #507) **Work it holds** on a new one and a line on each row whose held lines are a value in place (`ChangeOrderHoldsLine`, the ticks kept through `gc_set_change_order_holds`), over the kernel `changeOrderHolds.ts` and `changeOrderHoldsIo.ts` (`loadGcChangeOrderHoldsSoft`, laid over by `withChangeOrderHolds`, a failed read said above the rows with no press offered), the window reading the job's schedule for the held lines' days, and since v2.9672 the row's count of days until the hold stops the crew (`changeOrderHoldCount`), **Remind the customer** (a confirm window, then `changeOrderReminderMail` through `gc-customer-email`'s kind `change_order`) and **Let it start** (a prompt window with a required reason, its box labelled *The reason* since v2.9683, then `gc_let_change_order_start`); since v2.5055, Owner Billing's O3b, a trade's open asks for a change above them, each made a draft on its own trade and reason through `gc_draft_change_order_from_request` or turned down with why through `gc_turn_down_change_request`, the company told at each step through `gc-trade-email` with **Tell <company>** while an email has not gone, the asks laid over by `withChangeRequests`, a dev's alone while `gc_trade_change_requests` is dev only: anyone else's window lists none, and both functions refuse anyone but a dev) and **Bill the customer** (Owner Billing's O4a, `GcBillCustomer.tsx` at `?bill=`: this month's pay application from `ownerPayApp`, the form as Excel or PDF through the app's AIA filler (`payAppFileWriters.ts`), Send through `gc_send_owner_pay_app` and, with its tick **Email it to the customer and the architect now**, the pay application to the customer and the ask to certify it to the architect with the form as a PDF through `gc-customer-email` (v2.4998, read back from their sent copies as each sent bill's *Emailed to* line), the architect's certificate through `gc_record_certificate` and, with its tick **Email the customer the bill now**, the certified bill to the customer through `gc-customer-email` (v2.4999: no Pay, their portal link when they have one), the retainage, the contract's days to pay (v2.5001, **Change the days to pay**: `gc_projects.owner_pay_days`, which stand in for a bill's due day while the customer has never paid us), the interest on late bills (v2.5002, **Change the interest**: `owner_late_interest_pct_per_month`, from the day after a bill falls due by the contract, `ownerInterestFrom`), the late fee (v2.5005, **Change the late fee**: `owner_late_finish_per_day`, with the job's finish against the contract from its schedule, read when the window opens: Building's `metOn` for substantial completion once it is there, the projected finish until then, `ownerFinishRisk`) and **Bill the interest** (v2.5003, `GcBillInterest.tsx`: `gc_send_owner_interest_bill` files the job's next interest bill with its bill on the billing job, whose revenue becomes the contract plus the interest billed, `gc_owner_billing_revenue`; its tick emails it through `gc-customer-email`), and our conditional waiver with each sent one in the Pipeline's `LienReleaseModal` on the billing job with its `ask`, linked once by `linkPayAppWaiver` (v2.4996), and money in on each certified bill (v2.4997, `GcBillMoneyIn.tsx`: when it is due and late, **Mark paid**, **They paid part…** and **They said when…** through `mark_invoice_paid` and `add_job_payment_promise`, our unconditional waiver on the bill), and **Remind them to pay** on a late one (v2.5000, `GcBillRemind.tsx`: the pay-by day, the office's line and the email as it will read, filed by `gc_remind_customer_to_pay` with a note on the Payment Chase queue and sent by `gc-customer-email`), and **Closeout** once every line is billed (v2.5019, `GcBillCloseout.tsx`: `ownerCloseout`'s six steps with who moves each, **Accept the work** through `gc_record_acceptance` (or pressed in their portal, v2.5025, where the customer portal's GC jobs also sign or decline a change order through `submit-portal-request`; `PortalGcJobs.tsx`, `_shared/gcPortal.ts`), and **Send the final pay application** through `gc_send_owner_pay_app` with `final` once every trade's final and the acceptance are in, its conditional waiver on the final payment form), over `billingStateFor`). In the customer's portal a certified bill not on Stripe offers **Pay by card** (v2.5123, Owner Billing O8b: `PortalCardBill.tsx` through `gc-card-bill`, behind the owner's switch, **Let GC customers pay a certified bill by card** in Settings → Jobs, bills and liens, off to start): the customer turns it into a card-only Stripe bill with a 3% credit card fee, which rides on the bill as a `fee_lines` rider (`gc_owner_card_bills`, O8a, v2.5113) and stays out of every GC figure; the office never converts a GC bill for them (`create-stripe-invoice` refuses one), and the money team's way back is **Back to a check bill** on Bill the customer's sent line (O8c, v2.5125), where a card bill reads at its base with what Stripe asks and its card page. The office's notices (O10, v2.5148, `gc-office-notices`) email the project manager two days before bill day and when a pay application waits 5 days on the architect, and the architect a reminder at 3. Each goes once, behind the owner's switch **Email the office's GC notices** in Settings → Jobs, bills and liens, which keeps the day it went on (`GcOfficeNoticesSettingsBlock`, with **Preview today's notices** and **Email me a test**, both read as if on since the day in *Count pay applications sent since*: the switch's day while on, else today, never later). A sent bill waiting on the architect then says *We reminded the architect on Oct 5.* The customer hears three days before a certified bill is due (Owner Billing O12, v2.5186), once per bill and never one on card, behind its own switch **Email GC customers 3 days before a bill is due** beside the office's (`GcCustomerDueNoticesSettingsBlock`, with its own Preview, test and *Count bills certified since*); the bill then says *We told them on Oct 25 it is due Oct 28.* Creating a project makes its Drive folder (**Plans**, **Team only**) through `gc-drive-access` (v2.4754, `makeDriveFolders`), and each project's newest set offers **Check the link**, which says who can open the plans (`checkDriveAccess`). Reads and writes go through `src/lib/gc/gcIo.ts`; the pure kernels live in `src/lib/gc/`. The **Trades | GC** switch on Bids (`BidsModeToggle`) is the door. On a wide screen the page sits in the middle (v2.5537): its outer `div` is `maxWidth: 1100` with `width: 100%` and auto margins, as Messages' is.

Since door 2 the office and estimators see the **Project Board** above the list (the Board's B3, `GcBoard.tsx`): Bidding to the customer, Buying out, Building, Closed and Lost, each a section with a jump strip, each project a row with its days left, its customer and architect, and its price so far with the card behind it (`priceStanding`). Since v2.5543 each section's heading is the Jobs pipeline's band (`GcStageHeading` in `GcBoardStages.tsx`: `stagesSectionBand` with `--stage-color` the stage's bar colour, the count in the pill, 1.5 rem above and 0.5 rem below), and By customer's heading the same band in blue (`GcCustomerHeading`). Since v2.5212 each row leads with its **ring** (the Board's B2b-vi-c, `GcProgressRing.tsx` on `stageProgress`): how far the job is through its stage, with a card of what is done and what is left. It draws only for a reader every source it counts lets in (`ringStages`, read from `GC_TABLE_DOORS`), from the board with what it counts laid over it (`useRingLayers`, `boardLayers`), and waits while a layer is still reading. Its kernels came first with B2b-vi-a (v2.5199: `progress.ts`'s `stageProgress`; `stageHealth.ts` for **How the stage is going**, with no screen until B2b-vii draws it under a project's title; and `stale.ts`'s `staleChange`, the ring's words for a quote priced on older plans, every set's `changedSheets` required as the prototype's is since v2.5204). Since B2b-ii-a (v2.5181) each live row also carries **Who to call** (`GcPeoplePill.tsx`: the job's share of the people we wait on, such as *6 to call · 2 late*, by B2b-i's `projectPeople`, v2.5176, the first of B2b's kernels with the customer's money and both windows' Activity), which opens the card on `PeopleRows` with **Call** and **Open Follow up**; a row with nobody to call says *Nobody to chase*, and a lost job shows no pill. Its strip's **By stage | By customer** (v2.5190, opening on By stage) puts the same rows under each customer we build for (`customerGroups`), a heading per stage they have jobs in and their closed and lost jobs on one *Also* line; a customer's band says what we are bidding them and what is under contract (`customerWorth`, open jobs at `priceToOwner`, adding up to the sections' worth). It reads the company record and the asks through `loadGcBoardRows` and `boardStateFromRows` (`src/lib/gc/boardRows.ts`). Under each project's title on its card, **How the stage is going** (B2b-vii, v2.5214, `GcStageHealth.tsx` on `stageHealth`) reads the ring's own state (`ringState`) and draws only for a stage whose ring is ready, so the two give one answer. Since v2.5545 (to-do #108's shape D, PR 2) it is one **verdict band** tinted by the verdict, holding the verdict and why, Next, the numbers and the building stage's bars, with Bill day's line as its foot for the money team, then **The clock** (the stage's calendar) with a **Key** link for its legend; the stage rail that stood above them is gone, since the chip by the name and the Board's section say the stage. **The trades** (v2.5547, PR 3: `GcTradeRows.tsx` over `tradeRows.ts`) is the page's own band: one row a trade, the tile's colour as its stripe, the trade and who has it, the scope, the budget or the contract, where it stands (the quotes in over the companies asked while bidding, the five paper dots while buying out, the share done while building), the companies asked as chips, what waits on whom, and the one press (Compare quotes or Ask for quotes), with the scope lines, the statement of work and the asks under it, open by default and folded by the arrow at the row's end; its **Key** names the stripes. Its **Next** opens what the card's own buttons open, behind the same doors (`healthTabTarget`), with words alone where the reader may not; its **Set a start date** is Get started's own press (`setGcProjectStartItem`, a dev's); and its money rows show only with Our number (guide `see-how-a-gc-jobs-stage-is-going`). Since v2.9692 (punch list #505, PR 3) a job being built says **a likely finish** in the verdict band: the kernel's sentence, the drawn day and the range against the contract's day, then *What would bring it back* with the call list's own **Call** (`barCaller`), none for our own crew; `stageHealth` takes the reading as `more.likely`, and a job on its plan with a range past the contract's day reads **Watch**. The page makes one reading a job through `likelyFinishFor` (`schedule/likelyFinishReads.ts`) from `useTradeRecord`, the newest **My finish date** across the jobs of its own-crew trades (`newestFinishWord`) and the waits `useRingLayers` keeps beside the ring's state. Since v2.9697 each finish day says whose it is: the chip's line reads *The contract says finish by* the contract's day, the drawn line *As drawn, the plan finishes* the plan's, and the tile is **Contract finish**.

Its switch opens **Trade partners** (the Board's B3-b, `GcTradePartners.tsx`): the **New to us** box (approve, approve up to an amount, or decline through `gc_vet_company`; since v2.9734 a company that applied on the site joins it only once its license, certificate and two references are in, marked *applied from the site*, `src/lib/gc/vetting.ts`), each trade's bench with its open needs and **Add a company** (`gc_add_company`), each company's address and miles (a plain update of `gc_companies`), since v2.6749 **Remove from the bench…** under the address of a company with no history (`gc_remove_bench_company`, `src/lib/gc/benchRemove.ts`: it refuses in words on any history — a work order, an ask, a logged contact, a promise, a paper, a file from their portal, an email we sent, a Messages thread, its form, an opened portal — and puts a Prospects sub back on its lane; since v2.8748 the confirm says the row stays for an email we sent, a file they sent or a Messages thread, which the screen cannot count, and a refusal stays on the row as the function's own sentence with no press until the page is read anew; since v2.8747 the function's eleven kinds of history are one rule in the database, `gc_bench_company_hold`, with `gc_bench_holds()` to list each company's hold; since v2.8899 the list reads it (`loadGcBenchHolds` in `gcIo.ts`, read by `GcProjects.tsx` while Trade partners is open and again with each read of the board), so the press shows only where the remove would work and the confirm promises that the row leaves, the v2.8748 warning and the screen's own count standing only for a company the read gave no answer for), and the read-only Actions for assistants; since v2.5556 a quiet **Call script** at the right of the trade strip opens `GcCallScriptWindow.tsx` over `src/lib/gc/callScript.ts`, the owner's four-part script for phoning a company new to us with the caller's first name set in, with Copy and Open in a new tab (`?view=partners&script=1` opens the page with it showing). **Follow up** opens on the people waiting on us since v2.5289 (Messages, cut 2: `FollowUpPanel.tsx` over `useFollowUpQueue`, drawn by `FollowUpSections.tsx`): **Needs you** (with the clause changes waiting on a controller's or a dev's approval, `ClauseNeedRows`, counted in its heading and not on the badge), **Needs a reply** and **We owe them**, each row with who has it (`WhoHasItPill.tsx`, `take_it` / `hand_to`) and its presses, **Ask the architect** recording the line as the job's plan question, marking it asked and emailing the architect (`followUp/askArchitect.ts`: `gc_record_question`, `read_question`, `gc-plan-question-email`). Since v2.5332 **Nudges from the flow** follows We owe them (`NudgesFromTheFlow.tsx` over `useFlowNudges` and `flows/nudges.ts`'s `nudgeRows`: one row a person whose step went quiet past its nudge, with the nudge's own press, **Hold until Mon** through `nudge_hold_until` and **Remind now** through `nudge_record_sent`; counted on no badge). Since v2.5314 the thread window carries Follow up too, through cut 1's slots (`useFollowUpThreadSlots` in `useThreadSlots`, over the open person's read in `followUpThreadIo.ts`): who has it in the header, the back pill with its × and the snoozed pill in the status row, and ⋯'s No reply needed, Remind me Monday and Reopen, each press asking the window to read again (`useMessagesReread`); since v2.7029 (punch list #324) **No reply needed** also sits in the status row while the conversation is Open, and a grey chip there says who closed it and when, with **Reopen** (`followUp/noReply.ts`'s `threadClose`). Since v2.5319 the status row's **We owe them…** (or **Change what we owe**) opens the owed strip above the box (`OwedStrip.tsx`: what we owe from their flow and the usual asks or their own words, and its day, through `mark_owed`; **Put it off**), and **Mark it done, with a team note** hands cut 3's box a settle (`owedStore`, read by `useOwedSettling`, written by `owed_done`). After We owe them, **Nudges from the flow** (`NudgesFromTheFlow.tsx` in the panel's `nudges` slot, `useFlowNudges` over `flows/flowNudgesIo.ts`) is one row a person whose step went quiet past its nudge, worst first (`nudgeRows` with the panel's portal skip): the nudge's own press opens the thread, **Hold until Mon** holds each step the row's message names (`nudge_hold_until`) and **Remind now** records each as sent (`nudge_record_sent`); it counts on no badge. Under them **We are waiting on them (N)** (the Board's B4-b, `GcAskThread.tsx`) is every ask still waiting on a quote by `followUps` (Late on their word, Promised today, Never opened it, No day given, Waiting on their word), each with its story: **Log a contact** inserts a `gc_company_contacts` line on the ask with the day they promised, and **Will not do it** / **Cannot do it** take the reason through `gc_office_decline` (`GcDeclineForm.tsx`). Its **By people · N** (v2.5187) lists everyone we wait on, once a person across their jobs (`allPeople`), each with Call. Since B2b-viii-a (v2.5215) its **Work the list** and each person's **Follow up**, a board row's Who to call card (`GcBoard`'s `onFollowUpJob`, `boardFollowPeople`) and the schedule's call list (`GcSchedule`'s `followUp`, `callListFollowPeople`) open the **Follow up sheet** (`GcFollowUpSheet.tsx`), the office team's: from me, and since B2b-viii-b (v2.5226) from Click for whoever may send a trade email (`followUpNudgeRequest`, kind `nudge` with `groups` through `gc-trade-email`, after **Send a test to me**), its **I sent it**, **Send email** and **Save the call** written by `followUpWrites.ts` as ask and company lines (`logGcAskContact`), promises (`recordGcTradePromise` on `gc_record_promise`) and customer lines (`logGcCustomerContact`). By urgency ends with **More to follow up on**: every reason but a quote's ask. That count heads **We are waiting on them**. Follow up's badge and a **GC projects** line on the Dashboard's Needs you (v2.4941), whose **Follow up** opens `/gc?view=followUp`, count the people waiting on us since v2.5289 (`follow_up_count` through `followUpNeedsIo.ts`; from v2.5187 they carried `allPeople` by `gcNeedsYou`). Each project's trades list their asks the same way (`GcTradeAsks`). The Follow up sheet's draft and mail kernels are on main with no caller (Building's U2b, v2.5183: `followUpDraft` in `followUpSheet.ts`, and `followUpMailTo` with `followItemMailGroup` in `companyPeople.ts`) until B2b-viii draws the sheet.

Once a quote is in, a trade's **Compare quotes (N)**, or the price card's **Compare quotes** / **Set a cost** on its line, opens **Compare quotes** (the Board's B5-b, `GcCompareQuotes.tsx`): each quote side by side with `exclusionRows`, a cost to cover each line or exclusion left out (`setGcAskPlugs`, `setGcAskExclusionCovers`), alternates taken (`setGcAskTakenAlternates`), *All in* by `leveledTotal` (since v2.5779 an exclusion a quote wrote with no cost to cover it is an uncosted line in `uncostedLines`, so every number screen reads the trade as *+ ?* and the card's Next says to set the cost), and **Carry this number** / **Carry our budget** through `carryGcTrade` (`gc_trade_packages.carried_invite_id`, `carry_budget`). Since B2b-vi-b (v2.5208) its **Plans they priced** row turns a quote's set yellow with *Newer plans changed this trade* when a newer set changed its trade (`bidIsStale` in `bids.ts` over the trades each set touches, which `boardRows.ts` maps through `setTouches.ts`: a set the office sent touches the trades its `gc_plan_set_sends.touched` says, read by `loadGcBoardRows` in its first round; a set not sent yet the trades its changed sheets, sections and added lines point at, a guess until New project saves the office's word). For the money team (`canSeeGcMoney`), **Our number** on a project's card opens `GcOurNumber.tsx` (the Board's B5-c): `proposalTotals` with its holes, and general conditions, contingency and fee saved to `gc_project_money` through `setGcProjectMoney`, and since O11b (v2.5158) the Pipeline job general conditions are spent on (`GcGeneralConditionsJob.tsx`, the Pipeline's `search_jobs_ledger` through `searchPipelineJobs`, saved by `setGcGeneralConditionsJob`; a job our own crew holds is not offered, nor another project's general conditions job, since v2.5166 through U8's `crewJobsHeld`, whose crew pickers hold the general conditions jobs back); `loadGcBoardRows` reads that table only for the money team, and anyone else's board and price card read **Trades so far**. The project's head carries `GcProjectOutcome.tsx`: **We sent our bid**, **We won this. Start buyout** (asked twice), **We lost this** and **Bring it back** through `gc_mark_bid_sent`, `gc_mark_won`, `gc_mark_lost` and `gc_bring_back`. **Bid tabs (N)** on the head opens `GcBidTabs.tsx` (the Board's B5-d): each trade with two quotes low to high, **Share with the N who quoted** once `bidTabsOpen`, **Show company names to each other**, and who opened their copy, through `shareGcBidTab` (`gc_bid_tabs`; `gc_bid_tab_views` is the Portal's to write). It exports `BidTabTable`, the company's own read, for the Portal. Award and the statement of work are in the database since B6-a (v2.4934, `20261009140000`): `gc_award` (the vetting gate in `canAward`'s words against `gc_leveled_total`, then the award and a drafted statement of work), `gc_sows` and `gc_sow_lines`, dev only. Since B6-a-ii (v2.5036) a dev awards a trade in Compare quotes once the job is won: **Award and draft the statement of work**, with the estimator who decided, off with `canAward`'s words when the company is not cleared (`awardGate`). Since v2.8487 an award on a number that ran out says so under the press and asks first, **Award on this number** (`awardRanOut.ts`). Beside **Awarded**, **Take the award back…** (v2.8434, `awardBack.ts`, `takeGcAwardBack`) undoes an award behind a confirm while the statement of work is still a draft: `gc_take_award_back` (`20261124040000`) deletes the draft with the award, refuses in words one that was sent or signed or that anything stands on, and leaves the undo as a note in the company's Activity. The trade's block on the project card then shows its statement of work (`GcTradeSow.tsx`): the price, our schedule of values beside theirs, what they will not do and **Send to their portal to sign** (`sendGcSow`, draft to sent), a dev's press (`canUseGcBoardWrites`); the money team reads the card without it since O9 (v2.5133). Since v2.5334 (Messages, cut 4c) a dev picks its **Paper** until it is signed (`GcPaperPicker.tsx` over `paperChoices`, saved at once by `gc_set_sow_paper` through `setSowPaper`, the live statement of work read by its trade with `loadSowPaper`), with **Preview** putting it together for the company and this trade (`ClausePreviewWindow`'s `as`). Since B6-c-ii the press waits on the company's papers (`partnerBlockers`: **Cannot send yet.** and what is missing), with **Send the master agreement** beside it while none has gone and the company's paperwork chips (`GcPaperworkChips.tsx`; since v2.8818 its *Insured to* and *Insurance expired* chips come from `insuranceChip` in `lib/gc/paperworkChips.ts`, which writes a day in another year with its year through `lib/dayWithItsYear.ts`, as the insurance row of `companyFile.ts` and `partnerBlockers` do) beside its name. Its email (`sowEmail.ts`, kind `sow`) shows since the Portal's sign screen went live (`SOW_SIGN_SCREEN_LIVE`, P2c-ii, v2.5138). Start is in the database since B6-c-i (v2.5045, `20261010061000`): `gc_start_project` moves a won job to building on the company's day, the first write that does, and Start anyway keeps who pressed it, why and what was still missing. Since B6-c-ii (v2.5157) a dev's **Get started** on a won job's card opens `GcStartWindow.tsx` at `?start=<project id>`: `startChecklist` on the board's rows, with the job's schedule read as Bill the customer's is (`loadSchedule`). Our contract's **Mark it signed** goes through `gc_sign_owner_contract` with `ownerContractWorthNow` (the money team's, with Our number read), and since v2.5227 asks first when that adds up to $0 (`contractSignsAtZero`, `startContract.ts`: **Sign at $0 anyway** or **Not now**); the permit and start date are plain `gc_projects` writes (`setGcProjectStartItem`). Each trade's **Next** opens where main does that work: Compare quotes, the company window's paper send (`openPartner` at Documents), or the trade card's statement of work; our own crew links to its bid, priced once its `bid_value` is above 0 (call C, `selfPerformOf`). **Start** and **Start anyway** call `startGcProject`, then email each awarded company once (`startEmail.ts`, kind `start`, key `<project id>:start`), naming any it missed with **Send again**. Our contract to the customer is in the database since B6-d-i (v2.5160, `20261010090000`): every send (`gc_owner_contract_sends`) keeps the price by line it went with and the office's own contract file (bucket `gc-owner-contracts`, with its SHA-256); `gc_send_owner_contract` stamps `owner_contract_sent_on` on the first; and the customer signs the newest in their portal through `gc_customer_sign_owner_contract` (service role), keeping that send's price through the shared first sign `gc_owner_contract_keep`, which Mark it signed now calls too and which refuses to undo or move a portal signature. Since B6-d-ii (v2.5167) a dev opens the customer's window (`GcCustomerWindow.tsx`, through `GcCustomerOpenerContext`) from a customer's name on the board or Get started's contract row: About lists their jobs; Activity (B2b-v-ii, v2.5205) is `customerActivity` newest first, with **Log a contact** into their call log (`gc_customer_contacts`, `logGcCustomerContact`), which `loadGcBoardRows` reads into `GcCustomer.contacts` for the schedule's call list too. Its **See their page** (Messages cut 8d, v2.5325) opens `GcCustomerPortalWindow.tsx`: their page on each GC job (`PortalGcPage` with `office`), read from their own portal as a staff look by `customerPortalPreviewIo.ts` (their live `all` or `customer` link, `?preview=1`), where no press sends and no paper open is told; beside it **Ready for <name>?** (`portalReady` over `customerReadinessIn`) and **Show where each piece comes from**, each fix or tag going to Bill the customer or the change orders for the money team, Settings → What customers see for the words, else the job. **Make their link** goes through `mint_customer_portal_link` only on the press. For the money team (B2b-v-iii, v2.5207, `customerMoney.ts`) the window reads their billed jobs' billing when it opens (`loadGcBillingRows`) and lays it over the board with its change orders (`customerMoneyView`), each job through its own customer copy as Bill the customer reads it: About adds **They owe us now**, **They are holding** and the interest, Documents each job's pay applications, late bills, interest bills and change orders after our contract, read only, with **Open the bill**, **Open the change orders** and **Open the contract** (a signed link, `canOpenOwnerContractFile`) (guide `see-what-a-gc-customer-owes-us`); and Documents has our contract on each won job (`customerDocuments` and `contractStep` in `customerContract.ts`), whose send (`GcCustomerContractSend.tsx`, `sendGcOwnerContract`) stores the office's PDF in `gc-owner-contracts` with its SHA-256 and calls `gc_send_owner_contract` with today's price by line, or the last send's price and file for a reminder. Since v2.5334 its **Paper** picks what a new send is built from, the last send's to begin with (`loadOwnerContractPaper`); the page sets it on the new send before any email (`setOwnerContractPaper` over `gc_set_owner_contract_paper`), and a refusal leaves the send on our contract file and says so. Since v2.5345 it stays hidden behind `OWNER_CONTRACT_PAPER_LIVE` (`customerContract.ts`, off) until the customer's portal reads and signs a contract built from clauses, which turns it on. The board reads the sends into `customerSends` for the money team, so Get started, Who to call and Follow up read them. Since B6-d-iii-b (v2.5174) the send can email it, with its box ticked: the customer's link is made first (`mint_customer_portal_link`, the merged `all` link), then `gc-customer-email`'s kind `contract` (`contractMail`) attaches the send's own file after a SHA-256 check and requires a portal line where their GC jobs show. A send not emailed reads **Not emailed** (the board reads which sends were emailed from their sent copies), and **Email it now** emails the same send again. Since B6-d-iii-a (v2.5171) the customer signs it in their portal: `customer-portal` gives each won job its contract while the newest send waits (the price as one number, every term we bill by through `gcContractTermsLines`, the file for an hour, and `priceChanged` from `gc_owner_contract_worth_ok`), and `submit-portal-request`'s `gc_owner_contract_sign` checks the file's SHA-256 and the e-sign consent, then signs as the service role; `PortalGcJobs.tsx` draws it with `ContractAcceptSignatureForm`. A company's papers are in the database since B6-b-i (v2.5041, `20261010009000`): its master agreement and W-9 are `person_contract_documents` rows keyed to it (`gc_company_paper`), every send is a `gc_paper_sends` row with its promise (`gc_send_paper`), and `send-contract-for-signature` mails a company's paper to its contracts people in GC's frame; B6-b-ii draws them in the company window.

A company's portal link opens `/t/<link>` (`GcTradePortal.tsx`), the company's portal (the Portal lane): it reads `gc-trade-portal`, maps the slice with `tradePortalState.ts` and draws it with the portal's kernels (`GcTradePortalView.tsx`, `GcTradePortalProject.tsx`); its Spanish is held by `PORTAL_SPANISH_ON` in `portalI18n.ts`. Since v2.8751 a grid inside the shell that names no column takes `minmax(0, 1fr)` and the file picker `max-width: 100%` ([`tradePortalFit.ts`](../src/lib/gc/tradePortalFit.ts)), so no child widens a card past a small phone, and since v2.8752 a pick takes a set height of 44 px there, which Safari on an iPhone honours where it ignored a least height (`phoneThumbPressesCss`). Its presses (v2.4935: Got it, who gets our emails, open the plans, the quote day, the quote form, confirm, answer the lines, pass, ask about the plans) post to `submit-gc-trade-portal` through `gcTradePortalPress.ts` and read the slice again in place; the office's preview posts nothing. On a job of its own the slice carries its statement of work, the charges to it, the changes it asked for and its part of each change order (v2.5044), and the page answers a charge (**Agree**, **Dispute it**) and asks for a change (**Ask for a change**) in `GcTradePortalBackCharges.tsx` and `GcTradePortalChanges.tsx` (v2.5048); a trade another company won reads as lost. Its statement of work sits in the quote's place (`GcTradePortalSow.tsx`, P2c-ii, v2.5138): a draft reads as being written; a sent one shows the price, its lines and what it will not do, then `/contract/accept`'s form (`ContractAcceptSignatureForm`, typed or drawn, with the e-sign consent), and **Sign the statement of work** posts `sign_sow`, which calls P2c-i's `gc_trade_sign_sow`; a signed one reads its day. Since v2.5329 (Messages, cut 4c) a sent one built from clauses (`gc_sows.paper_id`) reads as its clauses first (`ClausePaper` on the slice's `clause_paper`: the job's clauses, then the exhibit for its trade), with the price and the lines folded under **The price and the lines**; it signs with the revision it showed (`paperRevision`, `paperLang`), else `paperChanged`, and a signed one says its version under its day and on **Your papers**. Since then the office's **Send to their portal to sign** offers a dev **Email it now** (`SOW_SIGN_SCREEN_LIVE` in `sowEmail.ts`), a box that starts off. Once it is signed, the job shows under it read only (`GcTradePortalJob.tsx`, P5c-1, v2.5152): each line's percent done and paid through, the punch list, the submittals it owes, its draws and the totals, then its questions while we build, which take the place of the closed bidding questions on a job we are building. The slice carries those rows on its awarded trades only, mapped by Building's own row mappers (`drawRows.ts`, `submittalRows.ts`, `rfiRows.ts`, `punchRows.ts`). Since P5c-2 (v2.5154) the company marks a punch item fixed (**It is fixed**, `punch_fixed`), sends the submittal round it owes (its file's name and Drive link until P5a's upload, `submittal_send`) and asks a question while we build (**Ask Click a question**, `rfi_ask`). Since P5c-3b (v2.5159) each line's percent is a picker by tens that never goes below what was billed (`sow_report`), and a change we sent shows with **Sign the change** (`sign_change`), `/contract/accept`'s form, typed only, with the e-sign consent. The unconditional waiver on a paid draw (**Sign the unconditional waiver**, or **Sign the final release** on the final one, `unconditional_waiver`) is built on the Release of Lien window's own paper (`tradeWaiverPaper.ts` fills `lienWaiverRelease.ts`'s forms from the draw) and drawn while `WAIVER_SIGN_LIVE` in `drawEmail.ts` is on, as it is since the owner's call 2 (2026-10-10, v2.5178); off, no press is drawn and the function refuses the kind. Since P5c-3c-i (v2.5162) the pay application's door sits under the changes (`GcTradePortalPayApp.tsx` and `GcPayAppNotary.tsx`, lifted from the spike's `GcBuildingPayApp.tsx`): where its pay application stands, a sent one read in its window (the G702 and G703, as Excel or PDF), one we sent back with our note and the lines we doubt, and the closeout. A pay application signs the conditional waiver, so with `WAIVER_SIGN_LIVE` off the door says to email it. Its sends are built and held since P5c-3c-ii (v2.5163): **Fill out pay application N** and **Fill out the final pay application** open the window, whose sign step lays out the conditional waiver on the app's own paper (`tradePayAppWaiverPaper`, the Release of Lien window's `conditional_progress` or `conditional_final` form) with the e-sign consent, and **Send to Click** posts `pay_app` or `final_pay_app`. Since Messages cut 8c (v2.5315) the home opens on **Where you are with Click Construction** (`GcTradePortalWhere.tsx`), read from `gc-trade-portal`'s `flow` by `tradeFirstPage.ts` with the flow's kernels (`flowStampsFor`, `readFlow`, `portalLanes`, `portalPage`): Getting set up, then each job the company is asked on, a job's name and a step's press opening the job and a paper of its own opening its Paperwork line. Your jobs and Asked to bid leave the home then; an answer with no `flow` keeps them. The home's **Needs you** lists `portalTodos` (the job's readers lifted by P5c-3a, v2.5155: `portalJobMoney`, `portalPay`, `portalPapers` and `portalTodos` in `portal.ts`) less what waits on the waivers (`portalHomeTodos`) and, beside the first page, less what it shows as theirs (`withoutPageTodos`), each opening its project at its block. Since P5a-1 (v2.5172) a submittal round, a change it asks for and its quote each take a file it picks (`GcTradePortalFile.tsx`): the page sends the kind `file` first, which puts it in the job's Drive folder (**Submittals**, or **Team only → From trades → <company>**) and keeps the link in `gc_trade_files` (P5a-m), then the kind that stores the link; a refused upload sends nothing else. The office reads the link where it reads a round's, a change request's and a quote's file today. Since P5a-2 (v2.5175) a waiver it signs is filed as the signed PDF of the same form (`_shared/tradeWaiverPdf.ts`) in **Team only → From trades → <company>**, with a `gc_trade_files` row naming its form and its draw; the Draws window links each draw's newest of each form beside its waiver chip (**Conditional waiver PDF**, **Unconditional waiver PDF**, …) and Closeout links **Final release PDF** on its step (`tradeFiles.ts`, read by `tradeFilesIo.ts` when either window opens and after each read of the draws). It files only while `WAIVER_SIGN_LIVE` is on (since v2.5178). The home's **Your paperwork with Click** (`GcTradePortalPapers.tsx`, the Portal's P5b-1, v2.5201) reads the company's own papers: a company new to us sends its vetting form there (kind `vetting_form`), and **Read and sign** and **Fill in your W-9** open its master agreement the office sent, or its W-9, on `/contract/accept` in the same tab (kind `paper_link`, a fresh signing link each press, so the emailed one stops working). Since P5b-2 (v2.5225) **Send your certificate** sends its insurance certificate from there: a photo or PDF into the jobs Shared Drive's **GC trade partners → <company>** (the kind `file` for `coi`), then the kind `coi`, which files it as received (the owner's "Office looks first"). While it waits the line reads *Click is checking it · sent <day>*, Needs you drops the certificate's to-do, and the company window's Documents tab shows it as **Certificate from their portal** (the paper is stored as *COI (from their portal)*) with its Drive link and **Mark it good**; until then the insurance row still reads as owed, Follow up still lists it and Get started still waits on it. **See every paper** opens **Your papers**, read and print only, and a paper's to-do in Needs you opens the block. Since v2.5200 (the schedule's PR 14b), a job being built opens on **Your schedule on this job** (`GcTradePortalSchedule.tsx`, G-110), first under the job's name until v2.6729 put the job's head above it (`GcTradePortalJobHead.tsx` over `tradePortalHead.ts`, punch list #205: the start, the planned finish, the days left, the company's own percent as one bar, **Who to call** and **Needs you on this job**; the same train folds **The whole job** as stages under the chart, v2.6744, lists **Your files on this job** with **Send Click a file** under a signed statement of work, `GcTradePortalFiles.tsx`, v2.6746, and makes the **Messages** tab the company's thread with a reply box, `GcTradePortalThread.tsx`, v2.6748), drawn from `gc-trade-portal`'s `schedules`: the function works the chart out from every bar on the job with a generated copy of the kernels (`_shared/gcKernels/`, `scripts/edge-kernels.mjs`, kept equal by `edgeKernels.test.ts`) and sends only the answer, its own bars and those right before and after them by name, dates, percent and days slipped, never a dollar, a note or a contact. Each own bar has a slot (`ownRow`) for the late door. Since v2.5206 (the Portal's P5d-ii-1) the same read also works out the trade's side of the schedule, `scheduleWork` (the told moves it has not answered, a late door on each of its own bars with its newest notice, its look-ahead and its crew asks) and `scheduleTodos` (the home's four schedule to-dos), with a read-only second look for the late door (`?late=&day=`); `submit-gc-trade-portal` takes the five schedule kinds (`answer_dates`, `say_late`, `keep_day`, `crew_count`, `mark_lookahead`), and since v2.5210 (P5d-ii-2) the job's page draws them: the late door under each of its own bars in the chart's `ownRow` slot (`GcTradePortalLate.tsx`, with the second look through `PortalPress.lateWaiting`), then **Your dates moved** (`GcTradePortalDatesMoved.tsx`) and **Your next three weeks** with the crew count under each coming week (`GcTradePortalLookAhead.tsx`, `GcTradePortalCrewCount.tsx`), lifted from the spike's screens onto the answer, the chart first as amendment 2 keeps it; Needs you adds `scheduleTodos` in `portalTodos`' order (`withScheduleTodos`). The charges and the asks live in `gc_back_charges` and `gc_trade_change_requests` (the Portal's P4a, v2.5038, `20261010006000`), dev only. The office's `gc_back_charge`, `gc_keep_back_charge` and `gc_drop_back_charge` have no screen yet, and Needs you's kernels for them, `backChargesWaiting.ts` and `changeRequestsWaiting.ts` (v2.5049), no caller. Every email to a company goes through `gc-trade-email` (v2.4936) by kind, built by `_shared/gcTradeEmail.ts` and called with `sendGcTradeEmail` (`src/lib/gc/tradeEmail.ts`, `tradeEmailIo.ts`): the Ask window's invitations, a new set's plans, and the questions window's answer to the companies on the trade (v2.4938, `answerRecipients` and `emailTheAnswer`, which adds them to `gc_plan_questions.answer_sent_to`). The **Trade portals** pill is gone since v2.4942: each link lives in its company window. Since v2.9635 (punch list #494) a job's page draws **Changed since you last opened** (`GcTradePortalChanged.tsx`): each signed change order and answered RFI the company was told of, with **We saw it** (`saw_change`), and the home's Needs you carries one line a job until each is pressed.

A file sent as our own link opens `/f/<link>` (`FileLinkPage.tsx`, v2.5447, Messages cut 7d), public: it asks `drive-link`'s open door once (`documents/fileLinkPage.ts` reads the answer), which counts the open under `public_page_views` surface `drive_link`, then forwards to the file, Drive's own viewer for a file in the job's Plans half and the function's stream for a Team only file. A link cut off or ended says **This link was turned off.**, an unknown or too-big one says so, and a teammate signed in on the browser or the office's `?preview=1` is stamped and not counted. Its words are English and Spanish, shown in English until the portal's Spanish is on; the job's name and our phone join them when the open door's answer carries them.

A company's name opens its **company window** (the Board's B3-c, `GcCompanyWindow.tsx` through `gcCompanyOpener.ts` and `GcPartnerName.tsx`; since v2.5141 the opener also opens it at a tab and a paper with its send ready, `CompanyAt`, for the schedule's not-ready bars), in tabs since B6-b-ii (`GcCompanyDocuments.tsx`'s `CompanyTabStrip`): About with `companyPeople`, `partnerWork` and `partnerDeclines`, and the **Language** pick (`gc_companies.lang`); **Activity (N)** (B2b-iv, v2.5194, `CompanyActivity`), everything with the company newest first by `partnerActivity` with six filters and a link to each job, where **Log a contact** puts a line of the company's own in the call log (`logGcAskContact` with no ask); **Documents · N to get**, `partnerDocuments` with what is missing first, where a dev sends each paper's next step from its row (**Send a paper**, B6-b-ii-b, v2.5135, `GcPaperSend.tsx`: the day, **Your line** and the email as they get it from `paperEmail.ts`; the presses in `papersIo.ts`, `gc_company_paper` then `gc_send_paper` then `send-contract-for-signature`'s company branch or `gc-trade-email`) and files a certificate that came by email (**Record their insurance**, `GcRecordInsurance.tsx`, `gc_record_company_coi`; opened with a thread's file by Messages cut 6's offer), the master agreement's row *Waiting on the agreement* until the Contract Book holds the owner's **Master Services Agreement** (`GC_MASTER_AGREEMENT_TITLE`), and the board reading each company's papers through `companyPapers.ts` over `gc_company_paper_states` (v2.5179, `20261010120000`; the loader's read since v2.5192, so an estimator's board reads them too, where the table's policies had given it none and every awarded company owed a W-9 in Follow up); and **Their portal**, the Portal lane's `GcTheirPortal` passed into its `portal` slot (v2.4932): the company's one link, its status from the link's rows and outside visits (`tradePortalLinks.ts`, `tradePortalLinksIo.ts`), **Make the link** and **Make a new link** through `mint_gc_trade_portal_link`, **Turn it off** through `revoke_gc_trade_portal_link`, and **Open it as the office**, which is not counted. Since Messages cut 4 (v2.5300) the company window and the customer window have a **Flow** tab (`src/components/flows/FlowTab.tsx`, guide `see-where-a-person-stands-and-what-comes-next`): the flow panel (`FlowPanel.tsx` over `flows/panel.ts`, the rail `FlowRail.tsx` when folded) reads the person through `useFlowPerson` (`flowPersonIo.ts`: their contact, their kind's flow, `flow_rows`, their holds, reminders and step notes) and `flows/person.ts`, and a step's card (`FlowStepCard.tsx`, helper 5's `flows/card.ts`) opens beside it, or as a sheet on a phone; its notes, skips, holds, reminders and Off the flow go through cut 4's presses, and a paper's press opens the window's own Documents. The thread window's side (`threadSlots.tsx`'s `side`, `FlowTab side`) holds the same flow as a rail beside the thread that opens to the panel, with a step's card over the side; on a phone the rail stays and the panel and the card open as sheets over the window.

The **Ask window** (the Board's B4-a, `GcAskCompanies.tsx`) opens from a trade's **Ask for quotes**, a need line on Trade partners and the assistants' ask items: `askChoices` on the left, the invitation from the Portal's `inviteMessage` on the right in the company's language, and **Ask N companies** through `askGcCompanies` (`gc_invite_companies`, then, for a dev (`canSendGcTradeEmail`) with **Email the invitations now** ticked (off by default until the owner names an inbox, call 3), each new ask's invitation through `sendGcTradeEmail` to the Portal lane's `gc-trade-email`, kind `invite`, key `<invite id>:invite`, built by `inviteEmailRequest` in `askEmail.ts`; the ask then reads *Invitation emailed.* (how 'email') or the refusal's words (a 'note'), and anyone else's asks carry a note that a dev sends it). Since v2.8487 the window's last line counts emails only when this press sends them, and companies asked otherwise (`askStanding`). An ask the company has not heard about has **Take the ask back…** beside **Will not do it** and **Cannot do it** on the trade's asks and on Follow up (v2.8440, `askBack.ts`, `takeGcAskBack`): `gc_take_ask_back` (`20261124050000`) deletes it and keeps the take-back in `gc_asks_taken_back`, and since v2.8490 (`20261124100000`) it closes an ask they opened, were emailed about or were called on as **we took it back** (`declined_why = 'withdrawn'`, `askHeard`, `askTakenBack`) and refuses in words one that is quoted, awarded or closed already.

**Tour GC projects** (v2.4838, `src/lib/gc/tour.ts`) walks the page and opens by itself on a first visit, since v2.8836 (finding 423) only one whose address carries no query and no hash (`gcNewHereOpensItself`: over a link to a view, a thread or a card the walk stays shut and the seen mark `gc-new-here-seen-v1` is not set, so the next plain visit opens it; the **New here?** press still opens it from any view); its opens and the last stop reached go to `ui_nav_clicks` (`control = 'gc_new_here'`); its Gaps stop shows a gap line taken apart in a framed example (v2.5553, `SpotlightTourStep.example`: the line in the card's red, each part labelled, the sentence after it), since the card draws no line at all on a project with no gap; since v2.5783 the stop's `after` names a quote's exclusions too and the stop carries its own guide link (`SpotlightTourStep.guide`, the gaps guide `fill-the-gaps-between-trades-on-a-gc-project`), which the card's red gap line opens as **How to fill a gap →**. A stop names only the control inside its hole and says the rest as an outcome (v2.5554; `tour.test.ts` finds every label the walk names on the page). Access since door 1 (v2.4832): the office and estimators (`gc_office_team()` / `canOpenGcProjects`), and since door 2 (v2.4937) the Project Board, Trade partners, Follow up, the Ask window, Compare quotes, the outcome strip, the bid tabs and the company window too, with our number for the money team only (`canSeeGcMoney`), and the company window's **Their portal** a dev's until its door (Money and change orders: the money team, below). Every GC table's door is in `src/lib/gc/doors.ts`, held to the migrations by `doors.test.ts`; see [ACCESS_CONTROL.md](./ACCESS_CONTROL.md) → GC projects. The Portal, Schedule and Building lanes stay dev only until their doors (`doors.ts` names each opener); the schedule is a dev's window on each project's card (v2.4987, below).

The schedule is the **Schedule** window on each project's card (v2.4987; a dev's until v2.5114, then the office team's and the job's project manager's, `GcScheduleWindow.tsx` over `GcSchedule.tsx`, opened at `schedule=<projectId>`): `schedule/rows.ts` and `scheduleIo.ts`'s `loadSchedule` read a job's schedule back from its rows (v2.4956), `schedule/writes.ts` builds each press (v2.4961), `schedule/network.ts` holds the day math (v2.4962), and `GcGantt.tsx` with its list, Print or PDF, Export, people strip, places and `GcScheduleMeasures.tsx` draws it (v2.4966), with the bar pressed in `GcScheduleBar.tsx`. Its presses are **Draw a first draft** (`gc_schedule_draft` through `drawSchedule`), closed while we bid and on a lost job, and since v2.5066 a move: a bar dragged, an end pulled, a link drawn, a part of a split bar dragged or, since v2.5074, a change in the bar's form (`GcActivityEditor.tsx`, which also keeps the days it really ran through `setActualDates`) opens **Why it moved** (`GcScheduleMoves.tsx`), which saves it through `gc_schedule_move` with its reason and words, and **Changes to the schedule** lists every move with **Undo** and **Redo** (`gc_schedule_undo`, `gc_schedule_redo`). A save someone else beat stays open, says what they changed and reads the schedule again (G-134). Since v2.5078, grouped **By company** on a job being built, the chart draws the call list (`GcCallList.tsx` over `GcPeopleRows.tsx`, G-115): who to call with every reason, **Call** dialing, a line about a bar opening it and **Their work** showing that company alone; the bar's card names its company with **Call**, and **Follow up** waits for the Board lane's sheet. Since v2.5085, for those who may move a bar (`GcScheduleCards.tsx`), an inspection's form records it passed (`gc_schedule_pass_inspection`, a record) or failed (`gc_schedule_fail_inspection`: the inspection at its re-inspection day and what waits on it pushed by `pushAfter`, gaps kept), the job's own work's form marks it done or takes it off, **Add an activity** puts the job's own work on the chart (`gc_schedule_add_activity`), and **Milestones** adds, moves and takes off the dates to meet. Since v2.5104, the same people keep what the work waits on (**What the work waits on**: `gc_schedule_add_wait`, each step and taking one off as records, and since v2.9696 **Take it off** asks first in the confirm window with `waitTakeOffAsk`'s words, which for a delivery name what a person on site said of the load, read at the press by `waitTakeOffIo.ts`), where each bar's work is (the **Where the work is** card and the form's place line, `gc_schedule_set_places`, refused whole), a line's parts (`GcSplitBars.tsx`: `gc_schedule_split`, `gc_schedule_join`, a part's dates through **Why it moved**) and a new baseline (`gc_schedule_baseline`). Since v2.5142 (the schedule's PR 9d) the window reads the job's submittals and RFIs over the board first (`loadScheduleWithHolds`), so they hold bars as they hold a start, and since v2.5161 (its PR 16a) the job's daily logs with our crew's clock-ins laid in, for whoever may use Building (`scheduleHoldsState`, `ScheduleReads` memoized by the page), so the log against the chart, the days lost, the crew projection, people on site and the walk's **Add the N lost days** read them; a log saved in the Daily log window reaches an open Schedule on its next read; and since v2.5164 (its PR 16b-ii) the job's change orders through the office's view `gc_change_orders_office` (`loadGcChangeOrdersOffice`, `withOfficeChangeOrders`, their money hidden), so a signed one's days show as a tail on its bar (G-76) and the Projected finish carries the late finish's whose-days line (G-98), with **Ask for the days** for the money team, which drafts the time extension on Bill the customer (`draftTimeExtension`, `gc_draft_time_extension`) and for anyone else the line that the money team asks; since v2.9660 (punch list #507) what the draft and sent ones hold, read after their ids (`loadGcChangeOrderHoldsSoft`, laid over by `withChangeOrderHolds`), so `chartHolds` hatches a held line nothing else holds and the call list gives the hold its own kind `change_order`, a failed read saying so over the chart; since v2.5165 (its PR 16c) the trades' reported percents on their bars behind the draws gate (`ScheduleReads.draws`, `canUseGcBuilding || canSeeGcMoney`), and for the money team its own lines from a money read beside the chart (`loadScheduleMoney`, laid on a state apart by `scheduleMoney.ts`'s `scheduleMoneyState`): the late fee in dollars, what each way to get days back saves and the **Billing** line under Pull the work earlier and Days back, none of them drawn from the chart's state, and a failed money read leaving the chart with no dollar; and for those who may move a bar on a job being built: **Update the week**, the walk (`GcScheduleWalk.tsx`, G-52), one bar at a time kept, given its real days or moved with why through `gc_schedule_move`, kept once as a record (`recordScheduleWalk`, the moves' ids found by `schedule/savedMove.ts`); and the bar's form first says its trade is not ready to start, or at work uninsured (`GcNotReady.tsx` in the editor's `ready` slot, G-77 and G-138), each paper's button opening the company's window on its Documents tab at that paper with its send open (v2.5149, the Board's `CompanyAt`). For a dev while Building is built (`canPull`, since the offers read its submittals and RFIs), the pull and days-back offers (v2.5083: `schedule/pullEarlier.ts`'s `planPull` and `pullMove`; `schedule/recovery.ts`'s `recoveryOffers` and `recoveryMove`) have their caller: **Pull the work earlier** over the chart and in the bar's form (`GcPullEarlier.tsx`, G-37) and the **Days back** card on a job past its date to meet for substantial completion (`GcRecovery.tsx`, G-82, **Call** only until the Board lane's Follow up sheet), each saved as one move with its line in the log (`pullLogWords`, `recoveryLogWords`). `recoveryFollowPeople` waits for that sheet. Print or PDF sits on the sent-copies ratchet's `PRINTS_OWED` until the schedule's PR 10 files it. Since v2.5169 (the schedule's PR 11), those who may move a bar try moves on their own what-if copy (G-81, `GcWhatIf.tsx` over `schedule/whatIfWindow.ts`): **What if…** on the chart's toolbar makes it (`startWhatIf`, with the version read), the window then reads the copy with the real dates as outlines, and a drag, the bar's form, a part's drag, Pull earlier and Days back are tried through the copy's own presses (`tryInCopy` through `tryInWhatIf`, never `saveScheduleMove`), the reason optional; **Keep** asks the kernel first (`keepWhatIf`) and puts the moves on the real schedule through `gc_schedule_keep_what_if` against the version read, and **Throw it away** drops the copy. The walk, the records, the cards under the chart, Ask for the days and Print or PDF are not offered in the copy, and only the money team reads what it does to the bills. Since v2.5182 (the schedule's PR 13), with `canTell` (`canSendGcTradeEmail`, a dev today), **Tell the trades · N** on the record of moves and the kept line after a what-if (`GcWhatIfKept`) open `GcTellTrades.tsx`: each company a standing move changed days for and has not told (`companiesNotTold`, by company, so one refused stays to tell) gets one email through `gc-trade-email`, kind `dates`, with `datesMessage`'s words in its language, and its tells are recorded after the send with the send's log row (`gc_schedule_record_tells`, PR 13a, v2.5173). Under each move the record says who was told and each answer (`moveAnswerWords`), and a told move undone reads *Told, then undone: … Call them.* with **Call**. Since v2.6752 (punch list #205, PR 6) the project card's work set has **Word to every trade** for the same people on a job being built (`GcWordToTrades.tsx`): one `nudge` email per awarded company through `gc-trade-email`, and since v2.8608 one a person when the mail service refuses that one message (`eachAlone`), the words keyed so the same words go once to each person, each landing in the company's portal thread. The company answers in its portal through `gc_trade_answer_dates` (the Portal's P5d). Since v2.5188 (PR 12a), the first draft can start from a template (**Start from a template**, `GcTemplatePick`, `templateDraftPress`, G-44), drawing the lines it covers as they ran on its job (since v2.5995, punch list #204 PR 1, the schedule builder's kernel in `src/lib/gc/schedule/builder.ts` holds a version-2 template of phases and rows — `TemplatePhase`, `TemplateRow`, `who` a trade, Us or Office, optional `workingDays` — with `templateRows` reading any template as rows, `rowsDraft` putting every row on a job from a start day placed by `rowLandings`, and `rowsFit` / `rowsFitLines` the six lines shown before the draw; no screen uses it yet, `templateDraftPress` still draws from lines and the save writes lines alone), and a job being built saves its schedule as one from the **Templates** card (`GcScheduleTemplates.tsx`), where every template is renamed or set aside; each is a plain write to `gc_schedule_templates`. Since v2.5189 (PR 12b), a job still bidding shows its rough schedule in place of the first draft (`GcRoughSchedule.tsx`, `roughPress`, G-45): drawn and redrawn from a start day, the job's stage days or a template, a plain upsert to `gc_rough_schedules`. The page keeps its weeks after the Board's **We sent our bid** and **We won this** (`keepRoughAt`, only the four kept columns, never throwing into the press), with one line beside the outcome strip when the keep did not happen, and **Keep the weeks as sent** keeps them later with the day our bid went (`roughKeepPress`). Our number reads the open job's rough for the money team and shows **Weeks to build** with the proposal's line. Since v2.5193 (PR 12c), a schedule the customer or the architect handed us makes the first schedule, or replaces one drawn before Start that nobody walked or moved (**Bring in their schedule**, `GcScheduleImport.tsx`, `importPress`, G-137): the file is read in the browser and never kept, and the draw's words name it and who handed it. On a job being built, **Bring in their dates…** on the Milestones card takes only their dates to meet (`GcTheirDates.tsx`, `theirDatesPress`, `gc_schedule_their_dates`, G-145). Since v2.5197 (PR 14c), for those who may move a bar on a job being built and never in the copy, **Trades say they will be late** (`GcLateNotices.tsx`, G-117) lists each late notice a trade sent from its portal (14a's `gc_trade_say_late`, v2.5196): **Take** opens Why it moved filled in with the notice and saves the move naming it (`lateNoticeId`, refused by `gc_schedule_save_move` once another move took it, and the window then says so), **Push back** sends a sentence to the portal (`pushBackLateNotice`), and **Call** dials. **To verify** (`GcVerifyCard.tsx`) checks or corrects each trade's look-ahead mark (`verifyLookAhead`), marks our own crew's work this week (`crewMarkLookAhead`), and lists the inspections due with the bar form's pass and fail. Since v2.5198 (PR 15a), on a job being built, those who may move a bar send the customer their schedule on its own (`GcScheduleLetter.tsx`, G-94): **Read the letter**, **Print the letter** (no letter row, its copy filed in Documents with `printAndFile`), **Send a test to me** and **Send to {first}**. Each send is kept first as a `gc_schedule_sends` row, or goes again on the row kept that day when its email did not go (`scheduleLetterIo.ts`), then is emailed through `gc-customer-email`, kind `schedule`, in the row's own words (`customerScheduleLetter`, built from the read's state, never the money read's). The sends are listed under the card, a row not emailed reading *not emailed yet*. Since v2.5211 (PR 15b), the customer's portal opens each GC job being built with *Your schedule* (`PortalGcSchedule.tsx`, G-90 to G-93): the finish against their contract, the stages, the dates to meet, what changed this week and what we need from them, and every bar for a GC or an owner's rep, worked out by `customer-portal` with the copy of the kernels and sent as words and dates only (`_shared/gcCustomerSchedule.ts`). The letter and the Friday report end with a line to it (`gcCustomerEmailPortalOn`). Since v2.6022 (punch list #204, PR 3) the **Templates** pill (`?view=templates`, `GcTemplatesPage.tsx` over `schedule/templateEditor.ts` and `scheduleTemplatesIo.ts`, for the schedule team) lists every template's current version and opens the editor, phases and rows with no dates, saved as a new version through `gc_schedule_template_save` (migration `20261028180000`); the job's Templates card saves through it too, with the schedule's rows beside its lines, and is otherwise a door to the page; since v2.6023 (PR 4) **Paste rows** on the list or in the editor reads a spreadsheet's rows into the draft (`schedule/templatePaste.ts`, held lines named by number, **Add N rows**). Since v2.6024 (PR 5) `templateDraftPress` draws a template with rows through `rowsDraft` (every row lands, `GcTemplatePick` saying D3's lines first), `gc_schedule_draft` keeps each bar's phase and the schedule's `phases`, `ganttGroups(bars, 'phase', phases)` groups the chart and the list **By phase** (the chart opens on it), and `GcGanttList.tsx` shows Days, Spare and **No company yet** (`noCompanyYet`, a door to Trade partners). Since v2.6025 (PR 6) the trade portal's *Your schedule on this job* opens with the job's phases as a strip and the dates to meet (`portalPhases`, `portalDates` in `portalSchedule.ts`, worked out by `gc-trade-portal`), never another company's bars. Since v2.6651 (punch list #210) the rough keeps a rows template's phases and rows (`gc_rough_schedules.template_rows`, migration `20261107160000`) and draws its weeks from them, the first draft starts from that copy, and **Add an activity** offers a **Phase** on a schedule drawn with phases (`gc_schedule_add_activity` reads `p_bar.phase` and refuses one the schedule does not list). Since v2.9643 (punch list #494) **Tell the trades** also tells a company of a change order the owner signed and of an answered RFI: `tradesToTell` (`tellChanges.ts`) joins them to the moved dates from `loadChangesToTell`'s read beside the schedule, each goes as one email through `gc-trade-email` (kind `change` under the key it was sent to sign with, kind `answer` under `<rfi id>:rfiAnswer`), and `gc_record_change_tells` keeps the receipt. Since v2.9692 (punch list #505, PR 3) the measures draw **A likely finish** on its own row under Projected finish for a job being built (`LikelyMeasure` in `GcScheduleMeasures.tsx`, over `likelyFinishFor` and `likelyMeasure`): the range, where it sits against the contract's day, the three facts one a line with the days each adds, **My finish date** as a fourth, and what it read; it follows a what-if copy and is on no paper, portal or letter.
The switch's **Money** pill (Owner Billing's O6a, `GcMoney.tsx` with `GcMoneyAhead`, `GcMoneyMargin` and, since v2.5002, `GcMoneyInterest`, each job's interest on late bills by `ownerInterest`, and since v2.5005 `GcMoneyLateFinish`, each job's late finish by `lateFinish` over the jobs' schedules read when the lens opens), is money across every job that is ours, read only: `allJobsMoney`, who owes us, `billDay`, `cashAhead` and `allJobsMargin` over `billingStateForAll` (`src/lib/gc/billCustomer.ts`, read by `loadGcBillingRows`). Since O11b (v2.5158) the margin's **Our own work** counts general conditions at their named Pipeline job's spend, read the Costs tab's own way (`loadOwnWorkCosts` in `ownWorkCostIo.ts`, `generalConditionsCost` and `generalConditionsWords` in `ownWorkCost.ts`): at their budget until the spend passes it, at their cost once the job closes, and labor dollars only with `has_payroll_access()`. Earned so far counts them as billed less spent, and Closeout says the same line. Since O11a (v2.5177) **Our own work** also counts each crew trade at its linked Pipeline job's cost (`crewCost`): at today's pace, spent ÷ percent done, once the Pipeline's own rule says it is not too early (`JOB_BURN_EARLY_PCT`, `JOB_BURN_EARLY_FIELD_DAYS`, exported from `jobBurn.ts`), at what it cost once done, and at its price before that. A job counts once (`ownWorkHolders`), buying out counts only the trades we hire, and Closeout says what the crew cost and, once the job closes, what it made us (`jobMadeWords`). Below it, **The Monday money email** (v2.5024, `GcMoneyMondayEmail.tsx`, the `gc_money_monday` Report Subscriptions stream) lets the money team pick the weekdays and time it goes to them or a teammate, as weekly chains in `gc_money_monday_email_requests` (`moneyMondayChains`, `planMoneyMondayEdit`), with **See the email as it would go now** and **Email me a test** through `gc-money-monday-email`; `/gc?view=money` opens the lens (`GC_MONEY_HREF`). Since Messages cut 9 (v2.5295) the Bill day card's **To the owner | From the trades** switch (`FromTheTrades` in `GcMoney.tsx`) opens the trades' draws against the bill day on one job being built, read by `useBillDay` through `billDayIo.ts` (v2.5288) and the kernels in `src/lib/gc/billDay/` (v2.5248) over the walk's tables (`gc_superintendent_checks`, `gc_bill_day_nothing`, `app_settings.gc_bill_day_cutoff_days`, v2.5265): `GcBillDayTop.tsx` (the river, the dates, the ring of seven gates), `GcBillDayFolds.tsx`, `GcBillDayRows.tsx` (one row per trade by group, a draw's lines at what we see, **Approve or send back in Draws**, a dev's **Nothing this period**) and `GcBillDayAsk.tsx` (each ask as its own text with the portal link last); `/gc?view=money&billday=<projectId>` opens it (`billDayHref`, `billDayFromSearch` in `links.ts`) ([GLOSSARY.md](./GLOSSARY.md) → *Bill day · From the trades*). A section whose data is not in the app yet says so in one line. **Money**, **Change orders** and **Bill the customer** are the money team's (`canSeeGcMoney` ↔ `gc_money_team()`: the owner, the leaders and the controller) since the Owner Billing door (v2.4943), which moved O1's seven tables to `gc_money_team()` (the lane's eighth, `gc_money_monday_email_requests`, came on the same door with v2.5024) and keeps our terms with the customer on `gc_projects` to that team.

The switch's **Messages** view (Messages' cut 1 screens, v2.5308, `GcMessages.tsx`; since v2.5717 its pill is a `Link` to `/messages?kind=trade`, `GC_MESSAGES_PAGE_HREF`, and the view draws only when the address says `?view=messages`, for the links in the wild) is the office team's (`canOpenGcProjects`: all five office roles, outside the board's gate): one row per contact, newest conversation first and then the people with no line by name (`listRows` in `src/lib/messages/listRows.ts`), **All · Customers · Trades · Who is this?** (Trades holds the architects) and a search over names, companies, numbers, addresses and every line's words, folding to a rail of faces this browser keeps (`gcMessagesListFolded`). The view and a thread read only while open, and again after each press (`loadMessagesView` in `messagesIo.ts`): the spine's rows through the pure loaders (`contacts/load.ts`, `messages/load.ts`), the records the contacts point at (a contact now carries `customerId` and `gcCompanyId`, its record's customer or trade partner), the jobs a person is on by the facts (`factJobs.ts`: a customer's projects as owner, architect or property owner, and a trade's asks through `gc_invites`), the emails the app sent to their addresses as a read-side overlay (`loadSentEmailsTo` in `sentCopiesIo.ts`, drawn by `sentLines.ts`, never rows in `messages`; the sent copies are the office's read, so an estimator sees none), each job's tile (`jobTiles.ts`) and, since cut 6's screens (v2.5363), each email line's files (`loadLineFiles`, `lineFiles.ts`: 150 line ids a request, each paged; none while `message_attachments` is not there). A row opens the person's thread as a window over any view (`ThreadWindow.tsx`, at `?thread=<contact id>&at=<message id>` through `useThreadWindow`; a full-screen sheet on a phone): the header in four rows (the name with ☎, a `tel:` link, and ⋯ with **Show all text** and **Open their record**; what they are and their company, with their numbers and addresses; whose move it is; the stamps sentence), the jobs rail (`JobsRail.tsx`: the star through `set_default_job`, only on the office's ties; a tile's press filtering the lines; ⧉ opening the job, a GC project's card, a Pipeline job's window (`useJobDetailModal`) or a bid's preview (`useBidPreview`); × on the office's ties after a confirm; **+ add a job** through `JobPickerWindow.tsx`), the lines by day (`ThreadLine.tsx`: a tile dragged onto a line, or held then pressed on a phone, ties it through `tie_message`; **no job** and the message window's **change** open the picker, which also unties), an email's files as chips under its words (`LineFiles.tsx`, cut 6), the message window (`MessageWindow.tsx`: its facts, an email's **Attachments** with **Open**, Copy, Print or save as PDF, Share; since v2.6508 its words, the line's and the print page's go through `MessageBody.tsx` over `lib/messages/bodyLinks.ts`, a web address one press with a blue link mark, a mail client's doubled `url <url>` folded to one, the sender's `*bold*` bold with the stars gone — the HTML part of an inbound email is kept nowhere, so there is no rich-text view, punch list #259) and **Who is this?** for a number nobody named (`WhoIsThisWindow.tsx` through `name_contact`, which joins the thread to that person's). Later cuts draw inside the window through `ThreadSlots` (`threadSlots.tsx`'s `useThreadSlots`, which the window calls itself, under the page's providers and only while a thread is open): `headerRight`, `statusRow`, `menuRows`, `aboveBox`, `box`, `underLine`, `lineBody`, `messageWindowFirst` and `side`; cuts that fill the same slot join through `mergeThreadSlots` (a node draws each cut's in order, ⋯'s rows join, a line's body is the first cut's that gives one). Cut 4b fills two (`useChangeOrderThreadSlots`, v2.5340): a customer's own message has **Start a change order** for the office in its message window (`StartChangeOrder.tsx` over `fromMessage.ts`'s `draftFromMessage`, saved through `gc_draft_change_order_from_message`), and a line that became one carries *became CO 2* under it. On a Pipeline job's line it steps aside for R8 · 8's **Line on the estimate** (`useEstimateLineThreadSlots.tsx`, §22). Since v2.5698 our own estimate or change-order email carries **Open estimate #N** (`useEstimateDoorThreadSlots.tsx` over `messages/estimateDoor.ts`), in the line's body when its words only repeat the subject, else under the line; since v2.5706 our text carrying the accept link draws the same door under its words, its token hashed as the edge minted it (`acceptLinkTie.ts`) and the estimate read by hash (`estimateDoorIo.ts`'s `loadTextDoors`, `textDoorsFrom`), a dead or unknown link drawing none. A slot that writes on its own calls `useMessagesReread()` after its write, and the page reads the view again; with no provider it does nothing. `/gc?view=messages` opens the view (`GC_MESSAGES_HREF`). Cut 6's `underLine` is the paper offer (`PaperOffers.tsx`, guide section *File a paper that came by email*): a trade partner's kept file that reads as its certificate or W-9 is offered until answered; the certificate's press (a dev's, as `gc_record_company_coi` is; **Go to their insurance paper** for the rest) closes the thread and opens the company window at Insurance with the file (`CompanyAt.file`), and the page answers the offer `filed` once **Record their insurance** saves that file's link (`answerPaper`); a W-9's press only goes to its row, since a W-9 has no office save; **It is not** answers `not_it`. **Open** goes to a kept file's lasting link, `/files/messages/<id>` (`FileOpen.tsx` over `src/lib/files/`): outside the layout, it signs in on its own and returns, then reads the row under the office team's policy and goes to our copy through a URL signed for a minute on the private `message-attachments` bucket, or to a link's own address. Since v2.5467 (cut 7d) a file in a job's Drive folder opens there too, at `/files/drive/<job key>:<Drive file id>` (`driveFileHref`), through `drive-link`'s office `open`, which checks the file is in that job's folder and answers Drive's own viewer. Attachments' Save to Drive puts a file that came in into the job's Drive folder (Team only or Plans on a GC project, the photos for a photo). On a line we sent, Files marks how each file went; our own link shows its opens (times, never who) and Cut it off. The reply box's quick replies editor (`reply/QuickRepliesEditor.tsx`) gains, for the residential build (R3, v2.5448 and v2.5450), a **Phone** tab (`reply/QuickRepliesPhoneTab.tsx`) that orders the team's customer lines on the tech's phone. A customer line opened in place takes blank chips, a preview, its Spanish, the tick **On the tech’s phone** and a short name, all saved through `edit_quick_reply`'s three trailing arguments. The strip and *Find a reply* show each line filled (`reply/FilledLine.tsx`), a blank the box cannot fill lit, and a text or an email waits until the person fills it. Cut 10's photos (v2.5462): a message tied to a job that came with a picture shows the job's tick under the message window's **Attachments**, **Save every photo on this job to Drive as it comes in** (`PhotoSaveTick.tsx` over `photoTick.ts` and `photoSavesIo.ts`); a press turns the job's tick on or off through `set_photo_save`, the window then says the day it went on, and the `photo-save` sweep copies each photo that comes in on that job after that day to the job's photos in Drive; a text's picture the quo-webhook could not copy reads *not copied, Quo still has it*.

The card's **Daily log** (Building's U3a-ii, `GcDailyLog.tsx`) opens on a job being built, for a dev while Building is built (`canUseGcBuilding`): the working days of the last week with no log, each with **Write**; today's log, started from the day before (`newDailyLog`), or read back with **Change it**; **This week** at a glance; and the earlier days. **Save the log** goes through `gc_save_daily_log` (`dailyLogIo.ts`, the words trimmed and the day checked by `dailyLogPayload`), and the logs are read back with their crews and delays in one select and laid over the board's projects by `withDailyLogs` (`dailyLogRows.ts`). A log names our own crew and the trades whose statement of work is signed (`logTrades`), so only our own crew until a trade signs its statement of work in its portal (the Portal's sign screen, P2c-ii, v2.5138). The button counts the missed days (**Daily log · 2 missed**). Our own crew's row reads its clock-ins once Draws names its Pipeline job (Building's U8, v2.5153): a day with a count from `gc_crew_on_site` shows it read only, **clocked in**, and the save leaves it off, so it is read and never stored (`withCrewClockIns`, `crewsToSave` in `dailyLogRows.ts`, read in 92-day pages from the job's first day by `loadGcCrewOnSite`); a day with none keeps the typed box.

The Daily log window carries this week's **Weekly report** card on top (Building's U7c, v2.5146, `GcWeeklyReport.tsx`, ported from the prototype's `GcBuildingWeekly.tsx`): ready from Friday once the week has a log (`weeklyReportReady`), or sent. Its window drafts the report from the week's records (`weeklyReport`, lifted by U7a, v2.5134), with the sections to leave out, *Name the companies*, short or full, a line of my own, the architect to copy and the text to edit, beside the report as the customer reads it. **From me** opens the sender's own mail filled in and keeps the report as sent; **from Click Construction** keeps it as a `gc_weekly_reports` row, then sends it through `gc-customer-email` kind `weekly` (U7b), and **Email me a test** sends a `[TEST]` copy to the sender only. The page reads the job's sent reports (`loadGcWeeklyReports` in `weeklyReportsIo.ts`, laid over by `withWeeklyReports` in `weeklyReportRows.ts`, a company send counting once its email went), its submittals and schedule, and for the money team its change orders and the customer's bills, so the late finish reads as on Bill the customer. The customer's portal shows the reports with the schedule's PR 15.

The card's **Submittals** (Building's U4b, `GcSubmittalsWindow.tsx`) opens on a job being built, for a dev while Building is built (`canUseGcBuilding`), at `submittals=<projectId>`: each awarded trade's register with whose move each submittal is and when it is needed, read with the job's schedule (`loadGcSubmittals` in `submittalsIo.ts`, laid over the board's projects by `withSubmittals` in `submittalRows.ts`, then 6a's `loadSchedule`). **Add a submittal** (`gc_add_submittal`), **It came by email** with the file's Drive link (`gc_submittal_came_in`, the link read by `checkDriveAccess`), **Send to {architect}** (`gc-architect-email`, which records the send through `gc_send_submittal_to_architect`) or **We sent it another way**, and the architect's answer (`gc_answer_submittal`). A trade's own round comes from its portal with the Portal's P5 (`gc_trade_submittal_send`).

The card's **RFIs** (Building's U5b, `GcRfisWindow.tsx`) opens beside it, for a dev while Building is built, at `rfis=<projectId>`: the job's questions about the plans, open first and the most urgent first, with whose move each is and when its answer is needed, read with the job's schedule (`loadGcRfis` in `rfisIo.ts`, laid over the board's projects by `withRfis` in `rfiRows.ts`, then `loadSchedule`). **Ask a question** (`gc_add_rfi`: the trade or our own work, our superintendent or the company awarded the trade, the sheets, and the work it holds, with the lines whose own sheets the question names ticked for you by `holdsForSheets`), **Send to {architect}** (`gc-architect-email` kind `rfi`, which records the send through `gc_send_rfi_to_architect`) or **We sent it another way**, **Answer it ourselves** or **Record their answer** (`gc_answer_rfi`), and, for the money team (`canSeeGcMoney`), **Start a change order** on a cost answer (`gc_rfi_change_order` with `rfiChangeOrderDescription` and `changeOrderPrice`), which opens **Change orders** on the job. An answer that adds days only says to ask for the days on the schedule. A trade's own question comes from its portal with the Portal's P5 (`gc_trade_rfi_ask`). Since v2.9636 (punch list #494) an answered RFI's card and a change order's row in **Change orders** carry the office's line on the trade companies told of it (`GcCompaniesTold.tsx` over `companiesToldLine`, the rows read by `loadGcCompanyChangeReceipts`): *Told 2 companies on Dec 9. 1 has seen it.*, then the companies that have not pressed **We saw it**; since v2.9644 a change that has a trade company to tell and none told reads *Not told yet.* (`companiesToldOrNot`), and the tell itself is **Tell the trades** on the schedule (v2.9643, `lib/gc/tellChanges.ts`).

The card's **Draws** (Building's U6b, v2.5121, `GcDrawsWindow.tsx`) opens beside it, for a dev on the money team while Building is built (`canUseGcBuilding` and `canSeeGcMoney`), at `draws=<projectId>`, and at a back-charge with `&charge=<id>`, outlined and scrolled to: each trade with a signed statement of work, with its contract, billed, paid, retainage held and left to bill, each line's reported and billed bar, and **To pay**, the approved draws and the day each is due (`drawsToPay`: 10 days after the customer pays the bill the draw rode on, `drawPayClock.ts`, since v2.8249; before that, 10 days from our approval). The page reads the trades' money for every job on the board when a dev or the money team opens it (since O9, v2.5133; `loadGcDraws` in `drawsIo.ts`: `gc_draws`, `gc_draw_lines`, `gc_sow_line_reports`, `gc_change_order_trade_sends` and P4a's `gc_back_charges`) and lays it under every reader (`withDraws` innermost in `boardWithChanges`, then `withTradeChanges` over the change orders, `drawRows.ts`), so Money, Bill the customer and Closeout read the same draws. A waiting pay application takes **Approve** (`gc_approve_draw`), **Approve less** with the percent we approve on the lines we doubt and why (`gc_approve_draw_less`), or **Send back** with the percent we see and what to fix (`gc_send_draw_back`); Approve waits on the company's papers (`partnerBlockers`). Then **Mark paid** (`gc_pay_draw`) and **Their unconditional waiver came in** (`gc_draw_waiver_in`). **A pay application came by email** records one with each line's percent, stored materials, the period, who signed and its Drive link (`gc_draw_came_in`, `checkDriveAccess` warns, never stops). **Charge them**, keep or drop, and **Take it off draw N** carry P4a's back-charges (`gc_back_charge`, `gc_keep_back_charge`, `gc_drop_back_charge`, U6a's `gc_take_back_charge`), and a signed change order goes to its trade with **Send the change to {company}** (`gc_send_trade_change`). The database works each draw's money out itself (U6a). The window's tick **Email the trade about what I press here** starts off and shows only to `canSendGcTradeEmail`; on, Mark paid, Approve less and the charge's sent, settled and taken stages email the trade through `gc-trade-email` from the rows read again (`drawEmail.ts`, keyed once per record), and since the Portal's P5c-3b (`DRAW_PORTAL_LIVE`) a change's email goes too; a paid draw's email asks for the waiver in the portal while `WAIVER_SIGN_LIVE` is on (since v2.5178). The trade reports its lines and signs its changes in its portal (P5c-3b); it reads a pay application we sent back there (P5c-3c-i, `PAY_APP_PORTAL_LIVE`); since the owner's call 2 (v2.5178, `WAIVER_SIGN_LIVE`) it sends its own pay application and signs its waivers there too. Under the trades, **Our own crew** (Building's U8, v2.5153, `GcOwnCrew.tsx`) shows each trade we do ourselves with its Pipeline job: its stages read only with the day each was reported, or the whole job's percent, and for a dev **Pick its Pipeline job**, **Change** and **Unlink it** (`gc_link_crew_job`, `crewJobIo.ts`); a job another crew trade holds shows *On Electrical already* and cannot be picked, one Pipeline job per crew trade (`crewJobsHeld`). The page reads the linked jobs for a dev and the money team (`loadCrewJobs`) and lays their percent over the board itself (`withCrewPercents` in `crewJobRows.ts`), so the Schedule, Closeout and Bill the customer read one percent, and Bill the customer's line says where it came from (`ownCrewSource`). Guides: *pay a trade's draw*, *link our own crew to its Pipeline job*.

The card's **Closeout** (Building's U6d, v2.5127, `GcCloseoutWindow.tsx`) opens after Draws, for a dev on the money team while Building is built (`canUseGcBuilding` and `canSeeGcMoney`), on a job being built or closed, at `closeout=<projectId>`: the customer's retainage on us and the day the trades' opens, what we hold and have paid back, **Close the job**, and a card per trade with a signed statement of work walking its six steps (`projectCloseout`, `tradeCloseout`, `jobCloseout` in `building.ts`). It reads the customer's bills (`loadGcBillingRows`, laid over by `billingStateFor`) and the job's punch list (`loadGcPunch` in `punchIo.ts`, laid over by `withPunch` in `punchRows.ts`) when it opens. **Accept the work** waits on the punch list in its words (`gc_accept_work`); **Their final pay application came by email** records the trade's words and Drive link, its money the retainage held (`gc_final_pay_app_came_in`); **Approve the release** waits on the customer's payment plus 10 days and on the company's papers (`gc_approve_retainage`); **Mark paid** and **Their final release came in** are U6a's presses (`gc_pay_draw`, `gc_draw_waiver_in`), and the release's paid email, the acceptance's (`accepted`) and the final's that came in (`finalIn`, the Portal's P5c-4, `closeoutEmail.ts`) go with the Draws window's tick; **Close the job** waits until nothing is left (`gc_close_job`, a dev's while Building is built), then reloads the projects, and the board reads `gc_projects.closed_on` into `closedOn` (`loadGcBoardRows`' dates). Its presses are `closeoutIo.ts`'s. The Draws window gains **They signed it** on a change sent to the trade, for one signed on paper or by email, with its file (`gc_trade_change_signed_in`, U6c); the board reads again so the change's new line shows.

The card's **Punch list** (Building's U3b-ii, v2.5143, `GcPunchWindow.tsx`) opens after Daily log, for a dev while Building is built (`canUseGcBuilding` alone, no money gate), at `punch=<projectId>`: a list per trade we hired with a signed statement of work (`GcPunchList.tsx`, ported from the prototype's `GcBuildingPunchList`), read when it opens (`loadGcPunch` in `punchIo.ts`, an item taken off left out, laid over the board by `withPunch`). **Add an item** with where it is and a photo's Drive link (`gc_add_punch_item`), **They say it is fixed** on the trade's word (`gc_punch_fixed_in`), **Take it off** on an untouched item after asking, kept in the record (`gc_remove_punch_item`), and **Checked, it is fixed** or **Not fixed** with what is still wrong (`gc_check_punch_item`). Each press reads the list again. Closeout shows the same lists under each trade's steps, its presses reading Closeout's own reads again. The Daily log window reads a cleared High or Low as blank, never 0, so **Save** waits, and the press refuses one missing (U3b-i).

**Customer calls** are reviewed from Dashboard, the job customer sheet and Messages. Job Mode can request a callback on the assigned job. The owner and developers can search incoming and outgoing calls from Messages → Call log. See [Messages architecture](MESSAGES_ARCHITECTURE.md).

**Messages** (the build's wave 1, v2.5247 to v2.5297, and the start of wave 2 the same day; its map is the Glossary's **Messages** entry) is on main behind the scenes: the kernels in `src/lib/contacts/`, `messages/`, `flows/`, `followUp/`, `quickReplies/`, `quo/`, `portal/`, `documents/`, `changeOrders/`, `contracts/` and `gc/billDay/`, the office team's four spine tables (v2.5258), Bill day's walk tables (v2.5265) with their reads, presses and `useBillDay` hook (v2.5288), the clause tables (v2.5269), the customer page's words, paper views and three switches per job (v2.5263, on prod since 2026-10-12), the flow's paper facts and How it is going's step times (v2.5305, v2.5318), and the thread window's contract on `/gc`, `?thread=<contact id>&at=<message id>` over whatever view is open (`useThreadWindow` and the `ThreadSlots` later cuts draw inside it, `src/components/gc/messages/`, v2.5287). Its first screens are Settings → **Contracts and clauses** with the Dashboard's **Contracts** Needs you line (§9, v2.5285, `SettingsClausesTab.tsx` and the windows in `src/components/contracts/`), the sign page that draws a paper built from clauses and signs it at the revision it showed (v2.5294, `ContractAccept.tsx`) and the trade partner's *Where you are with Click Construction* on its portal's home (v2.5315, above); Bill day's **From the trades** landed with v2.5295 (the Money paragraph above). The rest of wave 2 landed through 2026-10-13: Follow up's queue (v2.5289, above; its reads v2.5284, `src/lib/followUp/followUpRows.ts` and `followUpIo.ts`), the thread window's **reply box** (v2.5326, `src/components/gc/messages/reply/ReplyBox.tsx` in the `box` slot: **Text · Email · Note** and, since v2.5710 (punch list #140 PR 7), **Call**, a call the office made logged as our line through the RPC `log_call` (`lib/messages/callLog.ts`: what they said, the day they gave as a written promise of kind `said`, Their move or Our move with the send window's two blanks), so Needs a reply clears and the header's chip reads *Their move · until …* from the thread's own promise read, handed to `courtOf` through the slots' `court` facts; **Tie to** (the job chosen, else the one in view, else the star, `messages/replyBox.ts`), the send window `SendWindow.tsx`, an email going out through the new `messages-email` function), the **quick replies** strip, **Find a reply** and **Add a line** over it (v2.5330, `QuickRepliesStrip.tsx`, `FindReplyWindow.tsx`, read once wanted by `useQuickReplies`) and their editor (v2.5439, `QuickRepliesEditor.tsx`: the search, the tabs by who a line is for, a line opened in place with its history, **Removed** with **Bring it back**; guide `edit-the-quick-replies`), cut 2's pieces in the box (v2.5333: a note's day to come back, settling what we owe with a team note through `useOwedSettling`, **After this sends** over `useThreadOwed`), the boards (cluster 6, v2.5291 to v2.5301: the read `useFlowBoard` over `flows/boardRead.ts`, then `GcFlowBoard.tsx` with **By step** (v2.5293, `GcBoardByStep.tsx`, `?view=partners&by=step`; since v2.5555 the today line over one band per phase in the Project Board's colours with every step a row, the pickers in the views row, `boardBands` and `todayWords` in `flows/board.ts`; since v2.6540 the **Every step** switch beside the pickers (`EveryStepSwitch`, the choice on the device in `flows/everyStepPref.ts`) folds the steps nobody is on to one muted line a band (`foldEmptyRows`, `foldedStepsWords`), and since v2.6542 the band head's 16-pixel dots are one press to the companies' names and *Fold* back (`DotCluster` / `NameCluster` over `bandCluster`, `flows/bandNamesPref.ts`); punch list #109 closed with them, its mock-ups in git history), **By company** and **By trade** (v2.5296, `GcBoardByCompany.tsx`, `GcBoardByTrade.tsx`) beside Trade partners' **List** and, since v2.5557, Customers' own **List** (`GcCustomersList.tsx` over `src/lib/gc/customersList.ts`: a card per customer with the person to call, the master agreement, the portal, and a row per job with its Board stage, its step and the step's press), the **Customers** pill (v2.5298, `?view=customers`, By step and By company, its Portal column from `customer_portal_views`) and **Papers** on a project's card (v2.5301, `GcJobPapersWindow.tsx` at `?papers=<project>` over `useJobPapers` and `flows/jobPapers.ts`); the app directory names each view), the flow panel (the **Flow** tab above) with the **New paper window** off Settings → Flows' paper picker (v2.5307, `GcNewPaperWindow.tsx` over `flows/newPaper.ts`, saving through `flow_paper_create` and `edit_clause`), Settings → **Flows** (v2.5323, §9 and the Glossary's *Flows*; since v2.5812 a **Candidate** tab for the candidate's own flow, the sub flow's Once lane for a sub coming on, and **Qualifications** on both, asked from the step's card in `QualificationsWindow.tsx` with the home found in `HomeMapWindow.tsx`, in the shared `PinsMapFrame` since v2.7802), the customer's page (v2.5322, v2.5325, v2.5331, above) and the phone (cut 10: the header folds at 640 px or on a phone, v2.5357, `messages/threadFold.ts`; a thread's windows open from the bottom as `PhoneSheet.tsx`, v2.5361; a held line opens **Tie this message to**, v2.5362, `messages/tieSheet.ts`; the flow sits as a row over the lines, v2.5364), the reply box's **Attach** (cut 7f, v2.5476: `reply/AttachPicker.tsx` over `messages/replyFiles.ts` and `attachIo.ts`, the job's one list from `documents/jobFiles.ts`, a file from this computer, a photo; the chips under the box, the send window's note, a file as our own link when they have no portal link on), the opens line under a link we sent to their portal (v2.5483, `portal_opens_since` through `messagesIo.loadPortalOpensSince`, `sentLineFiles.portalOpensWords`) and the photo tick at the foot of a message's files (cut 10 photos 5, v2.5462: `PhotoSaveTick.tsx` in `LineFiles.tsx` over `photos/photoTick.ts` and `photoSavesIo.ts`, `photo_saves` and `set_photo_save`); the thread's **Who is this?** lists first the kinds that fit the box a number wrote to (R6, v2.5470, `boxes.ts`'s `orderHitsByBox`). The office's one page for everyone waiting on us is §22 (`/messages`, v2.5446).

---

### 21. The Bridge (`/bridge`)
`ProjectsBoard.tsx` — the Projects board at `/projects-board` (punch list #242, v2.6330): every working project as one card for the leader, the office and the superintendents, worst first; the pace strip (`jobMode/PaceStrip.tsx`) as the labor budget filled by the job's real days and divided by its stages, one day as a hover card or a window (`jobMode/DayDetailsModal.tsx`), the expected hours as a slider in the budget's range with its reason (`projectsBoard/ProjectCard.tsx`, the card large in `ResponsiveModalShell`), the Recent changes strip with Undo. Kernels `lib/jobs/projectsBoard.ts` (the gate, by the job's kind since v2.6402 — `isWorkingProject` over `jobKindOfRow`, the read carrying `kind`, `bid_id`, `project_id`, `first_work_date` and `billing_only`; the rule in the Glossary's **Projects board** — the roles, `projectPace`, worst first, the checklist count), `superintendentLine.ts`, `stageShares.ts`, `expectedHoursRange.ts`, `expectedHours.ts`; the read and the cards in `hooks/useProjectsBoard.ts` (v2.6352), shared with the Dashboard's Projects strip: one definer read every role stands on, `list_project_board` (hours per person per day and the money as a whole percent, parsed by `lib/jobs/projectBoardRead.ts`; its arithmetic mirrors the Costs tab), plus `useStageChecklistStates`, `useExpectedHours`, `useSuperintendentScores` (v2.6737: each project's sign-off, sub sheet hours and, since v2.6776, award hours, fail-soft) and for a payroll viewer `useBidVsActualBurnInputs` for the dollars on a day. Doors: the **Projects** press beside Forecast on the Pipeline's command bar (`JobsStagesCommandBar`, `canSeeProjectsBoard`), and since v2.6337 **On the Projects board ›** on the Costs tab's *Where we are* card (`JobCostsLineBudgets`, `jobId`), landing with `?job=<id>` so that card opens large (`ProjectCard`'s `initiallyOpen`); the same PR put #234's five budget columns on the board's fixture read, so the stage shares follow the per-line budgets. Guide *see where every project stands and set its expected hours*.

`Bridge.tsx` — the owner’s one page for where the company stands (v2.2726; the owner or a dev since v2.6763 and dev only before, every other role redirected to `/dashboard`; since v2.5879 a dev opens the app here, `/` and a sign-in landing on the Bridge by `devBridgeLanding.ts`’s `indexLandingPath` with the Dashboard one press away in the header and a deep link left where it points; kernels in `src/lib/bridge/`, each with its own test; its reads in `src/hooks/useBridgeReading.ts`, one hook a second page can share, with the page itself pinned by `Bridge.render.test.tsx`; the page opens under the row of tabs it shares with its sister pages, **The Bridge**, **The Scoreboard** (second since v2.9329, punch list #466 step 3) and **The Punch list**, each a link to its own address and drawn only for whoever may open that page, the open tab the page's one heading and the Bridge's mark in the app's bar lit on each, `BridgeSisterTabs.tsx` over `src/lib/bridge/sisterPages.ts`, v2.9256, punch list #463 step 1, which retired the **Punch list** press of v2.7147 in the header's corner and the page's own name on its first line). Since v2.9925 the title bar also holds dates, exclusions and Refresh, and Money owed separates expandable sector balances from the payment forecast, which compares sectors by pay week or rolling seven day periods since v2.9926. Since v2.9929 open sheets count as owed immediately and use Jobs → Subs → Pay for cash timing. Since v2.9933 the forecast reserves overdue and undated supply bills and accrued payroll today. Recorded earnings spread the earned amount across all eligible closed hours. Since v2.9935 the page labels date ranges, reflects actual changes in cash and net position and shows receipt risk and ranked Soft numbers beside their actions. Its map is the Glossary's **The Bridge** entry (with *Vectors by the day*): the first screen, the tiles and the card **What to do now** with its moves (`weekCall.ts`, `BridgeWeek.tsx`, v2.6832, punch list #303; the two balances with their runway, `moneyCard.ts`, v2.7099, and the page as a pulse that records no call, `pulseWords.ts`, v2.7105, punch list #334; each move a table of its things with a press on each line since v2.7109, `callDive.ts`, `BridgeMoveTable.tsx`; a check on every line that hands that one thing to one person as a to-do card since v2.7112, `callTodo.ts`, `callTodoState.ts`, `callTodoIo.ts`, `BridgeTodoCheck.tsx`, `BridgeTodoOpen.tsx`, the card found again by `checklist_items.source_tag` since v2.7117; the hours on each job with no percent and who worked them since v2.7113, `jobHours.ts`, `jobHoursIo.ts`, `BridgeJobHours.tsx`; and since v2.7221 its price or **No price**, its street and city under its name, v2.7232, the same under each job with no price, v2.7243, **Last worked** as the day, how many days ago and the last day's people under it, v2.7245, and the percent window with those facts and the job's lines above the control, moving on to the next job on a save, `pctFacts.ts`, `pctFactsIo.ts`, `hooks/useBridgePctFacts.ts`, `BridgePctRun.tsx`), the bank's accounts with a switch on each for what counts as cash on hand (`cashAccounts.ts`, `BridgeCashAccounts.tsx`, v2.6838), the four doors the rest of the page sits behind (`doors.ts`, which since v2.9280 also reads and writes a step's desk on the address, `?desk=market`, `sales`, `build`, `bill` or `collect`, the one way a desk opens; `BridgeDoors.tsx`, `softNumbers.ts`, `BridgeSoftNumbers.tsx`, `moneyLists.ts`, v2.6840) with profit after overhead, the fixes' sizes and a step's every move each behind a press (`profitPanel.ts`, on recorded time since v2.6965 through `waitingDays.ts`; `fixSizes.ts`, `deskMoves`), the strip of pipe on the first screen (`flowStrip.ts`, `BridgeFlowStrip.tsx`, v2.6847; standing up since v2.6973, `flowStripDown.ts`, `BridgeFlowStripDown.tsx`, with Market's row at what the asks are worth through the won rates of `bidWins.ts` and `estimateWins.ts`, read by `loadBidWins.ts` and `loadEstimateWins.ts`; the Market card, the dial and the usual fixes on the same amount since v2.6979, `MarketStageInput.worth`, and the weekly email since v2.6983), the call's moves reaching each person's Needs you card with a Done press (`callPeople.ts`, `callPeopleIo.ts`, `useBridgeMoves.ts`, from v2.6864 until v2.7105; the three files gone by v2.7115, which also dropped `bridge_my_moves()` and `bridge_mark_my_move_done()`, `20261113100000_drop_bridge_move_functions.sql`), the rule and the five stage cards with the link lit (`stageFlow.ts`, v2.5232; the most weeks waiting until v2.8628, the narrowest step, the fewest dollars a week, since, punch list #321; Build read by percent and by hours, Market and Sales from the bids and estimates, v2.5234–v2.5235, v2.5244; Market against the field at what it is worth and Sales by the mark alone since v2.6979), the link's desk, and until v2.7105 the week's call kept in `bridge_calls` (v2.5233, `20261011000000_bridge_calls.sql`, `is_master_or_dev()` RLS since v2.6763) with Friday's answer and the scorecard, the dial, the three resources, the order and the usual fixes as presses (v2.5236–v2.5238), the top line of contribution per week with a card behind every bar (v2.5216, v2.5239), **Fix the reading** beside **This week** (v2.5220–v2.5221; one Soft numbers list since v2.6840), the cards and the two charts that open into their panels (v2.5240–v2.5242), the **People** strip over the two Vectors tables (v2.5222, v2.5243), the cash forecast from the bank with its confidence band (v2.5218–v2.5219), and the **Monday sheet**, a view at `/bridge?view=monday` until v2.6840 retired it from the page, mailed to the presser's own address by `bridge-sheet-email` until v2.6902 retired that function (v2.5224, the owner or a dev since v2.6803; one kernel from `sheetReads.ts`'s reads since v2.5881; since v2.5883 the Bridge mails itself: `bridge-weekly-sheet` builds the mail from the same reads as the service role on Monday at 6 AM Central and mails the owner and every dev with a real account, behind the **Weekly email** switch at the foot of **The flow**, `weeklySend.ts`, `BridgeWeeklySend.tsx`; since v2.6888 that mail is the page's first screen, `weekMail.ts` over `sheetBuild.ts`'s `buildWeekMailFromReads`: what the field made and the narrowest step (the slowest step until v2.8628), since v2.7214 the cash balance beside the accrual balance with their runway as the page draws them (the tile *Cash low point, 8 weeks* until then; the subject names the cash balance), the strip of pipe, the card What to do now with its first three moves (the week's call until v2.7115), the accounts left out of cash left out, what the Bridge leaves out left out and named under the mail's name since v2.7141, what was not read on its last line, one press that opens the Bridge), and the **Jobs with no %** strip under the stage cards (v2.5245: the open jobs with a contract and no percent, biggest contract first, each **Set** opening the crews' own percent window, `FieldPctUpdateModal`, with the Build reads patched in place; `pctPrompt.ts`, `BridgePctPrompt.tsx`). Since v2.5833–v2.5834 the Bill card counts a hand-marked bill in the office's pace (`billedDay.ts`) and reads its pile from finished work — percent × contract less what bills or payments cover, the no-percent jobs grey (`billPile.ts`); since v2.5856 the Collect card counts only the bills past each payer's own pace with the not-yet-due share grey, and since v2.5857 the cash forecast expects a GC's money at the GC pace (`collectReceipt.ts`). **Break it down** on the Collect card's desk opens the **Collect desk** (punch list #177, v2.5848–v2.5858; kernels in `src/lib/bridge/collect/`, `BridgeCollectDesk.tsx`): the pile by payer, one move on each with its *Say:* line, **After the call** recording the answer, and until v2.7105 the week's plan recorded as the Bridge's call with Friday's scorecard. A desk behind every stage card (punch list #192, v2.5929 Build · v2.5930 Bill · v2.5931 Market · v2.5932 Sales; `src/lib/bridge/<stage>/`, `Bridge<Stage>Desk.tsx`): each card ends in **Break it down ›**, opening the stage's pile broken into its rows, each with its door (Sales' with a move too), read-only; Build's is the hours-in, work-out ledger over the last 14 days with **Set the %** through the crews' percent window; Bill's is where billing leaks (the finished work with no bill, a remainder behind a part-bill, the hours on unpriced jobs; the hand-marked bills apart since v2.5938), the ready jobs and the same-day rule over 8 pay weeks; Market's the 26 weeks of asks over the book by asker, the bid's customer since v2.5938; Sales' the open bids in expected dollars with who to call first; since v2.6977 Market's and Sales' open on the shared step frame (`BridgeStepWindow.tsx`, `market/marketStepWindow.ts`, `sales/salesWorth.ts`, `sales/salesWeek.ts`) and read the won rates of `bidWins.ts` and `estimateWins.ts`, a bid won only by its mark; since v2.7089 Build's, Bill's and Collect's open on it too (`build/buildSteps.ts`, `bill/billStepWindow.ts`, `BridgeCollectCounted.ts`), and the header says the window the page reads; since v2.7095 a line under the header says what the page leaves out, a list of developments, customers and addresses a person sets there (`leftOut.ts`, `leftOutIo.ts`, `BridgeLeftOut.tsx`; `app_settings` `bridge_left_out_v1`), whose jobs leave every read through the ids the ZZ test jobs leave by; since v2.7120 the Market window's two amounts open a breakout window each (`MarketBreakoutWindow` in `BridgeMarketDesk.tsx`, `market/marketBreakout.ts`), read from the `members` the won-rate kernels keep. Each desk's reads are lazy on its first open and read-only (`load<Stage>Desk.ts`). Guide *read the Bridge* (`/help/the-bridge`); the train's follow-ups (to-do #107) shipped as v2.5244 and v2.5861–v2.5874 and the to-do is retired.

`Scoreboard.tsx` — The Scoreboard at `/scoreboard` (punch list #466, v2.9310; the owner or a dev by `canOpenScoreboard` in `lib/scoreboard/scoreboardAccess.ts`, every other role redirected to `/dashboard`; since v2.9329 it opens under the Bridge's row of tabs, its tab second and its one heading): our plumbing permits beside every other plumber's across the five cities, our place and the next place up in two tiles, two switches and a chip a city over one read (`scoreboard_permits` through `lib/scoreboard/scoreboardIo.ts`), the list from first place down to our row, and the foot's lines of what is counted and left out; kernels `lib/scoreboard/scoreboard.ts` and `scoreboardRead.ts`, smoke `Scoreboard.render.test.tsx`; since v2.9440 a third tile, **Our place by month**, the places moved since last month under our place and in the list's **Moved** column, and our place on the page's tab, all read off `scoreboard_months` (`lib/scoreboard/scoreboardMonths.ts`, `scoreboardMonthsIo.ts`). The page writes nothing.

`GcMarginReport.tsx` — a GC's margin report at `/customers/:id/margin-report` (punch list #485, v2.9362; the owner or a dev by `canOpenMarginReport` in `lib/gcMargin/marginReportAccess.ts`, every other role redirected to `/dashboard`; outside the Layout, so it prints alone): what we made on one general contractor's work. `lib/gcMargin/fetchGcMarginJobs.ts` reads the company's jobs, the ones it is the customer of and the ones that name it as the GC, with their bills and payments; `useSiteCosts` reads what each cost, the Job window's own figures, and `fetchInKindCostByJob` adds what partners gave in kind on those jobs; since v2.9553 `fetchGcMarginCrew.ts` reads our own crew's days, hours and pay on those jobs for a reader with `has_payroll_access()`, and `gcMarginCrew.ts` (`crewWagesByJob`) costs each crew day at the pay of the day, the wages coming off both margins as their own line with the old figure kept beside the new one; since v2.9563 `fetchGcMarginBids` in the same file reads the GC's bids and the crew's bid days, `gcMarginBids.ts` turns them into rows and `crewWagesByBid` costs them, which fills the bidding line; `gcMarginRows.ts` turns them into rows and `gcMarginReport.ts` (`buildGcMarginReport`, v2.9358) adds them up. `components/gcMargin/GcMarginReportView.tsx` draws the bar and the two sheets, and `MarginReportPress.tsx` is the press on `CustomerDetail.tsx` and, since v2.9565, on a builder's row in `BidsBuilderReviewTab.tsx` and in a GC's opened row in `JobsGcReviewModal.tsx`. The day jobs count from and the margin aimed for live in the address (`?from=`, `?aim=`). Since v2.9371 a cost that did not read draws on `OfflineRetryPanel` with **Retry** (`siteCostsFailure` in `lib/developments/siteCosts.ts`, read again through `useSiteCosts`'s `attempt`), and no margin is drawn from it.

`Console.tsx` — The Console at `/console` (punch list #463, v2.9321; the owner or a dev, every other role redirected to `/dashboard`): the company's chain from Prospects to Paid as one chart, eight bands and forty-eight steps from `lib/console/consoleChain.ts`, each step a side for robots and a side for people, drawn by `components/console/ConsoleChart.tsx` from `lib/console/consoleView.ts`. The Prospects, Hires and Subs bands read through Prospects → Overview's store (`lib/console/consoleFunnels.ts` over `funnelCountsStore`), and two lines each of the Market and Build bands, three each of the Sales and Collect bands and two of the Bill band (`consoleBuild.ts`, v2.9328 and v2.9340, `consoleBill.ts`, v2.9535 and v2.9536, the second read only while its band is open, and `consoleCollect.ts`, v2.9330, v2.9336 and v2.9341) through their own pages' reads (`lib/console/consoleMarket.ts` and `consoleSales.ts` over `hooks/useConsoleMarketReads.ts` and `useConsoleSalesReads.ts`, v2.9324, v2.9326 and v2.9531), and eleven lines of the Sales, Build, Bill and Collect bands through the Bridge's one reading (`lib/console/consoleDesks.ts` over `hooks/useConsoleDeskReads.ts` and `useBridgeReading.ts`, v2.9547, a desk's rows only while its band is open); every other line says it is not read here yet. Reads once on opening, writes nothing. Guide `read-the-console`.

**The job window on a phone** (punch list #355, v2.7271 to v2.7417) — not a page: under 640 px the tabbed window ([`JobWindowModal`](../src/components/jobs/JobWindowModal.tsx), kernels `src/lib/jobs/jobWindowPhone.ts` and `jobWindowPhoneSections.ts`) and the field roles' plain window ([`DetailJobModal`](../src/components/jobs/DetailJobModal.tsx) outside pane mode, kernel `src/lib/jobs/jobWindowCrewPhone.ts`, with [`CrewTodaysWork`](../src/components/jobs/CrewTodaysWork.tsx)) each read the name first and the job in titled sections over the bar. A subcontractor's window names our lead and their number in place of the customer's and carries a **Your pay** row (`src/lib/jobs/subPayRow.ts`). Since v2.8888 the window's pill tabs stand on the app's one height for a thumb, 44 px (`PHONE_PRESS_MIN_HEIGHT`), where their floor was 40. → `GLOSSARY.md`, *Job window on a phone*; the reads behind it are in `ACCESS_CONTROL.md`, *The job's own row*, *Our lead, for a subcontractor* and *Your pay, for a subcontractor*.

**The job window's Map tab** (punch list #413, v2.8204) — the eighth tab of the tabbed window, last after Materials ([`JobWindowMapTab`](../src/components/jobs/JobWindowMapTab.tsx), kernel `src/lib/paintedMap/paintedJobMap.ts`, a chunk of its own mounted only while the tab shows). It draws the lines of the job's painted maps, the places of the job's own list and the places an earlier job kept at the same customer address, on the old map (Leaflet, no Google map load). It is read only: a press on a dot opens that place's list on the place. The field roles' plain window has no tabs and so no Map tab; it draws the same places as rows under the address.

**Tagged job notes** (punch list #363, v2.7407) — not a page: a section at the top of Jobs → Pipeline ([`TaggedJobNotesSection`](../src/components/jobs/TaggedJobNotesSection.tsx)), the count on **Jobs** in the header ([`JobsTagsBadge`](../src/components/JobsTagsBadge.tsx), the Messages pill's look from `src/lib/navBadgeStyle.ts`, and on the phone's menu button for a role whose menu holds Jobs), and a **Tagged job notes** line on the Needs you card that opens the same list as a window ([`TaggedJobNotesWindow`](../src/components/dashboard/TaggedJobNotesWindow.tsx)) for the roles with no Pipeline. All three follow one read per tab, `useMyNoteTags` over `job_note_tags_mine`, read again when a tag changes in the tab, on focus and every 90 seconds. A tag is made from the row of name presses at a note box (`useNoteTagBox` in [`NoteTagBox.tsx`](../src/components/jobs/NoteTagBox.tsx), in `JobsStagesActivityBox`, `JobActivityView` and the section's own answer boxes; since punch list #375 the row follows the words through a space, a made tag is tinted in the words by [`NoteTagMarkLayer.tsx`](../src/components/jobs/NoteTagMarkLayer.tsx) under a see-through box, and one Backspace takes it off), and a tagged note draws its chips and waiting words through `TaggedNoteBody`. The rules are the kernel `src/lib/jobs/noteTags.ts`. The job window's note box (`JobThreadNotesPanel`, also Job Mode and Quickfill) posts through the outbox, and since v2.7412 its `job-note` press carries `typed` and `tagged`, which `land_field_press` hands to `job_note_tags_write`. Since v2.8223 the phone bar's Note sheet (`JobWindowNoteSheet`) tags through the same hook and the same press, its row of names in the sheet's flow (`place: 'inline'`).

**Tagged task notes** (punch list #375, v2.7576) — not a page: the same section at the top of the Checklist's Today (`TaggedJobNotesSection` with `variant="today"`, task tags, and job tags too in Task Mode), the count on **Checklist** in the header ([`ChecklistTagsBadge`](../src/components/ChecklistTagsBadge.tsx), on the icon, in the phone's gear menu and on its button, and on the word in Task Mode), and the Needs you line and its window, which since this version hold both kinds through one read, `useMyNoteTags` over `note_tags_mine`. A task tag is made at a task's note box ([`ChecklistItemActivity`](../src/components/checklist/ChecklistItemActivity.tsx), `useNoteTagBox` with `taskInstanceId`, the names from `task_note_taggable`), a posted task note draws its chip through `TaggedNoteBody` from `useTaskNoteTags`, and Review's board says who a task waits on beside its note count (`useOpenTaskTagNames`, which since v2.9820 shows names only when every part of the read came back). The Dashboard's window sends a task to the Checklist as `/checklist?tab=today&task=<day row>`, which Today shows when the task is on that page. → `GLOSSARY.md`, *Tagged task notes*; the rules behind it are in `ACCESS_CONTROL.md`, *Tagged task notes*.

### 22. Messages (`/messages`)
`Messages.tsx` — the office's one page for everyone who writes to us, from **Messages** in the header (residential R2, v2.5446, its count on the word's top-right corner since v2.5762, `MessagesBadge.tsx`; `canOpenMessages`, the GC office team; the plan is [`MESSAGES_RESIDENTIAL_BUILD_PLAN.md`](./MESSAGES_RESIDENTIAL_BUILD_PLAN.md)). It is Follow up (cut 2's `FollowUpPanel`: **New** since R7, then Needs you, Needs a reply and We owe them, since v2.5596 with the call tasks, whose **📞 Call**, like every Call button in the app since v2.5803, asks once on a phone whether to call in Quo or from the phone and keeps the pick, `CallButton.tsx` over `lib/quo/dial.ts`), with **My email** on a tab of its own beside it since punch list #230 PR 3 (v2.6274: `?tab=my-email`, the person's own Inbox and Sent read live through `gmail-mine` and nothing kept until a press tags a Gmail conversation onto a job or a bid, drawn while their `users.my_mail_on` is on, `components/messages/myMail/` over `lib/myMail/`, the switch and the Gmail labels it leaves out on Settings → Your account → **My email in Messages**, guide `save-an-email-to-a-job-from-your-own-mail`; since v2.6730, punch list #263, the same Yes on a line under the job window's Where it stands card and above the box of a thread narrowed to a job, `MyMailJobLine.tsx`; since v2.6751, punch list #263 PR B, a mail the person sends to an address on one open job lands on it by itself, marked *put here by the app* with **Take off the job** (*Untag* until v2.7073) under the line, `useMyMailPlacedLineThreadSlots.tsx`; since v2.6313 a mail tagged to a job offers **Keep this mail as a paper on JP…** (since v2.7973 only a mail that carries a real file or a link to a file, whose link fills the form's Link box, `lib/papers/mailPaperLinks.ts`), `components/papers/MailPaperDoor.tsx`, the kind, the name, the sender and the day guessed from the mail, guide `keep-the-papers-with-the-plans`; since v2.7540 the same door sits on the mail's window in a thread for an email on a Pipeline job that carries a file or a link to a file, and since v2.7534 an email on a bid that carries a file has **Keep its files on the bid…**, `components/bids/BidMailSetDoor.tsx`, both decided by `messages/emailViewerActions.ts`), and, since punch list #139 (v2.5686), **Went out**: every text and, since v2.5707, every email we sent in the last 7 days, newest first under *Today*, *Yesterday* and the weekday (`components/messages/WentOutToday.tsx` over `lib/messages/wentOut.ts` and `wentOutIo.ts`; the customer named on their own thread, v2.5696; a person nobody has named by the line's channel — an address on an email, a number on a text — v2.5994 (`contacts/names.ts`'s `unnamedOnLine`); the 7 days and the day headers, v2.5699; a row opens the thread; 💬 or 📧 before the name, an email's words its subject, the lane's own **Both · Texts · Emails** row narrowing it, and an estimate email carrying **opened**, **accepted** or **opened · accepted** from the thread's event lines; a text's time carries Quo's answer since v2.5703, **✓ delivered**, **⚠ not sent** or **⚠ not delivered**, a failed row red with **☎ Call them**), and between the queues and Went out, since v2.5704, **Waiting on them (N)** (`components/messages/WaitingOnThem.tsx` over `lib/messages/waitingOnThem.ts` and `waitingOnThemIo.ts`): each person whose newest line either way, text, email or call, is ours and two days old or more (`WAIT_DAYS`), longest quiet first, with our last words by the name and *Their move · 6 d* over **Nudge** and **☎ Call** at the row's right (v2.5790), read from the last 30 days of lines, at most 1500; under the kind pills of `src/lib/messages/kindPills.ts`: All, Customers, Trade partners, Architects, Leads, Subs and Our team (v2.5546) narrow every section and its count (`queueForPill`, clause edits under All alone), kept in the URL as `?kind=`; **Supply houses and candidates** shows cut 1's people list for those two kinds (`GcMessages` with `filters={false}`), since Follow up never holds them. Under Went out, since v2.5700, **Everyone we have talked with** (`lib/messages/everyone.ts`) folds behind **Show everyone**: the same list over every person with a message, newest conversation first, back to the first message, with its search over names, numbers and words (`listRows`), read only on the press (`useMessagesHost`'s `enabled` gains `everyoneOpen`, so a cold open still reads no view). Under the pills, since v2.5701, *Search any words in every message* (`lib/messages/searchLines.ts`): two letters or more load the view and the lists give way to **Lines that match (N)**, the lines whose words hold the needle, an email's subject counted, the app's event lines never, newest first, at most 50 with the rest counted, each row opening the thread at its line; the words live in the address as `?q=` since v2.5708 (`withQuery`, written with `replace`), and while a search runs the strip, the switch card, the queues, Waiting on them, Went out and Everyone are hidden. On a phone (under 760 px), when Follow up's whole count is zero, the three lists fold to one line, *New 0 · Needs a reply 0 · We owe them 0 · Nothing waiting.*, that opens on a press (v2.5708, `lib/messages/queuesFold.ts`; the panel stays mounted under it, so any count unfolds it). A row opens the person's thread as cut 1's window at `?thread=&at=`, held by `useMessagesHost` (the read, the writes, the openers: a Pipeline job's window, a bid's preview, a customer's profile, GC projects for a GC project or a trade partner). Since R7 (v2.5477) Follow up opens on **New**: what came in and still needs sorting, one row per person (`followUp/newLane.ts`, built by `followUpNewLane` from the open people's lines, their `mailbox` and `tied_by`, and their jobs' states, `activeJobKeys`), each row's **Who is this?**, **Which job?** or **Who has it?** opening the thread (one blue pill since v2.5793, the button that repeated it under the words gone; before the name since v2.6191, the address or the number the line came from after it), and its people out of **Needs a reply**. The thread draws the sort card in the window's `aboveLines` slot (`useNewLaneThreadSlots.tsx`, `NewLaneCard.tsx`, over `newLaneCardIo.ts`): its head since v2.5798 asking about the sender by name and address or number (`whoHead`, *Who is Dale Ferris, dale@ridgeway.example?*), since v2.5811 its new trade partner, supply house and candidate rows making their records in one press and its blue *Who is this?* sitting on the card, the thread's side folding under the × with a chevron, the guesses, since v2.5795 opening with **A customer we know** (`followUp/customerLink.ts`: the customers the sender may be and why, a bid or a job that names them taking the thread) and **A new customer** as one live press (`newLaneCardIo.makeCustomer`, the lead doors' insert then `name_contact`), with a new trade partner, a supply house and a candidate waiting for a record and saying where to make it; the jobs, the starred one picked, through `tie_message`; the office team, *Who gets a new message*'s pick first (`rulePick`), through `take_it` / `hand_to`. A lead's thread (`useLeadDoorThreadSlots.tsx` in `aboveLines`) and their Needs a reply row carry **Book a visit** and **Start an estimate** since v2.5711 (punch list #140 PR 8, `messages/leadDoors.ts` and `leadDoorsIo.ts`, the presses in `useLeadDoors.ts`): a customer made from the lead and the thread re-pointed through `name_contact`, then Add Job opened with their name, number and words (`OpenNewJobOptions.prefillCustomer`, `JobFormModal`'s `newJobPrefillCustomer`) or a draft estimate opened on them. **Messages** in the header carries `follow_up_count` (`MessagesBadge.tsx`). Guides: `answer-everyone-waiting-on-us-from-one-page`, `sort-new-messages`. Since v2.5507 the page decides through `pageGate` (`roleGate.ts`, *In-page role gates* in [ACCESS_CONTROL.md](./ACCESS_CONTROL.md)): *Loading…* while auth loads or a signed-in person's role has not landed, so a typed `/messages`, the reply push's link and the bubble's new tab no longer bounce the office to the Dashboard; GC projects and Bridge take the same gate. It sits in the middle of a wide screen as GC projects does (v2.5537). For the owner and a dev (`isOwnerOrDev`) a line under the pills reads **Finish switching Messages on · N of 8 on** (v2.5712, punch list #140 PR 2, `components/messages/SwitchOnCard.tsx` over `messages/switchCard.ts` and `switchCardIo.ts`): the eight switches the loop runs on, each read through its own parser with a state chip and a door to its card on Settings (the Phone and texts cards' `settings-phone-texts-…` anchors; since v2.5720 the Reminders door too, `#settings-phone-texts-reminders`), **Later** folding it for a week on the device, gone once all eight are on. **Show: Mine · Everyone**, its own row under the pills (v2.5713, punch list #140 PR 3, `messages/showLens.ts`): `queueForShow` composed with `queueForPill` in the page's `narrow`, so every lane and the Sort desk draw only the people whose `hasUserId` is mine, the two buttons counting from the whole queue through the panel's `onQueue`, the choice kept per browser (`messages_show_lens`); Waiting on them and Went out are not narrowed, since nobody holds a send. **Nudge** on Waiting on them, and the flow's **Text Greg** on GC projects, open the thread with the nudge asked (v2.5714, punch list #140 PR 4, `?nudge=text|email` on `useThreadWindow`, `reply/NudgedReplyBox.tsx`): the box writes the step's reminder as the morning run would send it (`messages/nudgeDraft.ts` over `nudgeLine`, the team's quick reply for the step first, a plain check-in on no step) and opens the send window once, as a text, or as an email when the person has no number, sent STOP or Send texts is off; with no way to send the words wait in the box; a last text Quo could not deliver draws the row red with **☎ Call them** and **Send it as an email** in Nudge's place (`waitingOnThem.ts`'s `mark`, the io reading `channel` and `delivery`). **The last 7 days** (v2.5715, punch list #140 PR 5, `components/messages/WeekStrip.tsx` over `messages/weekStrip.ts` and `weekStripIo.ts`) sits under the search box: five tiles over the week under the pill, each a door — *Answered within an hour* (the share of turns one of ours answered inside an hour, a turn being one run of theirs until a real reply: never the app's send, a failed text or a note; last week's share beside it) scrolls to the queues, unfolding them on a phone; *Longest wait right now* (the queue's first Needs a reply row, from the panel's `onQueue`, with who has it) opens their thread; *Texts not delivered* opens Went out on its texts (the lane's filter is the page's now); *Estimates* (sent, opened, accepted, and opened-and-quiet, from `estimates` and `estimate_customer_events`, else the thread's event lines) scrolls to Waiting on them; *Ratings* (v2.5878: this week's asks from `customer_ratings` — asked, answered and the answers' mean of 5 to one decimal, the answers of 2 or less under it) opens the newest answer's thread. Its own fourteen-day read, never the page's view; a tile with nothing behind it reads *none*; under Mine it says the numbers are the office's. **The jump strip** (v2.5799, punch list #151 PR 1, `components/messages/MessagesJumpStrip.tsx` over `messages/jumpStrip.ts`) sits under The last 7 days: the Pipeline's stage bar over the lanes, drawn with the bar's own classes — New, Needs you while it has rows, Needs a reply, We owe them, Waiting on them and Went out, each with the count its heading shows (the queue lanes from the panel's `onQueue` as the page's `narrow` draws them, `needsYouCount` for Needs you; Waiting on them and Went out through their `onCount`), pinned at the top while the page scrolls, the lane being read lit in its color by the Pipeline's rule (`stagesActiveSection`), a press unfolding the queues on a phone and scrolling to the lane's section (`.messagesLane` sections land under the bar by `--messages-jump-offset`; the ids on `FollowUpSections`' lanes are `new-lane`, `needs-you`, `needs-reply`, `we-owe-them`); on a phone one wrapping line of names and counts; hidden while a search runs and under Supply houses and candidates. **One bar at the top** (v2.5801, punch list #151 PR 2, option C of the header mock-ups, `components/messages/MessagesTopBar.tsx` over `messages/topBar.ts`): the title as the bar's first word, the kind picker (`KIND_PILLS` behind one button that reads the pick, the menu still the group *Which people to show*, `?kind=` unchanged), Show's Mine · Everyone, the search glass (the box opens under the bar with focus, at once for a link with `?q=`, and closing it clears the words), the jump strip inside the bar (arrows and dots dropped, each segment sized by its name, the strip measuring the bar through `[data-messages-pinned]`), and **7 days**, which opens The last 7 days under the bar (`WeekStrip` draws, and reads, only then) and stays as you left it per browser (`messages_week_open`); the whole bar pinned at the top on a desktop, while on a phone the controls take a row that scrolls away and the strip sticks on its own; the title row, the chip row, the Show row and the always-open box are gone. Since v2.5802 (PR 3) the lanes' sentences sit behind **?** at the bar's end (`components/messages/LaneLegend.tsx` over `messages/laneLegend.ts`, the queue lanes' sentences in one home, `followUp/laneNotes.ts`), and each lane's heading is the Pipeline's section band in the lane's color with the count in a pill (`FollowUpSections`' `laneLook: 'bands'` through the panel, the page's alone; GC projects' Follow up keeps the sentences under plain headings; `WaitingOnThem` and `WentOutToday` the same band), the heading's name still *Name (N)*. **Answer all** on Needs a reply's header (v2.5716, punch list #140 PR 6, `components/followUp/AnswerAllDesk.tsx` over `followUp/answerDesk.ts`, the page holding whether it is open through the panel's `answerAll` prop): a window over Follow up built like Sort all that walks the lane one person at a time — the person, who has them, their last words and their starred job, then cut 3's reply box over the host's view and their full contact (`loadContact`), so a send goes as it would from the thread, the step's quick replies first (`openStrip`) — with **Send text… / Send email…** (a send moves on and counts), **No reply needed** (the panel's state press), **Skip for now** (`skipOne`), **☎ Call** and **Open the thread**; the person up is pinned so a live re-read never swaps the card under a draft, and one who left the lane some other way gets a line and **Next**; a person with no number and no email gets the thread's door; the end tallies what went and offers the quiet ones (Waiting on them's first row, opened with PR 4's nudge). While the desk is open the page's view is read (`useMessagesHost`'s `enabled`), and `ResponsiveModalShell` ignores an Escape the send window already took, so the draft stays. **One front door** (v2.5717, punch list #140 PR 9): GC projects' **Messages** pill is a `Link` to `/messages?kind=trade` (`GC_MESSAGES_PAGE_HREF`); `/gc?view=messages&thread=` still draws the in-page view for the links in the wild (the reply push's link, `notifyRule.ts`, and Job activity's trade-partner and architect lines through `gc/links.ts`'s `messagesThreadHref`; the customer's bubble, the job window and the customer's door already open `/messages?thread=` through `messages/customerThread.ts`), to be retired once they point at `/messages`. Since v2.6999 (punch list #319) a **First look card** sits above a thread's lines for anyone asked for photos (`components/firstLook/FirstLookCards.tsx`, the `aboveLines` slot): the ask is `/show` in the reply box, and the card draws what came in with Start an estimate, Book a visit, **Ask a tech…** (v2.7006, a task whose link opens that one look), Ask for more and Close the look, and a line saying where its files are in Drive (v2.7001). Since v2.7000 three presses sit at the right of the reply box's Text · Email · Note · Call row (a row of their own over the box until v2.7054) on a text to a customer, a lead or an unnamed number, for the office team: *Send Dana* **Ask for photos** · **An estimate** · **A bill** (`lib/messages/sendPresses.ts`), each running its typed word's code (`/show`, `/estimate`, `/bill`) and, since v2.7123, ending its hover line with that word (*Same as typing /show.*).
Since v2.8768 the right edge of a Follow up row is the who-has-it **face** in place of the worded pill, and a press on it, or on the thread header's pill, opens the **Who has it?** window (`WhoHasItPill`): **I'll take it**, or a name typed in the box to hand the person on; [MESSAGES_ARCHITECTURE.md](./MESSAGES_ARCHITECTURE.md) has the looks and the layers.

**Job threads** (v2.9709, punch list #498 PR 3, `components/messages/jobThreads/JobThreadsTab.tsx` over `lib/messages/jobThreads.ts` and `jobThreadsIo.ts`): the page's second tab, `?tab=jobs`, drawn for everyone the page opens for, in place of every Follow up section. It lists every job's notes by job in three lists kept in `?view=`, **My jobs**, **By crew** and **Every job**, with **Make quiet** beside each row; the glossary's *Job threads (Messages)* has the rules, and the guide is `read-every-jobs-notes-in-messages`.

**Sort all** (R7, v2.5485, `SortAllDesk.tsx` over `followUp/sortDesk.ts`): from two people in **New**, the press on its header opens a window over Follow up, on `/messages` and `/gc?view=followUp` alike, that walks New one card at a time, as mockup C. Each card shows the progress (*New · 3 to sort · 1 of 3*), how the line came in, who sent it and their words. Under them sits the lane's own sort card (`NewLaneSlot`, unchanged, handed `deskContact` of Follow up's person), and a press reads Follow up again so the next person comes up. *Skip for now* puts a person after the rest (`skipOne`). *Someone else* closes the desk and opens the thread at the line. Empty, it says *All sorted.* with **Back to Follow up**. The four guesses that need a record still wait, as on the row.

**The doors to a customer's thread** (residential R2): the speech bubble beside a customer's name opens their thread over this page (v2.5451, `MessagesButton.tsx`, `messagesThreadHref` in `messages/customerThread.ts`; since v2.5518 the bubble's box on a list is 24 px each way, the icon still 15, a negative margin keeping the row's height) on Customers, the customer's page, Jobs' rows and cards, the job window and Estimates, `contact_for_customer` finding or making their contact (v2.5437). On Jobs' rows and cards the bubble opens the **customer's door** over the board instead (v2.5626, punch list #123, `JobCustomerSheet.tsx`, its rows from `messages/customerDoor.ts`, the row context's `onOpenCustomerDoor` through `MessagesButton`'s `onPressInstead`): the job and the customer named, *Waiting on us: Dana wrote last, yesterday.* from the job's own lines (`lastWordOnJob` over `loadJobMessages`), **Call** (`tel:`), **Text** and **Email** (the job window's `JobCustomerBox`, tied to the job, the board reading the job again after a send), **Open their thread** (the Messages page at `?thread=`) and **Their record** (the customer profile window); a customer with no mobile sees Text grey with the reason. The bubble's gate is the sheet's, and the name's own press still opens the record. Since v2.5629 the job window's bubble opens the same sheet over the window, with no **Their record** row (the window's own customer panel is the record) and **Open their thread** closing the window first. Since v2.5895 (punch list #186, item 2A) the Job tab opens on the **Where it stands** card (`JobThreadSummary.tsx` over `lib/jobs/threadSummary.ts` and `threadSummaryIo.ts`): whose word came last, their written promise and what we owe, from the job's lines, `message_promises` and `contact_owed`, stamped with when and from how many lines and events it read, each line with a line behind it a door to it, read again when a line lands, and never a note unless **Keep as a note** is pressed. Since v2.5973 it names the customer as their door does (`summaryName`, the name they go by on their thread, else in full), reads the job's customer's own contact and their people beside the lines' people (`contacts.customer_id`, `customer_contact_persons`, failing soft), and draws one quiet line for a job with nothing written down. Since v2.5632 the sheet shows the thread's last three lines between us and them (`lastLinesOnJob`, oldest first, theirs on the customer's orange bar), and the row's bubble carries an orange **waiting dot** while the customer waits in Follow up's Needs a reply with their newest line on the job (`messages/boardDots.ts` over `needsReply` and `boardDot`, read per load of the board and again when a line lands, v2.5635, by `hooks/useBoardDots.ts`, the sheet's last lines following a reply the same way through `useJobMessages`). The Dashboard's Needs you **Customers** line (`customer-messages`, `followUp/customerCounts.ts`, v2.5392, on since v2.5451) counts the customers who need a reply, what we owe them and those waiting in **New** (v2.5500), and opens `/messages?kind=customer`. The job window's **Note · Text · Email** is §6's. **Line on the estimate** (R8 · 8, v2.5430): a customer's own line on a Pipeline job offers it in the message window (`StartEstimateLine.tsx`, `draft_estimate_line_from_message`), where cut 4b's **Start a change order** steps aside, and the line then carries *a line on estimate 1044*. **Write down their word** (punch list #129, v2.5649): under a customer's own call, voicemail, text or email in the office team's thread window, `useFollowUpThreadSlots`' `underLine` (`messages/wordFromLine.ts` over `list_customer_money_strip`) opens §6's promise sheet on the line's job, else the customer's one job with money open, else a pick, with the name and the channel filled in (guide `reply-to-a-person-from-their-thread`).

**The field and the push** (residential R5): primary and helpers (`MESSAGES_TECH_TEAM`) read the thread of a customer, a lead or a sub on a job they were dispatched to or clocked on this week or last (`messages_tech_can_read`), never a line marked `office_only`, the quick replies marked for the phone (`quick_replies_phone_tech`) and, since v2.5471, a job's tied lines in Job activity, which a tech, with no Pipeline, reads since v2.5527 under a **Customer** pill in Job Mode's Job updates and the Job detail window (`readsCustomerLinesInJobUpdates`, `jobUpdatesCustomerLines.ts`, `JobUpdatesCustomerLine.tsx`); the rules are [ACCESS_CONTROL.md](./ACCESS_CONTROL.md)'s. Job Mode's **Message the customer** (v2.5449, `MessageCustomerDoor.tsx`, `MessageCustomerSheet.tsx`, guide `message-a-customer-from-job-mode`) is on since v2.5505 (`JOB_MODE_MESSAGES_ON = true` in `messages/jobBox.ts`), now that `quo-send` takes a tech's text (v2.5499); the same path carries Job Mode's big button (**On my way** / **I'm here**, the office's two `quick_replies.phone_press` lines picked in the editor's phone block, v2.5573) and the tech's bio as a second text the first time a customer hears from them (`kind: 'bio'`, the memory `messages.introduces_user_id`, v2.5590). **Tell the customer** (punch list #115, v2.5593–v2.5597; `TellCustomerSheet.tsx` over `lib/tellCustomer/`): nothing reaches a customer without a person pressing it or seeing it the moment after. Saving a job's first visit on Add job to schedule opens the sheet for the office team, the Booked text read and sent by a person, then the receipt with the call to make; a normal estimate's Send to customer opens the same sheet with the email and the text with the accept link in one press (since punch list #139 the sheet answers every press — a failed send draws a band with the reason and **Try again**, a sent row's refusal offers **Send the link again**, the receipt says when the email did not go, v2.5681 — and shows its receipt after the send, the page refreshing in place instead of unmounting it, v2.5695; the sent estimate then shows **What went**, v2.5683, its texts tied by the accept link's token hash, v2.5697, and by the short link's code against `estimate_share_links` since v2.6725, and since v2.5706 moved onto the job the estimate becomes, `lib/estimates/estimateTextsTieIo.ts`'s `tieEstimateTextsToJob` on the detail page's Create job alone, through `tie_message`, best effort); **Send later** (v2.6774, **Send in the morning** before it) hands a text to the run at a time the office picks; since v2.6771 (punch list #291) **Text** on a sent Stripe bill's share row opens the same sheet on the bill; the app's own reminders become **offers** the office presses on the Dashboard's **Today's sends** (`nudge_offers`, `TodaysSendsWindow.tsx`, `lib/offers/`) unless a step is set to *Sends*; **Add to my calls** makes the call a task in Follow up's We owe them that Quo closes (`call_tasks`, `lib/calls/`), with the office's script on the step; a customer's one-word EMAIL or TEXT says how they hear from us (`contacts.prefers`), **My way** under Settings → Your account presses the sheet for an office member who asked, **Make this the office's line** turns an edit into the step's team line, and a moved first visit's Rescheduled text waits on Today's sends ([GLOSSARY.md](./GLOSSARY.md) → *Tell the customer*, *Today's sends*, *Call task*, *The customer's say*). `messages-notify` can push a customer's, a lead's or a sub's reply to whoever has it (v2.5479, `notifyPlan.ts`, [EDGE_FUNCTIONS.md](./EDGE_FUNCTIONS.md#messages-notify)). Its cron runs each minute (v2.5481), and it sends nothing until the owner turns on **Reply push** on Settings → Phone and texts (v2.5484, `messages_reply_push_on_v1`, guide `turn-on-the-reply-push`; since v2.5540 the card also holds the office's wait, `messages_office_wait_minutes`, 0 for at once; since v2.5709, punch list #140 PR 1, after Reply push, **Office hours**, `OfficeHoursSettingsCard.tsx` over `messages/officeHoursCard.ts` and `officeHoursCardIo.ts`: the days, Opens and Closes of `messages_office_hours_v1`, which `hasRule.ts`, the reply push and the tech's send read, the owner or a dev saving, `isOwnerOrDev`, and the rest of the office reading the line, with the same guide's *Set the office hours*). Texts wait on Settings → Phone and texts → **Send texts** (cut 5's switch, v2.5440, `messages_texts_on_v1`; `sendText` refuses `textsOff` before anything reaches Quo), and while it is off the reply box's Text tab draws the waiting line in place of the box (v2.5508, `TEXTS_WAIT`; since v2.5538 `TextsWaitLine`, which says the switch is the first card on Settings → Phone and texts and nothing else there is needed first, the page's name a link for the owner or a dev), on the thread's box and the job window's alike. **Hand it to** lists only real teammates since v2.5515 (no twin, no sample).

**Two boxes** (residential R6): each line keeps the box it came through (`messages.mailbox`, team or bids, v2.5428), **Who is this?** lists that box's kinds first (v2.5470, `orderHitsByBox`), and a reply goes from the box they last wrote to once `SENDS_FROM_BOXES` is on (off). The owner types each box's address and number on Settings → Phone and texts → **Inboxes** (v2.5495), which nothing reads until then. Since v2.5722 the reader leaves out only the boxes' own addresses and the app's sender: a teammate's email to a box lands on their Our team thread, and one to a customer with a box copied lands on the customer's thread as ours (`emailIn/leftOut.ts`, `emailLine.ts`). An address or number of our own is a person only when the walk kit's contact carries it (v2.5726, `messages/ownChannels.ts`). **The walk kit** (punch list #142, v2.5724–v2.5740, [WALK_KIT.md](./WALK_KIT.md)): `npm run walk` runs the Messages loop on prod end to end through the `walk` function and a hidden walk tester (`users.is_walk_tester`), on its own ZZ Walk customer, and cleans up; the kit is quiet to people, its lines pushing the devs alone and handed to nobody. The residential build's other pieces are on main with no screen yet, and the Glossary's *Messages (GC mode, the build)* list is their map.

---


### 23. Training (`/training/<slug>`)

Courses the crew takes at their own pace, each with a clock (punch list #111; the plan `to-dos/training/README.md`). A course is a folder of markdown lessons bundled with the app (`src/content/training/<slug>/`: `course.md`, thirty `NN-<slug>.md` lessons of five sections, `final-bank.md`), parsed by `src/lib/training/courseContent.ts` and loaded by `courseRegistry.ts` inside the page's lazy chunk (v2.5564); `courseFacts.ts` reads only each `course.md`'s frontmatter (`lessons`, `minutes`) eagerly for the Dashboard card and globs no lesson file (a lazy glob on `.md` without `?raw` broke the production build while dev and vitest passed, v2.5589), and `courseContent.test.ts` holds the stated numbers equal to the lessons on disk. A Must know or Traps item `{{figure:<name>|<caption>}}` draws a figure under the sentence it explains (punch list #116, v2.5598): `src/lib/training/figures.ts` names the registry and parses the line, `components/training/figures/` holds one inline-SVG component per name in the page's ink, `TrainingFigure.tsx` draws it with its caption as the drawing's accessible name, `figures.test.ts` holds the registry and the components to each other, and `courseContent.test.ts` holds every drawn figure named by a lesson and every named one drawn (one hundred and ten drawings over the three courses: the refresher's thirty-six in four groups, shapes in space, things known by sight, scales and motions, reused where another lesson teaches the same fact, v2.5599–v2.5609 (v2.5602 the sight group, v2.5605 scales, v2.5607 motions, v2.5608 the reuse lines); Intro to plumbing's forty, one per lesson and then ten more where the owner's read found a fact carried by words alone, three of them drawn again under their own captions, v2.5610–v2.5613 and v2.5619; Intro to electrical's thirty-four and the refresher's `current-scale` drawn again by name, v2.5614–v2.5618 and v2.5620; a condition is a strip of three or four `Panel` frames with the right move in the house green and the wrong flow or the fault current in the house red (`RIGHT` / `WRONG` in `plumbingTokens.ts`; since v2.6133 those and every other figure ink are the theme's text tokens — `var(--text-green-700)`, `var(--text-red-700)`, `--text-red-800`, `--text-amber-700`, `--text-link` — as SVG `fill` and `stroke`, so a drawing reads in dark mode, and only real objects' colours stay literal: the copper print, the dig flags, the signs, the GHS border, the STOP paddle, the swing radius's rope; `readablePairs.test.ts` counts the literals per figure file); each shot in both themes before its merge). The policy (`training_courses`: on, who must take it, how long a pass is good for, the amber window, the *Everyone takes it again…* stamp) and the record (`training_lesson_passes`, `training_passes`) are the database's (v2.5565, migration `20261015060000`); where a person stands is read by one rule, `trainingState.ts` on the client and `training_state_for()` in SQL. **The course page** (`src/pages/Training.tsx`, v2.5566): the rail of parts and lessons with ticks (a **Lessons · N of 30** button on a phone), the header chip *N of 30 lessons* with a green *Final check passed* beside it after the pass and no standing chip before one (v2.5575), the lesson (Why it matters, Must know, Traps, Numbers to remember), **Check yourself** (`components/training/LessonCheck.tsx`: four questions, a wrong pick says why and reshuffles on **Try again**, four right answers start `training_pass_lesson`, and only a successful save adds the tick, counts the lesson and unlocks progression. **Retry save** reuses the answers and try count while the course stays open (v2.9772)) and the **Final check** (`FinalCheck.tsx`: `final_draw` questions drawn one part at a time and each ask once (`askKey`; the bank repeats no lesson's ask, v2.5576), `final_pass` right passes, recorded through `training_finish_course`; a pass says the day it is due again and offers **‹ Back to the Dashboard**). Every question is a `role="group"` box, and every press and row is 44 px on a coarse pointer (`.trainingPress`, `.trainingRow`, `.trainingOption`, `!important` over the inline desk heights, v2.5584). Reads fail soft until the migration is on prod; a course that is off is said so, and previewed by the owner or a dev (v2.6763); the route `/training` is every signed-in role's since v2.5592, and the policy, not the route, says who must take it. **The Dashboard card** (`components/dashboard/DashboardTrainingSection.tsx`, v2.5567, under My Vehicle with the dock entry *Training*; under My Schedule in Job Mode since v2.5586): one verdict line in the state's colour and one row per required course with its one press (Start, Continue, Take it again, Read it again) and a sub line that is the course's size before the first press (`courseSizeWords`) and *N of 30 lessons done* after it (v2.5575), drawn only while a course is on and required for the role, or **offered** (v2.5610, punch list #119: `training_courses.offered`, Settings' **Also open to · Everyone**), in which case the roles it is not required of find it under an **Available** line with no colour and no clock; `offeredCourses` in `trainingState.ts` lists those; the only other reader is Settings → Training, whose **Also open to · Everyone** chip shows it and whose *N took it* (`loadTrainingTakenCount`) counts passers while an offered course is on, so no standing, rail chip or Users row ever colours an offered course. The second course, **Intro to plumbing** (`src/content/training/intro-to-plumbing/`, v2.5610–v2.5613, punch list #119; required of helpers and offered to every other role), draws every lesson with the pipe parts in `components/training/figures/plumbingParts.tsx` (a pipe two lines, water a tint, flow an arrow, the trap's seal a hatch; the `Trap` and `Toilet` parts since v2.5611) and since v2.5621 teaches each trade word in the sentence where a reader first meets it, lessons 15 and 27 each cut to one fact; the third, **Intro to electrical** (`src/content/training/intro-electrical/`, v2.5614–v2.5618, punch list #120), draws with `electricalParts.tsx` (the hot in the ink, the neutral white, the ground amber, the house red for current where it should not be), is offered to every role and required of nobody, and is held by `courseContent.ts`'s no-instruction rule (`NO_INSTRUCTION_COURSES`: a Must know or Traps item that begins with connect, land, wire, splice, install, replace or remove the cover fails unless it names who does it) and since v2.5622 carries one subject and three Numbers a lesson, a trade word's plain words in the sentence where it is first met and each caption under the line that names its words, never above it; every course is held by `tradeTerms.ts`'s first-use rule (a trade word on its short list, or on its own course's list in `COURSE_TRADE_TERMS`, is met first in a Must know or Why it matters sentence, never first in a quiz option, a Numbers label, a Traps item or a figure caption; `tradeTermFirstUse` and `tradeTermFailures`, run by `courseContent.test.ts` over every course on disk, a course that never uses a word not held to it; v2.5621; the electrical course's fifty-five words on its own list v2.5623, eight more taught all the same but left off because another course meets them plain first; seventy-seven of OSHA's own words for the OSHA refresher v2.5624) and by `questionTaught.ts` (every Check yourself question shares a subject word with its lesson's Why it matters or Must know sentences and every final-bank question two with some lesson's, so a moved sentence cannot strand a question; v2.5624). **People** (v2.5568): `loadRailFacts` reads `training_standings` into `trainingByUserId`, and the rail (`deskRailAttention.ts`) and the Users row (`rowNeeds.ts`, a `training` need under Paperwork; the Paper cell draws a cap instead of the paper when that need leads, v2.5577) carry the red *training due* or amber *training lapsed* chip beside the paperwork ones, office only. **Settings → Training** (`components/settings/SettingsTrainingTab.tsx`, v2.5569; the owner or a dev since v2.6762): each course's On/Off, its role chips, *Good for N months · amber from N days before*, the counts with See who from `training_standings`, **Everyone takes it again…** (`retake_from = today` after a confirm naming the count it turns red), shown after as an amber chip with a quiet **Clear** (`retake_from: null`, the old passes count again), and **Preview the course** to `/training/<slug>` (v2.5577; the facts line no longer shows the content hash). Guide *take a training course*. The fourth course is **Intro to HVAC** (v2.8158–v2.8169, `src/content/training/intro-hvac/`, no punch-list card): thirty lessons in Start here, Heat out, Heat in and air, Under conditions and On the job, thirty drawings in their own language (`hvacParts.tsx`: air a block arrow, refrigerant a thin pipe red on the high side and blue on the low side), the company's own trade so its lessons instruct, with `cardWorkFailures` holding that work on a refrigerant loop names the carded technician; seeded off and offered (`20261121074500`), and switched on by Taunya on 2026-11-21 with a licensed HVAC reader's read still owed (v2.8239, which also took the unfilled *Read by* note off the course's line).

## File Structure

```
pipetooling.github.io/
├── .github/
│   └── workflows/
│       └── deploy.yml          # GitHub Actions deployment
├── public/
│   ├── .nojekyll               # Prevents Jekyll processing
│   ├── privacy/index.html      # /privacy/, the Privacy page: a static document outside the app, linked from the sign-in page and denylisted in src/sw.ts (v2.8672)
│   ├── terms/index.html        # /terms/, the Terms page, served the same way
│   ├── favicon.svg             # The app mark: solid gear, the wrench centred so its jaw reads as a C, dark on the family yellow tile (v2.3619)
│   └── apple-touch-icon.png    # The same mark, full-bleed 1024 for iOS, pulled in to 0.62 of the tile so iOS 26's glass band clears it (`npm run gen-app-icon`, v2.4095)
├── src/
│   ├── components/
│   │   ├── Layout.tsx          # Main layout with navigation
│   │   ├── EmptyState.tsx      # The one shape for an empty list: main, the press, the tail (Glossary → Empty state; `check:empty-words`)
│   │   ├── map/                # /map: MapPageView, MapGeocodeReviewModal, mapEntitySearch
│   │   └── NewCustomerForm.tsx # Shared create-only customer form (Bids Add Customer modal, /customers/new); "Started as a prospect?" typeahead marks the prospect converted on Save (v2.2879; since v2.5603 `initialValues` take the type and the language, and the prospect's person lands as a contact person)
│   ├── contexts/
│   │   ├── ToastContext.tsx       # Shared toast notifications; useToastContext()
│   │   ├── ForceReloadContext.tsx  # Global reload trigger
│   │   ├── JobsListCacheContext.tsx # Shared jobs list: Jobs + JobsAccountsReceivable
│   │   └── ChecklistAddModalContext.tsx
│   ├── hooks/
│   │   ├── useMapPageData.ts  # /map: jobs, bids, estimates + address_geocodes + address_geocode_misses
│   │   └── useAuth.ts          # Authentication hook
│   ├── lib/
│   │   ├── map/                # invokeGeocodeOneRefreshGoogleOnly, normalizeAddressForGeocode
│   │   ├── supabase.ts         # Supabase client initialization
│   │   ├── hardReload.ts       # SPA hard reload: /?nocache + sessionStorage restore (GitHub Pages)
│   │   └── materialPOUtils.ts # Shared PO helpers (expandTemplate, addExpandedPartsToPO; Materials & Bids Takeoff)
│   ├── pages/
│   │   ├── Calendar.tsx        # Calendar view
│   │   ├── Checklist.tsx       # Checklist (Today, History, Review, Manage)
│   │   ├── CustomerForm.tsx    # Create/edit customer
│   │   ├── Customers.tsx       # List customers
│   │   ├── Dashboard.tsx       # User dashboard
│   │   ├── People.tsx          # People roster (Users, Hours, Payroll + other tabs — pay tools live in Hours; cost matrix retired)
│   │   ├── Jobs.tsx           # Jobs (Reports, Stages, Team, Subs [Pay / Work / Ledger], Crew P&L, Parts, Materials, Job Summary, Inspections)
│   │   ├── Map.tsx            # Map: jobs/bids/estimates on Leaflet + address_geocodes (dev / master / assistant / estimator)
│   │   ├── ProjectNewGate.tsx # Create project (gate)
│   │   ├── ProjectEditGate.tsx # Edit project (gate)
│   │   ├── Materials.tsx       # Materials management (price book, templates, purchase orders)
│   │   ├── Bids.tsx            # Bids management (bid board, counts, takeoffs, cover letter, submission & followup); Confirm bid sent optional Adds to bid note → bids_submission_entries (v2.383)
│   │   ├── Projects.tsx       # List projects
│   │   ├── ScheduleDispatch.tsx # Hub vs job-week router → ScheduleDispatchHubPage / ScheduleDispatchJobWeek; hub loads team user ids via jobs_ledger_team_members in batches (JOBS_LEDGER_TEAM_MEMBERS_JOB_ID_CHUNK in scheduleDispatchHub.ts) for large jobs_ledger lists; mobile (≤640px): transparent sticky first column + name pills — scheduleDispatchMobileNamePill.ts, HubPeoplePanel, ScheduleDispatchGrid; "Not coming in today" lifecycle (v2.535): ScheduleDispatchAssignJobPickerModal footer (single-cell intent only) → recordNotComingInForUserAsStaff (pay_staff_bulk_insert_user_time_off) + bulk deleteJobScheduleBlock; cell chips via ScheduleDispatchTimeOffChip + userTimeOffByCell.ts (red Not coming in / amber Off) drive cellHasTimeOff which disables useDroppable, hides Add block / + triangle, greys cells during placement, and ignores click-to-add (existing blocks stay editable); click red chip → ScheduleDispatchUndoNotComingInModal → removeNotComingInForUserAsStaff (RPC pay_staff_remove_not_coming_in_for_user_day, migration 20260515233801); Supervision (v2.3612): blockGroupCoverage.ts judges every linked group (or solo block) from the dispatch roster's needs_supervision — an amber `unsupervised` pill on the card's time row and a warning line in ScheduleDispatchAddBlockModal (`warning` prop) when nobody on the block can run the job; a warning, never a refusal; **Equipment on this job** (v2.6560, punch list #270): the editor's `jobId` prop draws `BlockMachinesRow` (`components/machines/MachineStops.tsx` over `lib/machines/assignmentsIo.ts`, a day's `machine_assignments` read once and shared), and every block on the day cell, the phone board and the agenda wears `BlockMachineChips`; since v2.6573 the row's picker adds a machine not on the board yet from its template, ours or a rental (`AddFromTemplate`, the label minted by `mintRentalLabel`), and `ScheduleDispatchJobWeek` hands the editor its `jobId` too, so the row shows on the job's own week page
│   │   ├── ResetPassword.tsx   # Password reset request page
│   │   ├── ResetPasswordConfirm.tsx # Password reset confirmation page
│   │   ├── Settings.tsx        # User management (dev) and password change (all users)
│   │   ├── SignIn.tsx          # Sign in page (no "Forgot password?" link since v2.2330; since v2.6503 the ClickTooling tagline under the pipe title, `components/LandingTagline.tsx` in `AuthPublicLandingLayout`'s `heroTagline` slot, which the estimate, contract and bid-room pages leave empty; since v2.6575 a page that fills the slot gets its title and tagline together on one glass plate, `letter-header--plate` in `authPublicLanding.css`, the pipe mark at `min(440px, 100%)` with no drop shadow, then a 44 × 3 px red rule, *Changes are constant.* as a spaced caption and *ClickTooling keeps you moving.* in Playfair, so only the sign-in page is plated and the customer pages keep the bare header)
│   │   ├── Templates.tsx       # Templates (dev)
│   │   └── Workflow.tsx        # Workflow management
│   ├── types/
│   │   └── database.ts         # TypeScript types for database
│   ├── App.tsx                 # Route definitions
│   ├── main.tsx                # Entry point
│   └── index.css               # Global styles
├── index.html                  # HTML template
├── package.json                # Dependencies
├── tsconfig.json               # TypeScript config
├── vite.config.ts              # Vite config
└── supabase/
    ├── functions/
    │   ├── archive-user/       # Archive user Edge Function
    │   ├── restore-user/      # Restore archived user Edge Function
    │   ├── set-user-password/  # Set user password (dev only) Edge Function
    │   ├── login-as-user/      # Impersonation Edge Function
    │   ├── send-workflow-notification/ # Workflow email notifications
    │   └── test-email/         # Email template testing
    └── migrations/
        ├── rename_owner_to_dev.sql # Role migration
        ├── fix_email_templates_rls.sql # RLS policy fix
        └── allow_devs_read_all_people.sql # People table RLS update
```

### Key Files Explained

#### `src/lib/supabase.ts`
- Initializes Supabase client
- Reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from environment
- Optional `VITE_GOOGLE_MAPS_BROWSER_KEY` (v2.3145): Maps JavaScript API browser key for every card that mounts `PinsMapGoogleCanvas` (the Dashboard **Your jobs on a map** card first) and, since v2.7990, for a painted map on `PaintedMapGoogleCanvas` (a saved map read first, every use but Time and a picture since v2.8236, the public page `/way` since v2.8210); unset, rejected, or slow → the card draws with Leaflet + OpenStreetMap
- Throws error if missing (prevents silent failures)
- Uses `db: { schema: 'public' }` to avoid RPC schema mismatches (e.g. 404 when PostgREST schema differs)

#### `src/lib/approveClockSessions.ts`
- RPC helper for `approve_clock_sessions` with explicit `schema('public')` and fetch fallback when RPC returns 404
- Used by People Hours and Quickfill Hours Approve buttons

#### `src/hooks/useAuth.ts`
- Provides `{ user, loading }` from Supabase Auth
- Subscribes to auth state changes
- Used throughout app for authentication checks

#### `src/contexts/ToastContext.tsx`
- Shared toast notification system; `ToastProvider` wraps the app; `useToastContext()` provides `showToast(message, type)` where type is `'info'|'warning'|'error'|'success'`
- **Stable context value**: `showToast` is wrapped in `useCallback`; the provider passes `useMemo(() => ({ showToast }), [showToast])` so consumers are not retriggered on every toast-driven re-render (avoids effect loops in components such as [`ClockInOutButton`](../src/components/ClockInOutButton.tsx) that must omit `showToast` from some `useEffect` deps and call via a ref)
- Used by Settings (e.g. "Report settings saved." green confirmation), App (session-expiring warning), and any component needing user feedback
- Toasts auto-dismiss after 5 seconds; rendered in top-right corner
- Since v2.8638 a toast's words carry `role="alert"` for an error or a warning and `role="status"` for a success or an info, so a screen reader says them (`toastLiveRole` in [`toastPress.ts`](../src/lib/toastPress.ts)); the centre toast stays an `alertdialog`
- Since v2.8733 the four fills and their edges live in [`toastFills.ts`](../src/lib/toastFills.ts) (`TOAST_FILLS`), each 4.5 to 1 or more under the white words: success `#15803d`, info `#2563eb`, warning `#b45309`, error `#dc2626`; since v2.8797 a toast's own press stands on `TOAST_PRESS`, a dark wash of the fill inside a pale edge, held to the same floor

#### `src/lib/hardReload.ts`
- **`hardReloadFromRoot()`**: Unregisters the service worker and clears Cache API caches (when available), waiting three seconds at most for both (`wipeBeforeLeaving`), stores current `pathname` / `search` / `hash` under **`pipetooling-hard-reload-restore`**, then sets **`location`** to **`origin/?nocache=…`**. Used by **Hard Reload** ([`Layout.tsx`](../src/components/Layout.tsx), which draws *Reloading…* over the page from the press until it leaves, [`ReloadingScreen.tsx`](../src/components/ReloadingScreen.tsx), v2.8599) and broadcast **force reload** ([`ForceReloadContext.tsx`](../src/contexts/ForceReloadContext.tsx)). The key must stay in sync with the inline script in [`index.html`](../index.html).

#### `src/components/Layout.tsx`
- Main navigation bar
- **Header action cluster** (right, before calendar/settings icons): **Task Dispatch**, **Ask estimating** (purple; `HEADER_ASK_ESTIMATING_LABEL` in [`headerTaskDispatchEstimatorEligible.ts`](../src/lib/headerTaskDispatchEstimatorEligible.ts) is the title/aria on both the desktop text pair and the mobile icon pair — v2.2918), **Task** (square icon buttons), and **Bid** (text button for **estimators**) share **`HEADER_ACTION_BUTTON_HEIGHT`** (`calc(1rem + 1.25em)`) and **`headerActionButtonBase`** styles (`height`, `boxSizing: border-box`, flex centering, and since v2.7812 the type size `HEADER_ACTION_BUTTON_FONT_SIZE` that the height's `em` reads, so a link and a button come out one size) so icon and label buttons align to one row height.
- **iOS safe area**: Nav uses `padding-top: max(var(--app-nav-pad-y), env(safe-area-inset-top))` so menu/settings stay below status bar on iOS; since v2.9390 `.appNav`, `.appViewAsStripExit`, `.appTopBanner`, `.appHealthStrip` and `.appMain` pad each side by the larger of their own padding and `--app-safe-left` / `--app-safe-right` (`env(safe-area-inset-left)` and `-right`, 0px upright), and since v2.9391 the header's search layer does too (`HEADER_SEARCH_LAYER_PADDING` in `lib/headerSearchLayerPad.ts`), so a phone turned on its side keeps them clear of the island Since v2.9398 (finding 968) `html` in `index.css` sets `text-size-adjust: 100%` with its `-webkit-` form, so Safari on a turned iPhone no longer inflates some blocks' words, and never `none`, so a pinch still zooms (`lib/textSizeAdjust.test.ts`).
- **One line on a phone** (v2.7781): the phone's header never wraps. [`useNavRowFit`](../src/hooks/useNavRowFit.ts) measures the row and [`navRowFit`](../src/lib/navRowFit.ts) answers which presses leave it for the gear menu, in one order: the wrench, the people press, the customers press ([`NavRowMenuRows`](../src/components/layout/NavRowMenuRows.tsx)). A row still too long closes its gaps, the way back from View as shortens, and its coloured presses give up padding by what the row is still short (`navRowPressGive`, v2.7949).
- **The slow line** (v2.6009, punch list #183 PR 1): [`AppHealthStrip`](../src/components/AppHealthStrip.tsx) is the nav chrome's first row, in flow above the nav — amber *The app is slow right now.* once a read has waited 4 s with nothing landing, red *Could not reach the app.* with **Retry**, grey *No signal.* — reading one kernel, [`appHealth.ts`](../src/lib/appHealth.ts), fed by a fetch wrapper on the Supabase client; while it shows it takes the iOS status-bar padding on itself and the nav keeps its plain padding. The auth gate reads the same kernel and holds its watchdogs while the app is slow (Glossary → *The slow line*). Since v2.6099 (punch list #163 PR 2) the same strip is the queue's bar: the health words first, then the waiting count and its door, or the bar alone while the app is fine, amber, green or red with Try now, Got it or Fix, and a tap opening `OutboxDoor` (Glossary → *The waiting bar*).
- **New phone layout** (v2.8285, a trial): one tick per device in the gear menu's **Show** group, off until ticked and only ever on at a phone's width ([`newPhoneLayout.ts`](../src/lib/phoneLayout/newPhoneLayout.ts), [`useNewPhoneLayout`](../src/hooks/useNewPhoneLayout.ts)). On, the header is one 51 px row with the page's name, and the row's other presses are named rows at the top of the gear menu ([`phoneBar.ts`](../src/lib/phoneLayout/phoneBar.ts), [`PhoneBarGearRows`](../src/components/layout/PhoneBarGearRows.tsx)); the Home Screen offer is a quiet row of the Dashboard (off, a phone draws its line on the Dashboard alone since v2.8573, [`addTaskOffer.ts`](../src/lib/phoneLayout/addTaskOffer.ts)); the tabs stand at 52 px and the Job Mode press bar is one row. Since v2.8286 the Job Mode card is laid out for a thumb under the same tick ([`jobCard.ts`](../src/lib/phoneLayout/jobCard.ts), `DashboardJobModeCard`, `JobModeDetailsSection`'s `phone` prop, [`JobModePhoneCardParts`](../src/components/jobMode/JobModePhoneCardParts.tsx)), and Job Mode's top row folds into it ([`foldedJob.ts`](../src/lib/phoneLayout/foldedJob.ts)). Off, or at a desk, nothing here draws differently. The terms are in `GLOSSARY.md` under *New phone layout*.
- **Modes at open** (v2.8497): one tick per phone in the gear menu's **Show** group, on until unticked, for the roles the mode row is drawn for; it shows or hides the row of three modes when the app opens (see *Mode row* in [`GLOSSARY.md`](./GLOSSARY.md)).
- **Customers on mobile (dev only)**: Devs on mobile see Customers link in hamburger dropdown instead of header icon
- **Tell the dev** (v2.7658, punch list #380): [`TellTheDevRoot`](../src/components/tellTheDev/TellTheDevRoot.tsx) is mounted once here. It draws the floating wrench at a desk (bottom left, above every window, below toasts; while it floats the root carries `--tell-the-dev-reach` and `.appMain`'s foot pad is at least that, v2.8815) and the box; on a phone the header carries [`TellTheDevHeaderButton`] beside Search, or the gear menu carries it as its first row where the row has no room (v2.7781, *One line on a phone* above), and the box is a sheet. The ticked row **Tell the dev** (Fix Mode until v2.8043) in the gear menu and in the phone dock's More sheet shows or hides every wrench. The terms are in `GLOSSARY.md` under *Tell the dev and its switch*.
- Role-based link visibility
- Impersonation: desktop **Back** (full meaning in **`title`** / **`aria-label`**); Settings banner **Back to my Account**
- **Gear menu** (top-right): reads in groups under small labels since v2.8059, **Modes**, **Show**, **Pages**, **Help and settings**, then Sign out and the reloads under a band (`gearMenuSections.ts`; the terms are in `GLOSSARY.md` under *Gear menu sections*); **Roadmap** row in the Pages group for dev / master / assistant-like / primary via `canOpenRoadmap` (v2.6258 — it left the header and the phone drawer); Settings link (all users); Global Reload left the menu in v2.8527 for **Settings → Advanced** (dev-only: a card with the cases for pressing it written under the press and a window that asks first; it broadcasts a reload to every other connected client via the Supabase Realtime `force-reload` channel)
- Sign out functionality

#### `src/types/database.ts`
- TypeScript types generated from database schema
- Used for type-safe database queries
- **Note**: Must be manually updated when schema changes

#### `src/pages/Bids.tsx`
- [Open bids](BIDS_SYSTEM.md#ai-mode) combines open bids, the existing Astra status and native tab editors. **All boards** returns to the full Bid Board.
- **Route**: `/bids`
- **Button history** – [Bids activity by visit](BIDS_SYSTEM.md#button-history) is available to developers on the Bid Board.
- **Access**: Devs, master_technicians, assistants
- **Tabs**: Bid Board (Evaluate button and checklist modal; search, table with lost bids always hidden, columns: Photos (the camera, first in the Links cluster and always drawn since v2.6860, punch list #306: grey with no photos, blue with their count; it opens the bid's **Files** window on the photos, `BidFilesModal.tsx`, and since v2.6914 a link the bid does not have is a grey icon that opens the same window on its row; `GLOSSARY.md` → Bid photos, Files window), Project Folder, Job Plans (the icon opens the bid's one plan set, or the **Plans on b…** picker window when the bid carries two or more, v2.6169 — `BIDS_SYSTEM.md` → Plan sets on a bid), GC/Builder, Project Name, Address, Account Man, Bid, Bid Date, Distance to Office, Last Contact, Counts (hexagon icon opens bid in Counts tab), Edit; the Bid value wears a *+$X alt* chip when the letter last stamped a with-and-without alternate (v2.4195); create/edit modal with **Project Name \*** and **Project Address** at top, then Project Folder, Job Plans, GC/Builder, Project Contact Name/Phone/Email, Estimator, etc.; Estimated Job Start Date when outcome is Won; delete bid opens separate confirmation modal; project contact fields not shown on Bid Board), Counts (fixture/count/group/page per bid; List, By plan page and By group views, the group heading's Alternate switch and the Base / + alternate foot, v2.4188; **Robot fixtures · N** beside *Import from /Tooling* once the robot's run is sealed, opening the window that lands the robot's fixtures on her count shaded, with the stage strip's pill beside the bid flow, v2.6188–v2.6236 — `BIDS_SYSTEM.md` → The robot's fixtures), Takeoffs (assembly mappings, create PO, view PO; delete entries only in edit modal; the Combined sheet's stage boxes 1 · 2 · 3 under every fixture, line and bundle part plus the rail's **Stages** panel — materials by stage × the factor, v2.3672, `BIDS_SYSTEM.md` → Materials by stage), **Cover Letter** (select bid; Customer + Project Name/Address at top; Inclusions/Exclusions/Terms with defaults; combined document; Edit bid button), Submission & Followup (four collapsible tables; selected-bid panel shows Builder Name, Builder Address, Builder Phone Number, Builder Email (from customer or legacy GC/Builder), Project Name, Project Address, Project Contact Name, Project Contact Phone, Project Contact Email, Bid Size; Sent Bid Script and Bid Question Script buttons and modals; then submission entries table; each table has Edit column with gear when row is selected; Won table shows Estimated Job Start Date; edit icon next to Close; submission entry Edit/Delete icons)
- **Pricing rules** (v2.7301, punch list #357; on the Bid Board's tools row until v2.8781): `BidDifficultyPriceModal` — the GC difficulty price list, versioned (`difficulty_price_versions`; the rules in `src/lib/bids/difficultyPrice.ts`). Since v2.7361 (punch list #360) the same window holds **The score’s target** (`ScorecardTargetRule.tsx`), the profit per paid field hour the Scores tab's hurdle is built from; Since v2.8775 a bid's Workbench on Bids → Pricing opens the window from its difficulty strip (`PricingRulesDoor.tsx`), and since v2.8781 that is its one press; the Bid Board still mounts the window for `/bids?tab=bid-board&rules=1` (`pricingRulesFlagIn`), where the Scores tab's **Open Pricing rules** goes. Help: `set-what-difficulty-costs`.
- **Bid Board views** (v2.9980) – Consolidated opens by default for people with both views, including those who previously used Team board. The browser remembers a switch to Classic for that account. On Consolidated, Board tools opens the view switch. On phones, Tools reveals reports and Board tools, while Filters reveals status and project filters (v2.9981). Worklist groups active estimates by task or person. Sent bids shows submissions by sent date across outcomes. Pipeline keeps every stage. The purple bar opens robot status. The robot sentence opens the pipeline and owner priority controls. See [Bid Board](BIDS_SYSTEM.md#bid-board-tab).
- **Bid Board – Your score and the score chips** (punch list #360): above the sections, **Your score** (`MyScoreStrip.tsx`, v2.7369) is an estimator's, an assistant's or a controller's own estimating score over the last 8 weeks, with its sheet; beside the GC a priced bid carries *Can’t be scored* (`BidScoreHoldChip.tsx`, v2.7347) when the Scores tab could not judge it, and a won bid whose job was billed carries *Closed +$N* (`BidCloseoutChip.tsx`, v2.7369). The numbers come from the edge function `team-scores` ([GLOSSARY.md](./GLOSSARY.md) → *Scores*). Help: `read-your-estimating-score`, `read-the-team-scores`.
- **Bid Board – Reply book**: the tools row's **Reply book** button opens `BidReplyBookModal` — shared wording with Copy (signed by the copier), search, kind chips, and an add / change form. The board owns the list (`useBidReplyBook`); the rules are `src/lib/bids/bidReplyBook.ts`; the table is `bid_reply_book_entries`. Help: `use-the-reply-book`.
- **Bid Board – Notes column**: Expanding a row opens an inline notes area with tabs **All** | **Bid** | **Customer** | **Reports** (default **All** when the row opens; `BidBoardNotesPanel.tsx`, the first three *All notes* / *Bid notes* / *Customer notes* when the column landed). **All** merges bid submission entries and `customer_contacts` for the bid’s linked customer in one reverse-chronological list (`src/components/bidBoard/UnifiedBidCustomerNotes.tsx`); **Bid** / **Customer** use `BidNotesTable` and `CustomerNotesTable`, and **Reports** lists the bid's field reports (`BidBoardFieldReportsList`). Adding or editing bid notes in All still updates `bids.last_contact` when a timestamp is saved.
- **Database**: `bids`, `bids_gc_builders`, `bids_count_rows`, `bids_submission_entries`, `customer_contacts` (includes optional `contact_method` for general customer outreach); GC/Builder picker uses `customers` table
- **Formatting utilities**: `formatShortDate` (e.g. "Sun 2/1"), `formatDateYYMMDD` (e.g. 26/02/12), `formatCompactCurrency` (e.g. $121k), `formatTimeSinceLastContact`, `formatTimeSinceDueDate` (e.g. "X days since deadline", "Due today", "X days until due")

#### `src/pages/Workflow.tsx`
- **Most complex page** (~4,800 lines)
- **Route**: `/workflows/:projectId` (accessed via React Router `useParams`)
- **Key Responsibilities**:
  - Manages complete workflow lifecycle for a project
  - Handles step CRUD operations (create, read, update, delete)
  - Manages step status transitions (pending → in_progress → completed/approved/rejected)
  - Person assignment and contact information display
  - Financial tracking (line items, projections, ledger) for owners/masters
  - Private notes management (owners/masters only)
  - Notification subscription management
  - Action history/audit trail recording and display
  - Role-based access control and UI visibility
  - Template-based workflow creation
- **State Management**: Uses multiple `useState` hooks for:
  - Project, workflow, and steps data
  - Modals (step form, reject, set start, assign person, line items, projections)
  - User role and permissions
  - Subscriptions, actions, contacts, line items, projections
- **Data Loading**: 
  - Loads project, workflow, steps, subscriptions, actions, line items, projections
  - Filters steps by assignment for assistants/subcontractors
  - Auto-creates workflow if none exists
- **Database Operations**: 
  - CRUD for `project_workflow_steps`, `workflow_step_line_items`, `workflow_projections`
  - Updates `project_workflow_step_actions` for audit trail
  - Manages `step_subscriptions` for notification preferences
  - Triggers email notifications via `send-workflow-notification` Edge Function
- **Helper Functions**:
  - `formatAmount()`: Currency formatting with commas
  - `formatDatetime()`: Date/time display formatting with day of week (e.g., "Tue, 1/21/26, 6:52 PM")
  - `toDatetimeLocal()` / `fromDatetimeLocal()`: Date/time picker conversion
  - `calculateLedgerTotal()`: Sum of all line items
  - `calculateProjectionsTotal()`: Sum of all projections
  - `recordAction()`: Creates audit trail entries
  - `getCurrentUserName()`: Gets current user's name for actions
  - `sendNotification()`: Helper to send individual notifications via Edge Function
  - `sendWorkflowNotifications()`: Main notification orchestrator - checks preferences, finds recipients, sends appropriate notifications
- **Character Encoding**: Uses Unicode escapes for special characters (↓, →, etc.) to avoid display issues

---

## Development Workflow

### Local Development
```bash
# Install dependencies
npm install

# Start dev server (requires .env file)
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

### Environment Variables
Create `.env` file (not committed):
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### Database Migrations
- Apply migrations ONLY with `supabase db push`, and only after the migration file is on `main` (or in the PR merging right now). Never apply DDL via Supabase MCP `apply_migration`, `execute_sql`, or the dashboard SQL editor — all three cause ledger drift (see CLAUDE.md / AGENTS.md for the full rule and the 2026-07-04 ledger-rewrite history)
- Every new migration starts with `SET lock_timeout = '3s';` (CI-enforced) — there is no staging; DDL runs against prod while crews use the app
- Migrations that CREATE TABLE must end with `SELECT public.apply_read_only_write_blocks();`, `SELECT public.apply_read_only_stmt_blocks();`, `SELECT public.apply_digital_twin_write_blocks();` and, since v2.6572, `SELECT public.apply_archived_read_blocks();` so neither read-only (training-mode) users nor digital twins can write to the new table and an archived caller reads no row of it (CI-enforced by `scripts/check-migrations.sh` rule 6)
- Number new migrations from `origin/main`'s latest file (`git ls-tree origin/main supabase/migrations/ | tail`), not from your branch
- Write migrations idempotent (`IF NOT EXISTS` / `CREATE OR REPLACE`) and additive when possible; check ledger alignment with `npm run check:migration-drift`

#### Important Migrations

##### `rename_owner_to_dev`
- **Purpose**: Updates the database to change the 'owner' role to 'dev' throughout the system
- **Location**: `supabase/archive/rename_owner_to_dev.sql`
- **What it does**:
  1. Adds 'dev' to the `user_role` enum type
  2. Updates all existing user records from 'owner' to 'dev'
  3. Creates `is_dev()` function (replaces `is_owner()`)
  4. **Automatically updates all RLS policies** that reference `is_owner()` to use `is_dev()` instead
  5. Drops the old `is_owner()` function (after all dependencies are updated)
  6. Renames `claim_owner_with_code()` to `claim_dev_with_code()`
- **Key Feature**: The migration uses a `DO` block to query `pg_policy` system catalog and automatically find and update all policies that depend on `is_owner()`. This handles 30+ policies across multiple tables without manual updates.
- **See**: `supabase/archive/rename_owner_to_dev_README.md` for detailed instructions and troubleshooting

##### `fix_email_templates_rls`
- **Purpose**: Fixes RLS policies on `email_templates` table to use `is_dev()` function
- **Location**: `supabase/archive/fix_email_templates_rls.sql`
- **What it does**: Updates policies to use `is_dev()` instead of direct queries to avoid recursion issues

##### `allow_devs_read_all_people`
- **Purpose**: Allows devs to read all people entries (not just their own)
- **Location**: `supabase/archive/allow_devs_read_all_people.sql`
- **What it does**: Adds a policy allowing devs to see all people entries via `is_dev()` function

##### `allow_devs_update_delete_people`
- **Purpose**: Allows devs to edit and delete people entries created by other users
- **Location**: `supabase/archive/migrations-pre-baseline/20260211210000_allow_devs_update_delete_people.sql`
- **What it does**: Adds UPDATE and DELETE policies for `people` using `is_dev()`, enabling devs to manage names, email, phone, notes and delete entries in Settings → People Created by Other Users

##### `create_counts_fixture_groups`
- **Purpose**: Configurable quick-select groups for adding count rows in Bids
- **Location**: `supabase/archive/migrations-pre-baseline/20260211200000_create_counts_fixture_groups.sql`
- **What it does**:
  1. Creates `counts_fixture_groups` (id, service_type_id, label, sequence_order)
  2. Creates `counts_fixture_group_items` (id, group_id, name, sequence_order)
  3. RLS: All authenticated users can read; only devs can insert/update/delete
  4. Seeds Plumbing fixture groups (Bathrooms, Kitchen, Laundry, Plumbing Fixtures, Appliances)
  5. Managed in Settings → Counts Quick-adds; used by NewCountRow in Bids per service type

##### `add_finalized_notes_tracking`
- **Purpose**: Adds ability to add notes to finalized purchase orders (add-only)
- **Location**: `supabase/archive/add_finalized_notes_tracking.sql`
- **What it does**:
  1. Adds `notes_added_by` (UUID) and `notes_added_at` (TIMESTAMPTZ) columns to `purchase_orders`
  2. Creates RLS policy allowing updating notes fields on finalized POs, but only when `notes` is null (enforcing add-only behavior)
  3. Index on `notes_added_by` for faster lookups

##### `add_link_to_line_items`
- **Purpose**: Adds optional link field to workflow step line items
- **Location**: `supabase/archive/add_link_to_line_items.sql`
- **What it does**:
  1. Adds `link` (TEXT, nullable) column to `workflow_step_line_items` table
  2. Allows linking to external resources like Google Sheets or supply house listings
  3. Used for linking purchase orders, supply house part listings, or other external documents

##### `add_purchase_order_to_line_items`
- **Purpose**: Links purchase orders to workflow step line items
- **Location**: `supabase/archive/add_purchase_order_to_line_items.sql`
- **What it does**:
  1. Adds `purchase_order_id` (UUID, nullable, FK → `purchase_orders.id` ON DELETE SET NULL) to `workflow_step_line_items`
  2. Enables linking finalized purchase orders as line items in workflow steps
  3. ON DELETE SET NULL ensures line items remain if PO is deleted

##### `add_price_confirmation_to_po_items`
- **Purpose**: Adds price confirmation tracking to purchase order items
- **Location**: `supabase/archive/add_price_confirmation_to_po_items.sql`
- **What it does**:
  1. Adds `price_confirmed_at` (TIMESTAMPTZ, nullable) and `price_confirmed_by` (UUID, nullable, FK → `users.id`) to `purchase_order_items`
  2. Allows assistants to confirm prices before finalizing purchase orders
  3. Creates index on `price_confirmed_at` for performance
  4. RLS policy allows assistants to update these fields only

##### `create_material_part_price_history`
- **Purpose**: Creates table for tracking historical price changes
- **Location**: `supabase/archive/create_material_part_price_history.sql`
- **What it does**:
  1. Creates `material_part_price_history` table with columns: id, part_id, supply_house_id, old_price, new_price, price_change_percent, effective_date, changed_at, changed_by, notes
  2. Adds indexes on part_id, supply_house_id, and changed_at for performance
  3. Provides complete audit trail of all price changes

##### `create_price_history_trigger`
- **Purpose**: Creates trigger to automatically log price changes
- **Location**: `supabase/archive/create_price_history_trigger.sql`
- **What it does**:
  1. Creates `track_price_history()` function that fires AFTER INSERT OR UPDATE on `material_part_prices`
  2. Calculates percentage change: `((NEW.price - OLD.price) / OLD.price) * 100`
  3. Handles INSERT (old_price is NULL) and UPDATE (old_price from OLD record) correctly
  4. Records changed_at (current timestamp) and changed_by (current user)
  5. Creates trigger `material_part_prices_history_trigger` to execute function

##### `optimize_rls_for_master_sharing` (Updated)
- **Purpose**: Optimizes RLS policies and fixes assistant step update permissions
- **Location**: `supabase/archive/optimize_rls_for_master_sharing.sql`
- **What it does**:
  1. Creates helper functions (`can_access_project_via_workflow`, `can_access_project_via_step`) with `SECURITY DEFINER` to optimize performance
  2. **Fixed UPDATE policy for `project_workflow_steps`**: Updated `WITH CHECK` clause to allow assistants to update steps in workflows they can access (not just steps assigned to them), fixing 400 errors when changing assignments

### Type Generation
- `src/types/database.ts` is generated by the Supabase CLI — do not hand-edit it
- After a schema change, regenerate with `npm run gen-types:local` (local shadow DB) or `npm run gen-types:linked` (linked prod project)

### Code Style
- TypeScript strict mode enabled
- React functional components with hooks
- Inline styles (no CSS framework)
- Error handling: Display errors to user, log to console

---

## Deployment

### GitHub Pages Deployment

#### Prerequisites
1. Repository secrets must be set:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

#### Deployment Process
1. Push to `main` branch triggers workflow
2. GitHub Actions:
   - Checks out code
   - Installs Node.js 20
   - Installs dependencies (`npm ci`)
   - **Validates environment variables** (fails early if missing)
   - Builds with environment variables
   - Uploads `dist/` as artifact
   - Deploys to GitHub Pages

#### Workflow File
`.github/workflows/deploy.yml`

#### Important Files for Deployment
- `public/.nojekyll` - Prevents Jekyll from processing `dist/`
- `CNAME` - Custom domain (if used)
- `index.html` - Inline script (before the app bundle) restores the route after **Hard Reload** / **force reload**: those flows save the current URL to `sessionStorage` and load **`/?nocache=…`** so GitHub Pages serves the shell with a **200**; see [`src/lib/hardReload.ts`](../src/lib/hardReload.ts) and [`TROUBLESHOOTING.md`](./TROUBLESHOOTING.md) (SPA document-404 note)

### Sync to Testing Site

A double-clickable macOS script **`Sync to Testing.command`** (in the pipetooling project root) refreshes the testing site:

1. Deletes all contents of `testing-pipetooling.github.io`
2. Copies everything from `pipetooling.github.io` into it (including hidden files like `.git`)

**Usage**: Double-click in Finder. Terminal opens, runs the sync, and waits for Enter before closing.

**Location**: Project root, alongside `pipetooling.github.io` and `testing-pipetooling.github.io`.

### Edge Functions Deployment
Edge Functions are deployed via Supabase CLI or Dashboard:
- `invite-user` - Sends invitation emails (✅ Implemented)
- `create-user` - Manually creates users (✅ Implemented). **Role** in request body must be one of: `dev`, `master_technician`, `assistant`, `subcontractor`, `estimator`.
- `archive-user` - Archives users (soft delete; ✅ Implemented - requires `SUPABASE_SERVICE_ROLE_KEY`)
- `restore-user` - Restores archived users (✅ Implemented - requires `SUPABASE_SERVICE_ROLE_KEY`)
- `away-note` - Saves or clears a teammate's Away note, lifting the ban for an archived login with a note on and putting it back when the note comes down (v2.6587; ✅ Implemented - requires `SUPABASE_SERVICE_ROLE_KEY`)
- `set-user-password` - Set another user's password (dev only; ✅ Implemented - requires `SUPABASE_SERVICE_ROLE_KEY`)
- `login-as-user` - Generates magic link for impersonation (✅ Implemented - requires `SUPABASE_SERVICE_ROLE_KEY`)
- `test-email` - Sends test emails using Resend service (✅ Implemented - requires `RESEND_API_KEY`)
- `send-workflow-notification` - Sends workflow stage notifications via email (✅ Implemented - requires `RESEND_API_KEY`)

**All Edge Functions**:
- Use `verify_jwt: false` (gateway validation disabled)
- Implement internal JWT validation
- Handle CORS explicitly
- Return structured error responses
- **Note**: Functions requiring service role key (`archive-user`, `restore-user`, `set-user-password`, `login-as-user`) must have `SUPABASE_SERVICE_ROLE_KEY` secret set

**Deployment**:
- Deploy via CLI: `supabase functions deploy <function-name> --no-verify-jwt`
- Or via Supabase Dashboard → Edge Functions
- See `supabase/functions/<function-name>/DEPLOY.md` for detailed instructions

**Secrets Required**:
- `RESEND_API_KEY` - Required for `test-email` and `send-workflow-notification` functions
  - Set via: `supabase secrets set RESEND_API_KEY=your_key`
- `SUPABASE_SERVICE_ROLE_KEY` - Required for `archive-user`, `restore-user`, `set-user-password`, and `login-as-user` functions
  - Set via: `supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your_key`
  - **⚠️ WARNING**: Service role key has full admin access. Never expose in client-side code!
  - Get from: Supabase Dashboard → Settings → API → Service Role Key

---

## Common Patterns

### 1. Data Fetching Pattern
```typescript
const [data, setData] = useState<Type[]>([])
const [loading, setLoading] = useState(true)
const [error, setError] = useState<string | null>(null)

useEffect(() => {
  if (!authUser?.id) {
    setLoading(false)
    return
  }
  ;(async () => {
    const { data, error } = await supabase
      .from('table')
      .select('*')
      .eq('master_user_id', authUser.id)
    if (error) setError(error.message)
    else setData(data ?? [])
    setLoading(false)
  })()
}, [authUser?.id])
```

### 2. Edge Function Call Pattern
```typescript
const { data, error: eFn } = await supabase.functions.invoke('function-name', {
  body: { /* payload */ },
})

if (eFn) {
  let msg = eFn.message
  // Parse error from response body if available
  if (eFn instanceof FunctionsHttpError && eFn.context?.json) {
    try {
      const b = (await eFn.context.json()) as { error?: string } | null
      if (b?.error) msg = b.error
    } catch { /* ignore */ }
  }
  setError(msg)
  return
}

// Check for error in response data
const err = (data as { error?: string } | null)?.error
if (err) {
  setError(err)
  return
}

// Success
```

### 3. Role Checking Pattern
```typescript
const [role, setRole] = useState<UserRole | null>(null)

useEffect(() => {
  if (!authUser?.id) {
    setRole(null)
    return
  }
  supabase
    .from('users')
    .select('role')
    .eq('id', authUser.id)
    .single()
    .then(({ data }) => {
      setRole((data as { role: UserRole } | null)?.role ?? null)
    })
}, [authUser?.id])
```

### 4. Protected Route Pattern
```typescript
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <div>Loading…</div>
  if (!user) return <Navigate to="/sign-in" replace />
  return <>{children}</>
}
```

### 5. Form Submission Pattern
```typescript
async function handleSubmit(e: React.FormEvent) {
  e.preventDefault()
  setError(null)
  setSubmitting(true)
  
  const { data, error } = await supabase
    .from('table')
    .insert({ /* data */ })
  
  setSubmitting(false)
  if (error) {
    setError(error.message)
    return
  }
  
  // Success: close modal, reload data, etc.
  closeModal()
  await loadData()
}
```

### 6. Mutex Pattern for Concurrent Async Operations
**Use Case**: Prevent multiple concurrent calls to the same async function (e.g., creating duplicate resources)

```typescript
// Declare ref to track pending promises
const operationPromises = useRef<Map<string, Promise<string | null>>>(new Map())

async function ensureResource(id: string) {
  // Check if there's already a pending call for this id
  const existingPromise = operationPromises.current.get(id)
  if (existingPromise) {
    return await existingPromise
  }
  
  // Create placeholder promise and store immediately (atomic operation)
  let resolvePromise: (value: string | null) => void
  let rejectPromise: (reason?: any) => void
  const placeholderPromise = new Promise<string | null>((resolve, reject) => {
    resolvePromise = resolve
    rejectPromise = reject
  })
  
  // Store placeholder BEFORE async operation
  operationPromises.current.set(id, placeholderPromise)
  
  try {
    // Perform async operation
    const result = await performAsyncOperation(id)
    resolvePromise(result)
    return result
  } catch (error) {
    rejectPromise(error)
    throw error
  } finally {
    // Always remove from map when done
    operationPromises.current.delete(id)
  }
}
```

**Key Points**:
- Store placeholder promise immediately before async operation (ensures atomicity)
- Subsequent concurrent calls will find the placeholder and await it
- Always clean up in `finally` block
- Use `Map` keyed by unique identifier (e.g., project_id) to track per-resource

### 7. Ref Tracking Pattern for Preventing Redundant Loads
**Use Case**: Prevent redundant data loading when useEffect dependencies change but data hasn't actually changed

```typescript
// Track what has been loaded
const lastLoadedId = useRef<string | null>(null)

async function loadData(id: string) {
  // Load data...
  const data = await fetchData(id)
  setData(data)
  
  // Track that we've loaded for this id
  lastLoadedId.current = id
}

useEffect(() => {
  if (!resourceId) return
  
  // Reset tracking when resource changes
  lastLoadedId.current = null
  
  (async () => {
    // Skip load if we've already loaded for this id
    if (lastLoadedId.current !== resourceId) {
      await loadData(resourceId)
    }
  })()
  
  // Cleanup function for React Strict Mode
  return () => {
    // Optional: cancel any pending operations
  }
}, [resourceId, otherDeps])
```

**Key Points**:
- Use `useRef` to track last loaded identifier (persists across renders, doesn't trigger re-renders)
- Reset tracking when key dependency changes (e.g., `projectId`)
- Check before loading to skip redundant loads
- Force reload by resetting ref (e.g., in `refreshData` function)

### 8. Workflow ID Lookup Pattern
**Use Case**: A save on the Workflow page that needs the workflow's id

```typescript
async function saveStep(stepData: StepData) {
  // The page draws this press only on a workflow, so there is always one in hand.
  const workflowId = workflow?.id ?? null
  if (!workflowId) {
    setError(NO_WORKFLOW_TO_SAVE_ON)
    return
  }

  await supabase.from('project_workflow_steps').insert({
    workflow_id: workflowId,
    ...stepData
  })
}
```

**Key Points**:
- Read `workflow?.id` from state. A save never finds or makes a workflow (v2.7887): until then each save fell back to `ensureWorkflow(projectId)` and said *Workflow not found. Please refresh the page.*
- Only the **Start a workflow** press makes a workflow (`startWorkflow` in `useWorkflowStepsEngine.ts`)
- With none in hand, say `NO_WORKFLOW_TO_SAVE_ON` (`src/lib/workflow/workflowStart.ts`) and stop
- Use this pattern in every save and delete that depends on workflow_id (`saveStep`, `copyStep`, `createFromTemplate`, `saveProjection`, `deleteProjection`)

### 9. TypeScript null vs undefined Pattern
**Use Case**: Handle type mismatches when functions return `string | null` but variables are inferred as `string | undefined`

```typescript
// Problem: ensureWorkflow returns Promise<string | null>
// But workflow?.id is string | undefined (optional chaining)
async function myFunction() {
  // ❌ Type error: Type 'string | null' is not assignable to type 'string | undefined'
  let workflowId = workflow?.id
  if (!workflowId) {
    workflowId = await ensureWorkflow(projectId) // Returns string | null
  }
  
  // ✅ Solution: Explicitly type and convert undefined to null
  let workflowId: string | null = workflow?.id ?? null
  if (!workflowId) {
    workflowId = await ensureWorkflow(projectId) // Now types match
  }
}
```

**Key Points**:
- When a function returns `string | null`, explicitly type variables that receive its value
- Use `?? null` to convert `undefined` (from optional chaining) to `null`
- This ensures type consistency throughout the code
- Both `null` and `undefined` are falsy, so `if (!value)` checks work with both

### 10. Modal scroll lock — automatic, opt-out (v2.2186)

The page behind any modal, sheet, or dialog is frozen **app-wide without per-modal code**. [`BodyScrollLockSentinel`](../src/components/BodyScrollLockSentinel.tsx) (mounted once at the app root, in `AppContent`, so the public pages are covered too) watches the DOM and, while [`findBlockingOverlays`](../src/lib/blockingOverlay.ts) finds a blocking `position: fixed` layer — one that holds a visible `aria-modal="true"` panel, at any size, or one that covers ≥ 90% of the screen above the Dispatch / Job mode bar (`data-app-bottom-chrome`) — holds the reference-counted iOS-safe lock in [`bodyScrollLock.ts`](../src/lib/bodyScrollLock.ts) (the class `scroll-locked` on `<html>`, whose rule in `index.css` pins `body { position: fixed; top: -scrollY }`; scrollbar-width compensation, exact scroll restore on the last release). With nothing open and no lock held, the sentinel clears any freeze left on the page. Stacked modals just work.

- **Writing a modal:** give the panel `role="dialog"` + `aria-modal="true"`: it's the explicit signal and the a11y-correct one, and CI fails a dim `inset: 0` backdrop with no declared panel (`npm run check:dialog-role`; `node scripts/codemods/dialog-role-sweep.mjs` tags it). A fixed, viewport-covering backdrop is detected either way. The backdrop pads its top by `var(--app-top-chrome, 0px)` and a `vh` panel height is `min(…, 100%)`, so the panel starts below an iPhone's status bar (`npm run check:status-bar`).
- **Opting a modal out** (let the page scroll behind it): `data-page-scroll="allow"` on the overlay (or any ancestor of the dialog).
- **Freezing without an overlay** (e.g. the roadmap's CSS fullscreen): `useBodyScrollLock(true)` — refcounted with the sentinel, so both coexist.
- Don't hand-roll `document.body.style.overflow = 'hidden'` — it doesn't hold on iOS Safari, and lint fails on it (`no-restricted-syntax` in `eslint.config.js`).


---

## Known Issues & Gotchas

### 1. RLS Policy Recursion
- **Issue**: Policies that query `public.users` can cause infinite recursion or performance issues
- **Solution**: Use `public.is_dev()` function instead of direct queries
- **Examples**: 
  - `is_dev()` is used in `email_templates` table policies
  - `is_dev()` is used in `people` table policies (for devs to read all entries)
  - All new policies should use `is_dev()` function pattern

### 2. Updating Functions Used by RLS Policies
- **Issue**: Cannot drop a function (e.g., `is_owner()`) if RLS policies depend on it
- **Solution**: When renaming functions used by policies:
  1. Create the new function first (e.g., `is_dev()`)
  2. Update all dependent policies to use the new function
  3. Then drop the old function
- **Example**: The `rename_owner_to_dev` migration demonstrates this pattern by:
  - Querying `pg_policy` to find all policies using `is_owner()`
  - Using `pg_get_expr()` to extract policy expressions
  - Replacing `is_owner()` with `is_dev()` in expressions
  - Dropping and recreating each policy with updated expressions
  - Finally dropping `is_owner()` after all dependencies are updated

### 3. RLS Policy Recursion Prevention
- **Issue**: RLS policies that query `public.users` directly can cause recursion or performance issues
- **Solution**: Use helper functions with `SECURITY DEFINER` instead of direct queries
- **Examples**:
  - `email_templates` table: Uses `is_dev()` function in all policies
  - `people` table: Devs can read all entries via `is_dev()` policy
  - `users` table: Uses `master_adopted_current_user()` function to check adoptions without recursion
- **Helper Functions**:
  - `public.is_dev()` - Checks if current user is dev (SECURITY DEFINER)
  - `public.master_adopted_current_user(master_user_id UUID)` - Checks if master adopted current user (SECURITY DEFINER)
- **Best Practice**: All policies should use helper functions instead of direct `EXISTS (SELECT 1 FROM public.users ...)` queries

### 4. Character Encoding in Workflow
- **Issue**: Special characters (↓, ·, …, ←, –) display as "?"
- **Solution**: Use Unicode escapes: `{"\u2193"}` or ASCII alternatives

### 5. Foreign Key Deletion Order
- **Issue**: Deleting parent records fails if children exist
- **Solution**: Always delete in dependency order:
  1. `step_subscriptions`
  2. `project_workflow_steps`
  3. `project_workflows`
  4. `projects`
  5. `customers`

### 6. Edge Function CORS
- **Issue**: Edge Functions can fail with CORS errors
- **Solution**: All Edge Functions explicitly set CORS headers:
  ```typescript
  headers: {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  }
  ```

### 7. Edge Function JWT Validation
- **Issue**: Gateway JWT validation can fail on GitHub Pages
- **Solution**: Use `verify_jwt: false` and validate internally:
  ```typescript
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
  // Extract token and validate
  const token = authHeader.replace(/^Bearer\s+/i, '')
  const { data: { user }, error } = await supabase.auth.getUser(token)
  ```

### 8. Environment Variables in Build
- **Issue**: Missing env vars cause runtime errors
- **Solution**: GitHub Actions workflow validates secrets before build
- **Note**: Values must be set in repository secrets

### 9. People Deduplication
- **Issue**: Same person appears twice if they exist in both `people` and `users`
- **Solution**: Filter `people` entries where `email` matches a `user.email`

### 10. Impersonation Session Storage
- **Issue**: Original session lost during impersonation (e.g. when reload occurs after Global Reload or new version)
- **Solution**: Store original session in `localStorage` before impersonating (persists across reloads)
- **Key**: `'impersonation_original'`

### 11. TypeScript Type Updates
- **Issue**: Database types can become out of sync
- **Solution**: Manually update `src/types/database.ts` when schema changes

### 12. RLS Policy for Assistant Step Updates
- **Issue**: Assistants getting 400 errors when updating workflow steps (especially when changing `assigned_to_name`)
- **Root Cause**: `WITH CHECK` clause in `project_workflow_steps` UPDATE policy was too restrictive - only allowed assistants to update steps where `assigned_to_name` matched their name, preventing assignment changes
- **Solution**: Updated `optimize_rls_for_master_sharing.sql` migration to include `can_access_project_via_workflow(workflow_id)` check in `WITH CHECK` clause, allowing assistants to update any step in workflows they can access (via adoption/sharing)
- **Migration**: `supabase/archive/optimize_rls_for_master_sharing.sql` (updated UPDATE policy)
- **Future**: Consider Supabase CLI type generation

### 13. Materials Price Book - Missing Prices in Expanded Row (RESOLVED 2026-02-04)
- **Was**: prices beyond Supabase's default 1,000-row limit were silently cut off when `loadParts()` fetched every part's prices in one query.
- **Fix**: per-part price loads (`Promise.all` + `.eq('part_id', …)`). Kept as a one-line reminder: unbounded cross-table fetches hit the 1,000-row default silently.

### 14. GitHub Pages MIME Types
- **Issue**: Module scripts fail with wrong MIME type
- **Solution**: `public/.nojekyll` prevents Jekyll from interfering
- **Note**: GitHub Pages must be configured to use "GitHub Actions" as source, not a branch

### 15. Refresh Token Errors
- **Issue**: Console errors for invalid refresh tokens on login screen
- **Solution**: Errors are handled gracefully in `useAuth` hook - invalid tokens are cleared automatically
- **Note**: These errors are harmless and indicate user needs to sign in again

### 16. Magic Link Authentication Handling
- **Issue**: Magic links from "imitate" feature redirect with tokens in URL hash but weren't being processed
- **Solution**: Added `AuthHandler` component in `App.tsx` that detects `type=magiclink` tokens in URL hash, sets session, and redirects to dashboard
- **Implementation**: Extracts `access_token` and `refresh_token` from hash, calls `supabase.auth.setSession()`, clears hash, and navigates
- **Files Modified**: `src/App.tsx` - Added AuthHandler component, `src/pages/Settings.tsx` - Fixed redirect URL construction

### 17. TypeScript Strict Mode
- **Issue**: TypeScript errors for potentially undefined values
- **Solution**: Always check for undefined before accessing array elements, use non-null assertions (`!`) when type narrowing guarantees existence
- **Common Patterns**:
  - Check array indices: `if (parts[index] && parts[index])`
  - Use destructuring with validation: `if (dateMatch && dateMatch[1] && dateMatch[2])`
  - Wrap function calls in arrow functions for event handlers: `onClick={() => openAddStep()}`

### 18. Current Stage Position Display
- **Issue**: Projects page showed invalid positions like "[16 / 13]" when using raw `sequence_order` values
- **Solution**: Calculate position by finding step's index in sorted list, then add 1 (1-indexed)
- **Implementation**: `Projects.tsx` sorts steps by `sequence_order` and finds index position instead of using raw value
- **Result**: Always shows correct position relative to total steps, regardless of sequence_order gaps or non-sequential values

### 19. Users Table RLS Recursion
- **Issue**: Policies on `users` table that query `users` or `master_assistants` (which queries `users`) cause infinite recursion errors
- **Solution**: Use `SECURITY DEFINER` functions to bypass RLS when checking relationships
- **Example**: `master_adopted_current_user()` function uses `SECURITY DEFINER` to check `master_assistants` without triggering RLS
- **Migration**: `supabase/archive/fix_users_rls_for_project_masters.sql`
- **Result**: Assistants can now see master information (name/email) when viewing projects without recursion errors
- **Master Sharing**: Similar pattern used for `master_shares` table - RLS policies check for sharing relationships without recursion

### 20. Line Items RLS Timeout
- **Issue**: Loading line items causes statement timeout errors (500 Internal Server Error)
- **Solution**: Created `can_access_project_via_step()` helper function to optimize RLS policies
- **Implementation**: Uses `SECURITY DEFINER` to bypass RLS, performs single optimized query
- **Migration**: `supabase/archive/optimize_workflow_step_line_items_rls.sql`
- **Result**: Line items load quickly without timeout errors

### 21. Step Actions RLS Errors
- **Issue**: Recording workflow actions causes 403 Forbidden or 500 Internal Server Error
- **Solution**: Created `can_access_step_for_action()` helper function to optimize RLS policies
- **Implementation**: Uses `SECURITY DEFINER` to bypass RLS, checks step access efficiently
- **Migration**: `supabase/archive/fix_project_workflow_step_actions_rls.sql`
- **Result**: Actions can be recorded successfully without errors

### 22. Workflow Data Persistence Issues
- **Issue**: Projections and workflow steps (cards) not persisting when navigating away and back to a project
  - Symptoms: Added projections/steps disappear on first navigation back, but appear on subsequent visits
  - Root Cause: Race condition where `workflow?.id` from React state was `null` during immediate save operations
- **Solution**: Modified `saveProjection`, `deleteProjection`, `saveStep`, `refreshSteps`, `createFromTemplate`, and `copyStep` to always obtain a valid `workflowId` by calling `ensureWorkflow(projectId)` if state is null (since v2.7838 `refreshSteps` reads through `findWorkflow`, which never makes one; since v2.7887 the saves read `workflow?.id` alone, see pattern 8)
- **Implementation**: All save/delete operations check for `workflow?.id`; until v2.7887 they fell back to `ensureWorkflow(projectId)` when it was missing
- **Files Modified**: `src/pages/Workflow.tsx`
- **Result**: Projections and steps now persist correctly on first navigation back

### 23. Concurrent Workflow Creation
- **Issue**: Multiple workflows being created for the same project, causing duplicate workflow entries
  - Symptoms: Console logs showing multiple "Created new workflow" messages for the same project
  - Root Cause: Race condition where multiple concurrent calls to `ensureWorkflow` could all pass the initial check before any stored their promise
- **Solution**: Implemented mutex pattern using `useRef` and placeholder promises
- **Implementation**: 
  - Added `ensureWorkflowPromises` ref to track pending calls per project
  - Creates and stores a placeholder promise immediately before executing async logic
  - Subsequent concurrent calls await the placeholder promise, serializing workflow creation
  - Added retry logic for insert errors to handle unique constraint violations gracefully
- **Files Modified**: `src/pages/Workflow.tsx`
- **Result**: Only one workflow is created per project, even with concurrent calls

### 24. Redundant loadSteps Calls
- **Issue**: Excessive `loadSteps` calls (7+ times) for the same workflow_id, causing performance issues
  - Symptoms: Console logs showing multiple redundant `loadSteps` calls on page load
  - Root Cause: `useEffect` with `workflow?.id` in dependency array re-running when workflow state updates
- **Solution**: Added ref tracking to prevent redundant loads
- **Implementation**:
  - Added `lastLoadedWorkflowId` ref to track which workflow_id has been loaded
  - `loadSteps` sets the ref after successful load
  - `useEffect` checks if we've already loaded for the workflow_id before calling `loadSteps`
  - `refreshSteps` resets tracking to force reload when explicitly called
  - Tracking resets when `projectId` changes (new project)
  - Added cleanup function to handle React Strict Mode properly
- **Files Modified**: `src/pages/Workflow.tsx`
- **Result**: Reduced to 1-2 `loadSteps` calls per page load, improving performance

### 25. TypeScript Type Errors: string | null vs string | undefined
- **Issue**: TypeScript build errors: `Type 'string | null' is not assignable to type 'string | undefined'`
  - Symptoms: Build fails with 7 type errors in `Workflow.tsx` when assigning `ensureWorkflow(projectId)` result
  - Root Cause: `ensureWorkflow` returns `Promise<string | null>`, but variables inferred from `workflow?.id` are typed as `string | undefined` (optional chaining returns `undefined`, not `null`)
- **Solution**: Explicitly type variables as `string | null` and use nullish coalescing operator
- **Implementation**:
  - Changed `let workflowId = workflow?.id` to `let workflowId: string | null = workflow?.id ?? null`
  - Applied to 7 locations: `useEffect`, `saveProjection`, `deleteProjection`, `refreshSteps`, `createFromTemplate`, `copyStep`, `saveStep`
  - Using `?? null` converts `undefined` to `null` to match `ensureWorkflow`'s return type
- **Files Modified**: `src/pages/Workflow.tsx`
- **Result**: TypeScript build succeeds, type safety maintained
- **Pattern**: When a function returns `string | null`, explicitly type variables that may receive its value as `string | null` rather than relying on inference


---

## Future Development Notes

### Planned Features (from conversation history)
- ✅ Email notifications for subscribed stages (fully implemented)
- ✅ Assistants can create and edit projects (fully implemented)
- Workflow step dependencies visualization
- Export/import templates
- Project archiving (beyond status changes)

### Technical Debt
1. **Type Generation**: ✅ Resolved — `src/types/database.ts` is generated via `npm run gen-types:local` / `gen-types:linked` (Supabase CLI)
2. **Error Handling**: Some errors are only logged to console
   - **Solution**: Centralized error handling/toast system
3. **Styling**: Inline styles make maintenance difficult
   - **Solution**: Consider CSS modules or Tailwind
4. **Testing**: ~6,950 `*.test.ts(x)` files run via vitest (`npm test`), every run pointed at a stand-in Supabase address by `test.env` in `vite.config.ts` so an unmocked call never reaches the live database (v2.7018); repo convention is to extract logic into pure `.ts` kernels with unit tests as the primary pattern, plus ~2,230 component render smokes (`*.render.test.tsx`, jsdom + `renderWithProviders` from `src/test/renderSmokeMocks.tsx`)
5. **Edge Function Error Messages**: Inconsistent error format
   - **Solution**: Standardize error response format
6. **Layers**: a file under `src/lib`, `src/utils`, `src/types`, `src/constants` or `src/content` imports nothing from the hooks, contexts, components or pages above it, a type included, a hook nothing from the components or pages, and since v2.8867 a component or a context nothing from the pages, the tests or a file straight under `src`, because the type check is cut into programs by layer (`npm run check:layers` fails a PR on a new import that reaches up, against `scripts/layers-allowed.txt`, which is empty since 2026-11-29 and held empty by `src/lib/layers.test.ts`). Punch list #434 built it in steps: v2.8749 drew the rule and its list, v2.8757 moved `UserRole` under `src/types`, and v2.8788, v2.8793, v2.8804 and v2.8814 gave the lowest layer's 86 upward reads of types and values a home under `src/lib` (the upper file exports each again, so no caller changed), leaving 54 rows, all the hooks', which #10333 mended on 2026-11-29 (what a hook read of a component got a home under `src/lib`, two hooks moved to `src/hooks`, and the four hooks that draw a component moved beside it), so the list is empty. v2.8867 turned the last three imports that left the components for a page or for `src/content` round (`UserRow` and `Person` now live in `src/lib/jobs/jobsPageRows.ts`, and Settings → Release notes takes its notes as a prop), and the check's third rule starts with no row on the list.

### Database Considerations
- **Indexes**: Review query patterns and add indexes for performance
- **Archiving**: Implemented — `deleted_records` archives deletes with restore RPCs (six migrations 2026-07-16/17: `20260716120000_deleted_records_archive.sql` through `20260717210000_deleted_records_archive_people.sql`); see the Deleted-records section under Key Features
- **Audit Trail**: Partially implemented — `deleted_records` (who deleted what, when, with payload), `bulk_deletion_alerts` (`20260717120000`), `claim_dev_attempts` (claim-dev attempt audit, `20260717150000`), and `bid_changes` (every value entered on a bid, who and when, `20261007040000`; read by the bid's History window since v2.4948, `list_bid_history`); plus the long-standing `project_workflow_step_actions` action history

### Security Considerations
- **Admin Code**: DEV_PROMOTION_CODE Supabase secret (claim-dev Edge Function) — break-glass only since `20260717150000_claim_dev_break_glass.sql` (refused while a usable dev exists; audited)
- **Rate Limiting**: No rate limiting on Edge Functions
- **Input Validation**: Some user inputs not validated (e.g., email format)
- **SQL Injection**: RLS policies use parameterized queries (safe), but be cautious with dynamic SQL

### Performance Optimizations
- **Data Fetching**: Some pages fetch all data upfront (consider pagination)
- **Real-time**: Supabase Realtime used across the app; **v2.454** reduced REST storms from **`postgres_changes`** on busy surfaces — **`useDocumentVisibility`** ([`src/hooks/useDocumentVisibility.ts`](../src/hooks/useDocumentVisibility.ts)); debounced **`financialRefreshKey`** for Dashboard financial pins ([`Dashboard.tsx`](../src/pages/Dashboard.tsx)); **`clock_sessions`** filters **`user_id=in.(…)`** + debounce on team strip ([`useDashboardMyTeamSectionState.ts`](../src/hooks/useDashboardMyTeamSectionState.ts)), debounced + optional filter on People Hours ([`People.tsx`](../src/pages/People.tsx)), visibility-gated Mercury refetch ([`Banking.tsx`](../src/pages/Banking.tsx)). See **`RECENT_FEATURES.md`** **v2.454**. Earlier summary: `people_hours`, `clock_sessions`, `user_pinned_tabs`, `force-reload`.
- **Caching**: No client-side caching (consider React Query)

---

## Quick Reference

### User Roles (9 — see [ACCESS_CONTROL.md](./ACCESS_CONTROL.md) for the authoritative matrix)
- **dev**: Full access, user management, templates
- **master_technician** (labelled *Leader* since v2.2976): Create/manage projects, customers, workflows
- **assistant**: Create/edit projects, view/update workflows (assigned stages only), full access to Bids
- **subcontractor**: Dashboard and Calendar only
- **estimator**: Bids + Materials focused; no Customers/Projects/People; the money of the jobs they sold, as one of the job's people (v2.5646)
- **primary**: Materials, Jobs Reports (the reports of the jobs they are the account manager or listed superintendent of, and their own, v2.7906), bid documents (RFI/CO/Lien Release); the paid verbs (v2.5655) and the other money verbs, money reads, test papers and job photos on their own jobs only (v2.7921–v2.7936), and none of the money desks (v2.7931)
- **superintendent**: Runs assigned projects; manages subs; no People page
- **helpers**: Subcontractor-like field role (`helpers_service_type_ids` scoping)
- **controller**: Assistant-like plus dev-level financial visibility (Payroll, wages)

### Key Routes
- `/map` - Staff map of job/bid/estimate addresses (**dev**, **master**, **assistant**, **estimator**; desktop **pin** / mobile **gear** per [`Layout.tsx`](../src/components/Layout.tsx); **Geoman** area filter + table **Filter**; **Debug** → **Review geocodes**; **`address_geocodes`**; chunked **`geocode-address-batch`** for cold addresses; see **Key Features** §16)
- `/dashboard` - User dashboard
- `/customers` - Customer list
- `/projects` - Project list
- `/workflows/:projectId` - Workflow management
- `/people` - People page: six group tabs (People, Pay, Paperwork, Fleet & Housing, Review, Feedback) each with a row of views (v2.2811); `?tab=<view key>` (e.g. `hours`, `pay_stubs`, `contracts`, `person`, dev `feedback`) addresses a view directly
- `/jobs` - Jobs (Reports, Stages, Team Labor, Subs [Pay / Work / Ledger], Crew P&L, Parts, Job Summary, Inspections tabs; `?tab=work_orders` / `?tab=sub_sheet_ledger` still land on Subs, and `?tab=billing` lands on Stages since the Billing tab left in v2.8698)
- `/accounts-receivable` - AR view sharing the Jobs list cache; `?check=<deposit id>` opens that deposit or a returned check's case (v2.4325); a deposit's pane leads with **They said they paid** when a customer's live claim fits it (v2.5650, `claimFitsDeposit` in `lib/jobs/paidClaims.ts` over `list_paid_claims`, the job's open bills under it as the payer's rows) Since v2.6015 a **Retainage held** band under the window's header lists the retainage GCs hold back on our trade jobs, one line per job with a door to the job (`ArRetainageHeld.tsx` over `lib/ar/retainageHeld.ts`, punch list #165).
- `/legal-desk` - the Legal desk as a page (punch list #182, v2.5894): every Collections account the way the firm would receive it, `?account=<payer key>`, `&tab=narrative|account|paper|evidence|firm|timeline|themes|communications` (`communications` a dev's eighth since v2.9767, `themes` the **By theme** tab, a dev's seventh since v2.6588, once a theme stands on the catalog; the Account tab opens with **The claim** since v2.6679, punch list #171 — the open bills and the retainage held filled in, the office's typed lines under them, `LegalClaimTable.tsx` over `lib/legal/legalClaimLines.ts` and `legal_matter_claim_lines`), `&view=map|actions` (**Actions** since v2.9824, every open planned step across the matters), and with the Evidence tab `&doc=<id>` for the row to land on (v2.6166); `/jobs?tab=stages&legal=…` and `&legalTab=` redirect here; the collections roles (`canManageCollections`). The firm's window (its name in the header, `LegalFirmWindow`) opens on **Where the firm covers** since v2.6195 (punch list #222, PR 1): the county map with that firm lit, a row per county with its cases and dollars, *Show on the desk map ›*, and the bridge nudge while no county is colored; its details and Click's particulars fold to one line each. Since v2.6221 (PR 2) a dev extends the firm's counties there in place (`LegalFirmCoverage`: *Extend coverage…*, *Add by area*, the warning when the first save ends the default), saving through the Settings picker's own write (`saveCountyChanges`). Since v2.6227 (PR 3) two firms may share a county with one first call: the held county asks three ways (`LegalCountyHeldSheet`), a shared county draws striped, the header offers the sharing firm as a switch and the release sheet lists every firm that could take it (`LegalReleaseFirmChooser`), and every save goes through `legal_save_county_coverage`. Since v2.6233 (PR 4) *Hand off counties…* moves chosen counties to another firm or a new one (`LegalFirmHandOffSheet`, `legal_hand_off_counties`) and **Retire this firm** is the window's last section (`legal_retire_firm`); Replace stays only for a firm that covers no county Since v2.6705 (punch list #174) the Account tab also keeps the **people on the matter** under Contacts — seeded from the record with one press, each with a role and a use for letters (letters · copies · never, with the reason) — and the final demand letter picks its To from them.
- `/schedule-dispatch` - Schedule Dispatch hub / job-week grids
- `/banking` - Mercury banking (sorting, attributions)
- `/quickfill` - Quickfill daily-review sections
- `/moneyfill` - Moneyfill financial queues (dev, the owner and the controller; v2.1378)
- `/calendar` - Calendar view
- `/materials` - Materials management (price book, templates, purchase orders)
- `/estimates` (+ `/estimates/:id`) - Customer estimates
- `/documents` - Documents page
- `/duplicates` - Duplicate materials cleanup (the estimators and a dev)
- `/bids` - Bids management (bid board, counts, takeoffs, cover letter, submission & followup)
- `/prospects` - Prospects (Customers pipeline + Team hiring board)
- `/checklist` - Checklist (Today, History, Review, Manage) — the daily list
- `/roadmap` - Roadmap (Goals strip + Map / Plan / Timeline; v2.2916 — was the Checklist page's Roadmap tab; dev / master / assistant-like / primary via `canOpenRoadmap`; its door is the gear menu's row above Partnerships since v2.6258)
- `/punch-list` - Punch list (v2.3558 — the `to-dos/` board in the app: rows from the `virtual:punch-list` module, rendered at build time from `to-dos/` by `todoBoardPlugin` (v2.3623; `npm run check:todos` in CI, which since v2.8171 also refuses a card that opens one front-matter key twice, `repeatedFrontMatterKeys` in `lib/todos/todoBoard.ts`); mock-ups served at `/to-dos/…` by `todoMockupsPlugin` (a card's pictures page is not one since v2.8592, `mockupsFor`, and draws as its own **pictures** chip, `linkChips`); every row opens with the to-do's `number:` — required, unique, never reused, `#n<N>` anchors the row (v2.3708); dev / master via `canOpenPunchList`; the door is the Punch list chip under the Settings rail's search box, v2.4041 — it left the gear menu and the phone dock's More sheet then; since v2.6618 the board opens with a **Shortlist** — every open card by group, smallest first, the letter read from each card's `size` by `lib/todos/punchListShortlist.ts` (`PunchListShortlist.tsx`, `#shortlist`, Hide / Show remembered per device), and `npm run shortlist` prints the same list as markdown; since v2.8547 **In the merge queue** opens the page (`PunchListQueue.tsx`, `#queue`, rules in `lib/todos/punchListQueue.ts`: the `ship-pace` row Settings → How fast a change ships reads, drawn as a line of places, states (a chip, since v2.8550, from each entry's `state` as `ship-pace` reads it; a row written before that draws no State column), waits and what is left, with the day's merges and the merges an hour; a dev's opening asks for one fresh read on a row over five minutes old; Hide / Show remembered per device); since v2.7128 a **Burndown** sits above the Shortlist — the open cards hour by hour with two projections, what came in and closed in waves and each group's drain, from `lib/todos/punchListHistoryData.ts` as the build loads it, every change of `to-dos/` on main replayed from git by `todoHistoryPlugin` over `scripts/todos/readTodoHistory.ts`, with the rules in `lib/todos/punchListHistory.ts` (`PunchListBurndown.tsx`, `#burndown`, Hide / Show and the stretch picked remembered per device, the folded line and the sentences saying which way the list is going and by how much a day; `deploy.yml` checks the whole history out for it); since v2.7150 a **View** choice — **By group**, the page as it was, or **By number**, every card in one flat list by its number, the highest first, one press flipping it to the oldest first, a row opening the card as the groups draw it (`PunchListByNumber.tsx` over `lib/todos/punchListByNumber.ts`; `?view=number`, `&order=oldest`, the last press remembered per device and the address winning over it); since v2.7263 a **search field** beside the View choice narrows the cards as the person types in every view, Waiting on me included since v2.8521 — the number, the name, the summary, the Next line, the shipped versions and the group's name, folded by `lib/todos/punchListSearch.ts` — composing with the Show filters, the mock-up toggle and the group chips, `?q=` in the address and not on the device, × or Escape clearing it, and the empty state naming the search with Clear the search; since v2.8199 a **checkbox** beside every card in both views means *I am working on this* — the person's own row in `punch_list_ticks` by card number, shown only while the card is in the section it was ticked in, so a card that changes section loses its tick, with a **Working on** pill that counts the ticks and narrows to them (`PunchListTick.tsx`, `usePunchListTicks.ts` over `lib/todos/punchListTicks.ts`); since v2.8226 a tick is a **claim** every dev and master reads — a line under the card's name says who is working on it and how long ago the last update was, a claim goes quiet 12 hours after the newest of the tick, a **Still on it** press and the card file's last change on main (shipped with the build as `history.touched` by `scripts/todos/readTodoHistory.ts`), a quiet card reads as free to pick up, its claimer's own tick is wiped since v2.8441 (their own page deletes the row and the card says *Your tick was cleared after 12 quiet hours* for that visit; kept, marked as gone quiet with **Still on it**, from v2.8226 until then), and two people may hold one card (`PunchListClaim.tsx` over `lib/todos/punchListClaims.ts`); a third view since v2.8521, **Waiting on me** (punch list #438, `?view=waiting`, where a reader with a question of their own lands): the cards that carry an `ask:`, the question first with its kind, a lead picture beside the card (`pictures-lead.webp`, or `pictures-today.webp` with `pictures-if-built.webp`), and one answer control, **Go ahead**, **Change**, **Not now**, saved in `punch_list_picks` with the question it answers and drawn on the card's own row in the other two views too (`PunchListWaiting.tsx` and `PunchListAnswer.tsx` over `lib/todos/punchListWaiting.ts` and `punchListAsk.ts`); since v2.8528 a row whose card cites a version shipped after its pictures were drawn says *The screen changed after these were drawn* (`picturesAreStale`), and `npm run todo:pictures -- <number>` draws a card's pictures again; since v2.9256 the page opens under the Bridge's row of tabs with **The Punch list** lit, the way back to the Bridge, and the open tab is its one top heading in place of the large name, `BridgeSisterTabs.tsx`, the Glossary's *Sister pages*; since v2.9370 a card's own address, `/punch-list#n<N>` or `#card-<slug>`, brings its row into view (`cardAnchorFromHash` in `lib/todos/punchListByNumber.ts`), and the waiting view gives way to the groups for it unless the address says `view=waiting`, `viewForCardAddress`; since v2.9799 **Question changed** sits beside the answer buttons when the saved answer was given to earlier words; since v2.9811 By number offers **Jump to #N** when a card's whole number is typed)
- `/tally` - Job parts tally (every role; its doors are the Job Parts Tally chip under the Settings rail's search box — off the gear menu since v2.4061 — and the Dashboard's wrench square)
- `/help` - Help guides
- `/templates` - Template management (the owner or a dev)
- `/settings` - User management (dev) and password change (all users)
- Public/entry routes: `/accept-invite`, `/task`, `/estimate/accept` (and `/e/:code`, the estimate text's short link read from the path, v2.6678), `/contract/accept`, `/contract/code` (the page a signing code opens, v2.9073) and `/g/s/:token` (the same page at the short address a code is drawn with, v2.9162), `/rate` (the customer's review, v2.5876; its Google ask and better question v2.5934) and `/ph/:link` (a link to a few of a job's photos, v2.9566, answered by `photo-share`; handed out as `my.clickplumbing.com/ph/<link>` since v2.9600)
- The Away page (`pages/Away.tsx`, v2.6587, punch list #256 PR 8) has no route: `App`'s `ArchivedCallerGate` draws it in place of every provider and route for a signed-in teammate who left with an Away note on (the seal's `PT403` on the role read), whatever path they typed; the office writes the note from the archived desk's **Leave a note…** or End employment's footer, through the `away-note` function; since v2.6723 People → Users lists such a teammate under **Away** above Archived, one roster row (`UsersTabAwayGroup`, v2.6863) with the day they left, the day back, the note's first line, **See what they see** (the page itself as a look for the office, `AwayPreviewModal` over the page's own `AwayPageView`, v2.6846) and, in its ⋯ menu, **Edit the note…** and **Bring back…** (`lib/people/awaySection.ts`), and the desk header reads *· away* ([GLOSSARY.md](./GLOSSARY.md) → *Away note*)
- Full route list: [`src/App.tsx`](../src/App.tsx)

### Environment Variables
- `VITE_SUPABASE_URL` - Supabase project URL
- `VITE_SUPABASE_ANON_KEY` - Supabase anon key
- `RESEND_API_KEY` - Resend API key (set as Supabase secret for Edge Functions)

### Edge Functions
There are **~210** Edge Functions in `supabase/functions/` (213 function folders on 2026-12-17; `npm run check:edge-drift` counts them, and `npm run check:edge-bundles` links every one on each PR and holds its upload under 4.5 MB, v2.7256) — see [EDGE_FUNCTIONS.md](./EDGE_FUNCTIONS.md) for the full annotated reference (an inline list here goes stale). Frequently referenced examples:
- `create-user` - Manually create user; **role** must be one of the 9 valid roles: `dev`, `master_technician`, `assistant`, `subcontractor`, `helpers`, `estimator`, `primary`, `superintendent`, `controller`
- `invite-user`, `archive-user`, `restore-user`, `set-user-password`, `login-as-user` - Account lifecycle
- `claim-dev` - Break-glass dev promotion (audited; see Security Considerations)
- `send-workflow-notification`, `test-email` - Email

### Database Enums
- `user_role` (9 active values): `'dev' | 'master_technician' | 'assistant' | 'subcontractor' | 'estimator' | 'primary' | 'superintendent' | 'helpers' | 'controller'` (legacy `'owner'`/`'master'` values remain in the enum but are unused)
- `project_status`: `'awaiting_start' | 'active' | 'completed' | 'on_hold'`
- `workflow_status`: `'draft' | 'active' | 'completed'`
- `step_status`: `'pending' | 'in_progress' | 'completed' | 'rejected' | 'approved'`
- `step_type`: `'delivery' | 'count' | 'work' | 'inspection' | 'billing' | null`
- `people.kind` (check constraint, not a separate enum type): includes `assistant`, `master_technician`, `sub`, `estimator`, `dev`, `primary`, `superintendent`, `helper`

---

## Getting Started for New Developers

1. **Clone repository**
2. **Set up Supabase**:
   - Create Supabase project
   - Run migrations (via MCP or Supabase CLI)
   - Set up Edge Functions
   - Configure RLS policies
3. **Set up local environment**:
   - Create `.env` with Supabase credentials
   - Run `npm install`
   - Run `npm run dev`
4. **Create first user**:
   - Sign up via UI
  - In Supabase dashboard, manually set role to `'dev'` OR
  - Use Settings page to enter promotion code (configured in Supabase secrets)
5. **Explore features**:
   - Create customer
   - Create project
   - Add workflow steps
   - Assign people
   - Test role restrictions

---

## Contact & Support

For questions or issues:
1. Check this documentation
2. Review conversation history in agent transcripts
3. Check Supabase logs via MCP: `mcp_supabase_get_logs`
4. Review RLS policies via Supabase dashboard

**Legal Desk workspace** (v2.9940).
In Private mail, archive owners check overdue scans, access failures and possible matches. Open Communications to enable a job and mailbox pair, review saved records, link archives or import external case history.

The Legal Desk page groups Case, Records and Analysis and retains Classic layout.
An unqualified case opens Overview.
Use tab=account for the ledger.
Job filters affect Paper, private searches and field records.
Case totals and shared records retain their scope.
Print preview, packet history and agreed allocations reuse Sent copies and invoice controls.

**Claim jobs** (v2.9928).
**Find jobs** starts a review from a job number, name or address.
**Manage jobs** under **Account** previews and confirms jobs for the same payer.
The saved set replaces automatic grouping on this desk until edited again.
Job badges connect invoices to Timeline.

**Restricted matter communications** (v2.9767, v2.9923).
An active developer can preview one job and start a private archive from Communications on an open account.
A new account starts Under review, visible to Legal Desk staff.
An existing account keeps its stage, including In house or With the firm.
Only the active developer who owns the archive with current job and source permissions can collect, search and file private copies.
A stage change never shares archived messages or private exhibits with the firm, the job or other staff.
Closure blocks access and preserves the records.
See [matter review](dev-mcp/MATTER_REVIEW.md).
