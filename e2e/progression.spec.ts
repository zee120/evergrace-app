import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

/**
 * Skill Level Progression: server-side enforcement (COMP 370 Final Project).
 *
 * These specs hit the real server and database. They create their own
 * fictional members and fixture videos, and delete them afterwards. They
 * NEVER run against anything but the isolated `evergrace_test` database: the
 * whole file is skipped unless DATABASE_URL points there.
 *
 *   DATABASE_URL=postgresql://evergrace:evergrace@127.0.0.1:55432/evergrace_test \
 *   E2E_BASE_URL=http://localhost:3210 npx playwright test e2e/progression.spec.ts
 *
 * Fixture videos carry an identifiable `sourceUrl` ("sentinel"). A response
 * that contains the sentinel has exposed protected playback information.
 * Seeded videos have no sourceUrl, so they cannot prove this.
 */

const TEST_DB = "evergrace_test";
const databaseName = (() => {
  try {
    return new URL(process.env.DATABASE_URL ?? "").pathname.slice(1);
  } catch {
    return "";
  }
})();

test.skip(
  databaseName !== TEST_DB,
  `Progression specs write fixtures; run with DATABASE_URL pointing at ${TEST_DB}.`,
);
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const RUN = `e2e${Date.now().toString(36).slice(-6)}`;
const sentinel = (name: string) => `https://media.invalid/${RUN}-${name}.mp4`;

let prisma: PrismaClient;
let level0Lessons: string[] = [];
let level1Lessons: string[] = [];
const levelIds: string[] = [];
const userIds: string[] = [];
const emails: string[] = [];

type Fixture = { slug: string; url: string };
type FixtureKey =
  | "l0Free"
  | "l0Draft"
  | "l1Free"
  | "l1Premium"
  | "l2Free"
  | "unassignedFree"
  | "unassignedPremium"
  | "afterEmptyFree";
const videos: Record<FixtureKey, Fixture> = {} as never;
const fixtureLevelIds: string[] = [];

/** Same hash as src/lib/auth.ts, so the real /api/auth/callback accepts the token. */
function authSecret(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (existsSync(".env")) {
    const line = readFileSync(".env", "utf8").split("\n").find((l) => l.startsWith("AUTH_SECRET="));
    const value = line?.slice("AUTH_SECRET=".length).trim().replace(/^"|"$/g, "");
    if (value) return value;
  }
  return "evergrace-insecure-dev-secret";
}

async function lessonIdsForLevel(order: number): Promise<string[]> {
  const level = await prisma.level.findFirstOrThrow({
    where: { order },
    select: {
      id: true,
      videos: {
        where: { status: "PUBLISHED" },
        orderBy: { createdAt: "asc" },
        select: {
          chapters: {
            orderBy: { order: "asc" },
            select: { lessons: { orderBy: { order: "asc" }, select: { id: true } } },
          },
        },
      },
    },
  });
  levelIds[order] = level.id;
  return level.videos.flatMap((v) => v.chapters.flatMap((c) => c.lessons.map((l) => l.id)));
}

async function createMember(
  label: string,
  plan: "BASIC" | "MEMBER" | "PREMIUM",
  completed: string[],
  role: "MEMBER" | "ADMIN" = "MEMBER",
  preferences = "{}",
): Promise<{ id: string; email: string }> {
  const email = `${RUN}-${label}@example.com`;
  const user = await prisma.user.create({
    data: { email, name: `E2E ${label}`, plan, role, track: "SUPPORTED", preferences },
  });
  await prisma.lessonCompletion.createMany({
    data: completed.map((lessonId) => ({ userId: user.id, lessonId })),
  });
  userIds.push(user.id);
  emails.push(email);
  return { id: user.id, email };
}

/** Signs in through the real magic-link callback, not by forging a cookie. */
async function signIn(page: Page, email: string) {
  const token = randomBytes(32).toString("hex");
  await prisma.magicLinkToken.create({
    data: {
      tokenHash: createHash("sha256").update(`${token}${authSecret()}`).digest("hex"),
      email,
      expires: new Date(Date.now() + 10 * 60_000),
    },
  });
  await page.goto(`/api/auth/callback?token=${token}`);
  await expect(page).toHaveURL(/\/(dashboard|onboarding)/);
  // The callback must land on the server under test — never on another app
  // that happens to share the hostname (cookies are not port-scoped).
  const expected = new URL(test.info().project.use.baseURL ?? "http://localhost:3000").origin;
  expect(new URL(page.url()).origin, "sign-in redirected to a different server").toBe(expected);
  await page.waitForLoadState("load");
}

/** Raw server response for a video page, as a direct-URL request would see it. */
async function fetchVideoPage(page: Page, slug: string) {
  const response = await page.request.get(`/library/${slug}`);
  return { status: response.status(), body: await response.text() };
}

