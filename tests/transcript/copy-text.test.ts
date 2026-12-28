import { describe, it, expect } from "vitest";
import type { ITranscriptSegment } from "@speakai/shared";
import { formatTranscriptAsHtml, formatTranscriptAsText } from "../../src/transcript/utils/copy-text";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeSegment(
  overrides: Partial<ITranscriptSegment> & { text: string }
): ITranscriptSegment {
  return {
    id: 1,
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

const seg1 = makeSegment({
  id: 1,
  text: "Hello, how are you?",
  speakerId: "spk_1",
  speaker: { name: "Alice", userId: "u1" },
  instances: [
    { start: "0:00:00.000", end: "0:00:03.500", startInSec: 0, endInSec: 3.5 },
  ],
});

const seg2 = makeSegment({
  id: 2,
  text: "I am doing great, thanks!",
  speakerId: "spk_2",
  speaker: { name: "Bob", userId: "u2" },
  instances: [
    { start: "0:00:04.000", end: "0:00:08.200", startInSec: 4, endInSec: 8.2 },
  ],
});

const seg3 = makeSegment({
  id: 3,
  text: "Glad to hear that.",
  speakerId: "spk_1",
  speaker: { name: "Alice", userId: "u1" },
  instances: [
    {
      start: "0:00:09.000",
      end: "0:00:11.000",
      startInSec: 9,
      endInSec: 11,
    },
  ],
});

// ---------------------------------------------------------------------------
// formatTranscriptAsText
// ---------------------------------------------------------------------------

describe("formatTranscriptAsText", () => {
  it("returns plain text with no options", () => {
    const result = formatTranscriptAsText([seg1, seg2, seg3]);
    expect(result).toBe(
      "Hello, how are you?\nI am doing great, thanks!\nGlad to hear that."
    );
  });

  it("prepends speaker names when includeSpeakers is true", () => {
    const result = formatTranscriptAsText([seg1, seg2], {
      includeSpeakers: true,
    });
    expect(result).toBe(
      "Alice: Hello, how are you?\nBob: I am doing great, thanks!"
    );
  });

  it("names a speaker once per turn when groupBySpeaker is set", () => {
    const seg1b = makeSegment({ ...seg1, id: 2, text: "Nice to see you." });
    const result = formatTranscriptAsText([seg1, seg1b, seg2, seg3], {
      includeSpeakers: true,
      includeTimestamps: true,
      groupBySpeaker: true,
    });
    expect(result).toBe(
      "[0:00:00.000] Alice: Hello, how are you? Nice to see you.\n" +
        "[0:00:04.000] Bob: I am doing great, thanks!\n" +
        "[0:00:09.000] Alice: Glad to hear that."
    );
  });

  it("keeps one line per segment, name on each, when groupBySpeaker is off", () => {
    const seg1b = makeSegment({ ...seg1, id: 2, text: "Nice to see you." });
    expect(formatTranscriptAsText([seg1, seg1b], { includeSpeakers: true })).toBe(
      "Alice: Hello, how are you?\nAlice: Nice to see you."
    );
  });

  it("ignores groupBySpeaker when speakers are off", () => {
    const seg1b = makeSegment({ ...seg1, id: 2, text: "Nice to see you." });
    expect(formatTranscriptAsText([seg1, seg1b], { groupBySpeaker: true })).toBe(
      "Hello, how are you?\nNice to see you."
    );
  });

  it("labels an unnamed numeric speaker as Speaker {id}", () => {
    const noName = makeSegment({
      id: 10,
      text: "No name here",
      speakerId: "3",
      speaker: undefined,
    });
    const result = formatTranscriptAsText([noName], {
      includeSpeakers: true,
    });
    expect(result).toBe("Speaker 3: No name here");
  });

  it("shows a non-numeric speaker id as-is, matching the on-screen label", () => {
    const noName = makeSegment({
      id: 10,
      text: "No name here",
      speakerId: "spk_99",
      speaker: undefined,
    });
    const result = formatTranscriptAsText([noName], {
      includeSpeakers: true,
    });
    expect(result).toBe("spk_99: No name here");
  });

  it("prepends timestamps when includeTimestamps is true", () => {
    const result = formatTranscriptAsText([seg1, seg2], {
      includeTimestamps: true,
    });
    expect(result).toBe(
      "[0:00:00.000] Hello, how are you?\n[0:00:04.000] I am doing great, thanks!"
    );
  });

  it("includes both speakers and timestamps when both options are true", () => {
    const result = formatTranscriptAsText([seg1], {
      includeSpeakers: true,
      includeTimestamps: true,
    });
    expect(result).toBe("[0:00:00.000] Alice: Hello, how are you?");
  });

  it("returns empty string for empty segments array", () => {
    expect(formatTranscriptAsText([])).toBe("");
  });

  it("skips timestamp when instances array is empty", () => {
    const noInstances = makeSegment({
      id: 20,
      text: "No time info",
      instances: [] as any,
    });
    const result = formatTranscriptAsText([noInstances], {
      includeTimestamps: true,
    });
    expect(result).toBe("No time info");
  });

  it("skips speaker label when speakerId is falsy", () => {
    const noSpeaker = makeSegment({
      id: 30,
      text: "Anonymous segment",
      speakerId: "" as any,
    });
    const result = formatTranscriptAsText([noSpeaker], {
      includeSpeakers: true,
    });
    expect(result).toBe("Anonymous segment");
  });

  it("names and groups a speaker whose stored id is the number 0", () => {
    const speakerId = 0 as unknown as string;
    const segments = [makeSegment({ text: "First.", speakerId }), makeSegment({ text: "Second.", speakerId })];
    expect(formatTranscriptAsText(segments, { includeSpeakers: true, groupBySpeaker: true })).toBe("Alice: First. Second.");
  });
});

// ---------------------------------------------------------------------------
// formatTranscriptAsHtml
// ---------------------------------------------------------------------------

describe("formatTranscriptAsHtml", () => {
  const seg1b = makeSegment({ ...seg1, id: 2, text: "Nice to see you." });

  it("wraps each line in a paragraph with no speaker markup when speakers are off", () => {
    expect(formatTranscriptAsHtml([seg1, seg2])).toBe("<p>Hello, how are you?</p><p>I am doing great, thanks!</p>");
  });

  it("bolds each speaker name, one paragraph per segment when ungrouped", () => {
    expect(formatTranscriptAsHtml([seg1, seg1b, seg2], { includeSpeakers: true })).toBe(
      "<p><strong>Alice</strong>: Hello, how are you?</p>" +
        "<p><strong>Alice</strong>: Nice to see you.</p>" +
        "<p><strong>Bob</strong>: I am doing great, thanks!</p>"
    );
  });

  it("keeps timestamps plain and names a speaker once per turn when grouped", () => {
    expect(
      formatTranscriptAsHtml([seg1, seg1b, seg2], { includeSpeakers: true, includeTimestamps: true, groupBySpeaker: true })
    ).toBe(
      "<p>[0:00:00.000] <strong>Alice</strong>: Hello, how are you? Nice to see you.</p>" +
        "<p>[0:00:04.000] <strong>Bob</strong>: I am doing great, thanks!</p>"
    );
  });

  it("shows timestamps without speakers", () => {
    expect(formatTranscriptAsHtml([seg1], { includeTimestamps: true })).toBe("<p>[0:00:00.000] Hello, how are you?</p>");
  });

  it("escapes markup in speaker names and text", () => {
    const hostile = makeSegment({
      text: `<img src=x onerror="alert(1)"> & more`,
      speaker: { name: "<b>Eve</b>", userId: "u3" },
    });
    expect(formatTranscriptAsHtml([hostile], { includeSpeakers: true })).toBe(
      "<p><strong>&lt;b&gt;Eve&lt;/b&gt;</strong>: &lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; more</p>"
    );
  });

  it("turns line breaks inside a segment into <br>", () => {
    expect(formatTranscriptAsHtml([makeSegment({ text: "one\ntwo" })])).toBe("<p>one<br>two</p>");
  });

  it("returns an empty string for no segments", () => {
    expect(formatTranscriptAsHtml([])).toBe("");
  });
});
