# EverGrace — Test Results

**Feature:** Skill Level Progression and Prerequisite System
**Status:** Final verification (Phase 5) complete; Phase 6 added a demo rehearsal (§10) and corrected the wording of some interface evidence (§11).

This document records actual command output only. Anything not run is marked **Not executed**. Failures met along the way are listed with their resolutions in §7.

## 1. Test Environment

| Item | Value |
|---|---|
| Test database | `evergrace_test`, in a separate container `evergrace-test-db` (`postgres:16-alpine`, `127.0.0.1:55432`). The project's own `evergrace` database container was never connected to. |
| Schema | `prisma migrate deploy` (the 2 existing migrations). No schema change; no reset or force flags. |
| Seed | `tsx prisma/seed.ts`, run twice. 16 lessons (9 / 4 / 3); repeatable. |
| Production server | `npm run build`, then `next start -p 3210`, with `DATABASE_URL` overridden to `evergrace_test`. `.env` was not modified. |
| Browser tests | Playwright 1.62.0 (Chromium), `E2E_BASE_URL=http://localhost:3210`. `SEED_ADMIN_*` was taken from `.env` into the test process only. |
| Safety guards | `progression.spec.ts` and `presentation-screenshots.spec.ts` skip unless `DATABASE_URL` names `evergrace_test`, and abort if `SELECT current_database()` disagrees. `signIn()` also asserts that the magic-link callback lands on the server under test. |

## 2. Final Command Results (Phase 5)

| Command | Result |
|---|---|
| `npm run typecheck` | **Clean** (0 errors) |
| `npm test` | 7 files, **110 passed**, 0 failed |
| `npm run build` | **Success** (exit 0). 40 routes. The only warning is Prisma's pre-existing `package.json#prisma` deprecation notice. |
| `next start` (production) | Started; `/api/health` returns 200 |
| `npm run dev` (host) | Started; `/api/health` 200 and `/library` 200 against `evergrace_test` |
| Full Playwright suite (`npx playwright test`, all 4 spec files) on the production build | **55 passed, 0 failed, 3 skipped** on 2 consecutive runs (first run 51.7 s) |
| Docker Compose (`docker compose run` of the `app` service against `evergrace_test`) | `e2e/progression.spec.ts`: **26/26 passed** on 2 consecutive runs (see §5) |
| Screenshot capture (`CAPTURE_SCREENSHOTS=1`) on the production build | 3 passed; 9 screenshots; demo accounts restored |

**Results by spec file (final run):**

| Spec | Passed | Failed | Skipped |
|---|---|---|---|
| `e2e/admin-console.spec.ts` | 19 | 0 | 0 |
| `e2e/progression.spec.ts` | 26 | 0 | 0 |
| `e2e/public-journeys.spec.ts` | 10 | 0 | 0 |
| `e2e/presentation-screenshots.spec.ts` | 0 | 0 | 3 |

**Skipped tests.** The 3 skipped tests are `presentation-screenshots.spec.ts`, which skips on purpose unless `CAPTURE_SCREENSHOTS=1` is set. It is a screenshot generator, not a regression test, and is **not** counted as passed. It was run separately with the flag (3 passed).

**After the runs:** the curriculum is unchanged (3 levels, 16 lessons; the admin spec restores its access and status changes). There are 0 leftover test users, videos or levels. The demo accounts remain at 7/9 and 9/9.

## 3. Acceptance Criteria

Verification types:

- **Unit:** pure domain function, no database or server.
- **Factory:** `access-rules.test.ts`.
- **Server:** real server and database, checked through the raw response or the database rows.
- **UI:** what the member sees in the browser.
- **Constraint:** guaranteed by the database schema.

