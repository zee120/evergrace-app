/**
 * Skill Level Progression — pure domain logic (COMP 370 Final Project).
 *
 * Calculates a member's progress within each skill level and decides whether
 * the levels before a given level are complete. `ProgressionService` is the
 * consumer of the Factory pattern: it receives the AccessRule objects built by
 * `AccessRuleFactory` (./access-rules.ts) and grants video access only when
 * every configured rule is satisfied.
 *
 * Like ./domain.ts, this module imports nothing from Prisma, React, or Next.
 * Its only imports from ./access-rules are type-only (erased at compile time),
 * so there is no runtime import cycle: access-rules → progression, never back.
 *
 * MVP assumptions (pending Jujutsu Society approval — DOMAIN_CHECKLISTS §5,
 * items 4, 11, 21):
 *  - Levels are sequential by `order`; every lower level is a prerequisite.
 *  - A level's required lessons are all lessons of its PUBLISHED videos. The
 *    query layer supplies them; this module never sees draft content.
 *  - A lesson is complete when the member has a LessonCompletion record for it.
 */

import type { AccessRule, AccessRuleType } from "./access-rules";
import type { AccessLevel, Plan, Role } from "./domain";

// ---------------------------------------------------------------------------
// Input shapes — the contract the query layer must satisfy
// ---------------------------------------------------------------------------

/** One skill level, flattened from Level → Video → Chapter → Lesson. */
export type CurriculumLevel = {
  id: string;
  order: number;
  name: string;
  requiredLessonIds: readonly string[];
};

/** The member being evaluated. `null` everywhere means a signed-out visitor. */
export type ProgressionMember = {
  id: string;
  plan: Plan;
  role?: Role;
  completedLessonIds: ReadonlySet<string>;
};

/** The parts of a Video that access rules need. */
export type ProgressionVideo = {
  access: AccessLevel;
  levelId: string | null;
};

export type LevelStatus = "LOCKED" | "AVAILABLE" | "COMPLETED";

/** Calculated on demand from completion records, never stored (UML: LevelProgress). */
export type LevelProgress = {
  userId: string | null;
  levelId: string;
  levelName: string;
  order: number;
  totalRequiredLessons: number;
  completedRequiredLessons: number;
  remainingLessons: number;
  /** Whole percent, rounded down so an unfinished level never reads 100%. */
  percentage: number;
  completed: boolean;
};

export type LevelProgressView = LevelProgress & {
  status: LevelStatus;
  /** Earlier levels that are not complete yet. Empty unless status is LOCKED. */
  missingPrerequisites: { levelId: string; levelName: string; remainingLessons: number }[];
};

export type VideoAccessDecision = {
  allowed: boolean;
  /** Every rule that failed, so the UI can explain all reasons at once. */
  failedRules: AccessRuleType[];
};

export class ProgressionConfigError extends Error {}

// ---------------------------------------------------------------------------
// Member construction
// ---------------------------------------------------------------------------

/**
 * Builds a member from raw completion IDs. Repeated IDs collapse into one
 * entry, so a duplicated completion can never count twice (BR-03).
 */
export function createProgressionMember(
  member: { id: string; plan: Plan; role?: Role },
  completedLessonIds: Iterable<string>,
): ProgressionMember {
  return { id: member.id, plan: member.plan, role: member.role, completedLessonIds: new Set(completedLessonIds) };
}

const NO_COMPLETIONS: ReadonlySet<string> = new Set();

function completionsOf(member: ProgressionMember | null): ReadonlySet<string> {
  return member?.completedLessonIds ?? NO_COMPLETIONS;
}

// ---------------------------------------------------------------------------
// Curriculum validation
// ---------------------------------------------------------------------------

/**
 * Returns a frozen copy sorted by order, with required lesson IDs de-duplicated.
 * Throws on a missing level ID or a duplicate ID/order, so an inconsistent
 * curriculum fails closed instead of producing an ambiguous level sequence.
 */
