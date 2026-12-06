# EverGrace — Design Summary

**Course:** COMP 370 — Final Project, Track A (Development)  
**Student:** Zaid Al-Obaidi · 300225793 · Zaid.al-obaidi@student.ufv.ca  
**Feature:** Skill Level Progression and Prerequisite System  
**Pattern:** Factory — Simple Factory

## 1. Architecture

| Layer | Responsibility | Source |
|---|---|---|
| Domain (pure TypeScript) | Progress, prerequisites, access rules, combined decision | `src/lib/progression.ts`, `src/lib/access-rules.ts` |
| Queries | Published curriculum, the member's own completions, one access decision for every video surface | `getCurriculum()`, `getCompletedLessonIds()`, `getProgressionContext()`, `getVideoDetail()` and others in `src/lib/queries.ts` |
| Actions | Authorized lesson completion; reports levels unlocked or relocked | `setLessonComplete()` in `src/actions/member.ts` |
| Components | Display server decisions; never decide eligibility | `level-progress.tsx`, `player/locked-stage.tsx`, `player/syllabus.tsx`, `video-card.tsx`, `notification-bell.tsx` |

The domain imports nothing from Prisma, React or Next. Each page adds at most two reads (curriculum and completions), with no per-video queries.

## 2. Data Model

The existing Prisma schema already supports the feature: `Level.order` gives the sequence, `Video.levelId` (optional) assigns videos, `Chapter` and `Lesson` hold the content, and `LessonCompletion @@unique([userId, lessonId])` prevents duplicates. **`LevelProgress` is calculated, never stored.**

**This feature adds no migration and changes no schema.** For testing, the project's two *existing* migrations were applied to a new, isolated database (`evergrace_test`). Placeholder lessons for Levels 1 and 2 and two fictional demo accounts are seed data only.

## 3. UML Relationships

Preserved from Mini-Project 2: Video ◆ Chapter ◆ Lesson and User ◆ LessonCompletion (composition); Level ◇ Video (aggregation, 0..1 — 0..*); Lesson — LessonCompletion and User/Level — LevelProgress (association); ProgressionService ◇ AccessRule (aggregation); both rules realize `AccessRule`.

Refinements: the service now references the flattened `CurriculumLevel` rather than `Level`; it requires **2..\*** rules (was 1..\*); a `LevelProgress` for a signed-out visitor has no user. Diagram edits are specified in [design-changes.md](supporting-documents/design-changes.md).

## 4. Factory Pattern: Java to TypeScript

| Participant | Java (Mini-Project 2) | TypeScript |
|---|---|---|
| Type selector | `enum AccessRuleType` | `ACCESS_RULE_TYPES` array with a union type |
| Product | `interface AccessRule` | `interface AccessRule { type; isSatisfied(member, video) }` |
| Concrete products | `MembershipAccessRule`, `PrerequisiteAccessRule` | Same names; they delegate to the existing `canView()` and the shared `hasCompletedPrerequisites()` |
| Factory | `class AccessRuleFactory` | Stateless object: `createRule(type, levels)`, `createDefaultRules(levels)` |
| Consumer | `class ProgressionService` | Class with `calculateProgress`, `canAccessLevel`, `canAccessVideo`, plus `evaluateVideoAccess` and `getLevelProgressList` |

Only server code (`buildProgressionContext()`) builds rules; no request can supply them. The service rejects a configuration missing either rule. Rules are identified by `type` instead of Java's `getClass()`, which avoids a circular import.

## 5. Misuse-Case Countermeasure

**Misuse case (Mini-Project 1):** a member who has not finished the prerequisites opens an advanced video's URL directly.

1. `getViewer()` (`src/lib/auth.ts`) identifies the member from the session.
2. `getVideoDetail()` (`src/lib/queries.ts`) hides unpublished videos and loads **that member's own** completions.
3. `ProgressionService.evaluateVideoAccess()` runs `MembershipAccessRule` and `PrerequisiteAccessRule`.
4. If either fails, `sourceUrl` and `muxPlaybackId` are never sent to the page.

**Additional protection:** `setLessonComplete()` identifies the member with `requireViewer()` and refuses to record a lesson the member cannot access, so progress cannot be fabricated.

## 6. Main Differences from Mini-Project 2

- Java entity classes became plain data types; the Prisma models have no getter methods.
- Signed-out visitors are evaluated as Basic rather than rejected, and so lose Free videos above Level 0.
- Administrators bypass prerequisites, matching their existing preview.
- `LevelProgress` is plain data with a whole-number percentage, rounded down.
- Only lessons of published videos count.

## 7. Testing

| Check | Result |
|---|---|
| Typecheck and production build | Pass |
| Unit tests (`npm test`) | 110/110 |
| Browser suite on the production build, two runs | 55 passed, 0 failed, 3 skipped (opt-in screenshot generator): 26 progression, 19 admin, 10 public |
| Docker Compose, progression suite, two runs | 26/26 |

Criteria that cannot occur in the running application (AC-10, AC-13) are verified by unit tests and a database constraint. See [test-results.md](supporting-documents/test-results.md).

## 8. Limitations

- The progression rules are MVP assumptions without domain approval.
- Mobility-specific pathways are not modelled; a plan upgrade does not remove every barrier.
- Locked videos still show titles and transcripts.
- No final-level completion message; an expired session shows a generic save error.
- Pre-existing and unchanged: the watch-time endpoint accepts reports for locked videos; some app-wide colours are below 4.5:1 contrast; the sign-in callback redirects to the server's own origin.
- No real screen-reader testing was performed.
