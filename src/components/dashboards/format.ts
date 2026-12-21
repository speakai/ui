/**
 * Pure number/duration/size formatting helpers for the dashboard widget bodies.
 *
 * Ported verbatim (behaviour-identical) from the web app's format helpers
 * so the presentational widgets render the same value strings in both the authed
 * builder and the anonymous public view without depending on the app. No i18n,
 * no framework — pure functions only.
 */

const FILE_SIZE_UNITS = ["bytes", "KB", "MB", "GB", "TB", "PB"];

/** Format a byte count as a human-readable file size (e.g. "1.50 MB"). */
export function formatFileSize(bytes: number = 0, precision: number = 2): string {
  if (isNaN(parseFloat(String(bytes))) || !isFinite(bytes)) {
    return "?";
  }

  let unit = 0;
  let size = bytes;

  while (size >= 1024 && unit < FILE_SIZE_UNITS.length - 1) {
    size /= 1024;
    unit++;
  }

  return size.toFixed(precision) + " " + FILE_SIZE_UNITS[unit];
}

function isNumeric(value: number): boolean {
  const abs = Math.abs(value);
  const str = String(abs);
  return /^-{0,1}\d+$/.test(str) || /^\d+\.\d+$/.test(str);
}

/** Format a number with a K/M/B/… suffix (e.g. 1500 → "1.5K"). */
export function formatNumberSuffix(input: number, decimals?: number): string {
  const suffixes = ["K", "M", "B", "T", "P", "E"];
  const isNegativeValue = input < 0;

  if (
    Number.isNaN(input) ||
    (input < 1000 && input >= 0) ||
    !isNumeric(input) ||
    (input < 0 && input > -1000)
  ) {
    if (decimals != null && isNumeric(input) && !(input < 0) && input !== 0) {
      return input.toFixed(decimals);
    } else {
      return String(input);
    }
  }

  const absInput = isNegativeValue ? input * -1 : input;
  const exp = Math.floor(Math.log(absInput) / Math.log(1000));
  const formatted = (absInput / Math.pow(1000, exp)).toFixed(decimals);

  return (isNegativeValue ? "-" : "") + formatted + suffixes[exp - 1];
}

/**
 * Format a count for display: full locale-grouped digits ("1,327"), falling back
 * to compact K/M/B notation only for very large values so a stat card stays
 * readable. Use this for dashboard metric values where "1K" would hide precision.
 *
 * Fractional values keep two decimal places ("4.80", "2.54") — an average like a
 * 1-5 score must never round to a whole number, which collapses a leaderboard
 * into ties and misreports the value. A dashboard that sets its own `decimals`
 * shows at most that many places instead.
 */
export function formatCount(input: number, decimals?: number): string {
  if (Number.isNaN(input) || !isNumeric(input)) return String(input);
  if (Math.abs(input) >= 100_000) return formatNumberSuffix(input, 1);
  // A dashboard's own rounding: at most `decimals` places, trailing zeros dropped (2.70 → "2.7").
  if (decimals !== undefined) {
    return roundHalfUp(input, decimals).toLocaleString("en-US", { maximumFractionDigits: decimals });
  }
  if (Number.isInteger(input)) return input.toLocaleString("en-US");
  return input.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Round half away from zero on the decimal digits as written, so 48.85 → 48.9
 * even though the float 48.85 is stored as 48.8499….
 */
export function roundHalfUp(value: number, decimals: number): number {
  const sign = value < 0 ? -1 : 1;
  const shifted = Math.round(Number(`${Math.abs(value)}e${decimals}`));
  return sign * Number(`${shifted}e-${decimals}`);
}

/** A 0–100 share as a percent label, with the dashboard's rounding when it sets one. */
export function formatPercentShare(percent: number, decimals?: number): string {
  return `${formatCount(percent, decimals)}%`;
}

/** Format aggregate seconds as a human-readable duration (e.g. "1,004h 4m"). */
export function formatDurationHuman(seconds: number | null | undefined): string {
  if (seconds == null || isNaN(seconds) || seconds < 0) return "";
  const s = Math.floor(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(s / 3600);
  const rem = Math.floor((s % 3600) / 60);
  const hStr = h.toLocaleString("en-US");
  return rem > 0 ? `${hStr}h ${rem}m` : `${hStr}h`;
}

export function formatClockDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const ss = String(safe % 60).padStart(2, "0");
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${ss}`;
  return `${minutes}:${ss}`;
}
