import { describe, expect, it } from "vitest";

import { lessonCompletionSchema } from "./validation";

/**
 * setLessonComplete takes identity from the session only. These tests pin the
 * input contract so a client cannot smuggle in another member's ID or a rule
 * configuration (BR-08, AC-12, and the "rules are server-built" constraint).
 */
describe("lessonCompletionSchema — client input contract", () => {
  it("accepts a lesson ID and a completion flag", () => {
    expect(lessonCompletionSchema.parse({ lessonId: "lesson_1", complete: true })).toEqual({
      lessonId: "lesson_1",
      complete: true,
    });
  });

  it("drops a client-supplied userId and rule configuration", () => {
    const parsed = lessonCompletionSchema.parse({
      lessonId: "lesson_1",
      complete: true,
      userId: "someone-else",
      accessRules: ["MEMBERSHIP"],
    });
    expect(parsed).not.toHaveProperty("userId");
    expect(parsed).not.toHaveProperty("accessRules");
  });

  it("rejects a missing lesson ID or a non-boolean flag", () => {
    expect(() => lessonCompletionSchema.parse({ lessonId: "", complete: true })).toThrow();
    expect(() => lessonCompletionSchema.parse({ lessonId: "lesson_1", complete: "yes" })).toThrow();
  });
});
