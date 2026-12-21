import { describe, expect, it } from "vitest";
import type { ITranscriptSegment } from "@speakai/shared";
import { EditorState } from "prosemirror-state";
import { buildDocFromSegments, extractSegmentsFromDoc } from "../../src/transcript";
import { createEditablePlugins } from "../../src/transcript-editor";
import type { TranscriptSegmentWithFeedback } from "../../src/transcript";
import { handleBackspaceKey } from "../../src/transcript/plugins/edit-commands";
import { setCursor } from "./helpers";

const roundTrip = (segments: ITranscriptSegment[]) =>
  extractSegmentsFromDoc(buildDocFromSegments(segments), { includeFeedback: true });

const word = (id: string, text: string, startInSec: number, endInSec: number, confidence: number, speakerId: string) => ({
  id,
  text,
  speakerId,
  confidence,
  instances: { startInSec, endInSec },
});

// Every field a save has to keep: ids with a gap, repeated words, punctuation, a pause, sentiment and one untimed sentence.
const withWordTimings: TranscriptSegmentWithFeedback[] = [
  {
    id: 3,
    text: "Well, the plan is the plan.",
    speakerId: "Maya",
    confidence: 0.62,
    language: "en-US",
    speaker: { userId: "u1", name: "Maya", email: null },
    score: { compound: 0.4, neg: 0, neu: 0.6, pos: 0.4 },
    instances: [{ start: "00:00:00.120", end: "00:00:02.345", startInSec: 0.12, endInSec: 2.345 }],
    entities: [
      word("a1", "Well,", 0.12, 0.4, 0.91, "Maya"),
      word("a2", "the", 0.4, 0.55, 0.33, "Maya"),
      word("a3", "plan", 0.55, 0.9, 0.99, "Maya"),
      word("a4", "is", 1.1, 1.25, 0.8, "Maya"),
      word("a5", "the", 1.25, 1.4, 0.7, "Maya"),
      word("a6", "plan.", 1.4, 2.345, 0.97, "Maya"),
    ],
    feedback: "Check the name",
  },
  {
    id: 4,
    text: "Agreed.",
    speakerId: "2",
    confidence: 0.98,
    language: "fr",
    instances: [{ start: "01:02:03.004", end: "01:02:04.000", startInSec: 3723.004, endInSec: 3724 }],
    feedback: "",
  },
];

// A revision from the earlier professional editor holds only these fields, with times as text.
const revision = [
  { id: 0, text: "So (inaudible) on Monday.", speakerId: "Host", instances: [{ start: "0:00:01.5", end: "0:00:04.25" }], feedback: "Unclear word" },
  { id: 1, text: "Yes, on Monday.", speakerId: "Guest 1", instances: [{ start: "0:00:04.25", end: "0:00:06" }], feedback: "" },
] as unknown as TranscriptSegmentWithFeedback[];

describe("segments to document and back", () => {
  it("returns a transcript with word timings unchanged", () => {
    expect(roundTrip(withWordTimings)).toEqual(withWordTimings);
  });

  it("keeps the words, times, speakers and remarks of an earlier revision, and only adds fields", () => {
    expect(roundTrip(revision)).toEqual([
      {
        ...revision[0],
        confidence: 1,
        language: "",
        instances: [{ start: "00:00:01.500", end: "00:00:04.250", startInSec: 1.5, endInSec: 4.25 }],
      },
      {
        ...revision[1],
        confidence: 1,
        language: "",
        instances: [{ start: "00:00:04.250", end: "00:00:06.000", startInSec: 4.25, endInSec: 6 }],
      },
    ]);
  });

  it("leaves remarks out unless they are asked for", () => {
    const saved = extractSegmentsFromDoc(buildDocFromSegments(withWordTimings));
    expect(saved.some((segment) => "feedback" in segment)).toBe(false);
  });

  // Known gaps: a caller that needs one of these fields has to read the source segment or the block itself.
  it.each<[string, Partial<ITranscriptSegment>, Partial<ITranscriptSegment>]>([
    ["an empty speaker becomes 0", { speakerId: "" }, { speakerId: "0" }],
    ["a speaker object with no userId is dropped", { speaker: { name: "Maya" } }, { speaker: undefined }],
    [
      "a word that is not in the text is dropped",
      { entities: [word("a", "Agreed.", 1, 2, 0.5, "2"), word("b", "ghost", 2, 3, 0.5, "2")] },
      { entities: [word("a", "Agreed.", 1, 2, 0.5, "2")] },
    ],
    [
      "a word confidence of 0 becomes 1",
      { entities: [word("a", "Agreed.", 1, 2, 0, "2")] },
      { entities: [word("a", "Agreed.", 1, 2, 1, "2")] },
    ],
    [
      "a word's language and speaker confidence are dropped",
      { entities: [{ ...word("a", "Agreed.", 1, 2, 0.5, "2"), language: "fr", speaker_confidence: 0.4 }] },
      { entities: [word("a", "Agreed.", 1, 2, 0.5, "2")] },
    ],
  ])("known gap: %s", (_name, given, saved) => {
    const base = { ...withWordTimings[1] };
    expect(roundTrip([{ ...base, ...given }])).toEqual([{ ...base, ...saved }]);
  });

  it("known gap: a sentence with no text and no words is dropped", () => {
    expect(roundTrip([{ ...withWordTimings[1], text: "" }, withWordTimings[0]])).toEqual([withWordTimings[0]]);
  });
});

