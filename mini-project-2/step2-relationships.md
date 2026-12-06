# Mini-Project 2 — Step 2: Relationship Analysis


**Name**: Zaid Al-Obaidi
**Student ID**: 300225793
**Track:** A — Development  
**Feature:** Skill Level Progression and Prerequisite System

---

## 1. Introduction

The purpose of this step is to identify, classify, and justify the relationships between the eight classes defined in Step 1. Each relationship is evaluated based on ownership, lifecycle dependency, and how the classes interact.

The design preserves the existing EverGrace data models while introducing two new classes, `LevelProgress` and `ProgressionService`, to support the proposed progression system.

## 2. Relationship Summary

| # | Source Class | Target Class | Relationship | Multiplicity |
|---|---|---|---|---|
| 1 | Level | Video | Aggregation | 0..1 — 0..* |
| 2 | Video | Chapter | Composition | 1 — 0..* |
| 3 | Chapter | Lesson | Composition | 1 — 0..* |
| 4 | User | LessonCompletion | Composition | 1 — 0..* |
| 5 | Lesson | LessonCompletion | Association | 1 — 0..* |
| 6 | User | LevelProgress | Association | 1 — 0..* |
| 7 | Level | LevelProgress | Association | 1 — 0..* |
| 8 | ProgressionService | Level | Directed Association | 0..* — 0..* |
| 9 | ProgressionService | User | Dependency | N/A |
| 10 | ProgressionService | Video | Dependency | N/A |
| 11 | ProgressionService | LevelProgress | Dependency | N/A |

## 3. Relationship Analysis

### 3.1 Level — Video

- **Relationship Type:** Aggregation
- **Multiplicity:** Level (0..1) — Video (0..*)
- **Role Names:** `assignedLevel`, `videos`
- **Decision Test:** Question 3 — Independently meaningful parts.

**Justification:** A level groups instructional videos, but videos can exist independently without being assigned to a particular skill level.

The existing Prisma schema supports this relationship through the optional `levelId` attribute in the `Video` model.

### 3.2 Video — Chapter

- **Relationship Type:** Composition
- **Multiplicity:** Video (1) — Chapter (0..*)
- **Role Names:** Not required.
- **Decision Test:** Question 2 — Lifecycle dependency.

**Justification:** A chapter is an integral part of a specific instructional video and cannot exist independently of that video.

The existing Prisma schema enforces this relationship through a required `videoId` attribute and cascade deletion.

### 3.3 Chapter — Lesson

- **Relationship Type:** Composition
- **Multiplicity:** Chapter (1) — Lesson (0..*)
- **Role Names:** Not required.
- **Decision Test:** Question 2 — Lifecycle dependency.

**Justification:** A lesson belongs to exactly one chapter and is deleted when its parent chapter is deleted.

The chapter therefore controls the lifecycle of its associated lessons.

### 3.4 User — LessonCompletion

- **Relationship Type:** Composition
- **Multiplicity:** User (1) — LessonCompletion (0..*)
- **Role Names:** `member`, `completionHistory`
- **Decision Test:** Question 2 — Lifecycle dependency.

**Justification:** A lesson completion record forms part of a member's learning history and has no meaning without the member who completed the lesson.

When a user is deleted, their associated lesson completion records are also deleted.

### 3.5 Lesson — LessonCompletion

- **Relationship Type:** Association
- **Multiplicity:** Lesson (1) — LessonCompletion (0..*)
- **Role Names:** `completedLesson`, `completions`
- **Decision Test:** Question 4 — Reference relationship.

**Justification:** Each lesson completion record references a specific lesson, while ownership of the member's learning history is assigned to the `User` class.

Although the database applies cascade deletion to both `User` and `Lesson`, the UML design assigns `User` as the single composite owner of `LessonCompletion`. The relationship with `Lesson` remains a required association with a deletion constraint.

The database also enforces uniqueness for each `userId` and `lessonId` combination, preventing duplicate completion records.

### 3.6 User — LevelProgress

- **Relationship Type:** Association
- **Multiplicity:** User (1) — LevelProgress (0..*)
- **Role Names:** `member`, `progressSummaries`
- **Decision Test:** Question 4 — Reference relationship.

**Justification:** A `LevelProgress` object references a specific member but is calculated by `ProgressionService` rather than permanently owned by the `User` object.

A member may have progress summaries for multiple skill levels.

### 3.7 Level — LevelProgress

