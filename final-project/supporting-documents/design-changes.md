# EverGrace — Design Changes from Mini-Project 2

**Feature:** Skill Level Progression and Prerequisite System

This document records each place where the TypeScript implementation differs from the Mini-Project 2 UML diagrams (Steps 1–4) and the Java implementation (Step 5), and where it differs from the Mini-Project 1 use case. All entries marked **Implemented** are present in the final source. The diagram edits are listed in [Final UML Update Instructions](#final-uml-update-instructions).

## Domain and Factory (Phase 2)

### DC-01 — Factory is a plain object, not an instantiated class (Implemented)

- **Original:** `public class AccessRuleFactory` with instance methods, used through `new AccessRuleFactory()`.
- **Final:** `export const AccessRuleFactory = { createRule, createDefaultRules }` in `src/lib/access-rules.ts`.
- **Reason:** a Simple Factory has no state. A plain object is the idiomatic TypeScript equivalent, and the operation names and signatures are unchanged.
- **UML update:** required. Mark the factory as a utility object and change the parameter type to `CurriculumLevel[]` (see the instructions below).

### DC-02 — `AccessRuleType` enum becomes a string-literal union (Implemented)

- **Original:** `enum AccessRuleType { MEMBERSHIP, PREREQUISITE }`.
- **Final:** `ACCESS_RULE_TYPES = ["MEMBERSHIP", "PREREQUISITE"] as const` and `type AccessRuleType`.
- **Reason:** this matches how every other enumeration is declared in `src/lib/domain.ts`.
- **UML update:** none. It is still an «enumeration» conceptually.

### DC-03 — `AccessRule` gains a `type` attribute; mandatory rules are found by type (Implemented)

- **Original:** `ProgressionService` checked `rule.getClass() == MembershipAccessRule.class`.
- **Final:** each product exposes `readonly type: AccessRuleType`. `ProgressionService`'s constructor requires both `MEMBERSHIP` and `PREREQUISITE` to be present (`src/lib/progression.ts`).
- **Reason:** an `instanceof` check would require `progression.ts` to import the concrete classes at runtime. That would create a circular import with `access-rules.ts`, which imports `progression.ts`. Checking the discriminant keeps the dependency one-way.
- **Trade-off:** an object that falsely declares `type: "PREREQUISITE"` would pass the check. Rules are only constructed by server code through `AccessRuleFactory`, so this is accepted.
- **UML update:** recommended. Add `+ type: AccessRuleType {readOnly}` to the `AccessRule` interface.

### DC-04 — Shared prerequisite helpers are module functions (Implemented)

- **Original:** package-private static helpers `ProgressionService.computeProgress()` and `precedingLevels()`, called by `PrerequisiteAccessRule`.
- **Final:** the exported pure functions `calculateLevelProgress()`, `getPrerequisiteLevels()` and `hasCompletedPrerequisites()` in `src/lib/progression.ts`.
  - `ProgressionService.canAccessLevel()` and `PrerequisiteAccessRule.isSatisfied()` both call `hasCompletedPrerequisites()`.
- **Reason:** this preserves the Step 3 requirement that prerequisite calculations are not duplicated, without needing Java-style package visibility.
- **UML update:** required. Remove the private `getPrerequisiteLevels()` operation from both classes and show it as a module function.

### DC-05 — Curriculum consistency is checked structurally (Implemented)

- **Original:** `Arrays.equals(levels, other)`, which compares object identity.
- **Final:** `sameCurriculum()` compares level IDs, orders and required lesson IDs.
- **Reason:** the service and the prerequisite rule each keep their own validated, frozen copy, so identity comparison would always fail.
- **UML update:** none.

### DC-06 — Signed-out visitors are evaluated, not rejected (Implemented)

- **Original:** `canAccessVideo(null, video)` returned `false`.
- **Final:** a `null` member is treated as a BASIC visitor with no completions.
- **Reason:** EverGrace already lets signed-out visitors play Free videos. An existing end-to-end test checks this. Under the new rule they can still play Free first-level and unassigned Free videos, but not Free videos above the first level.
- **Behaviour change:** signed-out access to Free videos in Level 1 and above is now denied. The current seed data has no such videos.
- **UML update:** none.

### DC-07 — Administrators bypass the prerequisite rule (Implemented)

- **Original:** the Java sketch had no administrator role.
- **Final:** `hasCompletedPrerequisites()` returns `true` for `role === "ADMIN"`.
- **Reason:** this mirrors the existing `canView()` admin preview (BR-10). Without it, staff could not review higher-level content.
- **UML update:** none.

### DC-08 — `ProgressionService` gains explanation and listing operations (Implemented)

- **Original:** `calculateProgress`, `canAccessLevel`, `canAccessVideo` and `getPrerequisiteLevels`.
- **Final:** those operations are kept, with these additions:
  - `evaluateVideoAccess(member, video)` returns `{ allowed, failedRules }`. `canAccessVideo()` returns its `allowed` value.
  - `getLevelProgressList(member)` returns each level with a `LOCKED`, `AVAILABLE` or `COMPLETED` status and its missing prerequisites.
  - The helper `newlyUnlockedLevels(before, after)` is also added.
- **Reason:** the interface has to say *why* content is locked and *when* a level unlocks. The Mini-Project 1 countermeasure requires explaining which lessons remain.
- **UML update:** recommended. Add these operations to `ProgressionService`.

### DC-09 — `LevelProgress` percentage is a whole number rounded down (Implemented)

- **Original:** `double getPercentage()`.
- **Final:** an integer `percentage`, calculated with `Math.floor`. Completion is decided from the lesson counts, not the percentage.
- **Reason:** the interface shows whole percentages, and rounding down means an unfinished level can never show 100%.
- **UML update:** required. `LevelProgress` loses its three operations (see the instructions below).

### DC-10 — Domain entities become plain data types (Implemented)

- **Original:** the Java `User`, `Level` and `Video` classes.
- **Final:** the types `ProgressionMember`, `CurriculumLevel` (with its required lesson IDs flattened from Video → Chapter → Lesson) and `ProgressionVideo`.
- **Reason:** structural typing means the query layer can supply plain objects. Database data is never mutated inside the domain layer.
- **UML update:** required. Show the three types, and update the signatures that used `User`, `Level` and `Video`.

## Integration (Phase 3)

### DC-11 — Required lessons come only from published videos (Implemented)

- **Final:** `getCurriculum()` (`src/lib/queries.ts`) flattens each level's `PUBLISHED` videos → chapters → lesson IDs. Draft content can never block progression.
- **Publication:** still enforced in `getVideoDetail()`, not as a third access rule, so there remain exactly two mandatory rules.
- **UML update:** none.

### DC-12 — Lesson completion is authorized on the server (Implemented)

- **Original:** Mini-Project 1 selected only the direct-URL misuse case. `setLessonComplete()` accepted any lesson ID.
- **Final:** `setLessonComplete()` (`src/actions/member.ts`):
  - rejects unknown lessons and lessons of unpublished videos (administrators excepted);
  - rejects completion unless `ProgressionService` allows the lesson's video;
  - returns `unlockedLevels` and `relockedLevels` for the interface.
- **Unticking:** deletes only that one record. Later levels' completion history is never deleted; their eligibility is recalculated.
- **Reason:** this is an additional security improvement. It addresses Mini-Project 1 misuse scenario 2 (submitting a locked lesson's ID to fabricate progress).
- **UML update:** none.

### DC-13 — One access decision for every member-facing surface (Implemented)

- **Original:** `toCard()` and `getNotifications()` used `canView()` (membership only).
- **Final:** both use `ProgressionContext.decide()`, which is `ProgressionService.evaluateVideoAccess()`. `toCard()` now *requires* the progression context, so a membership-only fallback cannot be reintroduced by accident.
- **New card fields:** `VideoCard` gains `levelId` and `lockReasons`. `VideoDetail` gains `missingPrerequisites`. `DashboardData` gains `levelProgress`.
- **Reason:** without this, the library, notification bell and video page could disagree about whether a video is locked.
- **UML update:** none.

### DC-14 — Rules are constructed only by server code (Implemented)

- `AccessRuleFactory.createDefaultRules()` is called only in `buildProgressionContext()` (`src/lib/queries.ts`), with levels read from the database.
- No request field selects, configures or supplies an access rule. `lessonCompletionSchema` drops unknown keys such as `userId` or `accessRules`, as tested in `src/lib/validation.test.ts`.
- This also limits the trade-off noted in DC-03.

### DC-15 — Fictional demo accounts and placeholder curriculum (Implemented)

- `prisma/seed.ts` adds placeholder syllabi:
  - Level 1, "Standing Tall": 4 lessons.
  - Level 2, "Tai Chi Weight Shifts": 3 lessons.
- These are created only when the video has no chapters, so re-seeding never deletes members' Level 1 or Level 2 completions.
- `prisma/demo-accounts.ts` creates `demo-member@example.com` (MEMBER, 7/9 Level 0) and `demo-basic@example.com` (BASIC, 9/9 Level 0).
- `prisma/demo-reset.ts` (`npm run db:demo-reset`) restores those two accounts only.
- **Reason:** the original seed data gave Levels 1 and 2 no lessons. Under BR-04 that would have locked Level 2 for every member.
- **UML update:** none (data only).

## User Interface (Phase 4)

### DC-16 — Display data is prepared on the server (Implemented)

- **Original:** the design only listed `LevelProgress` (counts and percentage).
- **Final:** `ProgressionContext` (`src/lib/queries.ts`) also supplies, for each level:
  - `continueSlug`: the first video with unfinished lessons;
  - `planNeeded`: the plan that some of the level's videos still require;
  - `missingFor(levelId)`: the blocking levels, each with a link to continue.
- `setLessonComplete()` returns `planNeeded` for each newly unlocked level.
- **Reason:** components must not recalculate eligibility. `planNeeded` is a display hint only (it uses `canView()`), and `MembershipAccessRule` remains the actual check.
- **UML update:** none. These are presentation fields of the query layer.

### DC-17 — Prerequisite locks route to an explanation, not to the upgrade dialog (Implemented)

- **Original:** every locked card and notification opened the plan-upgrade dialog.
- **Final:** `VideoCard` and `NotificationBell` open the upgrade dialog only for a lock caused by membership alone. A prerequisite lock opens the video page, where `LockedStage` explains what to finish.
- **Reason:** an upgrade cannot unlock a prerequisite lock, so offering one would mislead the member.
- **UML update:** none.

### DC-18 — The roadmap is disabled when locked; the server stays the boundary (Implemented)

- **Behaviour:**
  - `Syllabus` disables its lesson buttons on locked videos, which also removes them from keyboard focus.
  - It sends one request at a time.
  - It never ticks a lesson optimistically.
  - It announces unlocks and relocks in an `aria-live` region and shows errors in `role="alert"`.
  - It refreshes through the existing `useDataRefresh` hook.
- **Test finding:** React ignores clicks on a button whose props say `disabled`, even if the attribute is removed in the browser. The security test therefore replays a captured Server Action request with a swapped lesson ID, which is the genuine Mini-Project 1 misuse scenario 2. A tampered button would never have reached the server at all.
- **UML update:** none.

## Verification (Phase 5)

### DC-19 — Accessible colour for new lock indicators (Implemented)

- **Original (Phase 4):** the new "Locked" pill, roadmap lock note, error message and "Complete … first" labels used the existing `--warn` text colour.
- **Final:** they use the existing `--notice-fg` token instead.
- **Reason:** an automated WCAG check measured `--warn` on `--warn-soft` at 3.79:1 in the light theme, below the 4.5:1 minimum. `--notice-fg` passes in the light, dark and high-contrast themes.
- **Not changed:** the pre-existing `--warn` elements ("Upgrade to watch", Premium badge) and the dark-theme primary button (2.95:1). Fixing those would change app-wide design tokens, outside this feature's scope. They are recorded in `test-results.md`.
- **UML update:** none.

### DC-20 — Empty prerequisite wording (Implemented)

- A locked level whose blocking level has no published lessons now reads "(no lessons published yet)" instead of "(0 lessons left)". This applies on the dashboard and on the locked video page.
- **UML update:** none.

## Differences from the Mini-Project 1 Use Case (Phase 6 review)

### DC-21 — Use case and countermeasure: what differs (recorded, not changed)

| Mini-Project 1 text | Implementation | Status |
|---|---|---|
| Countermeasure uses `requireViewer()` | Playback uses `getViewer()`, so signed-out visitors keep eligible Free content; completion uses `requireViewer()` | Intentional |
| A proposed `canAccessLevel()` denies access | `ProgressionService.canAccessLevel()` exists. Playback goes through `evaluateVideoAccess()` → `PrerequisiteAccessRule`; both call `hasCompletedPrerequisites()` | Equivalent |
| Deny and "explain which lessons remain" | The page names the unfinished levels, the number of lessons left, and links to the next unfinished video. The individual lesson titles are not listed on the locked page. | Partial |
| Completion message "and a link to the next level" | The message links to the dashboard's skill progress, which links to the next level | One extra click |
| "If there is no next level … a message confirming completion of the final level" | **Not implemented.** The final level shows "Completed" on the dashboard; the roadmap shows no special message. | Gap |
| "If the member's session has expired, the system asks them to sign in" | The server refuses and nothing is saved, but the message shown is the generic "We couldn't save that lesson. Please check your connection and try again." (observed in the Phase 6 rehearsal) | Partial gap |
| Save failure shows an error with a retry option | Error shown; the member retries by ticking again | Met |
| Higher-plan video in the next level stays locked and shows the plan | As described | Met |

- **Reason for recording rather than changing:** Phase 6 was limited to documentation. Neither gap affects access control.
- **UML update:** none.

## Final UML Update Instructions

Source of truth: `src/lib/progression.ts`, `src/lib/access-rules.ts`, `src/lib/domain.ts` and `prisma/schema.prisma`. The original Mini-Project 2 diagrams are **not** modified; these instructions are for new final diagrams.

**Notation used below**
- `[0..1]` after a parameter means it may be `null`.
- All TypeScript type attributes are public. `{readOnly}` is shown only where the source declares it.

### Element specifications

#### AccessRuleType — «enumeration»
- **Kind:** string-literal union, derived from the constant `ACCESS_RULE_TYPES`.
- **Literals:** `MEMBERSHIP`, `PREREQUISITE` (unchanged).

#### AccessRule — «interface»
- **Existing:** `+ isSatisfied(user: User, video: Video): Boolean`
- **Final:**
  - `+ type: AccessRuleType {readOnly}` (new)
  - `+ isSatisfied(member: ProgressionMember [0..1], video: ProgressionVideo): Boolean`
- **Reason:** DC-03, DC-06, DC-10.

#### MembershipAccessRule — class
- **Final:**
  - `+ type: AccessRuleType = "MEMBERSHIP" {readOnly}` (new)
  - `+ isSatisfied(member: ProgressionMember [0..1], video: ProgressionVideo): Boolean`
- **Relationships:** realizes `AccessRule`; depends on the module function `canView()`.
- **Reason:** DC-03; reuses existing logic.

#### PrerequisiteAccessRule — class
- **Existing:** `- levels: Level[]`; `isSatisfied()`; `- getPrerequisiteLevels(level)`
- **Final:**
  - `+ levels: CurriculumLevel[] {readOnly}` (was private)
  - `+ type: AccessRuleType = "PREREQUISITE" {readOnly}` (new)
  - `+ «constructor» PrerequisiteAccessRule(levels: CurriculumLevel[])`
  - `+ isSatisfied(member: ProgressionMember [0..1], video: ProgressionVideo): Boolean`
  - **Remove** `getPrerequisiteLevels()`.
- **Relationships:** realizes `AccessRule`; directed association to `CurriculumLevel`, role `levels`, `0..*`; depends on `validateCurriculum()` and `hasCompletedPrerequisites()`.
- **Reason:** DC-03, DC-04. `levels` is public so the service can check that both use the same curriculum (DC-05).

#### AccessRuleFactory — «utility» (a constant object, not an instantiable class)
- **Final (show as static, underlined):**
  - `+ createRule(type: AccessRuleType, levels: CurriculumLevel[]): AccessRule`
  - `+ createDefaultRules(levels: CurriculumLevel[]): AccessRule[]`
- **No attributes.** `createRule` throws `Error` for an unsupported type.
- **Reason:** DC-01.

#### ProgressionService — class
- **Existing:** `- levels: Level[]`; `- accessRules: AccessRule[]`; `calculateProgress`, `canAccessLevel`, `canAccessVideo`; `- getPrerequisiteLevels`
- **Final attributes:**
  - `- levels: CurriculumLevel[] {readOnly}`
  - `- accessRules: AccessRule[] {readOnly}`
- **Final operations:**
  - `+ «constructor» ProgressionService(levels: CurriculumLevel[], accessRules: AccessRule[])`
  - `+ getLevels(): CurriculumLevel[]`
  - `+ calculateProgress(member: ProgressionMember [0..1], level: CurriculumLevel): LevelProgress`
  - `+ canAccessLevel(member: ProgressionMember [0..1], level: {id: String}): Boolean`
  - `+ evaluateVideoAccess(member: ProgressionMember [0..1], video: ProgressionVideo [0..1]): VideoAccessDecision`
  - `+ canAccessVideo(member: ProgressionMember [0..1], video: ProgressionVideo [0..1]): Boolean`
  - `+ getLevelProgressList(member: ProgressionMember [0..1]): LevelProgressView[]`
  - **Remove** `getPrerequisiteLevels()`.
- **Reason:** DC-04, DC-08, DC-10.

#### LevelProgress — «type» (plain data; no operations)
- **Existing:** `userId`, `levelId`, `totalRequiredLessons`, `completedRequiredLessons`; `getPercentage()`, `isCompleted()`, `getRemainingLessons()`
- **Final attributes:**
  - `userId: String [0..1]`
  - `levelId: String`
  - `levelName: String` (new)
  - `order: Integer` (new)
  - `totalRequiredLessons: Integer`
  - `completedRequiredLessons: Integer`
  - `remainingLessons: Integer` (replaces the operation)
  - `percentage: Integer` (replaces `getPercentage(): Double`)
  - `completed: Boolean` (replaces `isCompleted()`)
- **Remove all three operations.**
- **Reason:** DC-09, DC-10.

#### Supporting types (new)

| Name | Kind | Attributes |
|---|---|---|
| `LevelStatus` | «enumeration» (union) | `LOCKED`, `AVAILABLE`, `COMPLETED` |
| `LevelProgressView` | «type» = `LevelProgress` plus two attributes | `status: LevelStatus`; `missingPrerequisites: {levelId: String, levelName: String, remainingLessons: Integer}[0..*]` |
| `VideoAccessDecision` | «type» | `allowed: Boolean`; `failedRules: AccessRuleType[]` |
| `CurriculumLevel` | «type» | `id: String`; `order: Integer`; `name: String`; `requiredLessonIds: String[] {readOnly}` |
| `ProgressionMember` | «type» | `id: String`; `plan: Plan`; `role: Role [0..1]`; `completedLessonIds: Set<String> {readOnly}` |
| `ProgressionVideo` | «type» | `access: AccessLevel`; `levelId: String [0..1]` |
| `ProgressionConfigError` | class | generalization to the built-in `Error` |

`LevelProgressView` is a TypeScript type intersection. If drawn as a generalization to `LevelProgress`, label it «type extension»: it is not class inheritance.

#### Existing data models: User, Level, Video, Chapter, Lesson, LessonCompletion
- These are Prisma models: **data only**. **Remove the getter operations** shown in Mini-Project 2 (`getPlan`, `getCompletions`, `getOrder`, `getVideos`, `getRequiredLessons`, `getChapters`, `isPublished`, `getAccessLevel`, `getLessons`, `getDuration`, `getId`, `getCompletedAt`, `getLessonId`). None exists in the code.
- Attributes are public fields on the generated types. The attributes already shown are still accurate; no schema change was made.

### Module functions (do not assign these to a class)

Show them in a «utility» box per module, or leave them out.

| Module | Function |
|---|---|
| `progression` | `createProgressionMember(member: {id, plan, role [0..1]}, completedLessonIds: Iterable<String>): ProgressionMember` |
| `progression` | `validateCurriculum(levels: CurriculumLevel[]): CurriculumLevel[]` |
| `progression` | `sameCurriculum(a: CurriculumLevel[], b: CurriculumLevel[]): Boolean` |
| `progression` | `calculateLevelProgress(member [0..1], level: CurriculumLevel): LevelProgress` |
| `progression` | `isLevelCompleted(totalRequired: Integer, completedRequired: Integer): Boolean` |
| `progression` | `getPrerequisiteLevels(levels: CurriculumLevel[], target: {order: Integer}): CurriculumLevel[]` |
| `progression` | `hasCompletedPrerequisites(member [0..1], levels: CurriculumLevel[], levelId: String): Boolean` |
| `progression` | `newlyUnlockedLevels(before: LevelProgressView[], after: LevelProgressView[]): LevelProgressView[]` |
| `domain` (existing) | `canView(video: {access: AccessLevel}, viewer: {plan: Plan, role: Role [0..1]} [0..1]): Boolean` |
| `queries` (application layer) | `getCurriculum()`, `getCompletedLessonIds(userId)`, `getProgressionContext(viewer [0..1])`; the private `buildProgressionContext()` is where rules and the service are created |

### List A — final comprehensive class diagram

**Structural relationships**

| From | To | Type | Multiplicity and role |
|---|---|---|---|
| Level | Video | Aggregation | 0..1 `assignedLevel` — 0..* `videos` (unchanged) |
| Video | Chapter | Composition | 1 — 0..* (unchanged) |
| Chapter | Lesson | Composition | 1 — 0..* (unchanged) |
| User | LessonCompletion | Composition | 1 `member` — 0..* `completionHistory` (unchanged) |
| Lesson | LessonCompletion | Association | 1 `completedLesson` — 0..* `completions` (unchanged) |
| User | LevelProgress | Association (by `userId`) | **0..1** (null for a signed-out visitor) — 0..* `progressSummaries` |
| Level | LevelProgress | Association (by `levelId`) | 1 `evaluatedLevel` — 0..* `progressSummaries` (unchanged) |
| ProgressionService | CurriculumLevel | Directed association (was → Level) | 0..* — 0..* `levels` |
| PrerequisiteAccessRule | CurriculumLevel | Directed association | 0..* — 0..* `levels` |
| ProgressionService | AccessRule | Aggregation | 0..* — **2..*** `accessRules` (was 1..*; both mandatory types are required) |
| MembershipAccessRule | AccessRule | Realization | — |
| PrerequisiteAccessRule | AccessRule | Realization | — |

**Implementation dependencies (dashed arrows, no multiplicity)**

- `ProgressionService` → `ProgressionMember`, `ProgressionVideo`, `LevelProgress`, `LevelProgressView`, `VideoAccessDecision` (this replaces its dependencies on `User` and `Video`).
- `MembershipAccessRule`, `PrerequisiteAccessRule` → `ProgressionMember`, `ProgressionVideo`.
- `CurriculumLevel`, `ProgressionMember`, `ProgressionVideo` «derive» from `Level`, `User` with `LessonCompletion`, and `Video`; the query layer builds them.
- `ProgressionService` does **not** depend on either concrete rule class.

### List B — final Factory pattern participant diagram

Participants: `AccessRuleFactory`, `AccessRuleType`, `AccessRule`, `MembershipAccessRule`, `PrerequisiteAccessRule`, `ProgressionService`, with the signatures above.

| From | To | Type |
|---|---|---|
| AccessRuleFactory | MembershipAccessRule | «create» dependency |
| AccessRuleFactory | PrerequisiteAccessRule | «create» dependency |
| AccessRuleFactory | AccessRuleType | «use» dependency |
| AccessRuleFactory | AccessRule | dependency, labelled "returns" |
| MembershipAccessRule, PrerequisiteAccessRule | AccessRule | realization |
| ProgressionService | AccessRule | aggregation, 0..* — 2..* `accessRules` |

Add a note: "Rules are created only by `buildProgressionContext()` in the query layer, then passed to `ProgressionService`." If space allows, add «use» dependencies from `MembershipAccessRule` to `canView` and from `PrerequisiteAccessRule` to `hasCompletedPrerequisites`.