function completionCount(userId: string, lessonId?: string) {
  return prisma.lessonCompletion.count({ where: { userId, ...(lessonId ? { lessonId } : {}) } });
}

type CapturedAction = { url: string; headers: Record<string, string>; body: string };

/**
 * Clicks an accessible lesson and records the exact Server Action request the
 * browser sent (action ID header + serialized arguments), so a test can replay
 * it with a different lesson ID — Mini-Project 1 misuse scenario 2.
 */
async function captureLessonRequest(page: Page, title: string): Promise<CapturedAction> {
  let resolveCapture!: (value: CapturedAction) => void;
  const captured = new Promise<CapturedAction>((resolve) => (resolveCapture = resolve));
  const handler = async (route: import("@playwright/test").Route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() });
    resolveCapture({ url: request.url(), headers: request.headers(), body: request.postData() ?? "" });
  };
  await page.route("**/library/**", handler);
  await page.getByRole("button", { name: new RegExp(title) }).click();
  const result = await captured;
  await page.unroute("**/library/**", handler);
  return result;
}

/** Replays a captured Server Action with a substituted body, using `page`'s session. */
async function replayAction(page: Page, captured: CapturedAction, body: string): Promise<string> {
  const keep = ["next-action", "content-type", "accept", "next-router-state-tree"];
  const headers = Object.fromEntries(Object.entries(captured.headers).filter(([k]) => keep.includes(k)));
  const response = await page.request.post(captured.url, { headers, data: body });
  return response.text();
}

/** Clicks a roadmap lesson and returns the Server Action's raw response body. */
async function clickLesson(page: Page, title: string): Promise<string> {
  // Intercept rather than waitForResponse: the roadmap calls router.refresh()
  // straight after the action, and Chromium then discards the response body.
  let resolveBody!: (body: string) => void;
  const body = new Promise<string>((resolve) => (resolveBody = resolve));
  const handler = async (route: import("@playwright/test").Route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch();
    const text = await response.text();
    await route.fulfill({ response, body: text });
    resolveBody(text);
  };
  await page.route("**/library/**", handler);
  await page.getByRole("button", { name: new RegExp(title) }).click();
  const text = await body;
  await page.unroute("**/library/**", handler);
  return text;
}

test.beforeAll(async () => {
  prisma = new PrismaClient();
  const [{ current_database }] = await prisma.$queryRaw<{ current_database: string }[]>`SELECT current_database()`;
  if (current_database !== TEST_DB) throw new Error(`Refusing to run against ${current_database}`);

  level0Lessons = await lessonIdsForLevel(0);
  level1Lessons = await lessonIdsForLevel(1);
  await lessonIdsForLevel(2);
  expect(level0Lessons).toHaveLength(9);
  expect(level1Lessons.length).toBeGreaterThan(0);

  const category = await prisma.category.findFirstOrThrow();
  // AC-11 fixture: an empty level followed by another level, both placed far
  // after the seeded levels so they never affect the seeded curriculum.
  const maxOrder = (await prisma.level.aggregate({ _max: { order: true } }))._max.order ?? 0;
  for (const offset of [100, 101]) {
    const level = await prisma.level.create({
      data: { order: maxOrder + offset, name: `E2E ${RUN} level ${offset}`, description: "E2E fixture" },
    });
    fixtureLevelIds.push(level.id);
  }

  const make = async (
    key: FixtureKey,
    levelId: string | null,
    access: "FREE" | "MEMBERS" | "PREMIUM",
    status: "PUBLISHED" | "DRAFT",
  ) => {
    const slug = `${RUN}-${key.toLowerCase()}`;
    const url = sentinel(key);
    await prisma.video.create({
      data: {
        title: `E2E ${key}`,
        slug,
        categoryId: category.id,
        levelId,
        intensity: "GENTLE",
        stance: "SEATED",
        duration: 60,
        access,
        status,
        sourceUrl: url,
      },
    });
    videos[key] = { slug, url };
  };
  // No chapters, so these fixtures never change any level's required lessons.
  await make("l0Free", levelIds[0], "FREE", "PUBLISHED");
  await make("l0Draft", levelIds[0], "FREE", "DRAFT");
  await make("l1Free", levelIds[1], "FREE", "PUBLISHED");
  await make("l1Premium", levelIds[1], "PREMIUM", "PUBLISHED");
  await make("l2Free", levelIds[2], "FREE", "PUBLISHED");
  await make("unassignedFree", null, "FREE", "PUBLISHED");
  await make("unassignedPremium", null, "PREMIUM", "PUBLISHED");
  await make("afterEmptyFree", fixtureLevelIds[1], "FREE", "PUBLISHED");
});