| AC | Verified by | Status |
|---|---|---|
| AC-01 First level permitted | Unit; Server (signed-out visitor, Free Level 0); UI (Foundations "Available") | Pass |
| AC-02 Incomplete prerequisites deny | Unit; Server (no playback URL); UI ("Finish Level 0 — Foundations first — 2 lessons left") | Pass |
| AC-03 Completion grants eligibility | Unit; Server (completed through the real action); UI (unlock message; Level 1 "Available") | Pass |
| AC-04 Basic + prerequisites → Premium denied | Unit; Server (Premium fixture); UI (membership-only lock shown on a Members video, "See plans") | Pass |
| AC-05 Premium + incomplete → denied | Unit; Server. No separate browser interface test with a Premium member; the prerequisite explanation is the one tested under AC-02. | Pass |
| AC-06 Both rules → granted | Unit; Server; UI (lock gone, roadmap enabled and tickable). Pressing Play was checked in the screenshot and rehearsal scripts, not the regression spec. | Pass |
| AC-07 2 of 4 = 50% | Unit (exact case); UI ("7 of 9 · 77%", progress bar value 77) | Pass |
| AC-08 Duplicate not counted twice | Unit; Server (two stale tabs → 1 row); Constraint (`@@unique([userId, lessonId])`) | Pass |
| AC-09 Direct URL → no protected playback | Server (playback URL, `sourceUrl` and `muxPlaybackId` absent from HTML and the React payload) | Pass |
| AC-10 Incomplete configuration rejected | Unit and Factory (6 configuration tests + unknown type). Rules are built only by server code; no browser path exists. | Pass |
| AC-11 Empty level not completed | Unit; Server (temporary empty level keeps the next level locked); UI ("No lessons have been published…", no progress bar, not "Completed"; the next level reads "(no lessons published yet)") | Pass |
| AC-12 Other member's completions excluded | Unit; Server (per-member decisions and rows); UI (demo member shows their own 7/9) | Pass |
| AC-13 Unknown level → denied | Unit; Factory. Constraint: the `Video.levelId` foreign key prevents it, so no browser test is possible. | Pass |
| AC-14 Unassigned → existing rules | Unit; Server (unassigned Free plays; unassigned Premium locked for Basic) | Pass |
| AC-15 Publication preserved | Server (draft → 404 without its URL, even when progression allows it); admin spec (publish and unpublish) | Pass |

## 4. Security Verification

| Check | Evidence | Result |
|---|---|---|
| **Mini-Project 1 misuse case:** direct URL to a locked video | Fixture videos carry an identifiable `sourceUrl`. A locked request contains neither it, nor `sourceUrl`/`muxPlaybackId` keys at all, nor `muxAssetId`, `passwordHash`, `tokenHash`, `sessionToken` or Stripe IDs. A positive control returns it when allowed. | Pass |
| **Additional improvement:** completing a locked lesson | A Server Action request captured in the browser is replayed with a locked lesson's ID. The server replies "Finish Level 0…" (prerequisite) or "Upgrade to Member…" (membership) and writes 0 rows. The control replay for an allowed lesson succeeds. | Pass |
| Another member's records | Identity comes only from the session. Zod drops a client `userId` (unit). A member's action writes only their own row (E2E). | Pass |
| Duplicate submissions | 1 row after two submissions | Pass |
| Client-supplied access rules | Zod drops `accessRules` (unit). Rules are constructed only in `buildProgressionContext()`. | Pass |
| Membership after prerequisites | Basic member with Level 0 complete is refused Members/Premium content | Pass |
| Administrator authorization | Admin preview of every level (E2E); all 19 admin-console specs; admin routes guarded for signed-out visitors (public spec) | Pass |
| Unpublished content | Draft → 404 without its URL | Pass |

**Not claimed:**
- The transcript and roadmap titles of a locked video are intentionally visible (the existing "no surprises" policy).
- `/api/progress` records watch time for any video. This is pre-existing, and progression does not read it.
- Protection is verified only for playback delivery (`getVideoDetail`) and lesson completion (`setLessonComplete`).

## 5. Docker Compose Verification

- **Method.** The project's `app` service was run as a **one-off** container with `docker compose run --rm --no-deps` and these overrides:
  - `DATABASE_URL=…@host.docker.internal:55432/evergrace_test`;
  - `PORT=3310`, published on `127.0.0.1:3310`.
- **What it exercised.** The service's own `dev` image stage and command (`npx prisma generate && npm run dev`).
- **What it left alone.** The running `app` and `db` services, their volumes and `.env` were not stopped, rebuilt or modified. The container and its anonymous volumes were removed afterwards.
- **Result.** `/api/health` returned 200, and `e2e/progression.spec.ts` passed **26/26 on 2 consecutive runs**. During that window, the main app on `:3000` received only 4 notification polls, matching the timing of an already-open browser tab; none came from the tests.

**Incident during the first attempt (recorded for transparency).**
- **Setup:** the first attempt published container port 3000 as host port 3310.
- **What happened:** `/api/auth/callback` builds its redirect from `request.url`, which inside the container is `localhost:3000`. The test browser was therefore redirected to `http://localhost:3000/dashboard`, the **main** app.
- **Requests that reached the main app:** read-only GETs only: 53 × `/dashboard`, each redirected to `/login` because the test session does not exist in the main database.
- **Effect:** no POST, login or write reached it, so the main database was not modified.
- **Fixes:**
  - the container now listens on the same port it is published on;
  - `signIn()` now fails if the callback redirects to any other origin.
