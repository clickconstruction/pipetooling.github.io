---
name: "A builder makes the paper a site asks for"
number: 451
group: ready
status: asked 2026-11-28 · read in the code the same day, in run 9 · the owner's answer the same day, *Picks stand*, to test secrecy on a site with a hand-written paper now and open this card to connect the builder later · the owner's call the same day, *Yes, build it now*, for join 1 as a window inside the secrecy panel · the train of three is built: the kernel v2.8806, the window over the site's panel v2.8807, the same window from Settings v2.8808 with the mock-up page · not yet seen live · the owner's answer 2026-11-29 on a paper no attorney has read: *no never refuse a paper no attorney has read*
summary: >
  Secrecy on a site asks our own people to sign one paper before a job there opens. The Turn on panel
  takes a paper written by hand in the Contract library, as plain words, a link or a form. The owner
  expects to build that paper in a builder. The app has two builders and neither feeds the panel: a
  paper built from settings is set one job at a time and a site refuses it, and the Document builder's
  Sub NDA is a look-only walk that holds no agreement text. This card joins one of them to a site.
next: One sitting on ZZ Test rows, under *How to verify*. It waits on a dev's sign-in, since it writes a library entry.
size: M as a train of three for the first join (S · S · S); the second join is L with a migration
blocker: none
opinion: build — the smaller join is client only and stands on what the Contract library and the clause kernel already do
---

# A builder makes the paper a site asks for (#451)

The mock-up page is `site-paper-from-a-builder-mockup.html`, beside this card. It was drawn from the built window. Every name here is made up, and no clause wording goes in the repo.

## The ask

2026-11-28, on turning secrecy on for a real site: "if there is no NDA agreed on, then we need to use the NDA builder to build one. And we need to make sure that works too. And it's smooth for a dev setting it up or a controller setting it up."

## What was found

Read in the code on `main` on 2026-11-28. Check each again on the day.

- **Secrecy on a site** is card #439 (`to-dos/site-nda-for-vendors/README.md`). Its Turn on panel lists the Contract library's papers under **The paper our own people sign** (`src/components/jobs/SiteSecrecy.tsx`, `secrecyPapers` in `src/lib/addresses/siteSecrecy.ts`).
- **A paper built from settings is left out of that list**, and the database refuses one: *… is built from settings, which are set a job at a time. Pick a paper of plain words for a site.* (`site_secrecy_turn_on`, `supabase/migrations/20261127052337_site_secrecy.sql`). This is the Sub NDA builder of card #389 (`to-dos/sub-nda-builder/README.md`): a Contract library entry with a settings list, put together from clauses for one job's picks.
- **The Document builder's Sub NDA** (cards #404 and #416) writes its own table, `document_builders`. It is a dev's alone. Card #416 says it holds no clause wording, and card #389 says of the two: *Nothing joins them yet.*
- **What works today:** a paper written by hand. People → Contracts or Documents → Agreements, **Contract library**, **Add Contract**, a name and a body, **Save**. A dev and a controller can both do it. The panel opens that window in place once PR #10164 is on `main`.

So the sentence in the ask names a road that does not exist. The owner was told on 2026-11-28 and answered *Picks stand* to: *test with a hand-written paper in the Contract library now, and open a card to connect the builder later.*

## The two joins

| | Join 1: keep a built paper's words as a plain paper | Join 2: a site takes a paper built from settings |
|---|---|---|
| What a person does | In the builder of card #389, sets the levels, reads the paper as it comes out, and presses **Keep these words as a paper**. A new Contract library entry holds those words. The site's panel lists it like any paper. | In the site's panel, picks the built paper. The settings walk opens for the site. The site keeps its picks, and every job there carries them. |
| What a site signs | One fixed wording, as it stood on the day it was kept | The clauses for the site's picks, read from the library each time someone opens the paper |
| A later change of a clause | Does not reach the site. That is the rule a site already follows: it keeps the words it had the day it went on. | Reaches the site, as a new version. Everyone signs again. |
| What a GC can be shown | Nothing new. A plain paper is not on a GC's page. | The site's levels in plain words, as a job's are today |
| The attorney's read | The mark stays on the built paper. The kept paper says which revision it was made from. | The rule that held a real job to a read revision would have held a real site too. The owner lifted it for a warning on 2026-11-29. |
| Spanish | A kept paper is plain words, read in English alone. A second kept paper would be needed for Spanish. | The clauses carry their Spanish, as a job's built paper does |
| Migration | None | One: the site's row keeps picks, typed words, a basis and a revision, and the turn-on and the sync write them onto each job's row |
| Size | M as three PRs (S · S · S) | L (M the ground with its bed · M the panel and the walk for a site · S the guide and the docs) |
| Who can do it | Whoever sets a paper's settings today: a dev, the owner, a controller | The same, and it reaches a site only through the office's four roles |

