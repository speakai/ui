/**
 * Paragraph grouping for transcript display, so a recording breaks into
 * the same paragraphs everywhere.
 *
 * A paragraph ends when the speaker changes, when they pause long enough that
 * the thought has closed, or when it has simply run long. Each break doubles
 * as a seek point, which is what keeps a long monologue from arriving as one
 * wall of text under a single timestamp.
 */
import { toSeconds } from "./time";

/**
 * A pause this long reads as the end of a thought, so the paragraph ends with
 * it. Below this, speech is continuous and breaking would cut mid-sentence.
 */
export const PARAGRAPH_PAUSE_SEC = 2;

/**
 * Ceiling for a speaker who never pauses. Without it a monologue stays one
 * paragraph however long it runs.
 */
export const PARAGRAPH_MAX_SEGMENTS = 6;

export interface ParagraphOptions {
  /** Segments per paragraph before it breaks. Defaults to PARAGRAPH_MAX_SEGMENTS. */
  maxSegments?: number;
  /** Gap that ends a paragraph, in seconds. Defaults to PARAGRAPH_PAUSE_SEC. */
  pauseSec?: number;
}

interface SegmentLike {
  speakerId?: string | number | null;
  instances?: Array<{
    start?: string | number;
    end?: string | number;
    startInSec?: number;
    endInSec?: number;
  }>;
}

export interface SegmentGroup<T> {
  speakerId: string;
  segments: T[];
}

/** Start time in seconds of a segment's first instance. */
export function segmentStartSec(segment: SegmentLike | undefined): number {
  const inst = segment?.instances?.[0];
  return inst?.startInSec ?? toSeconds(inst?.start);
}

/** End time in seconds of a segment's first instance. */
export function segmentEndSec(segment: SegmentLike | undefined): number {
  const inst = segment?.instances?.[0];
  return inst?.endInSec ?? toSeconds(inst?.end);
}

/** Group consecutive segments into display paragraphs. */
export function groupSegmentsIntoParagraphs<T extends SegmentLike>(
  segments: T[],
  options: ParagraphOptions = {},
): SegmentGroup<T>[] {
  const maxSegments = options.maxSegments ?? PARAGRAPH_MAX_SEGMENTS;
  const pauseSec = options.pauseSec ?? PARAGRAPH_PAUSE_SEC;
  const groups: SegmentGroup<T>[] = [];
  let current: SegmentGroup<T> | null = null;
  let previousEnd: number | null = null;

  for (const seg of segments ?? []) {
    const speakerId = String(seg.speakerId ?? "");
    const start = segmentStartSec(seg);
    const end = segmentEndSec(seg);

    // A missing or unparseable time must not invent a break, so an unknown
    // gap reads as none.
    const gap =
      previousEnd != null && Number.isFinite(start) && Number.isFinite(previousEnd)
        ? start - previousEnd
        : 0;

    const speakerChanged = !current || current.speakerId !== speakerId;
    const paused = gap >= pauseSec;
    const tooLong = !!current && current.segments.length >= maxSegments;

    if (speakerChanged || paused || tooLong) {
      current = { speakerId, segments: [] };
      groups.push(current);
    }
    current!.segments.push(seg);
    if (Number.isFinite(end)) previousEnd = end;
  }

  return groups;
}
