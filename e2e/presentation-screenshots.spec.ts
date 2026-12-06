import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

import { seedDemoAccounts } from "../prisma/demo-accounts";

/**
 * Captures real application screenshots for the final presentation
 * (COMP 370). Not part of the normal suite: it runs only when asked, and only
 * against the isolated evergrace_test database.
 *
 *   CAPTURE_SCREENSHOTS=1 \
 *   DATABASE_URL=postgresql://evergrace:evergrace@127.0.0.1:55432/evergrace_test \
 *   E2E_BASE_URL=http://localhost:3210 npx playwright test e2e/presentation-screenshots.spec.ts
 *
 * It walks the demo flow with the fictional demo accounts, then restores them
 * with the same reset used by `npm run db:demo-reset`.
 */

const OUT = "final-project/presentation-materials/presentation-assets";
const TEST_DB = "evergrace_test";
const dbName = (() => {
  try {
    return new URL(process.env.DATABASE_URL ?? "").pathname.slice(1);
  } catch {
    return "";
  }
})();

test.skip(
  process.env.CAPTURE_SCREENSHOTS !== "1" || dbName !== TEST_DB,
  "Set CAPTURE_SCREENSHOTS=1 and point DATABASE_URL at evergrace_test.",
);
test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
test.setTimeout(180_000);

let prisma: PrismaClient;
const tempEmails: string[] = [];

function authSecret(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (existsSync(".env")) {
    const line = readFileSync(".env", "utf8").split("\n").find((l) => l.startsWith("AUTH_SECRET="));
    const value = line?.slice("AUTH_SECRET=".length).trim().replace(/^"|"$/g, "");
    if (value) return value;
  }
  return "evergrace-insecure-dev-secret";
}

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

async function tick(page: Page, title: string) {
  const done = page.waitForResponse((r) => r.request().method() === "POST");
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await done;
}

const shot = (name: string) => `${OUT}/${name}.png`;

/** Scroll `selector`'s top to just below the sticky header, then capture the viewport. */
async function shotBelowHeader(page: Page, locator: import("@playwright/test").Locator, name: string) {
  const header = (await page.locator("header").first().boundingBox())?.height ?? 0;
  await locator.evaluate(
    (el, offset) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - offset - 16),
    header,
  );
  await page.screenshot({ path: shot(name) });
}
const progress = (page: Page) => page.getByRole("region", { name: "Your skill progress" });

test.beforeAll(async () => {
  mkdirSync(OUT, { recursive: true });
  prisma = new PrismaClient();
  const [{ current_database }] = await prisma.$queryRaw<{ current_database: string }[]>`SELECT current_database()`;
  if (current_database !== TEST_DB) throw new Error(`Refusing to run against ${current_database}`);
  await seedDemoAccounts(prisma); // start from the documented demo state
});

test.afterAll(async () => {
  if (!prisma) return;
  await seedDemoAccounts(prisma); // restore the demo state
  const demoIds = (
    await prisma.user.findMany({ where: { email: { startsWith: "demo-" } }, select: { id: true } })
  ).map((u) => u.id);
  await prisma.session.deleteMany({ where: { userId: { in: demoIds } } });
  await prisma.user.deleteMany({ where: { email: { in: tempEmails } } });
  await prisma.magicLinkToken.deleteMany({
    where: { email: { in: ["demo-member@example.com", "demo-basic@example.com", ...tempEmails] } },
  });
  await prisma.$disconnect();
});

test("demo member: before, locked, unlock, after", async ({ page }) => {
  await signIn(page, "demo-member@example.com");

  await page.goto("/dashboard");
  await progress(page).screenshot({ path: shot("01-dashboard-skill-progress-before") });

  // Tall viewport so both card rows (prerequisite-only and both-locks) show.
  await page.setViewportSize({ width: 1440, height: 1500 });
  await page.goto("/library");
  await expect(page.getByRole("button", { name: /Standing Tall/ })).toContainText("Complete Level 0");
  await shotBelowHeader(page, page.getByText(/^Showing all/), "02-library-cards-lock-reasons");
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto("/library/standing-tall-wall-supported-stances");
  await page.screenshot({ path: shot("03-locked-video-prerequisite") });

  await page.goto("/library/seated-balance-and-breathing");
  await page.getByRole("button", { name: /Week 3/ }).click();
  await tick(page, "Rolling backward slowly");
  await tick(page, "Getting up with confidence");
  await expect(page.getByRole("status").filter({ hasText: "now open" })).toBeVisible();
  // Wait for the refreshed server state, not just the announcement.
  await expect(page.locator("aside")).toContainText("9 of 9 lessons complete");
  await page.locator("aside").screenshot({ path: shot("04-unlock-feedback") });

  await page.goto("/dashboard");
  await progress(page).screenshot({ path: shot("05-dashboard-skill-progress-after") });

  await page.goto("/library/standing-tall-wall-supported-stances");
  await expect(page.getByTestId("locked-stage")).toHaveCount(0);
  await page.getByRole("button", { name: "Play" }).click();
  await page.waitForTimeout(2500); // let the player clock visibly advance
  await page.getByRole("button", { name: "Pause" }).click();
  await page.screenshot({ path: shot("06-next-level-playback") });
});

test("demo basic: membership still enforced after prerequisites", async ({ page }) => {
  await signIn(page, "demo-basic@example.com");
  await page.goto("/library/standing-tall-wall-supported-stances");
  await expect(page.getByTestId("locked-stage")).toContainText("is a Members video");
  await page.screenshot({ path: shot("07-membership-lock-after-prerequisites") });
});

test("accessibility: Large text, then High contrast", async ({ page }) => {
  // A temporary copy of the demo member, so the real demo account's saved
  // preferences are never changed.
  const email = "screenshot-a11y@example.com";
  tempEmails.push(email);
  const prefs = (p: object) => JSON.stringify({ textSize: "16", highContrast: false, readAloud: false, theme: "light", ...p });
  const user = await prisma.user.upsert({
    where: { email },
    update: { preferences: prefs({ textSize: "24" }) },
    create: { email, name: "Demo Member", plan: "MEMBER", track: "SUPPORTED", preferences: prefs({ textSize: "24" }) },
  });
  // 7 of the 9 Foundations lessons (demo-basic holds all 9; the demo member
  // has just finished Foundations in the first test, so it can't be the source).
  const demo = await prisma.user.findUniqueOrThrow({
    where: { email: "demo-basic@example.com" },
    select: { lessonCompletions: { orderBy: { completedAt: "asc" }, select: { lessonId: true } } },
  });
  await prisma.lessonCompletion.deleteMany({ where: { userId: user.id } });
  await prisma.lessonCompletion.createMany({
    data: demo.lessonCompletions.slice(0, 7).map(({ lessonId }) => ({ userId: user.id, lessonId })),
  });

  await signIn(page, email);
  await page.setViewportSize({ width: 1440, height: 1500 });
  await page.goto("/dashboard");
  await expect(page.locator("html")).toHaveAttribute("data-text-size", "24");
  await expect(progress(page)).toBeVisible();
  await shotBelowHeader(page, progress(page), "08-accessibility-large-text");

  await prisma.user.update({ where: { id: user.id }, data: { preferences: prefs({ highContrast: true }) } });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/library/standing-tall-wall-supported-stances");
  await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
  await expect(page.getByTestId("locked-stage")).toBeVisible();
  await page.screenshot({ path: shot("09-accessibility-high-contrast") });
});
