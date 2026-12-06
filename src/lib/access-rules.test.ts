import { describe, expect, it } from "vitest";

import {
  ACCESS_RULE_TYPES,
  AccessRuleFactory,
  MembershipAccessRule,
  PrerequisiteAccessRule,
  type AccessRuleType,
} from "./access-rules";
import { ACCESS_LEVELS, canView, PLANS } from "./domain";
import { createProgressionMember, ProgressionConfigError, type CurriculumLevel } from "./progression";

const levels: CurriculumLevel[] = [
  { id: "L0", order: 0, name: "Level 0", requiredLessonIds: ["a", "b"] },
  { id: "L1", order: 1, name: "Level 1", requiredLessonIds: ["c"] },
];

describe("AccessRuleFactory.createRule — Simple Factory", () => {
  it("creates a MembershipAccessRule for MEMBERSHIP", () => {
    const rule = AccessRuleFactory.createRule("MEMBERSHIP", levels);
    expect(rule).toBeInstanceOf(MembershipAccessRule);
    expect(rule.type).toBe("MEMBERSHIP");
  });

  it("creates a PrerequisiteAccessRule for PREREQUISITE, holding the curriculum", () => {
    const rule = AccessRuleFactory.createRule("PREREQUISITE", levels);
    expect(rule).toBeInstanceOf(PrerequisiteAccessRule);
    expect((rule as PrerequisiteAccessRule).levels.map((l) => l.id)).toEqual(["L0", "L1"]);
  });

  it("rejects an unsupported rule type instead of returning nothing", () => {
    expect(() => AccessRuleFactory.createRule("SAFETY" as AccessRuleType, levels)).toThrow(/Unsupported/);
  });

  it("propagates curriculum validation errors from the prerequisite product", () => {
    const duplicate = [levels[0], { ...levels[1], order: 0 }];
    expect(() => AccessRuleFactory.createRule("PREREQUISITE", duplicate)).toThrow(ProgressionConfigError);
  });
});

describe("AccessRuleFactory.createDefaultRules — BR-07", () => {
  it("returns both mandatory rules, membership first", () => {
    const rules = AccessRuleFactory.createDefaultRules(levels);
    expect(rules).toHaveLength(2);
    expect(rules[0]).toBeInstanceOf(MembershipAccessRule);
    expect(rules[1]).toBeInstanceOf(PrerequisiteAccessRule);
    expect(rules.map((r) => r.type)).toEqual([...ACCESS_RULE_TYPES]);
  });

  it("returns fresh rule objects on every call", () => {
    const first = AccessRuleFactory.createDefaultRules(levels);
    const second = AccessRuleFactory.createDefaultRules(levels);
    expect(first[0]).not.toBe(second[0]);
  });
});

describe("MembershipAccessRule — reuses canView()", () => {
  const rule = new MembershipAccessRule();

  it("agrees with canView() across the full plan × access matrix", () => {
    for (const plan of PLANS) {
      for (const access of ACCESS_LEVELS) {
        const member = createProgressionMember({ id: "u", plan }, []);
        expect(rule.isSatisfied(member, { access, levelId: null })).toBe(canView({ access }, member));
      }
    }
  });

  it("ignores prerequisites entirely", () => {
    const member = createProgressionMember({ id: "u", plan: "PREMIUM" }, []);
    expect(rule.isSatisfied(member, { access: "PREMIUM", levelId: "L1" })).toBe(true);
  });

  it("treats a signed-out visitor as Basic", () => {
    expect(rule.isSatisfied(null, { access: "FREE", levelId: null })).toBe(true);
    expect(rule.isSatisfied(null, { access: "MEMBERS", levelId: null })).toBe(false);
  });
});

describe("PrerequisiteAccessRule — ignores membership", () => {
  const rule = new PrerequisiteAccessRule(levels);

  it("passes a higher level once earlier levels are complete, regardless of plan", () => {
    const basic = createProgressionMember({ id: "u", plan: "BASIC" }, ["a", "b"]);
    expect(rule.isSatisfied(basic, { access: "PREMIUM", levelId: "L1" })).toBe(true);
  });

  it("fails a higher level while earlier lessons remain", () => {
    const premium = createProgressionMember({ id: "u", plan: "PREMIUM" }, ["a"]);
    expect(rule.isSatisfied(premium, { access: "FREE", levelId: "L1" })).toBe(false);
  });

  it("passes unassigned videos and fails unknown levels", () => {
    expect(rule.isSatisfied(null, { access: "PREMIUM", levelId: null })).toBe(true);
    expect(rule.isSatisfied(null, { access: "FREE", levelId: "missing" })).toBe(false);
  });
});
