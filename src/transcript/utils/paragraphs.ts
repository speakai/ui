/** Paragraph grouping for transcript display. The usual rule lives in @speakai/shared, so a recording breaks into the same paragraphs everywhere. */
import { groupSegmentsIntoParagraphs } from "@speakai/shared";
import type { SegmentGroup } from "@speakai/shared";

export {
  PARAGRAPH_MAX_SEGMENTS,
  PARAGRAPH_PAUSE_SEC,
  groupSegmentsIntoParagraphs,
  segmentEndSec,
  segmentStartSec,
} from "@speakai/shared";
export type { ParagraphOptions, SegmentGroup } from "@speakai/shared";

type SegmentLike = Parameters<typeof groupSegmentsIntoParagraphs>[0][number];

/** A paragraph as a saved transcript stores it; only its sentence ids are read. */
export interface SavedParagraph {
  sentences: ReadonlyArray<{ id: number }>;
}

/**
 * Group segments the way they were saved, whatever the pauses and lengths. A speaker change still starts a
 * paragraph, and segments no saved paragraph names are grouped by the usual rule.
 */
export function groupSegmentsBySavedParagraphs<T extends SegmentLike & { id: number }>(
  segments: T[],
  saved: readonly SavedParagraph[],
): SegmentGroup<T>[] {
  // Earlier transcripts can repeat an id, so each use of it takes the next paragraph that names it
  const paragraphsOfId = new Map<number, number[]>();
  saved.forEach(({ sentences }, index) => {
    for (const { id } of sentences) paragraphsOfId.set(id, [...(paragraphsOfId.get(id) ?? []), index]);
  });

  const runs: { saved: number | undefined; segments: T[] }[] = [];
  for (const segment of segments) {
    const index = paragraphsOfId.get(segment.id)?.shift();
    const last = runs[runs.length - 1];
    if (last && last.saved === index) last.segments.push(segment);
    else runs.push({ saved: index, segments: [segment] });
  }
  return runs.flatMap((run) =>
    groupSegmentsIntoParagraphs(run.segments, run.saved === undefined ? {} : { maxSegments: Infinity, pauseSec: Infinity }),
  );
}
