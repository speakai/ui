import { confidenceBand, type ConfidenceBand, type ITranscriptSegment } from "@speakai/shared";

/**
 * Confidence is what the transcription engine reported for a sentence. A translated file
 * carries the source transcription's values verbatim rather than any measure of the
 * translation itself, so everything here describes the transcription in both cases.
 */

/** Which levels are currently marked. Both off means nothing is marked. */
export interface ConfidenceBands {
  low: boolean;
  veryLow: boolean;
}

export const ALL_BANDS: ConfidenceBands = { low: true, veryLow: true };
export const NO_BANDS: ConfidenceBands = { low: false, veryLow: false };

export const bandEnabled = (bands: ConfidenceBands, band: ConfidenceBand): boolean =>
  band === "very-low" ? bands.veryLow : band === "low" ? bands.low : false;

export const anyBandEnabled = (bands: ConfidenceBands): boolean => bands.low || bands.veryLow;

/** Tint applied to the sentence text itself; styling lives in transcript.css. */
export const confidenceClass = (band: ConfidenceBand): string => {
  if (band === "very-low") return "confidence-very-low";
  if (band === "low") return "confidence-low";
  return "";
};

/** Whole percent for the hover readout; a colour alone does not say how unsure the engine was. */
export const confidencePercent = (confidence: unknown): string =>
  typeof confidence === "number" && Number.isFinite(confidence)
    ? String(Math.round(confidence * 100))
    : "";

export const confidenceLabel = (band: ConfidenceBand, confidence: number): string => {
  if (band === "ok") return "";
  const pct = Math.round(confidence * 100);
  return band === "very-low"
    ? `Low transcription confidence (${pct}%). Worth checking against the audio.`
    : `Reduced transcription confidence (${pct}%).`;
};

/**
 * How many sentences fall in each level, for the counts beside the legend. These are what tell
 * a reader whether the marking found nothing or the file is simply clean, which a colour alone
 * cannot say. Unmeasured sentences are excluded so they cannot flatter or damn the file.
 */
export const confidenceCounts = (
  segments: Pick<ITranscriptSegment, "confidence">[],
): { measured: number; low: number; veryLow: number } => {
  let measured = 0;
  let low = 0;
  let veryLow = 0;
  for (const segment of segments) {
    const band = confidenceBand(segment.confidence);
    if (!confidenceMeasured(segment.confidence)) continue;
    measured += 1;
    if (band === "very-low") veryLow += 1;
    else if (band === "low") low += 1;
  }
  return { measured, low, veryLow };
};

/**
 * Share of measured sentences the engine was unsure about, for the file-level summary.
 * Sentences with no measurement are excluded from both halves so they cannot drag the
 * figure toward either end.
 */
export const lowConfidenceShare = (
  segments: Pick<ITranscriptSegment, "confidence">[],
): { measured: number; flagged: number; percent: number } => {
  const measured = segments.filter((s) => confidenceMeasured(s.confidence));
  const flagged = measured.filter((s) => confidenceBand(s.confidence) !== "ok");
  return {
    measured: measured.length,
    flagged: flagged.length,
    percent: measured.length ? Math.round((flagged.length / measured.length) * 100) : 0,
  };
};

const confidenceMeasured = (confidence: unknown): boolean =>
  typeof confidence === "number" && Number.isFinite(confidence) && confidence > 0 && confidence <= 1;