test.afterAll(async () => {
  if (!prisma) return;
  await prisma.video.deleteMany({ where: { slug: { startsWith: `${RUN}-` } } });
  await prisma.level.deleteMany({ where: { id: { in: fixtureLevelIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.magicLinkToken.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

test("AC-09 / AC-02: a direct URL to a locked level returns no playback URL", async ({ page }) => {
  const member = await createMember("incomplete", "PREMIUM", level0Lessons.slice(0, 7));
  await signIn(page, member.email);

  const level1 = await fetchVideoPage(page, videos.l1Free.slug);
  expect(level1.status).toBe(200);
  expect(level1.body).not.toContain(videos.l1Free.url);
  // Nothing else security-sensitive rides along in the HTML or the React
  // Server Component payload of a locked page.
  for (const field of ["muxAssetId", "passwordHash", "tokenHash", "sessionToken", "stripeCustomerId", "stripeSubscriptionId", "media.invalid"]) {
    expect(level1.body, `locked page leaks ${field}`).not.toContain(field);
  }
  // A locked page never hands the video's playback fields to a client
  // component at all — not even as null.
  expect(level1.body).not.toContain("sourceUrl");
  expect(level1.body).not.toContain("muxPlaybackId");

  // Control: the same request shape does expose the URL when access is allowed.
  const level0 = await fetchVideoPage(page, videos.l0Free.slug);
  expect(level0.body).toContain(videos.l0Free.url);
});

test("AC-03 / AC-06: completing the last Level 0 lessons through the real action unlocks Level 1", async ({ page }) => {
  const member = await createMember("finisher", "MEMBER", level0Lessons.slice(0, 7));
  await signIn(page, member.email);
  expect((await fetchVideoPage(page, videos.l1Free.slug)).body).not.toContain(videos.l1Free.url);

  await page.goto("/library/seated-balance-and-breathing");
  await page.getByRole("button", { name: /Week 3/ }).click();
  await clickLesson(page, "Rolling backward slowly");
  const finalReply = await clickLesson(page, "Getting up with confidence");
  // The action reports the newly unlocked level for the Phase 4 UI.
  expect(finalReply).toContain("Level 1 — Building Support");

  await expect.poll(() => completionCount(member.id)).toBe(9);
  expect((await fetchVideoPage(page, videos.l1Free.slug)).body).toContain(videos.l1Free.url);
  // Level 2 still needs Level 1.
  expect((await fetchVideoPage(page, videos.l2Free.slug)).body).not.toContain(videos.l2Free.url);
});

test("AC-04: completed prerequisites do not override membership", async ({ page }) => {
  const member = await createMember("basic-done", "BASIC", level0Lessons);
  await signIn(page, member.email);

  expect((await fetchVideoPage(page, videos.l1Free.slug)).body).toContain(videos.l1Free.url);
  const premium = await fetchVideoPage(page, videos.l1Premium.slug);
  expect(premium.status).toBe(200);
  expect(premium.body).not.toContain(videos.l1Premium.url);
});

test("AC-05: a Premium plan does not override incomplete prerequisites", async ({ page }) => {
  const member = await createMember("premium-partial", "PREMIUM", level0Lessons.slice(0, 7));
  await signIn(page, member.email);

  expect((await fetchVideoPage(page, videos.l1Premium.slug)).body).not.toContain(videos.l1Premium.url);
  expect((await fetchVideoPage(page, videos.l2Free.slug)).body).not.toContain(videos.l2Free.url);
});

test("BR-02: a member cannot skip Level 1 to reach Level 2", async ({ page }) => {
  const member = await createMember("skipper", "PREMIUM", level0Lessons);
  await signIn(page, member.email);
  expect((await fetchVideoPage(page, videos.l2Free.slug)).body).not.toContain(videos.l2Free.url);
});

test("AC-15: an unpublished video stays hidden even when progression allows it", async ({ page }) => {
  const member = await createMember("draft-viewer", "PREMIUM", [...level0Lessons, ...level1Lessons]);
  await signIn(page, member.email);

  const draft = await fetchVideoPage(page, videos.l0Draft.slug);
  expect(draft.status).toBe(404);
  expect(draft.body).not.toContain(videos.l0Draft.url);
});

test("AC-11: an empty level is never complete, so the level after it stays locked", async ({ page }) => {
  const level2Lessons = await lessonIdsForLevel(2);
  const member = await createMember("empty-level", "PREMIUM", [...level0Lessons, ...level1Lessons, ...level2Lessons]);
  await signIn(page, member.email);

  // Every real lesson is complete; only the empty fixture level stands in the way.
  expect((await fetchVideoPage(page, videos.l2Free.slug)).body).toContain(videos.l2Free.url);
  expect((await fetchVideoPage(page, videos.afterEmptyFree.slug)).body).not.toContain(videos.afterEmptyFree.url);

  // Interface: the empty level is never shown as complete, and the level after
  // it explains why it is locked without claiming "0 lessons left".
  const [emptyName, afterName] = [100, 101].map((offset) => `E2E ${RUN} level ${offset}`);
  await page.goto("/dashboard");
  const empty = levelCard(page, emptyName);
  await expect(empty).toContainText("No lessons have been published for this level yet, so it can’t be completed.");
  await expect(empty).not.toContainText("Completed");
  await expect(empty.getByRole("progressbar")).toHaveCount(0);
  const after = levelCard(page, afterName);
  await expect(after).toContainText("Locked");
  await expect(after).toContainText(`To unlock, finish ${emptyName} (no lessons published yet).`);
  await page.goto(`/library/${videos.afterEmptyFree.slug}`);
  await expect(page.getByTestId("locked-stage")).toContainText(`Finish ${emptyName} first — it has no lessons published yet.`);
});

test("AC-14: an unassigned video follows the existing membership rule only", async ({ page }) => {
  const member = await createMember("unassigned", "BASIC", []);
  await signIn(page, member.email);

  expect((await fetchVideoPage(page, videos.unassignedFree.slug)).body).toContain(videos.unassignedFree.url);
  expect((await fetchVideoPage(page, videos.unassignedPremium.slug)).body).not.toContain(videos.unassignedPremium.url);
});

test("signed-out visitors: free Level 0 still plays; free content above Level 0 is withheld", async ({ page }) => {
  // Preserved behaviour: eligible free first-level content.
  expect((await fetchVideoPage(page, videos.l0Free.slug)).body).toContain(videos.l0Free.url);
  // Documented behaviour change (design-changes.md DC-06): a signed-out
  // visitor has no completions, so prerequisites for Level 1+ are unmet.
  expect((await fetchVideoPage(page, videos.l1Free.slug)).body).not.toContain(videos.l1Free.url);
});

test("administrators keep their preview of every level and tier", async ({ page }) => {
  const admin = await createMember("admin", "BASIC", [], "ADMIN");
  await signIn(page, admin.email);

  expect((await fetchVideoPage(page, videos.l1Premium.slug)).body).toContain(videos.l1Premium.url);
  expect((await fetchVideoPage(page, videos.l2Free.slug)).body).toContain(videos.l2Free.url);
});

test("a tampered completion request for a locked lesson is rejected by the server", async ({ browser }) => {
  const lockedLesson = level1Lessons[0]; // "Choosing a safe wall or chair" (Level 1, Members)

  // 1. A Member with 7/9 Foundations captures a genuine request by ticking an
  //    accessible Level 0 lesson (8/9 afterwards — Level 1 still locked).
  const memberContext = await browser.newContext();
  const memberPage = await memberContext.newPage();
  const member = await createMember("forge-prereq", "MEMBER", level0Lessons.slice(0, 7));
  await signIn(memberPage, member.email);
  await memberPage.goto("/library/seated-balance-and-breathing");
  await memberPage.getByRole("button", { name: /Week 3/ }).click();
  const captured = await captureLessonRequest(memberPage, "Rolling backward slowly");
  expect(captured.headers["next-action"]).toBeTruthy();
  expect(captured.body).toContain(level0Lessons[7]);
  await expect.poll(() => completionCount(member.id)).toBe(8);

  // The UI itself offers no way in: the locked lesson's button is disabled.
  await memberPage.goto("/library/standing-tall-wall-supported-stances");
  await expect(memberPage.getByRole("button", { name: /Choosing a safe wall or chair/ })).toBeDisabled();

  // 2. Replay with the locked lesson's ID swapped in — prerequisite lock.
  const forged = captured.body.replace(level0Lessons[7], lockedLesson);
  const prereqReply = await replayAction(memberPage, captured, forged);
  expect(prereqReply).toContain("Finish Level 0");
  expect(await completionCount(member.id, lockedLesson)).toBe(0);

  // 3. Same forged request from a Basic member who finished Level 0 — membership lock.
  const basicContext = await browser.newContext();
  const basicPage = await basicContext.newPage();
  const basic = await createMember("forge-plan", "BASIC", level0Lessons);
  await signIn(basicPage, basic.email);
  const planReply = await replayAction(basicPage, captured, forged);
  expect(planReply).toContain("Upgrade to Member");
  expect(planReply).not.toContain("Finish Level 0");
  expect(await completionCount(basic.id, lockedLesson)).toBe(0);

  // 4. Control: the replay mechanism itself works for an allowed lesson.
  const allowed = await replayAction(memberPage, captured, captured.body.replace(level0Lessons[7], level0Lessons[8]));
  expect(allowed).toContain("Level 1 — Building Support");
  expect(await completionCount(member.id, level0Lessons[8])).toBe(1);

  await memberContext.close();
  await basicContext.close();
});

test("UI: a server refusal is shown and leaves no false tick (stale page)", async ({ page }) => {
  const lesson = "Choosing a safe wall or chair";
  const member = await createMember("stale", "MEMBER", level0Lessons);
  await signIn(page, member.email);

  // The page renders while Level 1 is open...
  await page.goto("/library/standing-tall-wall-supported-stances");
  await expect(page.getByRole("button", { name: new RegExp(lesson) })).toBeEnabled();
  // ...then, as if from another tab, a Foundations lesson is unticked.
  await prisma.lessonCompletion.deleteMany({ where: { userId: member.id, lessonId: level0Lessons[0] } });

  const reply = await clickLesson(page, lesson);
  expect(reply).toContain("Finish Level 0");
  await expect(page.getByRole("alert").filter({ hasText: "Finish Level 0" })).toBeVisible();
  expect(await completionCount(member.id, level1Lessons[0])).toBe(0);
  // After the refresh the page reflects the server: locked, no tick.
  await expect(page.getByTestId("locked-stage")).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(lesson) })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: new RegExp(lesson) })).toBeDisabled();
});

test("AC-08: a repeated completion submission stays one record", async ({ browser }) => {
  const member = await createMember("duplicate", "BASIC", []);
  const context = await browser.newContext();
  const first = await context.newPage();
  await signIn(first, member.email);
  const second = await context.newPage();

  // Both tabs render the lesson as not done, so both send complete: true.
  await first.goto("/library/seated-balance-and-breathing");
  await second.goto("/library/seated-balance-and-breathing");
  await clickLesson(first, "Sitting tall & centered");
  await clickLesson(second, "Sitting tall & centered");

  expect(await completionCount(member.id, level0Lessons[0])).toBe(1);
  expect(await completionCount(member.id)).toBe(1);
  await context.close();
});

test("AC-12: progress is per member, on the server", async ({ browser }) => {
  const done = await createMember("iso-done", "BASIC", level0Lessons);
  const fresh = await createMember("iso-fresh", "BASIC", []);

  const doneContext = await browser.newContext();
  const donePage = await doneContext.newPage();
  await signIn(donePage, done.email);
  expect((await fetchVideoPage(donePage, videos.l1Free.slug)).body).toContain(videos.l1Free.url);

  const freshContext = await browser.newContext();
  const freshPage = await freshContext.newPage();
  await signIn(freshPage, fresh.email);
  expect((await fetchVideoPage(freshPage, videos.l1Free.slug)).body).not.toContain(videos.l1Free.url);

  // The fresh member's own action writes only their own row.
  await freshPage.goto("/library/seated-balance-and-breathing");
  await clickLesson(freshPage, "Sitting tall & centered");
  expect(await completionCount(fresh.id)).toBe(1);
  expect(await completionCount(done.id)).toBe(9);

  await doneContext.close();
  await freshContext.close();
});

test("unticking a Level 0 lesson relocks Level 1 without deleting later history", async ({ page }) => {
  const member = await createMember("relock", "PREMIUM", [...level0Lessons, level1Lessons[0]]);
  await signIn(page, member.email);
  expect((await fetchVideoPage(page, videos.l1Free.slug)).body).toContain(videos.l1Free.url);

  await page.goto("/library/seated-balance-and-breathing");
  await clickLesson(page, "Sitting tall & centered");

  await expect.poll(() => completionCount(member.id, level0Lessons[0])).toBe(0);
  expect((await fetchVideoPage(page, videos.l1Free.slug)).body).not.toContain(videos.l1Free.url);
  expect(await completionCount(member.id, level1Lessons[0])).toBe(1);
});

// ---------------------------------------------------------------------------
// Phase 4 — member-facing interface
// ---------------------------------------------------------------------------

/** A dashboard level card, matched by its own heading (other cards mention it too). */
function levelCard(page: Page, name: string) {
  return page
    .getByTestId("level-progress-card")
    .filter({ has: page.getByRole("heading", { level: 3, name, exact: true }) });
}

test("UI: the dashboard shows each level's progress, status, and what unlocks it", async ({ page }) => {
  const member = await createMember("ui-dashboard", "MEMBER", level0Lessons.slice(0, 7));
  await signIn(page, member.email);
  await page.goto("/dashboard");

  const section = page.getByRole("region", { name: "Your skill progress" });
  await expect(section).toBeVisible();

  const foundations = levelCard(page, "Level 0 — Foundations");
  await expect(foundations).toContainText("Available");
  await expect(foundations).toContainText("7 of 9 lessons complete · 77%");
  await expect(foundations.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "77");
  await expect(foundations.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "7 of 9 lessons complete");
  await expect(foundations.getByRole("link", { name: /Continue learning/ })).toHaveAttribute(
    "href",
    "/library/seated-balance-and-breathing",
  );

  const support = levelCard(page, "Level 1 — Building Support");
  await expect(support).toContainText("Locked");
  await expect(support).toContainText("To unlock, finish Level 0 — Foundations (2 lessons left).");
  await expect(support.getByRole("link")).toHaveCount(0);

  const confident = levelCard(page, "Level 2 — Confident Movement");
  await expect(confident).toContainText("Locked");
  // Prerequisites and membership are shown as separate facts.
  await expect(confident).toContainText("Membership: some videos in this level need the Premium plan.");
});

test("UI: the seeded demo member starts at 7 of 9 Foundations lessons", async ({ page }) => {
  // Read-only: the demo account is viewed, never changed. Its session and
  // sign-in token are removed afterwards.
  const demo = await prisma.user.findUniqueOrThrow({ where: { email: "demo-member@example.com" } });
  const sessionsBefore = (await prisma.session.findMany({ where: { userId: demo.id }, select: { id: true } })).map((s) => s.id);
  try {
    await signIn(page, demo.email);
    await page.goto("/dashboard");
    await expect(levelCard(page, "Level 0 — Foundations")).toContainText("7 of 9 lessons complete");
    await expect(levelCard(page, "Level 1 — Building Support")).toContainText("Locked");
  } finally {
    await prisma.session.deleteMany({ where: { userId: demo.id, id: { notIn: sessionsBefore } } });
    await prisma.magicLinkToken.deleteMany({ where: { email: demo.email } });
  }
});

test("UI: a prerequisite-locked video explains what to finish and disables the roadmap", async ({ page }) => {
  const member = await createMember("ui-prereq", "MEMBER", level0Lessons.slice(0, 7));
  await signIn(page, member.email);
  await page.goto("/library/standing-tall-wall-supported-stances");

  const stage = page.getByTestId("locked-stage");
  await expect(stage).toContainText("is part of Level 1 — Building Support");
  await expect(stage).toContainText("Finish Level 0 — Foundations first — 2 lessons left.");
  await expect(stage).not.toContainText("Upgrade to");
  await expect(stage.getByRole("link", { name: "Continue Level 0 — Foundations" })).toHaveAttribute(
    "href",
    "/library/seated-balance-and-breathing",
  );
  await expect(page.getByTestId("syllabus-lock-note")).toContainText("once you finish Level 0 — Foundations");
  await expect(page.getByRole("button", { name: /Choosing a safe wall or chair/ })).toBeDisabled();
  // Disabled buttons are skipped by keyboard focus.
  await expect(page.getByRole("button", { name: /Choosing a safe wall or chair/ })).not.toBeFocused();
});

test("UI: a membership-only lock keeps the existing upgrade experience", async ({ page }) => {
  const member = await createMember("ui-plan", "BASIC", level0Lessons);
  await signIn(page, member.email);
  await page.goto("/library/standing-tall-wall-supported-stances");

  const stage = page.getByTestId("locked-stage");
  await expect(stage).toContainText("is a Members video");
  await expect(stage).toContainText("Upgrade to Member or higher to watch it.");
  await expect(stage).not.toContainText("Finish Level");
  await stage.getByRole("button", { name: "See plans" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("UI: when both rules fail, both are explained and an upgrade is not offered as a shortcut", async ({ page }) => {
  const member = await createMember("ui-both", "BASIC", []);
  await signIn(page, member.email);
  await page.goto("/library/standing-tall-wall-supported-stances");

  const stage = page.getByTestId("locked-stage");
  await expect(stage).toContainText("Finish Level 0 — Foundations first — 9 lessons left.");
  await expect(stage).toContainText("is a Members video");
  await expect(stage).toContainText("Both are needed: upgrading your plan does not skip the earlier levels.");
});

test("UI: library cards distinguish prerequisite locks from membership locks", async ({ page }) => {
  const member = await createMember("ui-cards", "MEMBER", level0Lessons.slice(0, 7));
  await signIn(page, member.email);
  await page.goto("/library");

  const standing = page.getByRole("button", { name: /Standing Tall: Wall-Supported Stances/ });
  await expect(standing).toContainText("🔒 Complete Level 0 — Foundations first");
  await expect(standing).not.toContainText("Upgrade to watch");

  const taiChi = page.getByRole("button", { name: /Tai Chi Weight Shifts/ });
  await expect(taiChi).toContainText("Complete Level 0 — Foundations first");
  await expect(taiChi).toContainText("Upgrade to watch");

  // A prerequisite-locked card opens the explanation, not the upgrade dialog.
  await standing.click();
  await expect(page).toHaveURL(/\/library\/standing-tall-wall-supported-stances$/);
  await expect(page.getByTestId("locked-stage")).toContainText("Finish Level 0 — Foundations first");
});

test("UI: finishing Foundations announces the unlock; unticking announces the relock", async ({ page }) => {
  const member = await createMember("ui-unlock", "MEMBER", level0Lessons.slice(0, 8));
  await signIn(page, member.email);

  await page.goto("/library/seated-balance-and-breathing");
  await page.getByRole("button", { name: /Week 3/ }).click();
  await clickLesson(page, "Getting up with confidence");
  const status = page.getByRole("status").filter({ hasText: "now open" });
  await expect(status).toContainText("You’ve finished the lessons needed for Level 1 — Building Support");
  await expect(page.getByRole("button", { name: /Getting up with confidence/ })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/dashboard");
  await expect(levelCard(page, "Level 0 — Foundations")).toContainText("Completed");
  await expect(levelCard(page, "Level 0 — Foundations")).toContainText("9 of 9 lessons complete · 100%");
  await expect(levelCard(page, "Level 1 — Building Support")).toContainText("Available");
  await expect(levelCard(page, "Level 1 — Building Support").getByRole("link", { name: /Continue learning/ })).toHaveAttribute(
    "href",
    "/library/standing-tall-wall-supported-stances",
  );

  // The next level's video now plays; its roadmap is enabled.
  await page.goto("/library/standing-tall-wall-supported-stances");
  await expect(page.getByTestId("locked-stage")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Choosing a safe wall or chair/ })).toBeEnabled();
  await clickLesson(page, "Choosing a safe wall or chair");
  await expect(page.getByRole("button", { name: /Choosing a safe wall or chair/ })).toHaveAttribute("aria-pressed", "true");

  // Membership still applies: Level 2 is Premium (and Level 1 is unfinished).
  await page.goto("/library/tai-chi-weight-shifts");
  await expect(page.getByTestId("locked-stage")).toContainText("is a Premium video");

  // Untick a Foundations lesson: Level 1 relocks, its history is kept.
  await page.goto("/library/seated-balance-and-breathing");
  await page.getByRole("button", { name: /Week 3/ }).click();
  await clickLesson(page, "Getting up with confidence");
  await expect(page.getByRole("status").filter({ hasText: "locked again" })).toContainText(
    "Level 1 — Building Support is locked again",
  );
  await page.goto("/dashboard");
  await expect(levelCard(page, "Level 1 — Building Support")).toContainText("Locked");
  expect(await completionCount(member.id, level1Lessons[0])).toBe(1);
});

test("UI: progression works with Large text and High contrast, without horizontal scrolling", async ({ page }) => {
  const prefs = JSON.stringify({ textSize: "24", highContrast: true, readAloud: false, theme: "light" });
  const member = await createMember("ui-a11y", "MEMBER", level0Lessons.slice(0, 7), "MEMBER", prefs);
  await signIn(page, member.email);

  for (const viewport of [
    { width: 1280, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);

    await page.goto("/dashboard");
    await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
    await expect(page.locator("html")).toHaveAttribute("data-text-size", "24");
    await expect(levelCard(page, "Level 0 — Foundations")).toContainText("7 of 9 lessons complete");
    const dashboardOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(dashboardOverflow, `dashboard overflow at ${viewport.width}px`).toBeLessThanOrEqual(0);

    await page.goto("/library/standing-tall-wall-supported-stances");
    await expect(page.getByTestId("locked-stage")).toContainText("Finish Level 0 — Foundations first");
    const continueLink = page.getByTestId("locked-stage").getByRole("link", { name: "Continue Level 0 — Foundations" });
    await continueLink.scrollIntoViewIfNeeded();
    await expect(continueLink).toBeVisible();
    const box = await continueLink.boundingBox();
    expect(box!.height, "touch target").toBeGreaterThanOrEqual(44);
    const videoOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(videoOverflow, `video page overflow at ${viewport.width}px`).toBeLessThanOrEqual(0);
  }
});

test("UI: keyboard users can reach and follow the dashboard's Continue link", async ({ page }) => {
  const member = await createMember("ui-keys", "MEMBER", level0Lessons.slice(0, 7));
  await signIn(page, member.email);
  await page.goto("/dashboard");

  const link = levelCard(page, "Level 0 — Foundations").getByRole("link", { name: /Continue learning/ });
  await link.focus();
  await expect(link).toBeFocused();
  const outline = await link.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/library\/seated-balance-and-breathing$/);
});

/** WCAG 2.x contrast ratios for every text element inside `selector`. */
async function textContrast(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const background = (el: Element | null): number[] => {
      for (let node = el; node; node = node.parentElement) {
        const rgba = parse(getComputedStyle(node).backgroundColor);
        if (rgba.length === 3 || (rgba.length === 4 && rgba[3] > 0)) return rgba.slice(0, 3);
      }
      return [255, 255, 255];
    };
    const results: { text: string; ratio: number }[] = [];
    for (const root of Array.from(document.querySelectorAll(sel))) {
      for (const el of Array.from(root.querySelectorAll("*"))) {
        const ownText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim());
        if (!ownText || el.getClientRects().length === 0) continue;
        const fg = lum(parse(getComputedStyle(el).color).slice(0, 3));
        const bg = lum(background(el));
        const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        results.push({ text: el.textContent!.trim().slice(0, 40), ratio: Math.round(ratio * 100) / 100 });
      }
    }
    return results;
  }, selector);
}

test("UI: progression text meets 4.5:1 contrast in light, dark, and high-contrast themes", async ({ page }) => {
  const member = await createMember("ui-contrast", "MEMBER", level0Lessons.slice(0, 7));
  await signIn(page, member.email);
  const failures: string[] = [];

  for (const prefs of [
    { theme: "light", highContrast: false },
    { theme: "dark", highContrast: false },
    { theme: "light", highContrast: true },
  ]) {
    await prisma.user.update({
      where: { id: member.id },
      data: { preferences: JSON.stringify({ textSize: "16", readAloud: false, ...prefs }) },
    });
    const label = `${prefs.theme}${prefs.highContrast ? "+high-contrast" : ""}`;

    await page.goto("/dashboard");
    await expect(page.locator("html")).toHaveAttribute("data-theme", prefs.theme);
    // The dashboard streams in behind a Suspense boundary; measure only once
    // the cards are actually laid out.
    await expect(levelCard(page, "Level 0 — Foundations")).toBeVisible();
    const dashboard = await textContrast(page, '[data-testid="level-progress-card"]');
    expect(dashboard.length, label).toBeGreaterThan(10);
    failures.push(...dashboard.filter((i) => i.ratio < 4.5).map((i) => `${label} dashboard "${i.text}" ${i.ratio}`));

    await page.goto("/library/standing-tall-wall-supported-stances");
    await expect(page.getByTestId("syllabus-lock-note")).toBeVisible();
    const roadmap = await textContrast(page, '[data-testid="syllabus-lock-note"]');
    expect(roadmap.length, label).toBeGreaterThan(0);
    failures.push(...roadmap.filter((i) => i.ratio < 4.5).map((i) => `${label} roadmap "${i.text}" ${i.ratio}`));
  }
  // Known PRE-EXISTING issue, outside this feature: the shared primary Button
  // (white on --accent #5b9bd8 in the dark theme) is 2.95:1 everywhere in the
  // app. Recorded in final-project/supporting-documents/test-results.md; every other element must pass.
  // (Two entries: the button text and its visually hidden ": Level 0 …" suffix.)
  const preExisting = (f: string) =>
    f.startsWith("dark dashboard") && (f.includes("Continue learning") || f.includes('": Level 0'));
  const remaining = failures.filter((f) => !preExisting(f));
  expect(remaining).toEqual([]);
  expect(failures.filter(preExisting).length, "pre-existing dark primary button still measured").toBeGreaterThan(0);
});

test("UI: dark theme with read-aloud on — progression renders and the page heading is spoken", async ({ page }) => {
  const prefs = JSON.stringify({ textSize: "20", highContrast: false, readAloud: true, theme: "dark" });
  const member = await createMember("ui-dark", "MEMBER", level0Lessons.slice(0, 7), "MEMBER", prefs);
  // Record what read-aloud would say; headless Chromium has no voices.
  await page.addInitScript(() => {
    const spoken: string[] = [];
    (window as unknown as { __spoken: string[] }).__spoken = spoken;
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: { speak: (u: SpeechSynthesisUtterance) => spoken.push(u.text), cancel: () => {} },
    });
  });
  await signIn(page, member.email);

  await page.goto("/dashboard");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(levelCard(page, "Level 0 — Foundations")).toContainText("7 of 9 lessons complete");
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken))
    .toContain("Your dashboard");

  await page.goto("/library/standing-tall-wall-supported-stances");
  await expect(page.getByTestId("locked-stage")).toContainText("Finish Level 0 — Foundations first");
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken))
    .toContain("Now playing, Standing Tall: Wall-Supported Stances");
});
