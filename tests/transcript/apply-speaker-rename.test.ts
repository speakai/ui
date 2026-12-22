import { describe, it, expect } from "vitest";
import { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { transcriptSchema as schema } from "../../src/transcript";
import { applySpeakerRename } from "../../src/transcript/editor/apply-speaker-rename";

/** One block per segment, mirroring buildDocFromSegments output. */
function block(id: number, text: string, speaker: string) {
  const mark = schema.marks.word.create({ startInSec: id, endInSec: id + 1, speakerId: speaker });
  const sentence = schema.node(
    "sentence",
    { sentenceId: String(id), speakerId: speaker, startInSec: id, endInSec: id + 1 },
    [schema.text(text, [mark])]
  );
  return schema.node(
    "transcript_block",
    { paragraphId: id, sentenceId: id, speakerId: speaker, speaker: { name: speaker, userId: "" }, startInSec: id, endInSec: id + 1 },
    [sentence]
  );
}
const container = (speaker: string, blocks: ReturnType<typeof block>[]) =>
  schema.node("paragraph_container", { speakerId: speaker, speaker: { name: speaker, userId: "" }, paragraphId: 1, start: 0, end: 9 }, blocks);

function makeView() {
  // Speaker "0" appears in two separate paragraphs.
  const doc = schema.node("doc", null, [
    container("0", [block(1, "first", "0")]),
    container("1", [block(2, "second", "1")]),
    container("0", [block(3, "third", "0")]),
  ]);
  let state = EditorState.create({ doc });
  return {
    get state() { return state; },
    dispatch: (tr: unknown) => { state = state.apply(tr as never); },
  } as unknown as EditorView;
}

const labels = (view: EditorView) => {
  const out: string[] = [];
  view.state.doc.descendants((n) => {
    if (n.type.name === "transcript_block") out.push(`${n.attrs.sentenceId}:${n.attrs.speakerId}`);
    return n.type.name !== "transcript_block";
  });
  return out.join(" ");
};

const containerLabels = (view: EditorView) => {
  const out: string[] = [];
  view.state.doc.forEach((n) => {
    if (n.type.name === "paragraph_container") out.push(String(n.attrs.speakerId));
  });
  return out.join(" ");
};

const markSpeakers = (view: EditorView) => {
  const out: string[] = [];
  view.state.doc.descendants((n) => {
    if (n.isText) {
      const m = n.marks.find((x) => x.type.name === "word");
      if (m) out.push(String(m.attrs.speakerId));
    }
    return true;
  });
  return out.join(" ");
};

describe("applySpeakerRename", () => {
  it("renames every paragraph when no scope is given", () => {
    const view = makeView();
    expect(applySpeakerRename(view, "0", "Alice")).toBe(true);
    expect(labels(view)).toBe("1:Alice 2:1 3:Alice");
    expect(markSpeakers(view)).toBe("Alice 1 Alice");
  });

  it("renames only the given segments when scoped", () => {
    const view = makeView();
    expect(applySpeakerRename(view, "0", "Alice", [1])).toBe(true);
    // Segment 3 is the same speaker but a different paragraph, so it stays.
    expect(labels(view)).toBe("1:Alice 2:1 3:0");
    expect(markSpeakers(view)).toBe("Alice 1 0");
  });

  it("relabels the scoped paragraph's header, leaving other paragraphs alone", () => {
    const view = makeView();
    applySpeakerRename(view, "0", "Alice", [1]);
    // Without this the header keeps the old name while its text reads as Alice.
    expect(containerLabels(view)).toBe("Alice 1 0");
  });

  it("rejects an empty name so the save cannot fail validation", () => {
    const view = makeView();
    expect(applySpeakerRename(view, "0", "   ")).toBe(false);
    expect(labels(view)).toBe("1:0 2:1 3:0");
  });

  it("does nothing when the scope matches no segment", () => {
    const view = makeView();
    expect(applySpeakerRename(view, "0", "Alice", [99])).toBe(false);
    expect(labels(view)).toBe("1:0 2:1 3:0");
  });
});
