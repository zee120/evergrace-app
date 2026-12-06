import { describe, expect, it } from "vitest";

import { AccessRuleFactory } from "./access-rules";
import type { Plan, Role } from "./domain";
import {
  calculateLevelProgress,
  createProgressionMember,
  getPrerequisiteLevels,
  isLevelCompleted,
  newlyUnlockedLevels,
  ProgressionConfigError,
  ProgressionService,
  validateCurriculum,
  type CurriculumLevel,
  type ProgressionVideo,
} from "./progression";

// Mirrors the Mini-Project 2 PatternTest fixture: L0 {a, b} → L1 {c} → L2 {d}.
const L0: CurriculumLevel = { id: "L0", order: 0, name: "Level 0 — Foundations", requiredLessonIds: ["a", "b"] };
const L1: CurriculumLevel = { id: "L1", order: 1, name: "Level 1 — Building Support", requiredLessonIds: ["c"] };
const L2: CurriculumLevel = { id: "L2", order: 2, name: "Level 2 — Confident Movement", requiredLessonIds: ["d"] };
const levels = [L0, L1, L2];

const service = new ProgressionService(levels, AccessRuleFactory.createDefaultRules(levels));

const member = (plan: Plan, completed: string[], role: Role = "MEMBER", id = `${plan}-${completed.join("")}`) =>
  createProgressionMember({ id, plan, role }, completed);

const video = (access: ProgressionVideo["access"], levelId: string | null): ProgressionVideo => ({ access, levelId });

describe("calculateLevelProgress — BR-03 / BR-04", () => {
  it("AC-07: two of four required lessons is 50%", () => {
    const level: CurriculumLevel = { id: "X", order: 0, name: "X", requiredLessonIds: ["w", "x", "y", "z"] };
    const progress = calculateLevelProgress(member("PREMIUM", ["w", "x"]), level);
    expect(progress.percentage).toBe(50);
    expect(progress.completedRequiredLessons).toBe(2);
    expect(progress.remainingLessons).toBe(2);
    expect(progress.completed).toBe(false);
  });

  it("AC-08: repeated completion IDs count once", () => {
    const repeated = createProgressionMember({ id: "u", plan: "BASIC" }, ["a", "a", "a"]);
    const progress = calculateLevelProgress(repeated, L0);
    expect(progress.completedRequiredLessons).toBe(1);
    expect(progress.percentage).toBe(50);
  });

  it("ignores completions of lessons outside the level", () => {
    const progress = calculateLevelProgress(member("PREMIUM", ["c", "d", "zzz"]), L0);
    expect(progress.completedRequiredLessons).toBe(0);
  });

  it("de-duplicates repeated required lesson IDs in the curriculum", () => {
    const [level] = validateCurriculum([{ id: "D", order: 0, name: "D", requiredLessonIds: ["a", "a", "b"] }]);
    expect(calculateLevelProgress(member("BASIC", ["a", "b"]), level).totalRequiredLessons).toBe(2);
  });

  it("rounds down, so an unfinished level never shows 100%", () => {
    const many = Array.from({ length: 200 }, (_, i) => `l${i}`);
    const level: CurriculumLevel = { id: "M", order: 0, name: "M", requiredLessonIds: many };
    const progress = calculateLevelProgress(member("BASIC", many.slice(0, 199)), level);
    expect(progress.percentage).toBe(99);
    expect(progress.completed).toBe(false);
  });

  it("marks a level complete only when every required lesson is done", () => {
    expect(calculateLevelProgress(member("BASIC", ["a", "b"]), L0).completed).toBe(true);
    expect(calculateLevelProgress(member("BASIC", ["a", "b"]), L0).percentage).toBe(100);
  });

  it("AC-11: a level with no required lessons is never complete", () => {
    const empty: CurriculumLevel = { id: "E", order: 9, name: "Empty", requiredLessonIds: [] };
    const progress = calculateLevelProgress(member("PREMIUM", ["a", "b", "c"]), empty);
    expect(progress.completed).toBe(false);
    expect(progress.percentage).toBe(0);
    expect(isLevelCompleted(0, 0)).toBe(false);
  });

  it("AC-12: another member's completions are excluded", () => {
    const alice = member("PREMIUM", ["a", "b"], "MEMBER", "alice");
    const bob = member("PREMIUM", [], "MEMBER", "bob");
    expect(calculateLevelProgress(alice, L0).completed).toBe(true);
    expect(calculateLevelProgress(bob, L0).completedRequiredLessons).toBe(0);
    expect(calculateLevelProgress(bob, L0).userId).toBe("bob");
  });

  it("treats a signed-out visitor as having no completions", () => {
    const progress = calculateLevelProgress(null, L0);
    expect(progress.userId).toBeNull();
    expect(progress.completedRequiredLessons).toBe(0);
  });
});