- **Root cause:** the redirect behaviour is pre-existing. It does not occur in the normal Compose setup (`3000:3000`), but it would affect any deployment where the public origin differs from the server's own (see §8).

## 6. Accessibility Verification

| Check | How | Result |
|---|---|---|
| Large text (24 px) + high contrast at 1280 px and 390 px; no horizontal scroll; the locked page's Continue link is at least 44 px tall | Automated | Pass |
| **Text contrast ≥ 4.5:1** for every text element in the level cards and the roadmap lock note, in light, dark and high-contrast themes | Automated (WCAG luminance formula on computed colours) | Pass (one pre-existing exception, below) |
| Dark theme renders the progression components | Automated | Pass |
| Read-aloud speaks the page heading ("Your dashboard", "Now playing, …") with the new components present | Automated (speech synthesis stubbed, since headless Chromium has no voices) | Pass |
| Keyboard: the dashboard Continue link can be focused, shows a focus outline, and Enter navigates | Automated | Pass |
| Disabled roadmap buttons | Automated: the `disabled` state is asserted. Keyboard skipping follows from standard HTML behaviour and was not separately exercised. | Pass |
| Progress bars expose `role="progressbar"`, value and value text | Automated | Pass |
| Status written as text, not colour alone; unlock and relock in `role="status"`; server errors in `role="alert"` | Automated | Pass |
| Visual review of all 9 screenshots | Manual | Readable, no clipping, no dev badge |
| Real screen reader (VoiceOver or NVDA) | **Not performed** | — |

**Pre-existing finding, not changed:**
- In the **dark theme**, the shared primary `Button` (white on `--accent #5b9bd8`) measures **2.95:1**. This affects every primary button in the app, including the dashboard's "Continue learning".
- It is a design-token issue that predates this feature (unchanged since the initial commit), so it is recorded rather than altering the app-wide palette.
- The contrast test names it explicitly, so a fix would be noticed.
- The pre-existing `--warn` text colour (for example "🔒 Upgrade to watch", the Premium badge) is about 3.8–3.9:1 in the light theme, also unchanged.

## 7. Failures Encountered and Resolutions

| Phase | Failure | Cause | Resolution |
|---|---|---|---|
| 2 | Typecheck error in `validateCurriculum` | `Array.isArray` lost the element type of a readonly array | Explicit type annotation |
| 3 | Reading a Server Action response failed ("No data found") | The roadmap's `router.refresh()` discarded the response body | Capture via `page.route()` (harness) |
| 4 | First tamper test timed out | React ignores clicks on props-disabled buttons, so no request was sent and the test proved nothing | Replaced with a replay of a captured request with a swapped lesson ID; assertions not weakened |
| 4 | Dashboard test: strict-mode violation | Other cards mention "Level 0 — Foundations" | Match cards by their own heading |
| 5 | **Defect:** new "Locked" pill and roadmap lock note at 3.79:1 (light) | Used `--warn` text on `--warn-soft` | Switched the new elements to the existing `--notice-fg` token (passes in all themes); test added |
| 5 | **Defect:** an empty prerequisite level read "(0 lessons left)" | Wording assumed every level has lessons | "(no lessons published yet)" / "it has no lessons published yet"; UI test added |
| 5 | Contrast test measured 0 elements | It measured before the streamed dashboard was laid out | Wait for the cards to be visible; use `getClientRects()` |
| 5 | Compose run: `net::ERR_ABORTED` after sign-in | Callback redirect to `localhost:3000` (see §5) | Same internal and external port; origin assertion in `signIn()` |
| 5 | 16 failures in one full-suite run | **My environment error:** a host `npm run dev` check wrote into the same `.next` folder that `next start` was serving | Rebuilt and restarted; 55/0/3 on 2 runs. Dev checks now use a separate run, not a shared `.next`. |
| 5 | Screenshot test 3: locked stage not found | Fixture copied the demo member *after* test 1 had completed Foundations | Copy 7/9 from the demo-basic account |

## 8. Remaining Limitations

