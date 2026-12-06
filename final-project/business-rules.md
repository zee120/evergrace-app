# EverGrace — Business Rules and Acceptance Criteria

**Course:** COMP 370 - final report  
**Student:** Zaid Al-Obaidi · 300225793 · Zaid.al-obaidi@student.ufv.ca

**Feature:** Skill Level Progression and Prerequisite System

---

## 1. Business Rules

### BR-01 — Initial Skill Level Access

The first skill level does not require completion of a preceding skill level. Existing membership and application access restrictions remain applicable.

### BR-02 — Sequential Skill Progression

A member must complete all required lessons in preceding skill levels before accessing instructional content belonging to a higher skill level.

### BR-03 — Lesson Completion

A required lesson is considered completed when a valid LessonCompletion record exists for the authenticated member and that lesson.

Duplicate completion records must not increase the member's progress.

### BR-04 — Level Progress Calculation

Level progress is calculated using the number of completed required lessons divided by the total number of required lessons, multiplied by 100.

A level without required lessons must not automatically be considered completed.

### BR-05 — Membership Restrictions

Completing prerequisite levels does not override existing membership-based access restrictions.

Both membership and prerequisite requirements must be satisfied.

### BR-06 — Server-Side Access Enforcement

Progression restrictions must be enforced on the server rather than relying exclusively on disabled buttons or locked indicators in the user interface.

### BR-07 — Mandatory Rule Configuration

The default access rule configuration must contain both MembershipAccessRule and PrerequisiteAccessRule.

An incomplete configuration must not silently grant video access.

### BR-08 — User-Specific Progress

Progress must be calculated using the authenticated member's own lesson completion records.

Completion records belonging to other members must not contribute to the current member's progression.

### BR-09 — Curriculum Validation

Unknown or invalid skill level references must not result in unrestricted access.

Videos that are legitimately unassigned to a skill level remain subject to existing EverGrace access restrictions.

### BR-10 — Existing Application Behavior

The progression feature must preserve existing publication, authentication, authorization, and video access requirements.

### Rule Traceability

| Rule | Implemented in | Verified by |
|---|---|---|
| BR-01 | `hasCompletedPrerequisites()` in `src/lib/progression.ts` | AC-01 |
| BR-02 | `getPrerequisiteLevels()`, `hasCompletedPrerequisites()` | AC-02, AC-03; "BR-02" tests in `progression.test.ts` and `e2e/progression.spec.ts` |
| BR-03 | `createProgressionMember()`, `calculateLevelProgress()`; `setLessonComplete()` upsert in `src/actions/member.ts`; `LessonCompletion @@unique` | AC-08 |
| BR-04 | `calculateLevelProgress()`, `isLevelCompleted()` | AC-07, AC-11 |
| BR-05 | `ProgressionService.evaluateVideoAccess()`; `MembershipAccessRule` → `canView()` | AC-04, AC-06 |
| BR-06 | `getVideoDetail()` in `src/lib/queries.ts`; `setLessonComplete()` | AC-09; tampered-request test |
| BR-07 | `ProgressionService` constructor; `AccessRuleFactory.createDefaultRules()` | AC-10 |
| BR-08 | `getCompletedLessonIds()`; `requireViewer()` | AC-12 |
| BR-09 | `validateCurriculum()`, `PrerequisiteAccessRule` | AC-13, AC-14 |
| BR-10 | publication check in `getVideoDetail()`; administrator bypass in `canView()` and `hasCompletedPrerequisites()` | AC-15; administrator, signed-out and public-journey tests |

### Behaviour for Visitors and Administrators

- **Signed-out visitors** are evaluated as Basic with no completions. They can play Free videos in Level 0 and Free unassigned videos. **Change:** they can no longer play a Free video in a higher level (the seed data has none).
- **Administrators** bypass the prerequisite rule and keep their existing membership preview. Unpublished videos remain visible only to them.
- **"Instructional content"** in BR-02 means playback and lesson completion. Titles, transcripts and roadmaps of locked videos stay visible under the existing policy.