describe("extract options", () => {
  const unnamed = { ...withWordTimings[1], speakerId: "" };

  it("keeps an empty speaker empty with keepEmptySpeaker", () => {
    const [saved] = extractSegmentsFromDoc(buildDocFromSegments([unnamed]), { keepEmptySpeaker: true });
    expect(saved.speakerId).toBe("");
  });

  it("keeps an emptied paragraph as one empty sentence with keepEmptyParagraphs, and still drops an emptied sentence beside others", () => {
    const blank = (id: number, speakerId: string) => ({ ...withWordTimings[1], id, speakerId, text: "" });
    const doc = buildDocFromSegments([blank(1, "A"), blank(2, "A"), withWordTimings[0], { ...withWordTimings[0], id: 4, text: "", entities: [] }]);
    expect(extractSegmentsFromDoc(doc).map(({ id }) => id)).toEqual([3]);

    const kept = extractSegmentsFromDoc(doc, { keepEmptyParagraphs: true });
    expect(kept.map(({ id, text }) => [id, text])).toEqual([[1, ""], [3, withWordTimings[0].text]]);
    expect(kept[0].instances).toEqual(withWordTimings[1].instances);
  });
});

describe("saved paragraphs", () => {
  const sentence = (id: number, speakerId = "A") => ({
    id, speakerId, text: `S${id}`, confidence: 1,
    instances: [{ start: "", end: "", startInSec: id * 10, endInSec: id * 10 + 1 }],
  });
  const saved = (...groups: number[][]) => ({ paragraphs: groups.map((ids) => ({ sentences: ids.map((id) => ({ id })) })) });
  const shape = (segments: ReturnType<typeof sentence>[], options?: ReturnType<typeof saved>) => {
    const out: string[] = [];
    buildDocFromSegments(segments, options).forEach((paragraph) => out.push(paragraph.textContent));
    return out;
  };
  const close = [0, 1, 2].map((id) => ({ ...sentence(id), instances: [{ start: "", end: "", startInSec: id, endInSec: id + 1 }] }));

  it("are ignored unless passed: close sentences join and a long pause splits", () => {
    expect(shape(close)).toEqual(["S0S1S2"]);
    expect(shape([sentence(0), sentence(1)])).toEqual(["S0", "S1"]);
  });

  it("keep a split inside one speaker, and a join across pauses and more than six sentences", () => {
    expect(shape(close, saved([0], [1, 2]))).toEqual(["S0", "S1S2"]);
    const eight = [0, 1, 2, 3, 4, 5, 6, 7];
    expect(shape(eight.map((id) => sentence(id)), saved(eight))).toEqual(["S0S1S2S3S4S5S6S7"]);
  });

  it("start a paragraph at a speaker change, and group sentences nobody saved by the usual rule", () => {
    expect(shape([sentence(0), sentence(1, "B")], saved([0, 1]))).toEqual(["S0", "S1"]);
    expect(shape([...close, sentence(8), sentence(9)], saved([0]))).toEqual(["S0", "S1S2", "S8", "S9"]);
    expect(shape(close, saved())).toEqual(["S0S1S2"]);
  });

  it("place a repeated sentence id once in each paragraph that names it", () => {
    expect(shape([{ ...close[0] }, { ...close[1], id: 0 }], saved([0], [0]))).toEqual(["S0", "S1"]);
  });
});

it("keeps both remarks when Backspace joins two sentences", () => {
  const segments = [revision[0], { ...revision[1], feedback: "Guest or host?" }];
  let state = EditorState.create({ doc: buildDocFromSegments(segments), plugins: createEditablePlugins() });
  state = setCursor(state, 1, 0);
  handleBackspaceKey(state, (tr) => { state = state.apply(tr); });

  expect(extractSegmentsFromDoc(state.doc, { includeFeedback: true }).map((segment) => segment.feedback)).toEqual([
    "Unclear word\nGuest or host?",
  ]);
});