describe("curriculum validation — fail closed", () => {
  it("sorts levels by order and returns a frozen copy", () => {
    const sorted = validateCurriculum([L2, L0, L1]);
    expect(sorted.map((l) => l.id)).toEqual(["L0", "L1", "L2"]);
    expect(Object.isFrozen(sorted)).toBe(true);
  });

  it("rejects duplicate level IDs and duplicate orders", () => {
    expect(() => validateCurriculum([L0, { ...L1, id: "L0" }])).toThrow(ProgressionConfigError);
    expect(() => validateCurriculum([L0, { ...L1, order: 0 }])).toThrow(ProgressionConfigError);
  });

  it("rejects a missing ID or a non-integer order", () => {
    expect(() => validateCurriculum([{ ...L0, id: "" }])).toThrow(ProgressionConfigError);
    expect(() => validateCurriculum([{ ...L0, order: 0.5 }])).toThrow(ProgressionConfigError);
  });

  it("lists only lower-ordered levels as prerequisites", () => {
    expect(getPrerequisiteLevels(levels, L2).map((l) => l.id)).toEqual(["L0", "L1"]);
    expect(getPrerequisiteLevels(levels, L0)).toEqual([]);
  });
});

describe("ProgressionService.canAccessVideo — membership AND prerequisites", () => {
  it("AC-01: the first level needs no prerequisites", () => {
    expect(service.canAccessVideo(member("BASIC", []), video("FREE", "L0"))).toBe(true);
  });

  it("AC-01: a signed-out visitor can still watch a free first-level video", () => {
    expect(service.canAccessVideo(null, video("FREE", "L0"))).toBe(true);
  });

  it("AC-02: incomplete prerequisites deny a higher-level video", () => {
    const decision = service.evaluateVideoAccess(member("MEMBER", ["a"]), video("MEMBERS", "L1"));
    expect(decision).toEqual({ allowed: false, failedRules: ["PREREQUISITE"] });
  });

  it("AC-03: completing every preceding lesson grants eligibility", () => {
    expect(service.canAccessVideo(member("MEMBER", ["a", "b"]), video("MEMBERS", "L1"))).toBe(true);
  });

  it("AC-04: completed prerequisites do not override membership", () => {
    const decision = service.evaluateVideoAccess(member("BASIC", ["a", "b"]), video("PREMIUM", "L1"));
    expect(decision).toEqual({ allowed: false, failedRules: ["MEMBERSHIP"] });
  });

  it("AC-05: a Premium plan does not override incomplete prerequisites", () => {
    const decision = service.evaluateVideoAccess(member("PREMIUM", ["a"]), video("PREMIUM", "L2"));
    expect(decision).toEqual({ allowed: false, failedRules: ["PREREQUISITE"] });
  });

  it("AC-06: both rules satisfied grants access", () => {
    expect(service.canAccessVideo(member("PREMIUM", ["a", "b"]), video("PREMIUM", "L1"))).toBe(true);
  });

  it("reports both failures when both rules fail", () => {
    const decision = service.evaluateVideoAccess(member("BASIC", []), video("PREMIUM", "L1"));
    expect(decision.allowed).toBe(false);
    expect(decision.failedRules).toEqual(["MEMBERSHIP", "PREREQUISITE"]);
  });

  it("BR-02: a member cannot skip a preceding level", () => {
    expect(service.canAccessVideo(member("PREMIUM", ["a", "b"]), video("FREE", "L2"))).toBe(false);
    expect(service.canAccessVideo(member("PREMIUM", ["a", "b", "c"]), video("FREE", "L2"))).toBe(true);
  });

  it("a signed-out visitor cannot reach a free video above the first level", () => {
    expect(service.canAccessVideo(null, video("FREE", "L1"))).toBe(false);
  });

  it("AC-11: an empty earlier level keeps later levels locked", () => {
    const withEmpty = [L0, { id: "E", order: 1, name: "Empty", requiredLessonIds: [] }, { ...L2, order: 2 }];
    const s = new ProgressionService(withEmpty, AccessRuleFactory.createDefaultRules(withEmpty));
    expect(s.canAccessVideo(member("PREMIUM", ["a", "b", "d"]), video("FREE", "L2"))).toBe(false);
  });

  it("AC-13: an unknown level reference is denied", () => {
    expect(service.canAccessVideo(member("PREMIUM", ["a", "b", "c", "d"]), video("FREE", "missing"))).toBe(false);
  });

  it("AC-14: an unassigned video follows the existing membership rule only", () => {
    expect(service.canAccessVideo(member("BASIC", []), video("FREE", null))).toBe(true);
    expect(service.canAccessVideo(member("BASIC", []), video("PREMIUM", null))).toBe(false);
  });

  it("preserves admin preview of every level and tier", () => {
    const admin = member("BASIC", [], "ADMIN");
    expect(service.canAccessVideo(admin, video("PREMIUM", "L2"))).toBe(true);
    expect(service.canAccessLevel(admin, L2)).toBe(true);
  });

  it("denies a missing video", () => {
    expect(service.canAccessVideo(member("PREMIUM", []), null)).toBe(false);
  });
});

