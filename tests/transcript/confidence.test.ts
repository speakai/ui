import { describe, it, expect } from "vitest";
import { confidenceClass, confidenceLabel, lowConfidenceShare } from "../../src/transcript/utils/confidence";

describe("confidenceClass", () => {
  it("names a class for each level that needs marking", () => {
    expect(confidenceClass("low")).toBe("confidence-low");
    expect(confidenceClass("very-low")).toBe("confidence-very-low");
  });

  it("returns nothing for a sentence that needs no mark", () => {
    expect(confidenceClass("ok")).toBe("");
  });

  it("distinguishes the two levels", () => {
    expect(confidenceClass("very-low")).not.toBe(confidenceClass("low"));
  });
});

describe("confidenceLabel", () => {
  it("states the figure so the reader knows how unsure the engine was", () => {
    expect(confidenceLabel("low", 0.62)).toContain("62%");
  });

  it("says nothing about a sentence that is not marked", () => {
    expect(confidenceLabel("ok", 0.99)).toBe("");
  });
});

describe("lowConfidenceShare", () => {
  it("reports the share of measured sentences that were flagged", () => {
    const result = lowConfidenceShare([
      { confidence: 0.95 },
      { confidence: 0.6 },
      { confidence: 0.4 },
      { confidence: 0.9 },
    ]);
    expect(result).toEqual({ measured: 4, flagged: 2, percent: 50 });
  });

  // An unmeasured sentence is evidence of nothing, so counting it either way would misreport
  // the file: as cleaner than it is, or as worse.
  it("excludes unmeasured sentences from both halves", () => {
    const result = lowConfidenceShare([
      { confidence: 0.6 },
      { confidence: undefined as unknown as number },
      { confidence: 0.9 },
    ]);
    expect(result).toEqual({ measured: 2, flagged: 1, percent: 50 });
  });

  it("reports zero rather than dividing by nothing when the file was never measured", () => {
    const result = lowConfidenceShare([{ confidence: undefined as unknown as number }]);
    expect(result).toEqual({ measured: 0, flagged: 0, percent: 0 });
  });

  it("handles an empty transcript", () => {
    expect(lowConfidenceShare([])).toEqual({ measured: 0, flagged: 0, percent: 0 });
  });
});
