# EverGrace — Implementation Report

**Feature:** Skill Level Progression and Prerequisite System
**Status:** complete. Phases 2–5 delivered the implementation and production verification; Phase 6 reviewed the documentation and rehearsed the demo without changing source code.

This is the technical evidence behind [design-summary.md](../design-summary.md). Test evidence is in [test-results.md](test-results.md), and deviations from Mini-Project 2 are in [design-changes.md](design-changes.md).

## 1. Summary

Members must complete every required lesson of all earlier skill levels before a higher level's videos will play. Membership plans still apply on top of this. Progress is calculated on demand from each member's own `LessonCompletion` records. All decisions are made on the server by `ProgressionService`, using the two access rules produced by `AccessRuleFactory`.

## 2. Source Files

| File | Change | Responsibility |
|---|---|---|
| `src/lib/progression.ts` | New | Domain types, curriculum validation, progress calculation, the shared prerequisite check, and `ProgressionService` |
| `src/lib/access-rules.ts` | New | The Factory pattern: `AccessRuleType`, `AccessRule`, `MembershipAccessRule`, `PrerequisiteAccessRule`, `AccessRuleFactory` |
| `src/lib/queries.ts` | Modified | Progression queries and context; every card, detail, dashboard and notification lock uses it |
| `src/actions/member.ts` | Modified | Authorization in `setLessonComplete()`; returns unlock and relock information |
| `prisma/seed.ts` | Modified | Placeholder Level 1 and Level 2 syllabi; calls the demo-account seeding |
| `prisma/demo-accounts.ts` | New | Creates and resets the two fictional demo accounts |
| `prisma/demo-reset.ts` | New | `npm run db:demo-reset`: resets only the demo accounts and prints the target database |
| `package.json` | Modified | Adds the `db:demo-reset` script |
| `src/lib/progression.test.ts` | New | 38 domain tests |
| `src/lib/access-rules.test.ts` | New | 12 Factory tests |
| `src/lib/validation.test.ts` | New | 3 input-contract tests |
| `e2e/progression.spec.ts` | New | 26 tests: server and database, interface, accessibility (contrast, dark theme, read-aloud). Guarded to run only against `evergrace_test`; `signIn()` asserts the callback stays on the server under test. |
| `src/components/level-progress.tsx` | New | Dashboard "Your skill progress" section |
| `src/app/dashboard/page.tsx` | Modified | Renders `LevelProgressSection` below the statistics cards |
| `src/components/player/locked-stage.tsx` | Modified | Explains prerequisite, membership, or both locks; offers "Continue {level}", "See your skill progress" and "See plans" |
| `src/components/player/syllabus.tsx` | Modified | Disabled when locked; one request at a time; live-region unlock and relock messages; server errors |
| `src/app/library/[videoId]/page.tsx` | Modified | Passes lock reasons, missing levels and the roadmap lock note |
| `src/components/video-card.tsx` | Modified | "Complete {level} first" label; prerequisite locks open the video page |
| `src/components/notification-bell.tsx` | Modified | Same lock labels and routing as the cards |
| `e2e/presentation-screenshots.spec.ts` | New | Captures presentation screenshots on demand (`CAPTURE_SCREENSHOTS=1`, `evergrace_test` only); resets the demo accounts afterwards |

Unchanged: `prisma/schema.prisma`, the migrations, `.env`, and all Mini-Project 1 and Mini-Project 2 files.

## 3. Key Functions

### Domain (`src/lib/progression.ts`)

- `validateCurriculum(levels)` returns a frozen copy sorted by order, with required lessons de-duplicated. It throws `ProgressionConfigError` on a missing ID or a duplicate ID or order.
- `calculateLevelProgress(member, level)` returns a `LevelProgress` with total, completed, remaining, a whole percentage rounded down, and `completed`.
- `isLevelCompleted(total, completed)` is true only when `total > 0` and every lesson is done (BR-04).
- `getPrerequisiteLevels(levels, level)` returns every level with a lower order.
- `hasCompletedPrerequisites(member, levels, levelId)` is the single prerequisite check. Administrators bypass it, and unknown levels are denied.
- `ProgressionService`:
  - The constructor validates the configuration (BR-07).
  - `calculateProgress`, `canAccessLevel` and `canAccessVideo`.
  - `evaluateVideoAccess` returns `{ allowed, failedRules }`.
  - `getLevelProgressList` returns each level with a `LOCKED`, `AVAILABLE` or `COMPLETED` status and its missing prerequisites.
- `newlyUnlockedLevels(before, after)` compares two progress snapshots.

### Queries (`src/lib/queries.ts`)