describe("ProgressionService.canAccessLevel and level statuses", () => {
  it("unlocks the next level when the final required lesson is completed", () => {
    const before = member("MEMBER", ["a"]);
    const after = member("MEMBER", ["a", "b"]);
    expect(service.canAccessLevel(before, L1)).toBe(false);
    expect(service.canAccessLevel(after, L1)).toBe(true);
  });

  it("denies an unknown level", () => {
    expect(service.canAccessLevel(member("PREMIUM", []), { id: "missing" })).toBe(false);
  });

  it("returns LOCKED / AVAILABLE / COMPLETED with the missing prerequisites", () => {
    const list = service.getLevelProgressList(member("MEMBER", ["a", "b"]));
    expect(list.map((l) => l.status)).toEqual(["COMPLETED", "AVAILABLE", "LOCKED"]);
    expect(list[2].missingPrerequisites).toEqual([
      { levelId: "L1", levelName: L1.name, remainingLessons: 1 },
    ]);
    expect(list[0].missingPrerequisites).toEqual([]);
  });

  it("reports a newly unlocked level after a completion", () => {
    const before = service.getLevelProgressList(member("MEMBER", ["a"]));
    const after = service.getLevelProgressList(member("MEMBER", ["a", "b"]));
    expect(newlyUnlockedLevels(before, after).map((l) => l.levelId)).toEqual(["L1"]);
    expect(newlyUnlockedLevels(after, after)).toEqual([]);
  });
});

describe("ProgressionService configuration — BR-07 / AC-10", () => {
  const [membership, prerequisite] = AccessRuleFactory.createDefaultRules(levels);

  it("accepts the factory's default rules", () => {
    expect(() => new ProgressionService(levels, AccessRuleFactory.createDefaultRules(levels))).not.toThrow();
  });

  it("rejects a configuration missing the prerequisite rule", () => {
    expect(() => new ProgressionService(levels, [membership])).toThrow(ProgressionConfigError);
  });

  it("rejects a configuration missing the membership rule", () => {
    expect(() => new ProgressionService(levels, [prerequisite])).toThrow(ProgressionConfigError);
  });

  it("rejects an empty or malformed rule list", () => {
    expect(() => new ProgressionService(levels, [])).toThrow(ProgressionConfigError);
    // @ts-expect-error — deliberately malformed, as untyped input could be
    expect(() => new ProgressionService(levels, [membership, prerequisite, {}])).toThrow(ProgressionConfigError);
  });

  it("rejects a prerequisite rule built from a different curriculum", () => {
    const otherRules = AccessRuleFactory.createDefaultRules([L0, L1]);
    expect(() => new ProgressionService(levels, otherRules)).toThrow(ProgressionConfigError);
  });

  it("is not affected by later mutation of the caller's rule array", () => {
    const rules = AccessRuleFactory.createDefaultRules(levels);
    const s = new ProgressionService(levels, rules);
    rules.length = 0;
    expect(s.canAccessVideo(member("BASIC", []), video("PREMIUM", "L0"))).toBe(false);
  });
});
