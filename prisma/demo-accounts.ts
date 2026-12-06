/**
 * Fictional demo accounts for the Skill Level Progression feature (COMP 370
 * Final Project). Shared by prisma/seed.ts and prisma/demo-reset.ts.
 *
 * Only these two accounts, and only their own LessonCompletion rows, are
 * touched here. No other member's data is read or changed.
 *
 * The completion counts depend on the PLACEHOLDER curriculum in seed.ts (9
 * lessons in Level 0, pending Jujutsu Society approval). If the real
 * curriculum changes, these accounts still get "all but two" / "all" of
 * Level 0, so the demo scenarios keep working.
 */
import type { PrismaClient } from "@prisma/client";

export const DEMO_ACCOUNTS = [
  {
    email: "demo-member@example.com",
    name: "Demo Member",
    plan: "MEMBER",
    /** Level 0 minus two lessons. With the placeholder syllabus that is 7 of 9. */
    level0Completed: (total: number) => Math.max(total - 2, 0),
  },
  {
    email: "demo-basic@example.com",
    name: "Demo Basic",
    plan: "BASIC",
    /** All of Level 0, so only membership blocks Level 1. */
    level0Completed: (total: number) => total,
  },
] as const;

/** Level 0's required lessons in teaching order: published videos → chapters → lessons. */
async function firstLevelLessonIds(prisma: PrismaClient): Promise<string[]> {
  const level = await prisma.level.findFirst({
    orderBy: { order: "asc" },
    select: {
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
  return (level?.videos ?? []).flatMap((v) => v.chapters.flatMap((c) => c.lessons.map((l) => l.id)));
}

/** Creates the demo accounts if needed and restores their starting progress. */
export async function seedDemoAccounts(prisma: PrismaClient): Promise<string[]> {
  const lessons = await firstLevelLessonIds(prisma);
  const summary: string[] = [];

  for (const account of DEMO_ACCOUNTS) {
    const user = await prisma.user.upsert({
      where: { email: account.email },
      update: { name: account.name, plan: account.plan, role: "MEMBER", track: "SUPPORTED" },
      create: {
        email: account.email,
        name: account.name,
        plan: account.plan,
        role: "MEMBER",
        track: "SUPPORTED",
      },
    });

    const completed = lessons.slice(0, account.level0Completed(lessons.length));
    await prisma.lessonCompletion.deleteMany({ where: { userId: user.id } });
    await prisma.lessonCompletion.createMany({
      data: completed.map((lessonId) => ({ userId: user.id, lessonId })),
    });
    summary.push(`${account.email} (${account.plan}): ${completed.length} of ${lessons.length} Level 0 lessons complete`);
  }

  return summary;
}