- **Relationship Type:** Association
- **Multiplicity:** Level (1) — LevelProgress (0..*)
- **Role Names:** `evaluatedLevel`, `progressSummaries`
- **Decision Test:** Question 4 — Reference relationship.

**Justification:** Each `LevelProgress` object references the skill level being evaluated, while the same level can be referenced by progress summaries belonging to different members.

The progress summary is calculated on demand rather than stored as a separate database entity.

### 3.8 ProgressionService — Level

- **Relationship Type:** Directed Association
- **Multiplicity:** ProgressionService (0..*) — Level (0..*)
- **Role Names:** `levels` at the Level end.
- **Decision Test:** Question 4 — Reference relationship.

**Justification:** `ProgressionService` maintains references to available skill levels through its `levels` attribute but does not own or control their lifecycle.

This relationship is modeled as a directed association because the service maintains references to level objects without requiring the level objects to reference the service.

### 3.9 ProgressionService — User

- **Relationship Type:** Dependency
- **Multiplicity:** Not applicable.
- **Role Names:** Not applicable.

**Justification:** `ProgressionService` receives `User` objects as method parameters to evaluate member progress and membership permissions without maintaining permanent references to those objects.

### 3.10 ProgressionService — Video

- **Relationship Type:** Dependency
- **Multiplicity:** Not applicable.
- **Role Names:** Not applicable.

**Justification:** `ProgressionService` uses `Video` objects to determine whether members satisfy both skill progression prerequisites and membership access requirements.

### 3.11 ProgressionService — LevelProgress

- **Relationship Type:** Dependency
- **Multiplicity:** Not applicable.
- **Role Names:** Not applicable.

**Justification:** `ProgressionService` creates and returns `LevelProgress` objects when calculating member progress without retaining ownership of the returned objects.

## 4. Relationship Distribution

| Relationship Type | Quantity |
|---|---:|
| Generalization / Inheritance | 0 |
| Composition | 3 |
| Aggregation | 1 |
| Association | 3 |
| Directed Association | 1 |
| Dependency | 3 |
| **Total** | **11** |

No inheritance relationships have been introduced because none of the current classes demonstrate a genuine is-a relationship.

Dependencies do not include multiplicities or association-end role names because they represent usage between classes rather than structural connections between object instances.

## 5. Classic Relationship Pattern Comparison

### Vehicle–VehiclePart and Video–Chapter

The composition relationship between `Video` and `Chapter` is structurally similar to the Vehicle–VehiclePart composition example.

In both relationships, a whole object contains dependent components that are defined within the context of that whole. In EverGrace, a chapter is created as part of a specific instructional video and cannot exist independently of that video. If the video is deleted, its associated chapters are also deleted.

This is similar to a vehicle-part model in which a particular component is exclusively owned by a vehicle and its lifecycle depends on that vehicle.

Both relationships demonstrate strong ownership and lifecycle dependency, which justify modeling them using composition rather than aggregation or ordinary association.

## 6. Updated UML Class Diagram

![EverGrace Step 2 UML Class Diagram](./step2-class-diagram.png)

### UML Notation

| Notation | Meaning |
|---|---|
| Solid line | Association |
| Solid line with open arrow | Directed association |
| Solid line with hollow diamond | Aggregation |
| Solid line with filled diamond | Composition |
| Dashed line with open arrow | Dependency |

## 7. Design Decisions and Consistency

The updated UML class diagram preserves all eight classes, attributes, and operations established in Step 1.

The following design decisions ensure consistency:

- Existing EverGrace data models are reused without introducing unnecessary database tables.
- `LevelProgress` remains a calculated object rather than a persistent database entity.
- `ProgressionService` centralizes progression and prerequisite evaluation.
- Membership access restrictions remain applicable after a skill level is unlocked.
- `LessonCompletion` has one composite owner, represented by the `User` class.
- The relationship between `ProgressionService` and `Level` has been refined from a dependency to a directed association because the service maintains a collection of level objects.
- Inheritance has not been introduced unnecessarily.

The proposed relationships involving `LevelProgress` and `ProgressionService` represent design decisions rather than existing database constraints.

## 8. Conclusion

The relationship analysis establishes a consistent object-oriented structure for the Skill Level Progression and Prerequisite System. The selected relationships reflect the existing EverGrace database architecture while supporting the proposed progression functionality.

This refined class diagram provides the foundation for Step 3, where interfaces, abstract classes, and is-a versus has-a relationships will be evaluated.

