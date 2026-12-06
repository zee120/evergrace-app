"use client";

import * as Accordion from "@radix-ui/react-accordion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { setLessonComplete, type LessonCompletionResult } from "@/actions/member";
import { useDataRefresh } from "@/components/admin/use-data-refresh";
import { CheckIcon, ChevronRightIcon } from "@/components/icons";
import { PLAN_LABEL } from "@/lib/domain";
import type { VideoDetail } from "@/lib/queries";
import { cn } from "@/lib/utils";

type Feedback =
  | { kind: "success"; text: string; link?: { href: string; label: string } }
  | { kind: "error"; text: string };

/**
 * Syllabus / roadmap accordion (spec §6.7). Checking a lesson writes a
 * LessonCompletion and the chapter's "x of y complete" label recomputes.
 *
 * Progression (COMP 370 Final Project):
 * - On a locked video the tick buttons are disabled (and so unreachable by
 *   keyboard). This is a courtesy only: setLessonComplete() re-checks access
 *   on the server and refuses locked lessons regardless.
 * - The tick state is never shown optimistically. It always reflects the
 *   server after a refresh, so a failed request cannot leave a false tick.
 * - Unlock / relock results from the server are announced in a live region.
 */
export function Syllabus({
  chapters,
  lessonsDone,
  lessonsTotal,
  signedIn,
  locked = false,
  lockNote,
}: {
  chapters: VideoDetail["chapters"];
  lessonsDone: number;
  lessonsTotal: number;
  signedIn: boolean;
  locked?: boolean;
  /** Why lessons can't be ticked while locked; shown above the list. */
  lockNote?: string;
}) {
  const router = useRouter();
  const refresh = useDataRefresh();
  const [pendingLesson, setPendingLesson] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [, startTransition] = useTransition();

  function toggle(lessonId: string, complete: boolean) {
    if (!signedIn) {
      router.push("/login?next=/library");
      return;
    }
    if (pendingLesson) return; // one request at a time — no accidental repeats
    setPendingLesson(lessonId);
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await setLessonComplete({ lessonId, complete });
        setFeedback(result.ok ? describeChange(result) : { kind: "error", text: errorText(result.message) });
      } catch {
        setFeedback({ kind: "error", text: errorText() });
      } finally {
        setPendingLesson(null);
        refresh(); // re-read the server's truth either way
      }
    });
  }

  return (
    <aside className="sticky top-24 overflow-hidden rounded-[18px] border-2 border-line bg-surface">
      <div className="border-b-2 border-line px-6 py-[22px]">
        <h2 className="m-0 mb-1 text-[1.4em]">Your roadmap</h2>
        <p className="m-0 text-[1.02em] text-muted">
          {lessonsDone} of {lessonsTotal} lessons complete
        </p>
        {locked && lockNote ? (
          <p data-testid="syllabus-lock-note" className="m-0 mt-3 rounded-control bg-warn-soft px-4 py-3 text-[1em] font-semibold text-[var(--notice-fg)]">
            <span aria-hidden>🔒 </span>
            {lockNote}
          </p>
        ) : null}

        {/* Polite announcements for success; errors use role="alert". */}
        <div role="status" aria-live="polite">
          {feedback?.kind === "success" ? (
            <p className="m-0 mt-3 rounded-control bg-success-soft px-4 py-3 text-[1em] font-semibold text-success">
              {feedback.text}
              {feedback.link ? (
                <>
                  {" "}
                  <Link href={feedback.link.href} className="underline underline-offset-[3px]">
                    {feedback.link.label}
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}
        </div>
        <div role="alert">
          {feedback?.kind === "error" ? (
            <p className="m-0 mt-3 rounded-control bg-warn-soft px-4 py-3 text-[1em] font-semibold text-[var(--notice-fg)]">
              {feedback.text}
            </p>
          ) : null}
        </div>
      </div>

      <Accordion.Root type="single" collapsible defaultValue={chapters[0]?.id}>
        {chapters.map((chapter) => (
          <Accordion.Item key={chapter.id} value={chapter.id} className="border-b border-line">
            <Accordion.Header className="m-0">
              <Accordion.Trigger className="group flex w-full items-center gap-3.5 px-6 py-5 text-left hover:bg-accent-soft">
                <span className="flex text-muted transition-transform group-data-[state=open]:rotate-90">
                  <ChevronRightIcon />
                </span>
                <span className="flex-1">
                  <span className="block text-[1.15em] font-bold">{chapter.title}</span>
                  <span className="text-[0.98em] text-muted">{chapter.completeLabel}</span>
                </span>
              </Accordion.Trigger>
            </Accordion.Header>

            <Accordion.Content className="px-6 pb-3">
              <ul role="list" className="m-0 flex list-none flex-col p-0">
                {chapter.lessons.map((lesson) => (
                  <li key={lesson.id}>
                    <button
                      type="button"
                      onClick={() => toggle(lesson.id, !lesson.done)}
                      disabled={locked || pendingLesson !== null}
                      aria-pressed={lesson.done}
                      aria-busy={pendingLesson === lesson.id}
                      className="flex w-full items-center gap-3.5 rounded-[10px] px-3 py-3.5 text-left text-[1.05em] hover:bg-accent-soft/60 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "flex h-7 w-7 flex-none items-center justify-center rounded-full border-2",
                          lesson.done
                            ? "border-success bg-success text-white"
                            : "border-line text-transparent",
                        )}
                      >
                        <CheckIcon size={16} />
                      </span>
                      <span className={cn("flex-1", lesson.done && "text-muted line-through")}>
                        {lesson.title}
                      </span>
                      <span className="text-[0.95em] text-muted">
                        {pendingLesson === lesson.id ? "Saving…" : lesson.durationLabel}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Accordion.Content>
          </Accordion.Item>
        ))}
      </Accordion.Root>

      {!signedIn ? (
        <p className="m-0 px-6 py-5 text-[0.98em] text-muted">
          Sign in to tick off lessons and keep your progress.
        </p>
      ) : null}
    </aside>
  );
}

function errorText(message?: string): string {
  return message ?? "We couldn’t save that lesson. Please check your connection and try again.";
}

/** Turns the server's unlock / relock report into one plain-language sentence. */
function describeChange(result: LessonCompletionResult): Feedback | null {
  const unlocked = result.unlockedLevels ?? [];
  const relocked = result.relockedLevels ?? [];

  if (unlocked.length > 0) {
    const level = unlocked[0];
    const plan = level.planNeeded
      ? ` Some of its videos still need the ${PLAN_LABEL[level.planNeeded]} plan.`
      : "";
    return {
      kind: "success",
      text: `🎉 You’ve finished the lessons needed for ${level.levelName} — it’s now open.${plan}`,
      link: { href: "/dashboard#skill-progress", label: "See your skill progress" },
    };
  }

  if (relocked.length > 0) {
    const names = relocked.map((l) => l.levelName).join(" and ");
    return {
      kind: "success",
      text: `${names} ${relocked.length === 1 ? "is" : "are"} locked again because an earlier lesson is no longer marked complete. Your progress in ${relocked.length === 1 ? "that level" : "those levels"} is kept — tick the lesson again to reopen it.`,
    };
  }

  return null;
}