- `getCurriculum()`: levels → published videos → chapters → lesson IDs.
- `getCompletedLessonIds(userId)`: `LessonCompletion` rows filtered by the session user.
- `getProgressionContext(viewer)`: combines the two reads above and returns `{ service, member, decide(video) }`.
- `ProgressionContext.levels` (each level with `continueSlug` and `planNeeded`) and `ProgressionContext.missingFor(levelId)` (the earlier levels still blocking a level).
- `toCard(video, progression, percent)`: sets `locked` and `lockReasons` from `decide()`. The context argument is required.
- `getVideoDetail()`: strips `sourceUrl` and `muxPlaybackId` when locked, and adds `missingPrerequisites`.
- `getCatalog()`, `getDashboardData()` (adds `levelProgress`), `getSuggestedSession()` and `getNotifications()` all use the same decision.

### Actions (`src/actions/member.ts`)

`setLessonComplete(input)` works in this order:

1. `requireViewer()`.
2. `lessonCompletionSchema.parse()`.
3. Load the lesson's video. Unknown lessons, or lessons of non-published videos for non-administrators, get "That lesson isn't available."
4. When completing, check `decide(video)`. If denied, return a message naming the missing levels or the required plan.
5. `upsert` (idempotent) or `deleteMany` (the member's own row only).
6. `revalidatePath()` for `/dashboard`, `/library` and the video's page.
7. Return `{ ok, unlockedLevels, relockedLevels }`.

### Components (data flow: query → server component → presentation)

`getDashboardData()` returns `levelProgress` (status, counts, missing prerequisites, `continueSlug`, `planNeeded`). `getVideoDetail()` returns `locked`, `lockReasons` and `missingPrerequisites`. Components only render these values:

- **`LevelProgressSection`.** Shows each level's step, name, written status (✓ Completed, ▶ Available, 🔒 Locked) and progress bar.
  - The progress bar uses `role="progressbar"` with a value and a value text such as "7 of 9 lessons complete".
  - It also shows the lesson count and percentage, the levels to finish, and a separate membership note.
  - "Continue learning" appears on available levels and "Review" on completed ones.
  - An empty level reads "No lessons have been published…".
- **`LockedStage`.** Shows one block per failed rule. When both rules fail it adds "upgrading your plan does not skip the earlier levels". Its links point to the next unfinished video and to `/dashboard#skill-progress`.
- **`Syllabus`.** Turns `unlockedLevels` and `relockedLevels` into one plain-language sentence. For example: "You've finished the lessons needed for Level 1 — Building Support — it's now open. Some of its videos still need the Member plan."

## 4. Factory Implementation

`AccessRuleFactory` is a plain object, because a Simple Factory has no state. `createRule()` switches on `AccessRuleType` and throws on any other value. `createDefaultRules()` maps the two mandatory types through `createRule()`.

The only production call site is `buildProgressionContext()` in `queries.ts`, using levels from the database. The consumer, `ProgressionService`, never constructs rules itself. This keeps construction separate from evaluation, as in the Step 4 design.

## 5. Security Enforcement Locations

| Threat | Enforcement |
|---|---|
| Direct URL to a locked video (the selected misuse case) | `getVideoDetail()` in `src/lib/queries.ts`. `sourceUrl` and `muxPlaybackId` are `null` unless `ProgressionService.evaluateVideoAccess()` allows the video. |
| Unpublished content | `getVideoDetail()` returns `null`, which the page turns into a 404 (unchanged) |
| Fabricating progress with a locked lesson ID | `setLessonComplete()` in `src/actions/member.ts` |
| Writing another member's progress | Identity comes only from `requireViewer()`. `lessonCompletionSchema` drops a client `userId`. Queries filter by `viewer.id`. |
| Client-supplied rule configuration | No request field reaches rule construction. Rules are built only in `buildProgressionContext()`. |
| Other playback paths reviewed | `getVideoForEdit()` (behind `requireAdmin()`), `/api/media/webhook` and `/api/mux/webhook` (secret-protected; return no playback URLs), `/api/notifications` (returns no URLs) |

## 6. Schema, Migration and Data

- **Schema and migrations:** no schema change and no new migration.
- **Test database:** `evergrace_test` runs in a separate container `evergrace-test-db` (`127.0.0.1:55432`). It was initialized with `prisma migrate deploy` (2 existing migrations) and seeded twice to confirm repeatability.
- **Existing data:** the existing `evergrace` database was not connected to.
- **Placeholder curriculum:** Level 0 has 9 lessons, Level 1 has 4 (new), Level 2 has 3 (new). These are pending Jujutsu Society approval.
- **Demo accounts:** `demo-member@example.com` (MEMBER, 7/9 of Level 0) and `demo-basic@example.com` (BASIC, 9/9 of Level 0).
- **Demo reset:** `DATABASE_URL=…/evergrace_test npm run db:demo-reset`.
- **Existing seed behavior:** `seed.ts` still deletes and recreates the flagship video's chapters, which removes Level 0 completions for every member. Re-seeding should therefore only be done on the isolated database.

## 7. Deviations

DC-01 to DC-15 are recorded in [design-changes.md](design-changes.md). The behavior changes are:

- Signed-out visitors cannot play Free videos above Level 0 (DC-06).
- Members who had completed only part of Level 0 (for example, the seeded Premium member Margaret, with 2 of 9) now see Levels 1 and 2 locked until they finish it.

## 8. Known Limitations

- **Use-case flows partly met:** no final-level completion message, and an expired session shows a generic save error (`design-changes.md` DC-21).
- **Admin lesson list:** in the Phase 6 rehearsal it needed a page reload after adding or removing a lesson. No admin file was changed by this feature.
- The progression rules are unapproved MVP assumptions.
- Mobility-specific pathways are not modelled, and a plan upgrade does not resolve every progression barrier.
- Transcripts and roadmap titles stay visible on locked videos, under the existing "no surprises" rule.
- `/api/progress` still records watch time for any video. This is pre-existing and does not affect progression.
- Pre-existing findings, not changed: dark-theme primary button contrast (2.95:1); `--warn` text below 4.5:1 in the light theme; the magic-link callback redirects to the server's own origin.

## 9. Production Verification (Phase 5)

- **Build and start:** `npm run build` succeeded, and `next start` served the build against `evergrace_test` on port 3210. `npm run dev` also started against `evergrace_test`.
- **Full Playwright suite:** 55 passed, 0 failed, 3 skipped (the opt-in screenshot generator), on 2 runs.
- **Docker Compose:** a one-off `docker compose run --rm --no-deps` of the `app` service (its `dev` image and `npm run dev` command) against `evergrace_test` passed the progression suite 26/26 twice. The running Compose services, their volumes and `.env` were untouched.
- **Fixes made in Phase 5:** new lock indicators moved to an accessible colour token (DC-19); empty-prerequisite wording (DC-20).
- **Test-harness hardening:** callback-origin assertion; waiting for streamed content.

## 10. Presentation Screenshots

Real screenshots of the **production build** with fictional accounts, in `final-project/presentation-materials/presentation-assets/`. All nine were re-checked in Phase 6: each exists, matches its scenario, shows the final interface, and contains no development badge, token or personal data. Regenerate them with:

```
CAPTURE_SCREENSHOTS=1 DATABASE_URL=<evergrace_test URL> E2E_BASE_URL=http://localhost:3210 \
  npx playwright test e2e/presentation-screenshots.spec.ts
```

| File | Scenario shown | Criteria illustrated | Suggested use |
|---|---|---|---|
| `01-dashboard-skill-progress-before.png` | Demo member: Foundations 7/9 (77%), Levels 1–2 Locked with reasons | AC-07, AC-02 | **Top pick:** open the feature explanation |
| `02-library-cards-lock-reasons.png` | Six cards: prerequisite lock alone, and with "Upgrade to watch" | BR-05, AC-02 | Appendix or Q&A: the two independent rules |
| `03-locked-video-prerequisite.png` | Locked Level 1 video, reason, disabled roadmap | AC-02, AC-09 | **Top pick:** the misuse case slide |
| `04-unlock-feedback.png` | Roadmap 9/9 with the unlock message | AC-03 | Fallback for the live unlock |
| `05-dashboard-skill-progress-after.png` | Foundations Completed, Level 1 Available | AC-03 | **Top pick:** before/after beside 01 |
| `06-next-level-playback.png` | Level 1 video unlocked, simulated player clock | AC-06 | Fallback only (placeholder media) |
| `07-membership-lock-after-prerequisites.png` | Basic member, prerequisites met, still locked | AC-04 (shown on a Members video) | **Top pick:** membership independence |
| `08-accessibility-large-text.png` | Skill progress at Large text | Accessibility | Alternative accessibility slide |
| `09-accessibility-high-contrast.png` | Locked video in High contrast | Accessibility | **Top pick:** accessibility |

**Strongest set:** 01, 03, 05, 07, 09. For three slides only, use 01, 03 and 07.

## 11. Phase 6 Review

- **Demo rehearsal:** passed; findings are in `test-results.md` §10.
- **New documents:** [demo-guide.md](../presentation-materials/demo-guide.md) and [TEAM_README.md](../TEAM_README.md).
- **Use-case gaps** found against Mini-Project 1: `design-changes.md` DC-21.
- **No application or test source file changed.**