**The call, 2026-11-28: join 1.** The owner answered *Yes, build it now* to: *Build the fixed-wording builder press now, as a window inside the secrecy panel?* A site wants one wording that does not move under the people who signed it, and the site's own rule already says so. It is client only. Join 2 is worth its migration only if a site's levels must differ from site to site and be shown to a GC.

**Join 2 may not be wanted.** [Card #457](secrecy-three-papers.md) plans a site's paper as a fixed paper already in the library, and asks the owner whether join 2 is dropped. Asked 2026-11-30 and not answered.

**Not a join:** a press in the Document builder tab that writes its Sub NDA into the library. That builder has no field for an agreement's own sections, so there is nothing to write.

## Where it plugs in

- `src/lib/contracts/assemble.ts` puts a built paper together from its clauses for a set of picks. The settings page's preview and the sample already read it.
- `src/components/settings/SettingsClausesTab.tsx` is the builder's own screen, Settings → Contracts and clauses, where the preview is drawn for any mix.
- `src/components/contracts/ContractBookModal.tsx` adds a library entry by a plain insert, under the table's own policies, which let a dev, the owner, an assistant and a controller write.
- `src/lib/jobs/jobPapers.ts`, `pickablePapers`: a kept paper is plain words with no settings list, so the site's panel and a job's **Add a paper** list it with no change.
- New for join 1: a kernel that turns an assembled paper into a library entry's fields, a name that says where it came from, and the press with its window.

## The plan, join 1

The owner's words for it: a user marks a project as secret, and if there is no NDA "to that level that's already been approved, they can make one then and there in a modal with the NDA builder".

Two things changed from the first plan on the day of the call.

- **A window in place, not a trip to Settings.** The builder's walk and its preview open in a window over the site's panel. On a keep the window closes and the panel shows the kept paper, picked.
- **Approved, at that level.** The kept paper's line says which built paper and revision it came from, the level, and whether an attorney has read that revision. A person sees that before keeping and before picking. A paper already kept at the level is offered first, the ones an attorney read on top.

The window does not refuse a paper no attorney has read, and the panel never holds the Turn on press for one. Asked on 2026-11-29 *Should a real site be refused a paper no attorney has read?*, the owner answered: "no never refuse a paper no attorney has read". The window and the panel say whether it was read, in green or in amber, and that is all.

One PR at a time, each with its release note, fragment and guide.

| # | PR | What a person can do after it | Size |
|---|---|---|---|
| 1 | The kernel, v2.8806 | Nothing on a screen. Pure functions take a built paper, its picks and its typed words, and answer the entry to keep: a name such as *Job Secrecy Agreement, Elevated, kept Nov 28*, the body, and a line that says which paper and revision it was made from, at which level, and whether an attorney read it. They also find the papers already kept at a level. Tests with made-up clauses. | S |
| 2 | The window over the site's panel, v2.8807 | In the Turn on panel, **Build one from settings** opens the walk in a window: the level, the topics, the words for this site, the line, **Read the words**, and **Keep these words as a paper**. A blank the mix needs holds the press and is named, with its door. The window closes on a keep and the panel lists the kept paper, picked. Each kept paper's row in the panel says its level and whether an attorney read it. The guide says the whole road. | S |
| 3 | The same window from Settings, v2.8808 | On a built paper's card in Settings → Contracts and clauses, **Keep its words as a paper** opens the same window on that paper. The mock-up page beside this card is drawn from the built window. | S |

## Where the mark is kept

A kept paper is a Contract library entry of plain words. The entry's tags say where the words came from: the built paper, its revision, the level and the language. The read mark stays on the built paper, so a kept paper reads as *read by an attorney* only while the built paper's read revision is the one it was kept from. No migration.

## How to verify

- Kernels first, with made-up names and placeholder words. No clause wording in a test.
- On the live site, ZZ Test rows only: a ZZ Test built paper with two topics, kept as *ZZ Test kept paper*, then picked in the panel of *ZZ Test development* and turned on and off in one sitting. The run-9 sheet for card #439 has the turn-on's own steps (`nda-439-live-test-run9.md`, kept outside the repo).
- At 375 px and 1200 px, in light and in dark.
- Before a real site: the office reads the kept paper's line, which names the revision and says whether an attorney read it. Nothing holds the press for it.
