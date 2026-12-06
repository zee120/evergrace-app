"use server";

import { revalidatePath } from "next/cache";

import { requireViewer, touchLastActive } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  ACCESS_LABEL,
  canFollow,
  PLAN_LABEL,
  progressPercent,
  requiredPlanFor,
  type AccessLevel,
  type Plan,
} from "@/lib/domain";
import { createProgressionMember, newlyUnlockedLevels, type LevelProgressView } from "@/lib/progression";
import { getProgressionContext, type ProgressionContext } from "@/lib/queries";
import {
  followSchema,
  lessonCompletionSchema,
  moodSchema,
  progressSchema,
  savedVideoSchema,
} from "@/lib/validation";

export type ActionResult = { ok: boolean; message?: string };

/**
 * Toggle a follow (spec §6.5). Following is a paid feature, re-checked here —
 * a disabled chip in the UI is a courtesy, not the enforcement point.
 */
export async function toggleFollow(input: unknown): Promise<ActionResult> {
  const viewer = await requireViewer();
  const { kind, targetId } = followSchema.parse(input);

  if (!canFollow(viewer.plan)) {
    return {
      ok: false,
      message: "Subscribing to skills, masters, and levels is available on the Member plan.",
    };
  }

  const key =
    kind === "CATEGORY"
      ? { categoryId: targetId }
      : kind === "MASTER"
        ? { masterId: targetId }
        : { levelId: targetId };

  const existing = await prisma.follow.findFirst({
    where: { userId: viewer.id, kind, ...key },
  });

  if (existing) {
    await prisma.follow.delete({ where: { id: existing.id } });
  } else {
    await prisma.follow.create({ data: { userId: viewer.id, kind, ...key } });
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function recordMood(input: unknown): Promise<ActionResult> {
  const viewer = await requireViewer();
  const { score } = moodSchema.parse(input);

  await prisma.moodCheckIn.create({ data: { userId: viewer.id, score } });
  await touchLastActive(viewer.id);

  revalidatePath("/dashboard");
  return { ok: true };
}

/** Save / unsave into a My Library tab (subscribed | liked | favorite). */
export async function toggleSavedVideo(input: unknown): Promise<ActionResult> {
  const viewer = await requireViewer();
  const { videoId, kind } = savedVideoSchema.parse(input);

  const existing = await prisma.savedVideo.findFirst({
    where: { userId: viewer.id, videoId, kind },
  });

  if (existing) {
    await prisma.savedVideo.delete({ where: { id: existing.id } });
  } else {
    await prisma.savedVideo.create({ data: { userId: viewer.id, videoId, kind } });
  }

  revalidatePath("/dashboard");
  return { ok: true };
}

/**
 * Watch progress. Called every ~10s while playing and on pause/ended. Never
 * moves backwards, so scrubbing to the start doesn't erase real progress.
 */
export async function recordProgress(input: unknown): Promise<ActionResult> {
  const viewer = await requireViewer();
  const { videoId, secondsWatched } = progressSchema.parse(input);

  const video = await prisma.video.findUnique({ where: { id: videoId } });
  if (!video) return { ok: false, message: "Unknown video." };

  const existing = await prisma.progress.findUnique({
    where: { userId_videoId: { userId: viewer.id, videoId } },
  });
  const seconds = Math.max(secondsWatched, existing?.secondsWatched ?? 0);
  const percent = progressPercent(seconds, video.duration);

  await prisma.progress.upsert({
    where: { userId_videoId: { userId: viewer.id, videoId } },
    update: { secondsWatched: seconds, percent },
    create: { userId: viewer.id, videoId, secondsWatched: seconds, percent },
  });
  await touchLastActive(viewer.id);

  return { ok: true };
}

type LevelChange = {
  levelId: string;
  levelName: string;
  /** Plan still needed for some of the level's videos — prerequisites ≠ membership. */
  planNeeded: Plan | null;
};

export type LessonCompletionResult = ActionResult & {
  /** Levels this change unlocked (for the "new level available" message). */
  unlockedLevels?: LevelChange[];
  /** Levels this change locked again (un-ticking a prerequisite lesson). */
  relockedLevels?: LevelChange[];
};

const toChange =
  (progression: ProgressionContext) =>
  (level: LevelProgressView): LevelChange => ({
    levelId: level.levelId,
    levelName: level.levelName,
    planNeeded: progression.levels.find((l) => l.levelId === level.levelId)?.planNeeded ?? null,
  });

/**
 * Tick or untick a lesson (spec §6.7) with progression authorization.
 *
 * - Identity comes only from the session (`requireViewer`). The Zod schema has
 *   no user field and strips unknown keys, so a member can only ever write or
 *   delete their own LessonCompletion rows.
 * - The lesson must exist and belong to a published video (admins excepted,
 *   matching `getVideoDetail`).
 * - Completing requires the same ProgressionService decision as playback, so a
 *   locked lesson cannot be used to fabricate progress (Mini-Project 1 misuse
 *   scenario 2).
 * - `upsert` on the (userId, lessonId) unique key keeps repeats idempotent.
 * - Unticking deletes only that one record. Later levels' completions are kept;
 *   their eligibility is simply recalculated from the remaining records.
 */
export async function setLessonComplete(input: unknown): Promise<LessonCompletionResult> {
  const viewer = await requireViewer();
  const { lessonId, complete } = lessonCompletionSchema.parse(input);

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      chapter: { select: { video: { select: { slug: true, status: true, access: true, levelId: true } } } },
    },
  });
  const video = lesson?.chapter.video;
  if (!video || (video.status !== "PUBLISHED" && viewer.role !== "ADMIN")) {
    return { ok: false, message: "That lesson isn’t available." };
  }

  const progression = await getProgressionContext(viewer);
  const member = progression.member!;

  if (complete) {
    const decision = progression.decide(video);
    if (!decision.allowed) {
      return { ok: false, message: lockedLessonMessage(decision.failedRules, video, progression) };
    }
  }

  const before = progression.levels;
  if (complete) {
    await prisma.lessonCompletion.upsert({
      where: { userId_lessonId: { userId: viewer.id, lessonId } },
      update: {},
      create: { userId: viewer.id, lessonId },
    });
  } else {
    await prisma.lessonCompletion.deleteMany({ where: { userId: viewer.id, lessonId } });
  }

  const remaining = new Set(member.completedLessonIds);
  if (complete) remaining.add(lessonId);
  else remaining.delete(lessonId);
  const after = progression.service.getLevelProgressList(createProgressionMember(viewer, remaining));

  await touchLastActive(viewer.id);
  revalidatePath("/dashboard");
  revalidatePath("/library");
  revalidatePath(`/library/${video.slug}`);
  return {
    ok: true,
    unlockedLevels: newlyUnlockedLevels(before, after).map(toChange(progression)),
    relockedLevels: newlyUnlockedLevels(after, before).map(toChange(progression)),
  };
}

function lockedLessonMessage(
  failedRules: string[],
  video: { access: string; levelId: string | null },
  progression: ProgressionContext,
): string {
  const reasons: string[] = [];
  if (failedRules.includes("PREREQUISITE")) {
    const missing = progression.missingFor(video.levelId).map((l) => l.levelName);
    reasons.push(
      missing.length > 0
        ? `Finish ${missing.join(" and ")} before tracking lessons in this level.`
        : "This level isn’t unlocked yet.",
    );
  }
  if (failedRules.includes("MEMBERSHIP")) {
    const access = video.access as AccessLevel;
    reasons.push(`This is a ${ACCESS_LABEL[access]} video. Upgrade to ${PLAN_LABEL[requiredPlanFor(access)]} to track it.`);
  }
  return reasons.join(" ") || "This lesson is locked.";
}

export async function markNotificationsRead(): Promise<ActionResult> {
  const viewer = await requireViewer();
  await prisma.notification.updateMany({
    where: { userId: viewer.id, read: false },
    data: { read: true },
  });
  return { ok: true };
}