- **Use-case flows partly met:** no final-level completion message, and an expired session shows a generic save error (`design-changes.md` DC-21).
- **Admin lesson list:** in the Phase 6 rehearsal it needed a page reload after adding or removing a lesson. No admin file was changed by this feature.
- **Real screen reader.** No VoiceOver or NVDA testing.
- **Dark-theme primary button contrast** (2.95:1) is pre-existing and app-wide. The pre-existing `--warn` text colour is also below 4.5:1 in the light theme.
- **Callback redirect origin.** `/api/auth/callback` builds its redirect from `request.url`. Behind a proxy or a remapped port, members could be sent to the server's internal origin. This is pre-existing; `APP_URL` is available if the team wants to fix it.
- **Watch-time endpoint.** `/api/progress` accepts watch-time reports for locked videos. This is pre-existing and does not affect progression.
- **Unapproved assumptions.** The progression rules are MVP assumptions pending Jujutsu Society approval, and mobility-specific pathways are not modelled.

## 9. Unit Test Inventory

| File | Tests | Covers |
|---|---|---|
| `src/lib/progression.test.ts` | 38 | AC-01–AC-07, AC-10–AC-14, curriculum validation, statuses, unlock detection |
| `src/lib/access-rules.test.ts` | 12 | Factory products, default rules, `canView()` matrix, rule independence |
| `src/lib/validation.test.ts` | 3 | Client input contract (no `userId`, no `accessRules`) |
| Existing (`domain`, `transcript`, `env`, `health`) | 57 | Unchanged baseline |

## 10. Phase 6 — Demo Rehearsal (scripted, not part of the regression suite)

**Setup:** the Phase 5 production build (no source file newer than the build), `next start -p 3210`, `evergrace_test`. A throwaway Playwright script outside the repository followed [demo-guide.md](../presentation-materials/demo-guide.md).

| Step | Result |
|---|---|
| Magic-link sign-in through `/login`; link read from the server log; callback stays on port 3210 | Pass |
| Initial state 7 of 9 · 77%; locked video with reason; no Play control; disabled roadmap | Pass |
| Two lessons ticked; database rows 7 → 9; unlock message; dashboard 100% and Level 1 Available | Pass |
| Level 1 video unlocked; player clock runs | Pass |
| Basic demo account: membership lock only | Pass |
| High contrast and Large text switches | Pass |
| Admin adds a lesson → 9 of 10 and Level 1 relocks → removed → 9 of 9, 16 lessons | Pass (page reload needed, see below) |
| Session cookie cleared mid-page, then a tick | Nothing saved. Message shown: "We couldn't save that lesson. Please check your connection and try again." |

**Findings:**
- **Admin lesson list needed a reload.** After adding a lesson to an existing chapter on `/admin/videos/[videoId]`, the confirmation appeared and the row was saved, but the list did not show it for at least 7 seconds, until reload. Removal likewise left a stale row in one attempt. This feature changed no admin file. It was not compared against a build without the feature, and the existing admin specs pass.
- **Two failed rehearsal attempts** came from that stale list and from a wrong locator in the rehearsal script. Leftover test lessons were removed and the state re-verified.
- **Expired sessions** show a generic save error rather than a sign-in prompt (`design-changes.md` DC-21).

**State after rehearsal:** 16 lessons; `demo-member` 7/9 and `demo-basic` 9/9; the demo accounts' preferences, sessions, watch progress and sign-in tokens cleared.

## 11. Corrections Made in Phase 6

A review of the test code showed that earlier wording overstated some interface evidence. Test results did not change; only the descriptions did:

- AC-05 has no dedicated interface test.
- AC-04's interface test uses a Members video.
- The roadmap's one-request-at-a-time guard has no dedicated test (AC-08 is verified at the server and database level).
- The 44 px check covers one link.
- Keyboard skipping of disabled buttons was not separately exercised.

Phase 6 changed no application or test source file, so the Phase 5 regression results stand and were not re-run.

## 12. Submission Reorganization

`final-report/` was renamed to `final-project/`, supporting and presentation files were moved into subfolders, and references were updated. The only code-file edits were two path strings in the browser specs (the screenshot output folder and one comment).

| Check after the move | Result |
|---|---|
| `npm run typecheck` | Clean |
| `npm test` | 110/110 |
| `npx playwright test --list` | 58 tests in 4 files |
| Screenshot generator against `evergrace_test`, production build | 3/3 passed; all 9 images written to `final-project/presentation-materials/presentation-assets/`. The previously reviewed images were then restored (checksums match), and the demo accounts verified at 7/9 and 9/9. |
| Local Markdown links in `final-project/` and the mini-project folders | 31 checked, 0 broken |

The full browser regression was not re-run; the Phase 5 results stand.