## 2. Acceptance Criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-01 | A member satisfies existing access requirements | The member requests a first-level video | Access is permitted |
| AC-02 | A member has incomplete prerequisite lessons | The member requests a higher-level video | Access is denied |
| AC-03 | A member completes all required preceding lessons | The member requests the next-level video | Progression eligibility is granted |
| AC-04 | A Basic member has completed the prerequisites | The member requests Premium content | Access is denied |
| AC-05 | A Premium member has incomplete prerequisites | The member requests an advanced video | Access is denied |
| AC-06 | A member satisfies both mandatory rules and existing access requirements | The member requests the video | Access is granted |
| AC-07 | A member has completed two of four required lessons | Progress is calculated | The result is 50% |
| AC-08 | A completion record already exists | The same lesson completion is submitted again | Progress is not counted twice |
| AC-09 | A member has not unlocked a higher level | The member attempts to access its video through a direct URL | The server rejects protected playback access |
| AC-10 | The access rule configuration is incomplete | The service evaluates video access | The incomplete configuration is rejected |
| AC-11 | A skill level contains no required lessons | Level completion is evaluated | The level is not automatically completed |
| AC-12 | A lesson is completed by another member | The current member's progress is calculated | The other member's completion is excluded |
| AC-13 | A video references an unknown skill level | Progression eligibility is evaluated | Access is denied |
| AC-14 | A published video is legitimately unassigned to a skill level | An authorized member requests it | Existing video access rules apply |
| AC-15 | A video is unpublished or otherwise restricted | A member satisfies the progression rules | Existing publication and authorization restrictions remain enforced |

## 3. Misuse Case

**Misuse case:** Unauthorized skill level progression through direct URL access.

This is the Mini-Project 1 misuse case "Member bypasses the required skill-level progression" (`mini-project-1/step5-misuse-case.md`).

**Misuser:** A member who has not completed the required prerequisites.

**Description:** The member attempts to bypass the locked interface by manually entering the URL of an advanced instructional video or directly requesting its protected playback information.

**Potential impact:** Unauthorized access to advanced learning content and violation of the intended curriculum progression rules.

**Countermeasure:** Authenticate the requesting member where required, retrieve their actual lesson completion records, and evaluate membership and prerequisite permissions on the server before exposing protected video playback information.

Client-side locked indicators are provided for usability but are not relied upon as the security boundary.

**Implemented countermeasure (Phase 3):**

1. The page `src/app/library/[videoId]/page.tsx` identifies the member with `getViewer()` (`src/lib/auth.ts`) and calls `getVideoDetail()` (`src/lib/queries.ts`).
2. `getVideoDetail()` returns 404 for unpublished videos (except to administrators). It then calls `getProgressionContext()`, which loads:
   - the curriculum (`getCurriculum()`, published videos only);
   - **only this member's** completion records (`getCompletedLessonIds(userId)`).
3. `toCard()` asks `ProgressionService.evaluateVideoAccess()` (`src/lib/progression.ts`). That method runs both rules built by `AccessRuleFactory.createDefaultRules()` (`src/lib/access-rules.ts`): `MembershipAccessRule` (via `canView()`) and `PrerequisiteAccessRule`.
4. If either rule fails, `getVideoDetail()` sets `sourceUrl` and `muxPlaybackId` to `null` before anything reaches the browser. This is the only response path that gives members playback data.

This was verified end to end by `e2e/progression.spec.ts` (see [test-results.md](supporting-documents/test-results.md)).

**Additional security improvement (beyond the selected misuse case).** Mini-Project 1 also listed a second scenario: submitting a locked lesson's ID to fabricate progress. `setLessonComplete()` (`src/actions/member.ts`) now:

- takes identity only from `requireViewer()`;
- requires the lesson to exist in a published video;
- refuses completion unless the same `ProgressionService` decision allows the video.

Access rules are always constructed by server code. No rule type or configuration is accepted from a request.

## 4. Validation Status

These acceptance criteria define the final application behavior. They are verified at three levels:

- **domain** (unit tests);
- **server and database** (browser tests that inspect the raw server response and the database rows);
- **interface** (browser tests of what the member sees).

All results below come from the final production build, tested against the isolated `evergrace_test` database (Phase 5).

