/**
 * Transcript timing helpers.
 *
 * Segment and sentence boundaries arrive as `string | number`: either a plain
 * seconds value or an `HH:MM:SS.mmm` timecode. `parseFloat` on the timecode
 * form yields the leading hour field (0 for almost every segment), so parsing
 * has to be explicit.
 */
import { formatClock } from "@speakai/shared";

export { parseTranscriptTime, toSeconds } from "@speakai/shared";

/**
 * Format seconds as HH:MM:SS.mmm for the transcript timestamp editor.
 *
 * Separate from formatDuration, which rounds for display and is used across
 * listings: segment boundaries are edited against the source transcription and
 * need every millisecond visible, not a friendly approximation.
 */
export function formatTimecode(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "00:00:00.000";
  const totalMs = Math.round(seconds * 1000);
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
}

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
