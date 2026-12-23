# Development Process

A lightweight, doc-driven cycle adapted from the BMAD method (agentic planning
+ context-engineered, story-by-story development), tailored for this repo and
its offline-first requirement.

## Why this shape

The app must run standalone offline and sync to a backend when connectivity
returns (automatically, with a retry action on failure). That's an architectural
concern, not a feature — so architecture (SDD) is written and agreed
*before* implementation, and every story that touches data is checked against
an explicit offline/sync gate rather than trusting it to come up naturally in
code review.

## Engineering principles (must)

- **YAGNI** — build what the current story needs, not what a future one
  might. No speculative abstractions or config for hypothetical cases.
- **KISS** — the simplest design that satisfies the acceptance criteria
  wins. Cleverness is a cost, not a feature.
- **SOLID** — applied pragmatically, not dogmatically: single-responsibility
  modules, depend on abstractions at real seams (not imagined ones), avoid
  God objects.
- **TDD** — tests are written before the implementation, per story:
  1. Write a failing test that encodes an acceptance criterion.
  2. Write the minimum code to pass it.
  3. Refactor with tests green.
  Repeat per acceptance criterion. A story with no failing-first test for
  its behavior isn't done, it's untested.

## Phases

### 1. Planning

- **PRD** (`docs/prd.md`) — what we're building: goals, users, functional and
  non-functional requirements (including offline/sync expectations), scope
  boundaries, success criteria. Authored collaboratively with the user, not
  assumed.
- **Architecture / SDD** (`docs/architecture.md`) — how it's built: client
  architecture, local data layer, sync engine and conflict-resolution
  strategy, backend API contracts, security, deployment. Written once the PRD
  is stable enough to design against; revised as needed.

Both are living documents. A change significant enough to alter scope or
architecture gets reflected here before (or alongside) the code that
implements it.

### 2. Breakdown

- PRD is sharded into **epics** (`docs/epics/`) — coherent chunks of product
  scope.
- Each epic is sharded into **stories** (`docs/stories/`) — the unit of
  implementation. Use `docs/templates/story-template.md`. A story must carry
  enough context (linked PRD/architecture sections, acceptance criteria) that
  implementation doesn't require re-deriving intent from scratch.

### 3. Implementation loop (per story)

One story in flight at a time per feature line. Stories should be small
enough to implement and verify in one sitting — a "logical medium" unit of
work, not a multi-feature dump and not a one-line triviality split out for
its own sake.

1. **Draft → Ready**: fill in the story's Acceptance Criteria, Offline/Sync
   Behavior, and Test Plan.
2. **TDD**: write the failing test(s) for the first acceptance criterion,
   confirm it fails, then implement to green. Repeat per criterion. Status →
   `In Progress`.
3. **Sandbox + real verification** — not optional, and not "it should work":
   - Run the app in a sandbox environment and exercise the story's flow for
     real.
   - If the story touches UI, drive the actual UI (browser/emulator) and
     capture screenshots proving the feature works — golden path *and* the
     edge cases the story calls out. Attach/link the screenshots in the
     story's QA notes. A UI story isn't done on the strength of passing unit
     tests alone.
4. **Self-review** against:
   - `docs/checklists/definition-of-done.md` (always)
   - `docs/checklists/offline-sync-checklist.md` (if the story touches local
     storage, sync, network-state handling, or conflict resolution)
5. **Update docs live** — as decisions get made or scope shifts during
   implementation, update `docs/prd.md` / `docs/architecture.md` / the story
   file *in the same working session*, not as cleanup afterward. The docs
   should never lag behind what was actually decided or built.
6. **Commit** following the git conventions below — but **never ahead of an
   unanswered question** (one exception: a
   draft mockup or draft story on a work branch, `AGENTS.md`). If the change depends on something the owner has
   been asked and has not answered yet, it stays in the working tree until
   the answer arrives.

   A commit made on a guess is not neutral. Its message states reasoning
   that was wrong the moment it was written, and the record then has to be
   fixed by amending, rebasing or reverting — all of which either rewrite
   history or leave a misleading trail through it. Waiting costs a working
   tree that stays dirty for a while; guessing costs a rewrite plus a
   commit whose stated *why* was never true. The same applies to pushing,
   which is downstream of this: an open question blocks the commit, and the
   commit is what the push was waiting for.
