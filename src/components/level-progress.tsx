import { ButtonLink, TextLink } from "@/components/ui/button";
import { PLAN_LABEL } from "@/lib/domain";
import type { LevelProgressItem } from "@/lib/queries";
import { cn } from "@/lib/utils";

/**
 * "Your skill progress" (COMP 370 Final Project). A pure presentation of the
 * LevelProgress list computed on the server by ProgressionService. This
 * component never decides eligibility; status, counts, and prerequisites
 * arrive ready-made from getDashboardData().
 *
 * Status is always spelled out in words, never by colour alone (spec §7).
 */
const STATUS: Record<LevelProgressItem["status"], { label: string; icon: string; tone: string }> = {
  COMPLETED: { label: "Completed", icon: "✓", tone: "bg-success-soft text-success" },
  AVAILABLE: { label: "Available", icon: "▶", tone: "bg-accent-soft text-accent-dark" },
  // --notice-fg on --warn-soft clears 4.5:1 in every theme; --warn does not in light.
  LOCKED: { label: "Locked", icon: "🔒", tone: "bg-warn-soft text-[var(--notice-fg)]" },
};

const lessons = (n: number) => `${n} ${n === 1 ? "lesson" : "lessons"}`;

/** An unfinished level with nothing left to do can only be an empty level. */
const leftLabel = (n: number) => (n === 0 ? "no lessons published yet" : `${lessons(n)} left`);

export function LevelProgressSection({ levels }: { levels: LevelProgressItem[] }) {
  if (levels.length === 0) return null;

  return (
    <section id="skill-progress" aria-labelledby="skill-progress-heading" className="mb-10 scroll-mt-24">
      <h2 id="skill-progress-heading" className="m-0 mb-1.5 text-[2em]">
        Your skill progress
      </h2>
      <p className="mb-[22px] max-w-prose text-[1.15em] text-muted">
        Finish every lesson in a level to open the next one. Your membership plan still decides which
        videos you can watch.
      </p>
      <ol role="list" className="m-0 grid list-none gap-[18px] p-0 lg:grid-cols-3">
        {levels.map((level, index) => (
          <LevelCard key={level.levelId} level={level} step={index + 1} total={levels.length} />
        ))}
      </ol>
    </section>
  );
}

function LevelCard({ level, step, total }: { level: LevelProgressItem; step: number; total: number }) {
  const status = STATUS[level.status];
  const hasLessons = level.totalRequiredLessons > 0;
  const headingId = `level-${level.levelId}`;

  return (
    <li
      aria-labelledby={headingId}
      data-testid="level-progress-card"
      className={cn(
        "flex flex-col gap-3.5 rounded-[18px] border-2 bg-surface p-6",
        level.status === "AVAILABLE" ? "border-accent" : "border-line",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[0.95em] font-semibold text-muted">
          Step {step} of {total}
        </span>
        <span className={cn("rounded-full px-3 py-1 text-[0.9em] font-bold", status.tone)}>
          <span aria-hidden>{status.icon}</span> {status.label}
        </span>
      </div>

      <h3 id={headingId} className="m-0 text-[1.3em] leading-tight">
        {level.levelName}
      </h3>

      {hasLessons ? (
        <div>
          <div
            role="progressbar"
            aria-label={`${level.levelName} progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={level.percentage}
            aria-valuetext={`${level.completedRequiredLessons} of ${lessons(level.totalRequiredLessons)} complete`}
            className="h-3.5 overflow-hidden rounded-full border border-line bg-accent-soft"
          >
            <div
              className={cn("h-full rounded-full", level.completed ? "bg-success" : "bg-accent")}
              style={{ width: `${level.percentage}%` }}
            />
          </div>
          <p className="m-0 mt-2 text-[1.02em]">
            <strong>
              {level.completedRequiredLessons} of {lessons(level.totalRequiredLessons)}
            </strong>{" "}
            complete · {level.percentage}%
          </p>
        </div>
      ) : (
        <p className="m-0 text-[1.02em] text-muted">
          No lessons have been published for this level yet, so it can’t be completed.
        </p>
      )}

      {level.status === "LOCKED" && level.missingPrerequisites.length > 0 ? (
        <p className="m-0 text-[1.02em]">
          To unlock, finish{" "}
          {level.missingPrerequisites.map((missing, i) => (
            <span key={missing.levelId}>
              {i > 0 ? " and " : null}
              <strong>{missing.levelName}</strong> ({leftLabel(missing.remainingLessons)})
            </span>
          ))}
          .
        </p>
      ) : null}

      {level.planNeeded ? (
        <p className="m-0 text-[0.98em] text-muted">
          Membership: some videos in this level need the {PLAN_LABEL[level.planNeeded]} plan.
        </p>
      ) : null}

      <div className="mt-auto pt-1">
        {level.status === "AVAILABLE" && level.continueSlug ? (
          <ButtonLink href={`/library/${level.continueSlug}`} size="md">
            Continue learning<span className="sr-only">: {level.levelName}</span>
          </ButtonLink>
        ) : null}
        {level.status === "COMPLETED" && level.continueSlug ? (
          <TextLink href={`/library/${level.continueSlug}`} className="inline-flex min-h-touch items-center">
            Review {level.levelName}
          </TextLink>
        ) : null}
      </div>
    </li>
  );
}
