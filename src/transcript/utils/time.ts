/**
 * Transcript timing helpers.
 *
 * Segment and sentence boundaries arrive as `string | number`: either a plain
 * seconds value or an `HH:MM:SS.mmm` timecode. `parseFloat` on the timecode
 * form yields the leading hour field (0 for almost every segment), so parsing
 * has to be explicit.
 */
import { formatClock } from "@speakai/shared";

export { formatTimecode, parseTranscriptTime, toSeconds } from "@speakai/shared";

/**
 * Format a duration in seconds to HH:MM:SS or MM:SS.
 * Omits hours if zero.
 *
 * @param duration - Duration in seconds (may include decimals)
 * @returns Formatted string like "1:03:45" or "03:45"
 */
export function formatDuration(
  duration: number | string | null | undefined,
): string {
  if (!duration && duration !== 0) {
    return "00:00";
  }

  const durationStr = String(duration);
  const sec = durationStr.includes(".")
    ? parseInt(durationStr.split(".")[0], 10)
    : Number(durationStr);

  if (isNaN(sec)) {
    return "00:00";
  }

  return formatClock(sec);
}