| AC | Domain unit | Server / database (E2E) | Interface (E2E) |
|---|---|---|---|
| AC-01 | Pass | Pass (signed-out visitor, free Level 0) | Pass (Foundations card "Available" with Continue link) |
| AC-02 | Pass | Pass | Pass (locked page: "Finish Level 0 — Foundations first — 2 lessons left") |
| AC-03 | Pass | Pass (completed through the real action) | Pass (unlock announced; dashboard shows Level 1 "Available") |
| AC-04 | Pass | Pass (Premium fixture) | Pass (Basic member on a Members video: only the membership reason and "See plans") |
| AC-05 | Pass | Pass | n/a: no separate interface test (the prerequisite explanation is tested under AC-02) |
| AC-06 | Pass | Pass | Pass (next-level video unlocked and its roadmap enabled) |
| AC-07 | Pass | n/a (pure calculation) | Pass (dashboard shows "7 of 9 lessons complete · 77%"; progress bar value 77) |
| AC-08 | Pass | Pass (two stale tabs submit the same lesson; one record) | n/a: verified at server and database level |
| AC-09 | n/a | Pass (identifiable playback URL is absent when locked) | Pass (locked stage shown in place of the player) |
| AC-10 | Pass (domain and Factory tests) | n/a: rules are built only by server code; no request can supply a configuration | n/a |
| AC-11 | Pass | Pass (temporary empty level keeps the next level locked) | Pass ("No lessons have been published…", no progress bar, never "Completed"; the next level reads "(no lessons published yet)") |
| AC-12 | Pass | Pass (database rows and server decisions are per member) | Pass (seeded demo member shows their own 7 of 9) |
| AC-13 | Pass (domain and Factory tests) | n/a: database constraint (the `Video.levelId` foreign key prevents unknown level IDs) | n/a |
| AC-14 | Pass | Pass (unassigned Free video plays; unassigned Premium video stays locked for Basic) | n/a |
| AC-15 | n/a | Pass (draft returns 404 without playback data; the admin publish and unpublish spec passes) | n/a |

**Misuse case, verified:**
- A Server Action request captured from the browser, replayed with a locked lesson's ID, is refused by the server: "Finish Level 0…" for the prerequisite case and "Upgrade to Member…" for the membership case.
- A page that has gone stale shows the server's refusal and never displays a false tick.
- A locked page's HTML and React payload contain no `sourceUrl`, `muxPlaybackId`, `muxAssetId`, password, token or Stripe fields.

**Use-case differences:** two flows of the Mini-Project 1 use case are only partly met (no final-level completion message; an expired session shows a generic save error). Neither affects access control; see [design-changes.md](supporting-documents/design-changes.md) DC-21.

**Final regression:** 110/110 unit tests, and 55 browser tests passed, 0 failed, 3 skipped (the opt-in screenshot generator), on two consecutive runs against the production build. The 55 are 26 progression, 19 admin console and 10 public. The progression suite also passed 26/26 through Docker Compose.

Domain tests: `src/lib/progression.test.ts`, `src/lib/access-rules.test.ts`. Server and interface tests: `e2e/progression.spec.ts` (26 tests), run against the isolated `evergrace_test` database. Full evidence is in [test-results.md](supporting-documents/test-results.md).

**Intentional behavior change:** a signed-out visitor can no longer play a Free video assigned to a level above Level 0, because they have no completion records. Free Level 0 videos and Free unassigned videos still play. The seed data contains no Free videos above Level 0.

## 5. Outstanding Domain Decisions

The final curriculum structure, definition of required lessons, mobility-specific progression pathways, and completion policy require domain expert approval.

The current design assumes sequential progression and valid lesson completion records for required lessons in the approved curriculum.

MVP assumptions used by the implementation (not domain-approved; Jujutsu Society checklist items 4, 11, 21 and 32 remain open):

- Every lower-ordered level is a prerequisite of a higher-ordered level.
- A level's required lessons are all lessons in its published videos, the same for every member regardless of plan or mobility track.
- Administrators bypass prerequisites so they can preview content, matching their existing membership preview.

Known limitation: mobility-specific pathways and accessible alternative lessons are not modelled. Upgrading a membership plan unlocks membership-restricted lessons, but it does not resolve every possible progression barrier. For example, it does not help a Seated-track member for whom a required standing lesson is unsuitable. This remains an outstanding domain expert decision.