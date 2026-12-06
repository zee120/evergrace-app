"use client";

import { LockIcon } from "@/components/icons";
import { usePlanModal } from "@/components/plan-modal";
import { Button, ButtonLink } from "@/components/ui/button";
import type { AccessRuleType } from "@/lib/access-rules";
import { ACCESS_LABEL, PLAN_LABEL, requiredPlanFor, type AccessLevel } from "@/lib/domain";
import type { MissingPrerequisite } from "@/lib/queries";

/**
 * Locked playback surface. The Mux/source URL never reaches this component —
 * `getVideoDetail` strips it server-side — so this is a presentation of a
 * decision already enforced, not the enforcement itself (spec §6.7).
 *
 * It explains each rule that failed, as reported by ProgressionService:
 * unmet skill prerequisites, a plan that is too low, or both. A plan upgrade
 * is never presented as a way to skip earlier levels.
 */
export function LockedStage({
  title,
  slug,
  access,
  signedIn,
  levelName,
  lockReasons,
  missingPrerequisites,
}: {
  title: string;
  slug: string;
  access: AccessLevel;
  signedIn: boolean;
  levelName: string | null;
  lockReasons: AccessRuleType[];
  missingPrerequisites: MissingPrerequisite[];
}) {
  const planModal = usePlanModal();
  const neededPlan = requiredPlanFor(access);
  const prerequisite = lockReasons.includes("PREREQUISITE");
  const membership = lockReasons.includes("MEMBERSHIP");
  const firstMissing = missingPrerequisites[0];

  return (
    <div className="overflow-hidden rounded-[18px] border-2 border-line">
      <div
        data-testid="locked-stage"
        className="flex aspect-video flex-col items-center justify-center gap-5 bg-[repeating-linear-gradient(45deg,#3a342d,#3a342d_16px,#332e28_16px,#332e28_32px)] px-8 py-10 text-center"
      >
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[rgba(44,40,36,.72)] text-white">
          <LockIcon size={30} />
        </span>

        {prerequisite ? (
          <div className="max-w-[46ch]">
            <p className="m-0 text-[1.2em] font-semibold text-white">
              {title} is part of {levelName ?? "a later skill level"}.
            </p>
            {missingPrerequisites.length > 0 ? (
              <ul role="list" className="m-0 mt-2 list-none p-0 text-[#d8cebd]">
                {missingPrerequisites.map((missing) => (
                  <li key={missing.levelId}>
                    Finish <strong className="text-white">{missing.levelName}</strong> first —{" "}
                    {missing.remainingLessons === 0
                      ? "it has no lessons published yet."
                      : `${missing.remainingLessons} ${missing.remainingLessons === 1 ? "lesson" : "lessons"} left.`}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 mt-2 text-[#d8cebd]">Finish the earlier skill levels first.</p>
            )}
            {!signedIn ? (
              <p className="m-0 mt-2 text-[#d8cebd]">Log in to see your progress through the earlier levels.</p>
            ) : null}
          </div>
        ) : null}

        {membership ? (
          <div className="max-w-[46ch]">
            <p className="m-0 text-[1.2em] font-semibold text-white">
              {title} is a {ACCESS_LABEL[access]} video.
            </p>
            <p className="m-0 mt-2 text-[#d8cebd]">
              {signedIn
                ? `Upgrade to ${PLAN_LABEL[neededPlan]} or higher to watch it. Everything else on this page — the transcript, roadmap, and details — stays visible.`
                : "Log in or create a free account to see what your plan unlocks."}
            </p>
          </div>
        ) : null}

        {prerequisite && membership ? (
          <p className="m-0 max-w-[46ch] font-semibold text-white">
            Both are needed: upgrading your plan does not skip the earlier levels.
          </p>
        ) : null}

        {signedIn ? (
          <div className="flex flex-wrap justify-center gap-3">
            {prerequisite && firstMissing?.continueSlug ? (
              <ButtonLink href={`/library/${firstMissing.continueSlug}`} size="lg">
                Continue {firstMissing.levelName}
              </ButtonLink>
            ) : null}
            {prerequisite ? (
              <ButtonLink
                href="/dashboard#skill-progress"
                size="lg"
                variant="ghost"
                className="border-2 border-white/40 text-white hover:bg-white/10"
              >
                See your skill progress
              </ButtonLink>
            ) : null}
            {membership ? (
              <Button
                size="lg"
                variant={prerequisite ? "ghost" : "primary"}
                className={prerequisite ? "border-2 border-white/40 text-white hover:bg-white/10" : undefined}
                onClick={() => planModal.open({ title, access, returnTo: `/library/${slug}` })}
              >
                See plans
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-3">
            <ButtonLink href={`/login?next=/library/${slug}`} size="lg">
              Log in
            </ButtonLink>
            <ButtonLink
              href="/onboarding"
              size="lg"
              variant="ghost"
              className="border-2 border-white/40 text-white hover:bg-white/10"
            >
              Create a free account
            </ButtonLink>
          </div>
        )}
      </div>
    </div>
  );
}