7. **Push** — work branches (`feature/`, `fix/`, `docs/`, `chore/`) are pushed
   without asking and recorded on the dashboard; any other push needs an
   explicit yes (`AGENTS.md`, Security gates). CI must be green on the PR. A
   PR's CI does not run e2e (see `AGENTS.md`, Development process).

   The dashboard `pushes` card (see "The pushes card" below)
   carries the evidence and the next step:
   - **UI change:** the mockup, the real page on `dev` before the change
     and the real page at the head after it, each with a caption. Take
     before and after with the same viewport, text size and data.
   - **Logic change:** a flow before and a flow after (mermaid or a
     picture).
   - **Docs only:** `kind: docs`; a slot with nothing to show says why.
   - **Next step at each stage:** `next_step` names the condition for the
     next stage, who does it and who it waits on now — for example
     working → review ("CI green and brief sent · dev team · CI"), review →
     ready ("independent review passes on the head · reviewer"), ready →
     merged ("owner's yes / owner says merge · owner"). Keep it current as
     the stage moves; the story's `เงื่อนไขไปขั้นถัดไป` line says the same.
8. **Independent code review**: a separate agent/session from the one that
   implemented the story reviews the diff — correctness, test coverage,
   YAGNI/KISS/SOLID adherence, and whether the offline/sync gate was
   actually satisfied (not just checked off). Use
   `docs/checklists/code-review-checklist.md`. Findings get addressed or
   explicitly deferred with reasoning in the story file — not silently
   dropped.
9. **Status → `Review` → `Done`** once CI is green, code review is resolved,
   screenshots/verification are attached where applicable, and docs are
   current. The PR that does the work updates the story: tick the AC it meets
   and set `Status:`; a PR that finishes the story sets `Done` itself, before
   review, so it takes effect on merge (see `AGENTS.md`).

### 4. Change management

If implementation reveals the PRD or architecture needs to change, update the
doc first (small diff, explain why), then continue the story. Don't let code
and docs drift — the docs are the source of truth for *why*, the code for
*what actually happens*. This is the same "update docs live" rule from step 5
above, called out again because it's the rule most likely to get skipped
under time pressure.

## The pushes card

**When to record** (owner 2026-12-22, "แก้กฏเลย"; replaces "every push"
here and below): write the card at the first push of a branch, when the PR
is opened, and when its stage, CI or next step changes. A draft mockup's
pictures are uploaded once, when the owner approves it. A PR that changes
only a story's `Status:` line and its next-step line needs no card (owner
2026-12-22), unless an agent is going to merge it: the merge rule in
`AGENTS.md` still needs `agreement` and `reviewer` recorded.

