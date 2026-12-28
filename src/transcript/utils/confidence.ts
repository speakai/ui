import type { ConfidenceBand } from "@speakai/shared";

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
