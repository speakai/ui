/**
 * Convert ITranscriptSegment[] from the API into a ProseMirror document
 * using the transcriptSchema.
 */

import { Node as PMNode } from "prosemirror-model";
import { transcriptSchema } from "../schema";
import type { ITranscriptSegment } from "@speakai/shared";
import { toSeconds as parseTimeToSeconds } from "../utils/time";
import {
  PARAGRAPH_MAX_SEGMENTS,
  PARAGRAPH_PAUSE_SEC,
  groupSegmentsBySavedParagraphs,
  groupSegmentsIntoParagraphs,
  type SavedParagraph,
} from "../utils/paragraphs";
import { transcriptTextRuns } from "../utils/text-runs";
import type { TranscriptSegmentWithFeedback } from "../utils/entities";

/**
 * Paragraph rule lives in utils/paragraphs so every view breaks a recording
 * into the same paragraphs; re-exported for existing importers.
 */
export { PARAGRAPH_PAUSE_SEC, PARAGRAPH_MAX_SEGMENTS };

export interface BuildDocOptions {
  /** Saved paragraphs to rebuild. Without them, or when empty, segments are grouped by speaker, pause and length. */
  paragraphs?: readonly SavedParagraph[];
}

/**
 * Group segments into paragraph containers, then create transcript_block + sentence nodes
 * for each segment.
 *
 * A paragraph ends when the speaker changes, when they pause long enough that the thought has
 * closed, or when it has simply run long. Each paragraph carries its own timestamp, so the
 * breaks double as seek points through a long recording.
 */
export function buildDocFromSegments(
  segments: ITranscriptSegment[],
  { paragraphs }: BuildDocOptions = {}
): PMNode {
  if (!segments || segments.length === 0) {
    // Return minimal valid doc
    return transcriptSchema.node("doc", null, [
      transcriptSchema.node("paragraph_container", { speakerId: "" }, [
        transcriptSchema.node("transcript_block", { sentenceId: 0, text: "" }, [
          transcriptSchema.node("sentence", {}, []),
        ]),
      ]),
    ]);
  }

  const groups = paragraphs?.length
    ? groupSegmentsBySavedParagraphs(segments, paragraphs)
    : groupSegmentsIntoParagraphs(segments);

  const paragraphContainers = groups.map((group, gIdx) => {
    const firstSeg = group.segments[0];
    const lastSeg = group.segments[group.segments.length - 1];
    const startInSec =
      firstSeg.instances?.[0]?.startInSec ??
      parseTimeToSeconds(firstSeg.instances?.[0]?.start);
    const endInSec =
      lastSeg.instances?.[0]?.endInSec ??
      parseTimeToSeconds(lastSeg.instances?.[0]?.end);

    const blocks = group.segments.map((seg, sIdx) => {
      const inst = seg.instances?.[0];
      const sStart = inst?.startInSec ?? parseTimeToSeconds(inst?.start);
      const sEnd = inst?.endInSec ?? parseTimeToSeconds(inst?.end);

      // Build word marks if entities exist — each entity is one word,
      // wrapped in its own `word` mark for word-level time tracking / highlight.
      const text = seg.text || "";
      let sentenceContent: PMNode[];

      if (seg.entities && seg.entities.length > 0 && text) {
        sentenceContent = transcriptTextRuns(text, seg.entities, String(seg.speakerId ?? "")).map((run) =>
          transcriptSchema.text(run.text, run.word ? [transcriptSchema.mark("word", run.word)] : undefined)
        );
        // Fallback: if tokenization produced nothing (e.g. text / entities mismatch),
        // still emit the raw text so the sentence is readable.
        if (sentenceContent.length === 0) {
          sentenceContent = [transcriptSchema.text(text)];
        }
      } else {
        sentenceContent = text ? [transcriptSchema.text(text)] : [];
      }

      const sentenceNode = transcriptSchema.node(
        "sentence",
        {
          sentenceId: String(seg.id ?? sIdx),
          speakerId: String(seg.speakerId ?? ""),
          startInSec: sStart,
          endInSec: sEnd,
        },
        sentenceContent
      );

      return transcriptSchema.node(
        "transcript_block",
        {
          paragraphId: gIdx + 1,
          sentenceId: seg.id ?? sIdx,
          speakerId: String(seg.speakerId ?? ""),
          speaker: seg.speaker ?? {},
          text: text,
          startInSec: sStart,
          endInSec: sEnd,
          startTime: sStart,
          endTime: sEnd,
          confidence: seg.confidence ?? 1,
          isParagraphStart: sIdx === 0,
          isLastSentence: sIdx === group.segments.length - 1,
          language: seg.language || "",
          score: seg.score ?? null,
          feedback: typeof (seg as TranscriptSegmentWithFeedback).feedback === "string"
            ? (seg as TranscriptSegmentWithFeedback).feedback
            : null,
        },
        [sentenceNode]
      );
    });

    return transcriptSchema.node(
      "paragraph_container",
      {
        speakerId: group.speakerId,
        speaker: firstSeg.speaker ?? {},
        language: firstSeg.language || "",
        paragraphId: gIdx + 1,
        start: startInSec,
        end: endInSec,
      },
      blocks
    );
  });

  return transcriptSchema.node("doc", null, paragraphContainers);
}
