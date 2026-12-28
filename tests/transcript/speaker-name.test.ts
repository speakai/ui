import { describe, it, expect } from "vitest";
import { speakerDisplayName, buildSpeakerList } from "../../src/transcript/utils/speaker";

describe("speakerDisplayName", () => {
  it("prefers a real name", () => {
    expect(speakerDisplayName("1", "Dick Kruger")).toBe("Dick Kruger");
  });

  it("falls back to `Speaker ${id}` for numeric ids (never a counter)", () => {
    expect(speakerDisplayName("3")).toBe("Speaker 3");
    expect(speakerDisplayName(3)).toBe("Speaker 3");
  });

  it("trims whitespace-only names before falling back", () => {
    expect(speakerDisplayName("2", "   ")).toBe("Speaker 2");
  });

  it("returns the id itself for non-numeric ids, and 'Speaker' when empty", () => {
    expect(speakerDisplayName("host")).toBe("host");
    expect(speakerDisplayName("")).toBe("Speaker");
  });
});

describe("buildSpeakerList", () => {
  it("picks the real name even when it only appears on a later segment", () => {
    const segments = [
      { speakerId: "1", speaker: { name: "" } },
      { speakerId: "2", speaker: { name: "Mary" } },
      { speakerId: "1", speaker: { name: "Dick Kruger" } },
    ];
    expect(buildSpeakerList(segments)).toEqual([
      { id: "1", name: "Dick Kruger" },
      { id: "2", name: "Mary" },
    ]);
  });

  it("uses `Speaker ${id}`, not a positional counter, for non-contiguous ids", () => {
    const segments = [
      { speakerId: "1", speaker: null },
      { speakerId: "5", speaker: null },
    ];
    expect(buildSpeakerList(segments)).toEqual([
      { id: "1", name: "Speaker 1" },
      { id: "5", name: "Speaker 5" },
    ]);
  });

  it("skips segments with no speaker id", () => {
    const segments = [{ speakerId: "", speaker: { name: "x" } }, { speakerId: null }];
    expect(buildSpeakerList(segments)).toEqual([]);
  });
});
