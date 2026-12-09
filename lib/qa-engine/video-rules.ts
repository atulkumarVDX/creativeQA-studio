import { makeFinding } from "@/lib/qa-engine/findings";
import type { AssetRecord, Finding } from "@/lib/qa-engine";

/**
 * Production psd.service (D170): the primary video and the CTV/OTT video must
 * run 15–270.5 seconds; other videos and video file size are not validated.
 * Custom packages (customfiles/customconfig.json with isCustom) are exempt.
 */
export const VIDEO_MIN_DURATION_SECONDS = 15;
export const VIDEO_MAX_DURATION_SECONDS = 270.5;

const VIDEO_KINDS = {
  primary: { rulePrefix: "primary-video", label: "Primary video", studio: "Primary video duration does not match with specs!" },
  ctvOtt: { rulePrefix: "ctv-ott-video", label: "CTV/OTT video", studio: "CTV/OTT video duration does not match with specs!" },
} as const;

export type ValidatedVideoKind = keyof typeof VIDEO_KINDS;

function videoFinding(ruleId: string, severity: "error" | "warning", title: string, message: string, suggestedFix: string): Finding {
  return { ...makeFinding({ ruleId, severity, title, message, confidence: "high" }), category: "Assets", reason: title, suggestedFix };
}

/** Checks one primary or CTV/OTT video's duration the way Studio does. */
export function validateVideoDuration(asset: AssetRecord, kind: ValidatedVideoKind, isCustomPackage: boolean): Finding[] {
  if (isCustomPackage) return [];
  const { rulePrefix, label, studio } = VIDEO_KINDS[kind];
  const duration = asset.durationSeconds;
  if (typeof duration !== "number" || !Number.isFinite(duration) || duration <= 0) {
    const message = "Video duration could not be verified.";
    asset.validationWarnings.push(message);
    return [videoFinding(`assets.${rulePrefix}-duration-unavailable`, "warning", message,
      `${asset.name}: the browser could not read its duration, so the ${VIDEO_MIN_DURATION_SECONDS}–${VIDEO_MAX_DURATION_SECONDS} second Studio check was not run.`,
      "Check the video duration in a media player before upload.")];
  }
  if (duration >= VIDEO_MIN_DURATION_SECONDS && duration <= VIDEO_MAX_DURATION_SECONDS) return [];
  asset.validationErrors.push(studio);
  return [videoFinding(`assets.${rulePrefix}-duration`, "error", studio,
    `${asset.name}: ${duration.toFixed(2)} seconds; ${label} must run ${VIDEO_MIN_DURATION_SECONDS}–${VIDEO_MAX_DURATION_SECONDS} seconds. Studio blocks this package.`,
    duration < VIDEO_MIN_DURATION_SECONDS ? `Use a ${label.toLowerCase()} of at least ${VIDEO_MIN_DURATION_SECONDS} seconds.` : `Shorten the ${label.toLowerCase()} to at most ${VIDEO_MAX_DURATION_SECONDS} seconds.`)];
}