export function validateCurriculum(levels: readonly CurriculumLevel[]): readonly CurriculumLevel[] {
  if (!Array.isArray(levels)) throw new ProgressionConfigError("A curriculum level list is required.");

  const ids = new Set<string>();
  const orders = new Set<number>();
  const copy = (levels as readonly CurriculumLevel[]).map((level): CurriculumLevel => {
    if (!level || typeof level.id !== "string" || level.id.length === 0) {
      throw new ProgressionConfigError("Every skill level needs an ID.");
    }
    if (!Number.isInteger(level.order)) {
      throw new ProgressionConfigError(`Skill level ${level.id} has an invalid order.`);
    }
    if (ids.has(level.id) || orders.has(level.order)) {
      throw new ProgressionConfigError("Duplicate skill level ID or order.");
    }
    ids.add(level.id);
    orders.add(level.order);
    return Object.freeze({
      id: level.id,
      order: level.order,
      name: level.name,
      requiredLessonIds: Object.freeze([...new Set(level.requiredLessonIds)]),
    });
  });

  return Object.freeze(copy.sort((a, b) => a.order - b.order));
}

/** True when two curricula describe the same levels and required lessons. */
export function sameCurriculum(a: readonly CurriculumLevel[], b: readonly CurriculumLevel[]): boolean {
  if (a.length !== b.length) return false;
  const byId = new Map(b.map((level) => [level.id, level]));
  return a.every((level) => {
    const other = byId.get(level.id);
    if (!other || other.order !== level.order) return false;
    const required = new Set(other.requiredLessonIds);
    const own = new Set(level.requiredLessonIds);
    return required.size === own.size && [...own].every((id) => required.has(id));
  });
}

// ---------------------------------------------------------------------------
// Progress calculation (BR-03, BR-04, BR-08)
// ---------------------------------------------------------------------------

/**
 * completed required lessons ÷ total required lessons × 100. Only the given
 * member's own completions are consulted, and completions of lessons outside
 * this level are ignored.
 */
export function calculateLevelProgress(
  member: ProgressionMember | null,
  level: CurriculumLevel,
): LevelProgress {
  const completedIds = completionsOf(member);
  const required = new Set(level.requiredLessonIds);
  let completedCount = 0;
  for (const lessonId of required) if (completedIds.has(lessonId)) completedCount += 1;

  const total = required.size;
  return {
    userId: member?.id ?? null,
    levelId: level.id,
    levelName: level.name,
    order: level.order,
    totalRequiredLessons: total,
    completedRequiredLessons: completedCount,
    remainingLessons: total - completedCount,
    percentage: total === 0 ? 0 : Math.floor((completedCount / total) * 100),
    completed: isLevelCompleted(total, completedCount),
  };
}

/** A level with no required lessons is never considered complete (BR-04, AC-11). */
export function isLevelCompleted(totalRequired: number, completedRequired: number): boolean {
  return totalRequired > 0 && completedRequired === totalRequired;
}

/** Every level that comes before `target` in the sequence (BR-02). */
export function getPrerequisiteLevels(
  levels: readonly CurriculumLevel[],
  target: { order: number },
): CurriculumLevel[] {
  return levels.filter((level) => level.order < target.order);
}

/**
 * The single prerequisite check shared by ProgressionService.canAccessLevel and
 * PrerequisiteAccessRule, so the calculation exists in one place only.
 *
 * - Admins bypass it, mirroring `canView()`'s admin preview.
 * - An unknown level ID is denied (BR-09, AC-13).
 * - The first level has no prerequisites (BR-01).
 */
export function hasCompletedPrerequisites(
  member: ProgressionMember | null,
  levels: readonly CurriculumLevel[],
  levelId: string,
): boolean {
  if (member?.role === "ADMIN") return true;
  const level = levels.find((candidate) => candidate.id === levelId);
  if (!level) return false;
  return getPrerequisiteLevels(levels, level).every(
    (previous) => calculateLevelProgress(member, previous).completed,
  );
}

