/**
 * Access rules — the Simple Factory pattern from Mini-Project 2, Step 4.
 *
 * | Participant       | TypeScript element                          |
 * |-------------------|---------------------------------------------|
 * | Factory           | `AccessRuleFactory` (plain object)          |
 * | Product interface | `AccessRule`                                |
 * | Concrete products | `MembershipAccessRule`, `PrerequisiteAccessRule` |
 * | Type selector     | `AccessRuleType` (string-literal union)     |
 * | Consumer          | `ProgressionService` (./progression.ts)     |
 *
 * Construction (this module) is kept separate from evaluation
 * (ProgressionService). Neither concrete rule re-implements existing logic:
 * membership delegates to `canView()` and prerequisites delegate to
 * `hasCompletedPrerequisites()`.
 *
 * Import direction: access-rules → progression (runtime), and progression →
 * access-rules (types only), so there is no runtime cycle.
 */

import { canView } from "./domain";
import {
  hasCompletedPrerequisites,
  validateCurriculum,
  type CurriculumLevel,
  type ProgressionMember,
  type ProgressionVideo,
} from "./progression";

export const ACCESS_RULE_TYPES = ["MEMBERSHIP", "PREREQUISITE"] as const;
export type AccessRuleType = (typeof ACCESS_RULE_TYPES)[number];

/** Product interface: one access requirement for a video. */
export interface AccessRule {
  readonly type: AccessRuleType;
  isSatisfied(member: ProgressionMember | null, video: ProgressionVideo): boolean;
}

/** Concrete product: the existing BASIC < MEMBER < PREMIUM plan hierarchy. */
export class MembershipAccessRule implements AccessRule {
  readonly type = "MEMBERSHIP" as const;

  isSatisfied(member: ProgressionMember | null, video: ProgressionVideo): boolean {
    return canView(video, member);
  }
}

/** Concrete product: every preceding skill level must be complete. */
export class PrerequisiteAccessRule implements AccessRule {
  readonly type = "PREREQUISITE" as const;
  readonly levels: readonly CurriculumLevel[];

  constructor(levels: readonly CurriculumLevel[]) {
    this.levels = validateCurriculum(levels);
  }

  isSatisfied(member: ProgressionMember | null, video: ProgressionVideo): boolean {
    // Videos legitimately unassigned to a level are governed by the other
    // rules only (BR-09, AC-14).
    if (video.levelId === null) return true;
    return hasCompletedPrerequisites(member, this.levels, video.levelId);
  }
}

/** Simple Factory: the single place access rules are constructed. */
export const AccessRuleFactory = {
  createRule(type: AccessRuleType, levels: readonly CurriculumLevel[]): AccessRule {
    switch (type) {
      case "MEMBERSHIP":
        return new MembershipAccessRule();
      case "PREREQUISITE":
        return new PrerequisiteAccessRule(levels);
      default:
        // Reachable only from untyped input; fail instead of returning no rule.
        throw new Error(`Unsupported access rule type: ${String(type)}`);
    }
  },

  /** Both mandatory rules (BR-07). ProgressionService rejects anything less. */
  createDefaultRules(levels: readonly CurriculumLevel[]): AccessRule[] {
    return ACCESS_RULE_TYPES.map((type) => AccessRuleFactory.createRule(type, levels));
  },
} as const;
