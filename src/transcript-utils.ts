/**
 * @speakai/ui/transcript-utils — plain transcript helpers with no ProseMirror dependency.
 *
 * Also exported from `@speakai/ui/transcript`. Import from here on pages that do not load the editor.
 *
 *   import { confidenceClass, speakerDisplayName } from "@speakai/ui/transcript-utils"
 */

export {
  ALL_BANDS,
  NO_BANDS,
  anyBandEnabled,
  bandEnabled,
  confidenceClass,
  confidenceLabel,
  confidencePercent,
} from "./transcript/utils/confidence";
export type { ConfidenceBands } from "./transcript/utils/confidence";

export { buildSpeakerList, speakerDisplayName, speakerHue, speakerHueStyle } from "./transcript/utils/speaker";

export {
  PARAGRAPH_MAX_SEGMENTS,
  PARAGRAPH_PAUSE_SEC,
  groupSegmentsBySavedParagraphs,
  groupSegmentsIntoParagraphs,
  segmentEndSec,
  segmentStartSec,
} from "./transcript/utils/paragraphs";
export type { ParagraphOptions, SavedParagraph, SegmentGroup } from "./transcript/utils/paragraphs";

export { transcriptTextRuns } from "./transcript/utils/text-runs";
export type { TranscriptTextRun } from "./transcript/utils/text-runs";

export { formatTimecode, parseTranscriptTime, toSeconds } from "./transcript/utils/time";

export { formatTranscriptAsHtml, formatTranscriptAsText } from "./transcript/utils/copy-text";
export type { TranscriptCopyOptions } from "./transcript/utils/copy-text";

export { writeTextAndHtml } from "./transcript/utils/clipboard";
