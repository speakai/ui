import { describe, it, expect } from "vitest";
import type { ITranscriptSegment } from "@speakai/shared";
import { extractSegmentsFromDoc } from "../../src/transcript";
import { buildDocFromSegments, PARAGRAPH_MAX_SEGMENTS, PARAGRAPH_PAUSE_SEC } from "../../src/transcript/editor/build-doc";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeSegment(
  overrides: Partial<ITranscriptSegment> & { id: number; text: string }
): ITranscriptSegment {
  return {
    speakerId: "spk_1",
    confidence: 0.95,
    language: "en",
    instances: [
      {
        start: "0:00:00.000",
        end: "0:00:05.000",
        startInSec: 0,
        endInSec: 5,
      },
    ],
    speaker: { name: "Alice", userId: "u1" },
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// buildDocFromSegments
// ---------------------------------------------------------------------------

describe("buildDocFromSegments", () => {
  it("returns a valid minimal doc for empty segments", () => {
    const doc = buildDocFromSegments([]);
    expect(doc.type.name).toBe("doc");
    expect(doc.childCount).toBe(1);

    const container = doc.firstChild!;
    expect(container.type.name).toBe("paragraph_container");
    expect(container.attrs.speakerId).toBe("");

    const block = container.firstChild!;
    expect(block.type.name).toBe("transcript_block");

    const sentence = block.firstChild!;
    expect(sentence.type.name).toBe("sentence");
  });

  it("returns a valid minimal doc when segments is null/undefined", () => {
    const doc = buildDocFromSegments(null as any);
    expect(doc.type.name).toBe("doc");
    expect(doc.childCount).toBe(1);
  });

  it("creates correct structure for a single segment", () => {
    const seg = makeSegment({
      id: 1,
      text: "Hello world",
      speakerId: "spk_1",
      instances: [
        {
          start: "0:01:30.500",
          end: "0:01:35.000",
          startInSec: 90.5,
          endInSec: 95,
        },
      ],
    });

    const doc = buildDocFromSegments([seg]);
    expect(doc.type.name).toBe("doc");
    expect(doc.childCount).toBe(1);

    // paragraph_container
    const container = doc.firstChild!;
    expect(container.type.name).toBe("paragraph_container");
    expect(container.attrs.speakerId).toBe("spk_1");

    // transcript_block
    const block = container.firstChild!;
    expect(block.type.name).toBe("transcript_block");
    expect(block.attrs.text).toBe("Hello world");
    expect(block.attrs.speakerId).toBe("spk_1");
    expect(block.attrs.startInSec).toBe(90.5);
    expect(block.attrs.endInSec).toBe(95);

    // sentence
    const sentence = block.firstChild!;
    expect(sentence.type.name).toBe("sentence");
    expect(sentence.textContent).toBe("Hello world");
  });

  it("groups consecutive segments with the same speaker", () => {
    const segments = [
      makeSegment({ id: 1, text: "First sentence.", speakerId: "spk_1" }),
      makeSegment({ id: 2, text: "Second sentence.", speakerId: "spk_1" }),
    ];

    const doc = buildDocFromSegments(segments);
    // Both belong to same speaker, so one paragraph_container
    expect(doc.childCount).toBe(1);

    const container = doc.firstChild!;
    expect(container.type.name).toBe("paragraph_container");
    expect(container.attrs.speakerId).toBe("spk_1");
    // Two transcript_blocks within the container
    expect(container.childCount).toBe(2);
  });

  it("creates a new paragraph_container on speaker change", () => {
    const segments = [
      makeSegment({
        id: 1,
        text: "Alice speaking.",
        speakerId: "spk_1",
        speaker: { name: "Alice" },
      }),
      makeSegment({
        id: 2,
        text: "Bob speaking.",
        speakerId: "spk_2",
        speaker: { name: "Bob" },
      }),
      makeSegment({
        id: 3,
        text: "Alice again.",
        speakerId: "spk_1",
        speaker: { name: "Alice" },
      }),
    ];

    const doc = buildDocFromSegments(segments);
    // Three groups: spk_1, spk_2, spk_1
    expect(doc.childCount).toBe(3);
    expect(doc.child(0).attrs.speakerId).toBe("spk_1");
    expect(doc.child(1).attrs.speakerId).toBe("spk_2");
    expect(doc.child(2).attrs.speakerId).toBe("spk_1");
  });

  it("parses timestamps from H:MM:SS.mmm format via instances", () => {
    const seg = makeSegment({
      id: 1,
      text: "Timed segment",
      instances: [
        {
          start: "1:23:45.678",
          end: "1:24:00.000",
          // No startInSec/endInSec — forces parseTimeToSeconds
        },
      ],
    });

    const doc = buildDocFromSegments([seg]);
    const block = doc.firstChild!.firstChild!;
    // 1*3600 + 23*60 + 45.678 = 5025.678
    expect(block.attrs.startInSec).toBeCloseTo(5025.678, 2);
    // 1*3600 + 24*60 + 0 = 5040
    expect(block.attrs.endInSec).toBeCloseTo(5040, 2);
  });

  it("uses numeric startInSec/endInSec when provided", () => {
    const seg = makeSegment({
      id: 1,
      text: "Numeric times",
      instances: [
        {
          start: "0:00:00.000",
          end: "0:00:10.000",
          startInSec: 42.5,
          endInSec: 55.3,
        },
      ],
    });

    const doc = buildDocFromSegments([seg]);
    const block = doc.firstChild!.firstChild!;
    expect(block.attrs.startInSec).toBe(42.5);
    expect(block.attrs.endInSec).toBe(55.3);
  });

  it("creates word marks from entities", () => {
    const seg = makeSegment({
      id: 1,
      text: "Hello",
      speakerId: "spk_1",
      entities: [
        {
          id: "w1",
          text: "Hello",
          confidence: 0.99,
          instances: { startInSec: 0, endInSec: 0.5 },
        },
      ],
    });

    const doc = buildDocFromSegments([seg]);
    const sentence = doc.firstChild!.firstChild!.firstChild!;
    // The sentence should contain text with a word mark
    const textNode = sentence.firstChild!;
    expect(textNode.isText).toBe(true);
    expect(textNode.text).toBe("Hello");
    expect(textNode.marks).toHaveLength(1);
    expect(textNode.marks[0].type.name).toBe("word");
    expect(textNode.marks[0].attrs.entityId).toBe("w1");
  });

  it("never shows an entity word missing from the sentence text, and saving returns the text unchanged", () => {
    const score = { compound: 0.5, neg: 0, neu: 0.5, pos: 0.5 };
    const segments = [
      makeSegment({
        id: 1,
        text: "We picked the firm",
        score,
        entities: [
          { id: "e1", text: "We", confidence: 0.9, instances: { startInSec: 0, endInSec: 0.2 } },
          { id: "e2", text: "chose", confidence: 0.9, instances: { startInSec: 0.2, endInSec: 0.4 } },
          { id: "e3", text: "the", confidence: 0.9, instances: { startInSec: 0.4, endInSec: 0.6 } },
          { id: "e4", text: "firm", confidence: 0.9, instances: { startInSec: 0.6, endInSec: 0.8 } },
        ],
      }),
      makeSegment({
        id: 2,
        text: "Then we called them.",
        speakerId: "spk_2",
        entities: [
          { id: "e5", text: "Then", confidence: 0.9, instances: { startInSec: 1, endInSec: 1.2 } },
          { id: "e6", text: "we", confidence: 0.9, instances: { startInSec: 1.2, endInSec: 1.4 } },
          { id: "e7", text: "called", confidence: 0.9, instances: { startInSec: 1.4, endInSec: 1.6 } },
          { id: "e8", text: "them", confidence: 0.9, instances: { startInSec: 1.6, endInSec: 1.8 } },
        ],
      }),
    ];

    const doc = buildDocFromSegments(segments);
    const [mismatched, normal] = [doc.child(0).firstChild!, doc.child(1).firstChild!];

    expect(mismatched.textContent).toBe("We picked the firm");
    expect(mismatched.attrs.score).toEqual(score);
    expect(normal.textContent).toBe("Then we called them.");
    expect(extractSegmentsFromDoc(doc).map((segment) => segment.text)).toEqual(["We picked the firm", "Then we called them."]);
  });

  it("sets isParagraphStart and isLastSentence flags correctly", () => {
    const segments = [
      makeSegment({ id: 1, text: "First.", speakerId: "spk_1" }),
      makeSegment({ id: 2, text: "Second.", speakerId: "spk_1" }),
      makeSegment({ id: 3, text: "Third.", speakerId: "spk_1" }),
    ];

    const doc = buildDocFromSegments(segments);
    const container = doc.firstChild!;
    expect(container.childCount).toBe(3);

    expect(container.child(0).attrs.isParagraphStart).toBe(true);
    expect(container.child(0).attrs.isLastSentence).toBe(false);

    expect(container.child(1).attrs.isParagraphStart).toBe(false);
    expect(container.child(1).attrs.isLastSentence).toBe(false);

    expect(container.child(2).attrs.isParagraphStart).toBe(false);
    expect(container.child(2).attrs.isLastSentence).toBe(true);
  });

  it("sets paragraphId incrementally per group", () => {
    const segments = [
      makeSegment({ id: 1, text: "Group 1", speakerId: "spk_1" }),
      makeSegment({ id: 2, text: "Group 2", speakerId: "spk_2" }),
    ];

    const doc = buildDocFromSegments(segments);
    expect(doc.child(0).attrs.paragraphId).toBe(1);
    expect(doc.child(1).attrs.paragraphId).toBe(2);
  });

  it("handles segment with empty text", () => {
    const seg = makeSegment({ id: 1, text: "" });
    const doc = buildDocFromSegments([seg]);
    const sentence = doc.firstChild!.firstChild!.firstChild!;
    expect(sentence.type.name).toBe("sentence");
    // Sentence should have no text children
    expect(sentence.childCount).toBe(0);
  });
});

/**
 * Paragraphs used to break only when the speaker changed, so a single speaker arrived as one
 * block however long they talked. A 30 minute interview rendered as an unbroken wall of text
 * with one timestamp at the top and no way to seek into the middle of it.
 */

const seg = (
  id: number,
  speakerId: string,
  startInSec: number,
  endInSec: number,
): ITranscriptSegment =>
  ({
    id,
    speakerId,
    text: `Sentence ${id}.`,
    confidence: 0.95,
    instances: [{ start: startInSec, end: endInSec, startInSec, endInSec }],
  }) as ITranscriptSegment;

/** Back to back speech from one speaker, no pause worth breaking on. */
const continuous = (count: number, speakerId = "0"): ITranscriptSegment[] =>
  Array.from({ length: count }, (_, i) => seg(i, speakerId, i * 5, i * 5 + 4.9));

const paragraphCount = (segments: ITranscriptSegment[]): number =>
  buildDocFromSegments(segments).childCount;

const speakersOf = (segments: ITranscriptSegment[]): string[] => {
  const doc = buildDocFromSegments(segments);
  const out: string[] = [];
  doc.forEach((node) => out.push(String(node.attrs?.speakerId ?? "")));
  return out;
};

describe("paragraph breaking", () => {
  it("still starts a paragraph whenever the speaker changes", () => {
    const segments = [seg(0, "0", 0, 4), seg(1, "1", 4.1, 8), seg(2, "0", 8.1, 12)];
    expect(speakersOf(segments)).toEqual(["0", "1", "0"]);
  });

  // The case from production: one speaker talking for half an hour.
  it("does not leave a long single-speaker stretch as one block", () => {
    expect(paragraphCount(continuous(60))).toBeGreaterThan(1);
  });

  it("caps how many sentences a paragraph can hold", () => {
    const doc = buildDocFromSegments(continuous(PARAGRAPH_MAX_SEGMENTS * 3));
    doc.forEach((node) => {
      expect(node.childCount).toBeLessThanOrEqual(PARAGRAPH_MAX_SEGMENTS);
    });
  });

  it("breaks where the speaker paused long enough to finish a thought", () => {
    const segments = [
      seg(0, "0", 0, 4),
      seg(1, "0", 4.2, 8),
      seg(2, "0", 8 + PARAGRAPH_PAUSE_SEC + 1, 14),
    ];
    expect(paragraphCount(segments)).toBe(2);
  });

  it("keeps continuous speech together rather than breaking mid thought", () => {
    const segments = [seg(0, "0", 0, 4), seg(1, "0", 4.2, 8), seg(2, "0", 8.1, 12)];
    expect(paragraphCount(segments)).toBe(1);
  });

  // Timings are absent on some engines, and an unknown gap must not be read as a long one.
  it("does not invent a break when a segment carries no timing", () => {
    const noTiming = [0, 1, 2].map(
      (id) => ({ id, speakerId: "0", text: `S${id}.`, confidence: 0.9, instances: [] }) as unknown as ITranscriptSegment,
    );
    expect(paragraphCount(noTiming)).toBe(1);
  });

  it("keeps every sentence, losing none to the regrouping", () => {
    const segments = continuous(25);
    const doc = buildDocFromSegments(segments);
    let blocks = 0;
    doc.forEach((node) => { blocks += node.childCount; });
    expect(blocks).toBe(segments.length);
  });

  it("keeps the sentences in order across the new paragraphs", () => {
    const doc = buildDocFromSegments(continuous(20));
    expect(doc.textContent).toBe(
      Array.from({ length: 20 }, (_, i) => `Sentence ${i}.`).join(""),
    );
  });

  // Every paragraph is a seek target, so each needs its own start time.
  it("gives each paragraph its own start time", () => {
    const doc = buildDocFromSegments(continuous(24));
    const starts: number[] = [];
    doc.forEach((node) => starts.push(Number(node.attrs?.start)));
    expect(new Set(starts).size).toBe(starts.length);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
  });

  it("still handles an empty transcript", () => {
    expect(buildDocFromSegments([]).childCount).toBe(1);
  });
});
