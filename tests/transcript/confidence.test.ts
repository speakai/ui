import { describe, it, expect } from "vitest";
import { confidenceClass, confidenceLabel } from "../../src/transcript/utils/confidence";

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
