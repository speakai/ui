/**
 * Transcript timing helpers.
 *
 * Segment and sentence boundaries arrive as `string | number`: either a plain
 * seconds value or an `HH:MM:SS.mmm` timecode. `parseFloat` on the timecode
 * form yields the leading hour field (0 for almost every segment), so parsing
 * has to be explicit.
 */

/** Parse `HH:MM:SS.mmm`, `H:MM:SS` or `MM:SS` to seconds. */
export function timestampToSeconds(ts: string): number {
  try {
    const [timePart, msPart] = ts.split(".");
    const parts = timePart.split(":").map(Number);
    let secs = 0;
    if (parts.length === 3) secs = parts[0] * 3600 + parts[1] * 60 + parts[2];
    else if (parts.length === 2) secs = parts[0] * 60 + parts[1];
    else secs = parts[0];
    if (msPart) secs += parseInt(msPart.padEnd(3, "0")) / 1000;
    return isNaN(secs) ? 0 : secs;
  } catch {
    return 0;
  }
}

/** Seconds for either boundary form. Unparseable input is 0, never NaN. */
export function toSeconds(value: string | number | null | undefined): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  return timestampToSeconds(value);
}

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

/** Seconds as `MM:SS` or `H:MM:SS`. Negative and NaN input read as 0. */
function formatClock(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const ss = String(seconds).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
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