1. **Ledger = the project dashboard.** At those moments, add or update one
   document to the mon-farm Dashboard artifact
   (https://claude.ai/artifact/3jHpPwSa3uWgMbW16oNdGa) with `db_write`
   into collection `pushes`, id `<branch-with-dashes>`:
   `repo` ("goonjs/mon-farm"), `branch`, `title`, `session`, `pr_url`
   (empty until a PR exists; update it when opened), `commits` (list of
   subjects), `what`, `why_ready`, `not_covered`, `irreversible`
   (the six-point brief in `AGENTS.md`, Security gates), `pushed_at` (ISO),
   `status: "open"` (later `merged`, `closed` or `superseded`),
   `stage` (`working`, `review`, `ready`, `merged` or `blocked`; keep it
   current), `ci` (`ผ่าน`, `แดง` or `รอ`) and, for a merge, `agreement`,
   `reviewer` and `merged_at` (see the merge rule in `AGENTS.md`). Since
   2026-11-17 (owner rule, quoted below; effective at once and for every
   card already open) every push and every pending card also carries:
   `story` (the story id), `kind` (`ui`, `logic`, `both` or `docs`), `evidence` and `next_step`, and `what` is short
   Thai that names the story. `evidence` for UI: `mockup`, `before` (the
   real page on `dev` before the change) and `after` (the real page at
   the head), each `{url, caption}` with the picture uploaded to the
   dashboard's asset store; for logic: `flow_before` and `flow_after`
   (mermaid text or a picture); a slot with nothing to show is
   `{"none": "<reason>"}`. `next_step` is `{condition, who,
   waiting_on}`: what must happen before the next stage, who does it,
   and who it waits on now. The dashboard is a view only:
   there is no Acknowledge button and no `acked` field any more (owner
   decision 2026-11-08). The old Push Ledger artifact is retired (owner
   decision 2026-10-31): do not write to it.

   The owner's words, in the lead's chat on 2026-11-17 at about 14:00
   Bangkok time: "ช่วยบอกเซสชันของแดชบอร์ดหน่อยให้มีการปรับแดชบอร์ดอันไหนที่มีการทำงานขอให้มีสิ่งเหล่านี้ให้ผมดู 1. หน้า Mockup 2. หน้าจริงก่อนทำ 3. หน้าจริงหลังทำแล้วก็เขียนด้วยว่าทำอะไรเรื่องไหนถ้าเป็นเรื่องของ UI ส่วนถ้าเป็นเรื่องของ Logic ทำคล้ายๆกันคือ Flowchart หรือ Diagram ก่อนทำและ Flowchart หรือ Diagram หลังทำ
   ให้ effective ทันทีรวมถึงสิ่งที่ค้าอยู่ในแดชบอร์ดทั้งหมดให้เขียนไว้เป็นกฎในงานนี้ของเราแล้วก็ทำไมมี PR ที่ยังไม่ได้ merge อยู่ช่วยบอกเหตุผลด้วย PR ไหนที่พร้อม merge แล้วแต่ยังไม่ merge รออะไรช่วยบอกเหตุผลด้วยอะไรที่ติดขั้นถัดไปอย่างเช่นผมเห็นมีสตอรี่อยู่ที่คาอยู่ในแดชบอร์ดมีการบอกสเตตัสว่าถึงไหนอันนี้โอเคแต่ผมไม่รู้ว่าเงื่อนไขอะไรที่จะทำให้ไปสเต็ปถัดไปให้มีบอกในแดชบอร์ดด้วยให้เป็นกฎ effective ทันทีแล้วก็ moving forward สำหรับทุกใบ"

## Continuous Integration

Every push and pull request must run, at minimum:

- **Build** (the project compiles/starts)
- **Unit tests**
- **Style/lint check**

A red pipeline blocks merge. The actual workflow file
(`.github/workflows/ci.yml`) is created as the first story of the first epic,
once the tech stack is chosen — a CI config that lints/tests a stack that
doesn't exist yet would be theater, not a gate. Until then, this section is
the standing requirement: any story that introduces the tech stack must also
stand up CI in the same story.

## Local checks (git hooks)

Cheap checks run on your machine so a bad commit message or an eslint error
is caught before CI minutes are spent. `npm ci` / `npm install` runs the
`prepare` script, which sets `core.hooksPath` to the tracked `.githooks/`
(no dependency; logic in `scripts/local-checks.mjs`, tested in
`scripts/local-checks.test.ts`). Git for Windows runs the same `sh` hooks.

| Hook | Runs | Added time (measured) |
|---|---|---|
| `commit-msg` | the CI commit rule (Conventional Commits, subject <= 50) on the one message | ~0.05 s |
| `pre-commit` | `eslint` on staged `.js/.ts(x)` files only; `tokens:check` if the token source is staged. Docs-only commits do nothing | ~2 s |
| `pre-push` | `release.mjs lint origin/dev..HEAD`, then `npm run typecheck` unless the push is docs-only | ~10 s (0.1 s docs-only) |

Skip once, on purpose: `SKIP_LOCAL_CHECKS=1 git commit ...` (works for any
hook). Hooks are a convenience, not a gate: CI stays the authority and runs
everything again. pre-commit checks the working-tree file, so a partly staged
file is linted as a whole.

## Git conventions

### Commit messages — Conventional Commits

Format: `type(scope)?: description`, e.g. `feat(sale): add basket total`.

- **Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`,
  `build`, `ci`, `chore`, `revert`. Scope is optional, lowercase.
- **Breaking change:** `type!:` in the subject, or a `BREAKING CHANGE:` footer.
- **Subject line: 50 characters or fewer** including the type prefix.
  Imperative mood, lowercase first letter after the colon ("fix: stop double
  tap", not "Fixed" / "Fix").
- **Body** (when the change needs explaining): why, not what — the diff
  already shows what. Wrap at ~72 characters.
- **One logical change per commit** — medium-sized: not a whole epic in one
  commit, not a commit per line. A commit should be the unit a reviewer could
  revert on its own without breaking the build.
- **Enforced** by CI on pull requests (`scripts/release.mjs lint`), and the same
  rules sort the release changelog. They no longer set the version number
  (E01-S30, see "App version and release weight" below).

History before 2026-10-03 is free-form and is not retro-linted; the first
release's changelog will therefore only list commits made under this rule.

### Branches and releases

- **`dev`** is the default branch and where work lands. For the MVP the owner
  and team use the `dev` deployment daily, so they are its real testers.
- **`main`** is production — what we sell. It has its own domain, separate
  from `dev`'s.
- Feature work: branch from `dev`, PR into `dev`.
- **`main` is never pushed to by hand.** It moves only through the
  **Deploy Prod** workflow (`.github/workflows/deploy-prod.yml`, manual
  trigger, run from `dev`). It releases the version already in `package.json`
  (refusing one that is already tagged), deploys, and **only if the deploy
  succeeds** commits `CHANGELOG.md`, tags `vX.Y.Z`, updates `dev` and `main`,
  and publishes a GitHub release whose notes are collected from the commits
  since the last tag.
  Agents may trigger it if they have access, but each run needs the owner's
  explicit go-ahead (CLAUDE.md security gates).
- **App version and release weight (E01-S30):** see the section below. The
  version step of Deploy Dev is the third writer to `dev`.
- **Hotfix:** may be merged to `main` directly (the one exception). The
  **Back-merge** workflow (`hotfix-backmerge.yml`) opens a PR `main` -> `dev`
  (never a direct push); the owner merges it with a merge commit, not squash.
  On conflict the PR says so and the job fails loudly. Deploy Prod refuses to
  run while `main` has commits `dev` lacks, so it waits for that merge. The PR
  is opened with the workflow token, so it has no CI run of its own; CI runs on
  `dev` after the merge.
- **Hosting:** `dev` deploys to the dev site on every push (`deploy-dev.yml`;
  `cloudbuild.yaml` + `docs/runbooks/cloud-build-deploy-dev.md` are an unused
  option for moving it to Cloud Build). A PR gets a preview URL
  (expires in 7 days; the link is one PR comment each push updates, and
  `preview-cleanup.yml` deletes the channel when the PR closes) only when it
  carries the `preview` label, and runs the
  browser suite early only with the `e2e` label (both in `pr-extras.yml`); e2e
  always runs after merge to dev/main. Deploy Prod deploys the prod site. All
  go through `scripts/deploy.sh`. (E01-S17)
- **One-time GitHub setup (owner):** Settings, Secrets and variables, Actions,
  *Variables* tab (identifiers, not secrets):
  - `GCP_WORKLOAD_IDENTITY_PROVIDER` =
    `projects/626311237893/locations/global/workloadIdentityPools/github/providers/github-oidc`
  - `GCP_SERVICE_ACCOUNT` = `gh-deploy@mon-farmmate.iam.gserviceaccount.com`

## App version and release weight (E01-S30)

Owner agreed 2026-11-29 (dashboard `answers/s30-ac`): "ก · ก · ตกลง AC ตามคำตอบ
Q1–Q6 เริ่มทำ script ได้ (แนะนำ)". Story: `docs/stories/e01-s30-auto-version-and-weight.md`.

- **The number** is `0.<level>.<patch>`, read from `package.json` only.
  `level` = every 10% of the release weight that is Done; 100% is `1.0`.
  `patch` = PRs merged into `dev` since the level last rose, back to 0 when it
  rises. Version-only PRs and commits, the Deploy Prod release commit and hotfix
  back-merges do not count. The level never goes back down.
- **Who writes it:** `scripts/version.mjs` (plain git + node; it runs the same in
  a GitHub Action or a cloud session). After every merge to `dev`, Deploy Dev
  runs it before the build and, when the number moved, commits
  `chore(version): <n>` to `dev` and deploys that number. A failed push is tried
  3 times; then the deploy goes on with the old number, `⚠️ BLOCKED` goes to
  `#farm-ai-alerts`, and the next run fixes the number. Fallback: run
  `node scripts/version.mjs apply` in a session and open a `chore/version-<n>`
  PR (version-only exception in `AGENTS.md`). The step stays off until the
  files carry `Weight:` lines.
- **Weight rules** (`node scripts/version.mjs weights`, run by CI):
  1. Every epic file has `Weight: <points>`. The total (the 100% mark) is the
     sum of the epic weights as the files say, 100 today; the script hard-codes
     neither the epic list nor the total, so a changed or added epic is a
     data-only PR. An epic after 1.0 is `Weight: 0 (หลัง 1.0)`.
  2. Every story file has `Weight: <points>` under `Status:`. The epic's points
     are split evenly over the stories that count (2 decimals, the last story
     by number takes the remainder); the stories add up to their epic. An
     epic with no story file yet is 0% done and still counts in the total.
  3. Only `Status: Done` counts. Cancelled, Superseded, Deferred and work after
     1.0 are `Weight: 0`, written `(หลัง 1.0)` where that is the reason.
  4. Splitting a story splits its weight. Bringing a Deferred story back takes
     weight from stories of the same epic that are not Done. The total stays the same.
- **Freeze:** no new epic or story until 1.0 (E10/E13 stories planned before
  this rule are ordered by the lead). New necessary work is split out of an
  existing story (rule 4). An epic the owner adds on purpose is the exception:
  E17 (JotWai, INT-2), owner's answer `answers/e17-weight` 2026-11-29T09:15:48Z
  "ก · E17 = 6 · E01 17 · E11 9 (แนะนำ)".
- **Owner setting:** if `dev` has branch protection, `github-actions[bot]` must
  be allowed to push to it.

## Status so far

- [x] Process defined (this doc)
- [~] PRD (`docs/prd.md`) — draft v0.1 written from the owner's product
      brief; 7 open questions outstanding before it counts as agreed
- [ ] Architecture / SDD (`docs/architecture.md`) — to be authored together,
      after PRD
- [ ] First epic/story breakdown
- [ ] Tech stack chosen + CI pipeline stood up