/** Levels whose status moved from LOCKED to unlocked between two snapshots. */
export function newlyUnlockedLevels(
  before: readonly LevelProgressView[],
  after: readonly LevelProgressView[],
): LevelProgressView[] {
  const wasLocked = new Set(before.filter((l) => l.status === "LOCKED").map((l) => l.levelId));
  return after.filter((level) => wasLocked.has(level.levelId) && level.status !== "LOCKED");
}

// ---------------------------------------------------------------------------
// ProgressionService — the Factory pattern's consumer
// ---------------------------------------------------------------------------

/** Mandatory rule types. Typed against AccessRuleType so a rename fails to compile. */
const MANDATORY_RULE_TYPES: readonly AccessRuleType[] = ["MEMBERSHIP", "PREREQUISITE"];

export class ProgressionService {
  private readonly levels: readonly CurriculumLevel[];
  private readonly accessRules: readonly AccessRule[];

  /**
   * Rejects an incomplete or inconsistent configuration (BR-07, AC-10): both
   * mandatory rules must be present, and the prerequisite rule must have been
   * built from the same curriculum as the service.
   */
  constructor(levels: readonly CurriculumLevel[], accessRules: readonly AccessRule[]) {
    this.levels = validateCurriculum(levels);

    if (!Array.isArray(accessRules)) throw new ProgressionConfigError("Access rules are required.");
    for (const rule of accessRules) {
      if (!rule || typeof rule.isSatisfied !== "function") {
        throw new ProgressionConfigError("Every access rule must implement isSatisfied().");
      }
    }
    for (const type of MANDATORY_RULE_TYPES) {
      if (!accessRules.some((rule) => rule.type === type)) {
        throw new ProgressionConfigError("Both mandatory access rules (MEMBERSHIP and PREREQUISITE) are required.");
      }
    }
    for (const rule of accessRules) {
      if (rule.type !== "PREREQUISITE") continue;
      const ruleLevels = (rule as { levels?: readonly CurriculumLevel[] }).levels;
      if (!ruleLevels || !sameCurriculum(ruleLevels, this.levels)) {
        throw new ProgressionConfigError("The prerequisite rule must use the same curriculum as the service.");
      }
    }
    this.accessRules = Object.freeze([...accessRules]);
  }

  getLevels(): readonly CurriculumLevel[] {
    return this.levels;
  }

  calculateProgress(member: ProgressionMember | null, level: CurriculumLevel): LevelProgress {
    return calculateLevelProgress(member, level);
  }

  /** The Mini-Project 1 countermeasure's `canAccessLevel()`. */
  canAccessLevel(member: ProgressionMember | null, level: { id: string }): boolean {
    return hasCompletedPrerequisites(member, this.levels, level.id);
  }

  /** Evaluates every rule (no short-circuit) so all failure reasons are known. */
  evaluateVideoAccess(member: ProgressionMember | null, video: ProgressionVideo | null): VideoAccessDecision {
    if (!video) return { allowed: false, failedRules: [] };
    const failedRules = this.accessRules
      .filter((rule) => !rule.isSatisfied(member, video))
      .map((rule) => rule.type);
    return { allowed: failedRules.length === 0, failedRules };
  }

  /** Access is granted only when every configured rule is satisfied (BR-05). */
  canAccessVideo(member: ProgressionMember | null, video: ProgressionVideo | null): boolean {
    return this.evaluateVideoAccess(member, video).allowed;
  }

  /** Progress and LOCKED / AVAILABLE / COMPLETED status for every level, in order. */
  getLevelProgressList(member: ProgressionMember | null): LevelProgressView[] {
    const progress = this.levels.map((level) => calculateLevelProgress(member, level));
    return progress.map((entry) => {
      const accessible = this.canAccessLevel(member, { id: entry.levelId });
      const missingPrerequisites = accessible
        ? []
        : progress
            .filter((previous) => previous.order < entry.order && !previous.completed)
            .map((previous) => ({
              levelId: previous.levelId,
              levelName: previous.levelName,
              remainingLessons: previous.remainingLessons,
            }));
      const status: LevelStatus = !accessible ? "LOCKED" : entry.completed ? "COMPLETED" : "AVAILABLE";
      return { ...entry, status, missingPrerequisites };
    });
  }
}
