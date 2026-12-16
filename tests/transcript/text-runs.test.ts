import { describe, it, expect } from "vitest";
import { transcriptTextRuns } from "../../src/transcript/utils/text-runs";

describe("transcriptTextRuns", () => {
  it("prefers whole-word hits, folds curly quotes, keeps the gaps as plain runs and drops words missing from the text", () => {
    const entities = [
      { id: "1", text: "I", instances: { startInSec: 0, endInSec: 0.2 }, confidence: 0.9 },
      { id: "2", text: "don't", instances: { startInSec: 0.2, endInSec: 0.6 } },
      { id: "3", text: "ghost", instances: { startInSec: 0.6, endInSec: 0.8 } },
      { id: "4", text: "know", speakerId: "s2", instances: { startInSec: 0.8, endInSec: 1 } },
    ];
    expect(transcriptTextRuns("In fact I don\u2019t know.", entities, "s1")).toEqual([
      { text: "In fact " },
      { text: "I", word: { entityId: "1", startInSec: 0, endInSec: 0.2, confidence: 0.9, speakerId: "s1" } },
      { text: " " },
      { text: "don't", word: { entityId: "2", startInSec: 0.2, endInSec: 0.6, confidence: 1, speakerId: "s1" } },
      { text: " " },
      { text: "know", word: { entityId: "4", startInSec: 0.8, endInSec: 1, confidence: 1, speakerId: "s2" } },
      { text: "." },
    ]);
  });
});
