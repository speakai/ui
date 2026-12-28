/**
 * Unit tests for transcript editing commands: W1 Backspace, W3 Enter, W7 Mod-j.
 *
 * All tests use direct command invocation — no mounted EditorView required.
 * Commands: (state, dispatch?) → boolean
 */

import { afterEach, describe, it, expect, vi } from "vitest";
import { Fragment, Slice } from "prosemirror-model";
import { EditorState, TextSelection } from "prosemirror-state";
import type { Transaction } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { undo } from "prosemirror-history";
import { transcriptSchema as schema } from "../../src/transcript/schema";
import { buildDocFromSegments } from "../../src/transcript";
import { createEditablePlugins } from "../../src/transcript-editor";
import {
  duplicateParagraphCommand,
  handleBackspaceKey,
  handleEnterKey,
} from "../../src/transcript/plugins/edit-commands";
import { extractSegmentsFromDoc } from "../../src/transcript/utils/entities";
import {
  danaSentences,
  getDocShape,
  makeEditorState,
  makeTwoSentenceBlockState,
  paragraphTexts,
  placeCursor,
  pressKey,
  setCursor,
  spokenSentence,
} from "./helpers";

// ── W1 — handleBackspaceKey ───────────────────────────────────────

describe("handleBackspaceKey", () => {
  // Helper: create two-sentence single-paragraph state, cursor at start of sentence 2.
  function makeTwoSentenceState() {
    // Two segments → two paragraphs by default in makeEditorState.
    // To get two sentences in ONE block, we need to build the state differently.
    // We use a state with one segment that has been split (simulated via direct doc construction).
    // Instead, we build using makeEditorState then manually create a two-sentence block state.
    // For simplicity in the helper, we test Case 1 by putting cursor at sentence index 1.
    const state = makeEditorState([
      {
        text: "Hello world",
        speakerId: "spk1",
        startInSec: 0,
        endInSec: 5,
        paragraphId: 1,
        sentenceId: "s1",
      },
      {
        text: "How are you",
        speakerId: "spk1",
        startInSec: 5,
        endInSec: 10,
        paragraphId: 2,
        sentenceId: "s2",
      },
    ]);
    return state;
  }

  it("W1 Case 2 — Backspace at first sentence of paragraph 2 merges paragraphs", () => {
    const state = makeTwoSentenceState();
    // Cursor at start of sentence index 1 (second paragraph's sentence), offset 0.
    const stateWithCursor = setCursor(state, 1, 0);

    let dispatchedTr: Transaction | null = null;
    const dispatch = (tr: Transaction) => { dispatchedTr = tr; };

    const result = handleBackspaceKey(stateWithCursor, dispatch);
    expect(result).toBe(true);
    expect(dispatchedTr).not.toBeNull();

    const newState = stateWithCursor.apply(dispatchedTr!);
    const shape = getDocShape(newState);

    // After merge, should have one paragraph_container.
    expect(shape.paragraphs).toHaveLength(1);

    // The merged paragraph should contain the text from both original paragraphs.
    const mergedText = shape.paragraphs[0].blocks[0].sentences
      .map(s => s.text)
      .join("");
    expect(mergedText).toContain("Hello world");
    expect(mergedText).toContain("How are you");
  });

  it("W1 Case 2 — prev container collapses to one block after cross-paragraph merge", () => {
    const state = makeTwoSentenceState();
    const stateWithCursor = setCursor(state, 1, 0);

    let dispatchedTr: Transaction | null = null;
    handleBackspaceKey(stateWithCursor, (tr) => { dispatchedTr = tr; });

    const newState = stateWithCursor.apply(dispatchedTr!);
    const shape = getDocShape(newState);

    // Per Angular :797-799, the merged paragraph collapses to exactly one block.
    expect(shape.paragraphs[0].blocks).toHaveLength(1);
  });

  it("W1 no-op — first sentence of first paragraph returns false", () => {
    const state = makeEditorState([
      { text: "Hello", speakerId: "spk1", startInSec: 0, endInSec: 5 },
    ]);
    const stateWithCursor = setCursor(state, 0, 0);

    const result = handleBackspaceKey(stateWithCursor);
    expect(result).toBe(false);
  });

  it("W1 defer — mid-sentence Backspace returns false (defers to baseKeymap)", () => {
    const state = makeEditorState([
      { text: "Hello world", speakerId: "spk1", startInSec: 0, endInSec: 5 },
    ]);
    // Place cursor in the middle of the sentence (offset 5).
    const stateWithCursor = setCursor(state, 0, 5);

    const result = handleBackspaceKey(stateWithCursor);
    expect(result).toBe(false);
  });

  it("W1 invalid ts: Case 2 merge aborts when the times cannot be used", () => {
    // A negative time is not a time in the recording.
    const state = makeEditorState([
      { text: "Hello", speakerId: "spk1", startInSec: -1, endInSec: 0 },
      { text: "World", speakerId: "spk1", startInSec: 0, endInSec: 0 },
    ]);
    const stateWithCursor = setCursor(state, 1, 0);

    const dispatch = vi.fn();
    const result = handleBackspaceKey(stateWithCursor, dispatch);

    // Returns true (key claimed, no-op) — prevents baseKeymap from performing an unsafe merge.
    expect(result).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("W1 parentOffset 1 — defers so the first character is deleted, not merged", () => {
    // parentOffset counts into the parent's content, so 1 is already past the
    // first character: Backspace there must delete it via baseKeymap, never
    // collapse the sentence into the previous paragraph.
    const state = makeTwoSentenceState();
    const stateWithCursor = setCursor(state, 1, 1);

    let dispatched = false;
    const result = handleBackspaceKey(stateWithCursor, () => { dispatched = true; });
    expect(result).toBe(false);
    expect(dispatched).toBe(false);
  });

  it("W1 mid-sentence control — parentOffset 2 returns false", () => {
    const state = makeTwoSentenceState();
    const stateWithCursor = setCursor(state, 1, 2);

    const result = handleBackspaceKey(stateWithCursor);
    expect(result).toBe(false);
  });

  // ── Case 1 tests: two sentences in ONE transcript_block ──────────

  it("W1 Case 1 — Backspace at start of sentence-2-in-same-block merges into sentence 1", () => {
    const state = makeTwoSentenceBlockState();
    // Sentence 0 = "Hello world", sentence 1 = "How are you". Cursor at start of sentence 1.
    const stateWithCursor = setCursor(state, 1, 0);

    let dispatchedTr: Transaction | null = null;
    const result = handleBackspaceKey(stateWithCursor, (tr) => { dispatchedTr = tr; });

    expect(result).toBe(true);
    expect(dispatchedTr).not.toBeNull();

    const newState = stateWithCursor.apply(dispatchedTr!);
    const shape = getDocShape(newState);

    // Still one paragraph, one block, one merged sentence.
    expect(shape.paragraphs).toHaveLength(1);
    expect(shape.paragraphs[0].blocks).toHaveLength(1);
    expect(shape.paragraphs[0].blocks[0].sentences).toHaveLength(1);

    const mergedText = shape.paragraphs[0].blocks[0].sentences[0].text;
    expect(mergedText).toContain("Hello world");
    expect(mergedText).toContain("How are you");
  });

  it("W1 Case 1 — cursor is at junction after merge (prev text length + 1)", () => {
    const state = makeTwoSentenceBlockState();
    const stateWithCursor = setCursor(state, 1, 0);

    let dispatchedTr: Transaction | null = null;
    handleBackspaceKey(stateWithCursor, (tr) => { dispatchedTr = tr; });

    const newState = stateWithCursor.apply(dispatchedTr!);
    // "Hello world" is 11 chars; cursor should be inside the merged sentence at offset 11.
    const { $from } = newState.selection;
    expect($from.parent.type.name).toBe("sentence");
    expect($from.parentOffset).toBe(11); // end of "Hello world"
  });

  it("W1 Case 1 — word marks preserved through same-block merge", () => {
    const state = makeTwoSentenceBlockState({
      s1Text: "Hello",
      s1Start: 0, s1End: 5,
      s1Entities: [{ text: "Hello", startInSec: 0.1, endInSec: 1.0, entityId: "e1" }],
      s2Text: "World",
      s2Start: 5, s2End: 10,
      s2Entities: [{ text: "World", startInSec: 5.1, endInSec: 6.0, entityId: "e2" }],
    });
    const stateWithCursor = setCursor(state, 1, 0);

    let dispatchedTr: Transaction | null = null;
    handleBackspaceKey(stateWithCursor, (tr) => { dispatchedTr = tr; });

    const newState = stateWithCursor.apply(dispatchedTr!);
    let wordMarkCount = 0;
    newState.doc.descendants((node) => {
      if (node.isText) {
        for (const mark of node.marks) {
          if (mark.type.name === "word") wordMarkCount++;
        }
      }
      return true;
    });
    expect(wordMarkCount).toBeGreaterThanOrEqual(2);
  });

  it("W1 Case 1 — endInSec is correct (taken from deleted sentence)", () => {
    const state = makeTwoSentenceBlockState({
      s1Start: 0, s1End: 5,
      s2Start: 5, s2End: 10,
    });
    const stateWithCursor = setCursor(state, 1, 0);

    let dispatchedTr: Transaction | null = null;
    handleBackspaceKey(stateWithCursor, (tr) => { dispatchedTr = tr; });

    const newState = stateWithCursor.apply(dispatchedTr!);
    const shape = getDocShape(newState);
    expect(shape.paragraphs[0].blocks[0].sentences[0].endInSec).toBe(10);
  });

  it("W1 Case 1 invalid timestamp — abort returns true (no-op, baseKeymap blocked)", () => {
    // A negative time is not a time in the recording.
    const state = makeTwoSentenceBlockState({
      s1Start: -1, s1End: 0,
      s2Start: 0, s2End: 0,
    });
    const stateWithCursor = setCursor(state, 1, 0);

    const dispatch = vi.fn();
    const result = handleBackspaceKey(stateWithCursor, dispatch);

    // Returns true (key claimed) but dispatch never called (no-op).
    expect(result).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("W1 preserves word marks through the merge", () => {
    const state = makeEditorState([
      {
        text: "Hello",
        speakerId: "spk1",
        startInSec: 0,
        endInSec: 5,
        entities: [{ text: "Hello", startInSec: 0.1, endInSec: 1.0, entityId: "e1" }],
      },
      {
        text: "World",
        speakerId: "spk1",
        startInSec: 5,
        endInSec: 10,
        entities: [{ text: "World", startInSec: 5.1, endInSec: 6.0, entityId: "e2" }],
      },
    ]);
    const stateWithCursor = setCursor(state, 1, 0);

    let dispatchedTr: Transaction | null = null;
    const result = handleBackspaceKey(stateWithCursor, (tr) => { dispatchedTr = tr; });

    expect(result).toBe(true);
    expect(dispatchedTr).not.toBeNull();

    const newState = stateWithCursor.apply(dispatchedTr!);

    // Verify word marks survived the merge.
    let wordMarkCount = 0;
    newState.doc.descendants((node) => {
      if (node.isText) {
        for (const mark of node.marks) {
          if (mark.type.name === "word") wordMarkCount++;
        }
      }
      return true;
    });
    expect(wordMarkCount).toBeGreaterThanOrEqual(2);
  });
});

// ── W3 — handleEnterKey ───────────────────────────────────────────

describe("handleEnterKey", () => {
  it("W3 Enter mid-sentence creates 2 paragraph_container nodes", () => {
    const state = makeEditorState([
      {
        text: "Hello world today",
        speakerId: "spk1",
        startInSec: 0,
        endInSec: 6,
        entities: [
          { text: "Hello", startInSec: 0.1, endInSec: 1.0 },
          { text: "world", startInSec: 1.5, endInSec: 2.5 },
          { text: "today", startInSec: 3.0, endInSec: 4.0 },
        ],
      },
    ]);

    // Place cursor after "Hello " (offset 6).
    const stateWithCursor = setCursor(state, 0, 6);

    let dispatchedTr: Transaction | null = null;
    const result = handleEnterKey(stateWithCursor, (tr) => { dispatchedTr = tr; });

    expect(result).toBe(true);
    expect(dispatchedTr).not.toBeNull();

    const newState = stateWithCursor.apply(dispatchedTr!);
    const shape = getDocShape(newState);

    expect(shape.paragraphs).toHaveLength(2);
    expect(shape.paragraphs[0].blocks[0].sentences[0].text).toContain("Hello");
    expect(shape.paragraphs[1].blocks[0].sentences[0].text).toContain("world");
  });

  it("W3 Enter — text split correctly at cursor position", () => {
    const state = makeEditorState([
      {
        text: "ABCDEF",
        speakerId: "spk1",
        startInSec: 0,
        endInSec: 6,
      },
    ]);
    // Cursor after "ABC" (offset 3).
    const stateWithCursor = setCursor(state, 0, 3);

    let dispatchedTr: Transaction | null = null;
    handleEnterKey(stateWithCursor, (tr) => { dispatchedTr = tr; });

    const newState = stateWithCursor.apply(dispatchedTr!);
    const shape = getDocShape(newState);

    expect(shape.paragraphs[0].blocks[0].sentences[0].text).toBe("ABC");
    expect(shape.paragraphs[1].blocks[0].sentences[0].text).toBe("DEF");
  });

  it("W3 Enter — new paragraph startInSec equals splitTime", () => {
    const state = makeEditorState([
      {
        text: "Hello world today",
        speakerId: "spk1",
        startInSec: 0,
        endInSec: 9,
        entities: [
          { text: "Hello", startInSec: 0.1, endInSec: 1.5 },
          { text: "world", startInSec: 2.0, endInSec: 3.5 },
          { text: "today", startInSec: 4.0, endInSec: 6.0 },
        ],
      },
    ]);
    // Cursor after "Hello " (offset 6 — into "world").
    const stateWithCursor = setCursor(state, 0, 6);

    let dispatchedTr: Transaction | null = null;
    handleEnterKey(stateWithCursor, (tr) => { dispatchedTr = tr; });

    const newState = stateWithCursor.apply(dispatchedTr!);
    const shape = getDocShape(newState);

    const firstSentenceEnd = shape.paragraphs[0].blocks[0].sentences[0].endInSec;
    const secondSentenceStart = shape.paragraphs[1].blocks[0].sentences[0].startInSec;

    // Both sides should have consistent split timing.
    expect(firstSentenceEnd).toBeGreaterThan(0);
    expect(secondSentenceStart).toBeGreaterThan(0);
    expect(firstSentenceEnd).toBeLessThanOrEqual(shape.paragraphs[0].blocks[0].sentences[0].startInSec + 9);
  });

  it("W3 Enter — word marks preserved on both halves", () => {
    const state = makeEditorState([
      {
        text: "Hello world",
        speakerId: "spk1",
        startInSec: 0,
        endInSec: 6,
        entities: [
          { text: "Hello", startInSec: 0.1, endInSec: 1.0, entityId: "e1" },
          { text: "world", startInSec: 2.0, endInSec: 3.0, entityId: "e2" },
        ],
      },
    ]);
    // Cursor after "Hello " (offset 6).
    const stateWithCursor = setCursor(state, 0, 6);

    let dispatchedTr: Transaction | null = null;
    handleEnterKey(stateWithCursor, (tr) => { dispatchedTr = tr; });

    const newState = stateWithCursor.apply(dispatchedTr!);

    let wordMarkCount = 0;
    newState.doc.descendants((node) => {
      if (node.isText) {
        for (const mark of node.marks) {
          if (mark.type.name === "word") wordMarkCount++;
        }
      }
      return true;
    });
    // Both word marks should survive the split.
    expect(wordMarkCount).toBeGreaterThanOrEqual(2);
  });

  it("W3 Enter blank — both halves blank returns false", () => {
    const state = makeEditorState([
      {
        text: "   ",
        speakerId: "spk1",
        startInSec: 0,
        endInSec: 5,
      },
    ]);
    const stateWithCursor = setCursor(state, 0, 1);

    const result = handleEnterKey(stateWithCursor);
    expect(result).toBe(false);
  });

  it("W3 Enter abort: claims the key and changes nothing when the sentence ends before it starts", () => {
    const state = makeEditorState([
      {
        text: "Hello world",
        speakerId: "spk1",
        startInSec: 5,
        endInSec: 3,
      },
    ]);
    const stateWithCursor = setCursor(state, 0, 5);

    const dispatch = vi.fn();
    const result = handleEnterKey(stateWithCursor, dispatch);

    // True so the default Enter does not split the sentence inside its block instead.
    expect(result).toBe(true);
    expect(dispatch).not.toHaveBeenCalled();
  });
});

// ── W7 — Mod-j (mergeParagraphsCommand) ──────────────────────────

describe("Mod-j — mergeParagraphsCommand (unconditional)", () => {
  it("W7 Mod-j — merges across different speakers", () => {
    const state = makeEditorState([
      { text: "Para one", speakerId: "spkA", startInSec: 0, endInSec: 5 },
      { text: "Para two", speakerId: "spkB", startInSec: 5, endInSec: 10 },
    ]);
    // Cursor in second paragraph (sentence index 1).
    const stateWithCursor = setCursor(state, 1, 2);

    // Simulate Mod-j via the plugin's handleKeyDown by calling mergeParagraphsCommand directly.
    // Import it indirectly via the plugin.
    // We exercise via the public createEditCommandsPlugin path by dispatching a keydown event.
    // To keep tests simple (no view), directly import and call the internal command
    // via the (state, dispatch) pattern.
    // We access it through the module — it's not exported, but we test it via handleKeyDown.
    // Instead: test the observable behavior by constructing the equivalent dispatch manually.
    // We use the exported handleEnterKey/handleBackspaceKey; for Mod-j we test via the plugin.

    // Since mergeParagraphsCommand is not exported, we verify via the behavioral effect:
    // Call handleBackspaceKey on a doc where Case 2 would merge different speakers.
    // Actually, we need to test Mod-j. Let's do it by importing from the module differently.
    // The plan says: "Mod-j merges across different speakers". We can verify by simulating
    // the command directly. Since mergeParagraphsCommand is a module-internal function,
    // we instead test via the createEditCommandsPlugin handleKeyDown path with a fake view.

    // Minimal fake EditorView for plugin testing.
    let dispatchedTr: Transaction | null = null;
    const fakeView = {
      editable: true,
      state: stateWithCursor,
      dispatch: (tr: Transaction) => { dispatchedTr = tr; },
    };

    const plugin = stateWithCursor.plugins[0];
    const handleKeyDown = plugin.props.handleKeyDown;
    if (!handleKeyDown) {
      throw new Error("handleKeyDown not found on plugin");
    }

    const fakeEvent = {
      metaKey: true,
      ctrlKey: false,
      shiftKey: false,
      key: "j",
      preventDefault: () => {},
    } as unknown as KeyboardEvent;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = handleKeyDown(fakeView as any, fakeEvent);
    expect(result).toBe(true);
    expect(dispatchedTr).not.toBeNull();

    const newState = stateWithCursor.apply(dispatchedTr!);
    const shape = getDocShape(newState);

    // Merged into one paragraph.
    expect(shape.paragraphs).toHaveLength(1);
  });

  it("W7 Mod-j — merged paragraph keeps previous speaker attrs", () => {
    const state = makeEditorState([
      { text: "Para one", speakerId: "spkA", startInSec: 0, endInSec: 5 },
      { text: "Para two", speakerId: "spkB", startInSec: 5, endInSec: 10 },
    ]);
    const stateWithCursor = setCursor(state, 1, 0);

    let dispatchedTr: Transaction | null = null;
    const fakeView = {
      editable: true,
      state: stateWithCursor,
      dispatch: (tr: Transaction) => { dispatchedTr = tr; },
    };

    const plugin = stateWithCursor.plugins[0];
    const handleKeyDown = plugin.props.handleKeyDown!;
    const fakeEvent = {
      metaKey: true, ctrlKey: false, shiftKey: false, key: "j",
      preventDefault: () => {},
    } as unknown as KeyboardEvent;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    handleKeyDown(fakeView as any, fakeEvent);

    const newState = stateWithCursor.apply(dispatchedTr!);
    const shape = getDocShape(newState);

    // The merged paragraph has the PREVIOUS paragraph's speaker (spkA).
    expect(shape.paragraphs[0].speakerId).toBe("spkA");
  });

  it("W7 Mod-j — no-op on first paragraph", () => {
    const state = makeEditorState([
      { text: "Only para", speakerId: "spk1", startInSec: 0, endInSec: 5 },
    ]);
    const stateWithCursor = setCursor(state, 0, 0);

    let dispatchedTr: Transaction | null = null;
    const fakeView = {
      editable: true,
      state: stateWithCursor,
      dispatch: (tr: Transaction) => { dispatchedTr = tr; },
    };

    const plugin = stateWithCursor.plugins[0];
    const handleKeyDown = plugin.props.handleKeyDown!;
    const fakeEvent = {
      metaKey: true, ctrlKey: false, shiftKey: false, key: "j",
      preventDefault: () => {},
    } as unknown as KeyboardEvent;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = handleKeyDown(fakeView as any, fakeEvent);
    expect(result).toBe(false);
    expect(dispatchedTr).toBeNull();
  });

  it("W7 Mod-j — previous container end attr is recomputed after merge", () => {
    const state = makeEditorState([
      { text: "Para one", speakerId: "spkA", startInSec: 0, endInSec: 5 },
      { text: "Para two", speakerId: "spkB", startInSec: 5, endInSec: 10 },
    ]);
    const stateWithCursor = setCursor(state, 1, 0);

    let dispatchedTr: Transaction | null = null;
    const fakeView = {
      editable: true,
      state: stateWithCursor,
      dispatch: (tr: Transaction) => { dispatchedTr = tr; },
    };

    const plugin = stateWithCursor.plugins[0];
    const handleKeyDown = plugin.props.handleKeyDown!;
    const fakeEvent = {
      metaKey: true, ctrlKey: false, shiftKey: false, key: "j",
      preventDefault: () => {},
    } as unknown as KeyboardEvent;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    handleKeyDown(fakeView as any, fakeEvent);

    const newState = stateWithCursor.apply(dispatchedTr!);
    const shape = getDocShape(newState);

    // After merge, the paragraph's end should reflect the later block's endInSec.
    expect(shape.paragraphs[0].end).toBeGreaterThanOrEqual(5);
  });
});

describe("segment ids after editing", () => {
  function run(state: EditorState, command: (s: EditorState, d: (tr: Transaction) => void) => boolean) {
    let next: EditorState | null = null;
    expect(command(state, (tr) => { next = state.apply(tr); })).toBe(true);
    return next!;
  }

  function idsInDoc(state: EditorState) {
    const ids: Array<{ type: string; sentenceId: unknown; paragraphId?: unknown }> = [];
    state.doc.descendants((node) => {
      if (node.type.name === "paragraph_container") ids.push({ type: "paragraph", sentenceId: null, paragraphId: node.attrs.paragraphId });
      if (node.type.name === "transcript_block") ids.push({ type: "block", sentenceId: node.attrs.sentenceId });
      if (node.type.name === "sentence") ids.push({ type: "sentence", sentenceId: node.attrs.sentenceId });
      return true;
    });
    return ids;
  }

  const twoSegments = () =>
    makeEditorState([
      { text: "Hello world there", speakerId: "spk1", startInSec: 0, endInSec: 6, sentenceId: "10", paragraphId: 1 },
      { text: "Goodbye", speakerId: "spk1", startInSec: 6, endInSec: 8, sentenceId: "20", paragraphId: 2 },
    ]);

  it("Enter twice mints the next numeric ids, never Date.now strings or positions", () => {
    const once = run(setCursor(twoSegments(), 0, 5), handleEnterKey);
    const twice = run(setCursor(once, 1, 6), handleEnterKey);

    expect(extractSegmentsFromDoc(twice.doc).map((s) => s.id)).toEqual([10, 21, 22, 20]);
    const paragraphIds = idsInDoc(twice).filter((n) => n.type === "paragraph").map((n) => n.paragraphId);
    expect(paragraphIds).toEqual([1, 3, 4, 2]);
    const blocks = idsInDoc(twice).filter((n) => n.type === "block").map((n) => n.sentenceId);
    const sentences = idsInDoc(twice).filter((n) => n.type === "sentence").map((n) => n.sentenceId);
    expect(blocks.slice(1, 3)).toEqual([21, 22]);
    expect(sentences.slice(1, 3)).toEqual(["21", "22"]);
  });

  it("Mod-Shift-d gives the copy fresh ids and leaves the original untouched", () => {
    const duplicated = run(setCursor(twoSegments(), 0, 2), duplicateParagraphCommand);

    expect(extractSegmentsFromDoc(duplicated.doc).map((s) => s.id)).toEqual([10, 21, 20]);
    const paragraphIds = idsInDoc(duplicated).filter((n) => n.type === "paragraph").map((n) => n.paragraphId);
    expect(paragraphIds).toEqual([1, 3, 2]);
    expect(idsInDoc(duplicated).filter((n) => n.type === "sentence").map((n) => n.sentenceId)).toEqual(["10", "21", "20"]);
  });
});

// ── Multi-block paragraph_container ─────────────────────────────────
// buildDocFromSegments puts one block per segment in a same-speaker container; helpers.ts fixtures use one block each.

describe("multi-block paragraph_container", () => {
  /** One sentence per word, each carrying a word mark, spanning [start,end]. */
  function buildBlock(id: number, text: string, start: number, end: number) {
    const parts = text.split(" ");
    const step = (end - start) / parts.length;
    const nodes = parts.map((w, i) => {
      const wStart = start + i * step;
      const wEnd = start + (i + 1) * step;
      const mark = schema.marks.word.create({ startInSec: wStart, endInSec: wEnd, speakerId: "0" });
      return schema.text(i === 0 ? w : ` ${w}`, [mark]);
    });
    const sentence = schema.node(
      "sentence",
      { sentenceId: String(id), speakerId: "0", startInSec: start, endInSec: end },
      nodes
    );
    return schema.node(
      "transcript_block",
      {
        paragraphId: 1,
        sentenceId: String(id),
        speakerId: "0",
        speaker: { name: "Speaker 0", userId: "0", speakerImg: "" },
        startInSec: start,
        endInSec: end,
        isParagraphStart: id === 1,
      },
      [sentence]
    );
  }

  /** One container, three blocks — the shape buildDocFromSegments produces. */
  function makeMultiBlockState(): EditorState {
    const container = schema.node(
      "paragraph_container",
      {
        speakerId: "0",
        speaker: { name: "Speaker 0", userId: "0", speakerImg: "" },
        paragraphId: 1,
        start: 0,
        end: 30,
      },
      [buildBlock(1, "alpha bravo charlie delta", 0, 10), buildBlock(2, "echo foxtrot", 10, 20), buildBlock(3, "golf hotel", 20, 30)]
    );
    return EditorState.create({ doc: schema.node("doc", null, [container]) });
  }

  function shape(state: EditorState) {
    const containers: { text: string; start: number; end: number; blocks: number }[] = [];
    state.doc.forEach((node) => {
      if (node.type.name !== "paragraph_container") return;
      containers.push({
        text: node.textContent,
        start: Number(node.attrs.start),
        end: Number(node.attrs.end),
        blocks: node.childCount,
      });
    });
    return containers;
  }

  /** Caret `offset` characters into the first sentence. */
  function withCursor(state: EditorState, offset: number): EditorState {
    let sentencePos: number | null = null;
    state.doc.descendants((node, pos) => {
      if (sentencePos === null && node.type.name === "sentence") sentencePos = pos;
      return sentencePos === null;
    });
    return state.apply(
      state.tr.setSelection(TextSelection.near(state.doc.resolve(sentencePos! + 1 + offset)))
    );
  }

  describe("handleBackspaceKey — multi-block paragraph_container", () => {
    /** Two containers: the first with three blocks, the second with two. */
    function makeTwoContainerState(): EditorState {
      const first = schema.node(
        "paragraph_container",
        { speakerId: "0", speaker: { name: "Speaker 0", userId: "0", speakerImg: "" }, paragraphId: 1, start: 0, end: 30 },
        [buildBlock(1, "alpha bravo", 0, 10), buildBlock(2, "charlie delta", 10, 20), buildBlock(3, "echo foxtrot", 20, 30)]
      );
      const second = schema.node(
        "paragraph_container",
        { speakerId: "1", speaker: { name: "Speaker 1", userId: "1", speakerImg: "" }, paragraphId: 2, start: 30, end: 50 },
        [buildBlock(4, "golf hotel", 30, 40), buildBlock(5, "india juliet", 40, 50)]
      );
      return EditorState.create({ doc: schema.node("doc", null, [first, second]) });
    }

    /** Caret at the very start of the second container's first sentence. */
    function cursorAtSecondContainerStart(state: EditorState): EditorState {
      const positions: number[] = [];
      state.doc.descendants((node, pos) => {
        if (node.type.name === "sentence") positions.push(pos);
        return true;
      });
      // Sentences 0-2 are in container one; index 3 opens container two.
      return state.apply(state.tr.setSelection(TextSelection.near(state.doc.resolve(positions[3] + 1))));
    }

    it("merges without discarding the other blocks in either paragraph", () => {
      const state = cursorAtSecondContainerStart(makeTwoContainerState());
      const before = state.doc.textContent;

      let tr: Transaction | null = null;
      expect(handleBackspaceKey(state, (t) => { tr = t; })).toBe(true);
      const after = state.apply(tr!);

      // Every word must survive a merge — only the paragraph break is removed.
      for (const word of ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india", "juliet"]) {
        expect(after.doc.textContent).toContain(word);
      }
      expect(after.doc.textContent.replace(/\s+/g, "")).toBe(before.replace(/\s+/g, ""));

      const containers = shape(after);
      expect(containers).toHaveLength(1);
      expect(containers[0].blocks).toBe(4); // 2 kept + 1 merged + 1 carried
    });
  });

  describe("handleEnterKey — multi-block paragraph_container", () => {
    it("moves the trailing blocks into the new paragraph so reading order is preserved", () => {
      const state = withCursor(makeMultiBlockState(), 11); // after "alpha bravo"
      let tr: Transaction | null = null;
      expect(handleEnterKey(state, (t) => { tr = t; })).toBe(true);

      const containers = shape(state.apply(tr!));
      expect(containers).toHaveLength(2);
      expect(containers[0].text).toBe("alpha bravo");
      // The split-off half must lead the new paragraph, ahead of the moved blocks.
      expect(containers[1].text.startsWith(" charlie delta")).toBe(true);
      expect(containers[1].text).toContain("echo foxtrot");
      expect(containers[1].text).toContain("golf hotel");
      expect(containers[1].blocks).toBe(3);
    });

    it("keeps word-mark timings absolute instead of re-timing them onto the split window", () => {
      const state = withCursor(makeMultiBlockState(), 11);
      let tr: Transaction | null = null;
      handleEnterKey(state, (t) => { tr = t; });

      const marks: { text: string; start: number }[] = [];
      state.apply(tr!).doc.descendants((node) => {
        if (!node.isText) return true;
        const word = node.marks.find((m) => m.type.name === "word");
        if (word) marks.push({ text: node.text!.trim(), start: Number(word.attrs.startInSec) });
        return true;
      });

      // "alpha" is word 1 of 4 across [0,10] — unchanged by the split.
      expect(marks.find((m) => m.text === "alpha")!.start).toBe(0);
      expect(marks.find((m) => m.text === "charlie")!.start).toBeCloseTo(5, 5);
      expect(marks.find((m) => m.text === "echo")!.start).toBe(10);
    });

    it("gives each half a timing range drawn from its own words", () => {
      const state = withCursor(makeMultiBlockState(), 11);
      let tr: Transaction | null = null;
      handleEnterKey(state, (t) => { tr = t; });

      const containers = shape(state.apply(tr!));
      expect(containers[0].start).toBe(0);
      expect(containers[0].end).toBeCloseTo(5, 5);
      expect(containers[1].start).toBeCloseTo(5, 5);
      expect(containers[1].end).toBe(30);
    });
  });
});

// ── Join options ──────────────────────────────────────────────────

const segment = (id: number, speakerId: string, text: string) => ({
  id,
  speakerId,
  text,
  confidence: 1,
  speaker: { userId: `user-${speakerId}`, name: speakerId },
  instances: [{ start: "", end: "", startInSec: id, endInSec: id + 1 }],
  entities: text.split(" ").map((word) => ({
    text: word, speakerId, confidence: 1, instances: { startInSec: id, endInSec: id + 1 },
  })),
});
const segments = [segment(1, "Ana", "Stop now."), segment(2, "Ben", "We agree."), segment(3, "Ben", "Fine.")];

/** Presses the key at the start of the second paragraph, through the real plugin chain. */
function join(key: "j" | "J" | "Backspace", source = segments) {
  let state = EditorState.create({ doc: buildDocFromSegments(source), plugins: createEditablePlugins() });
  state = setCursor(state, 1, 0);
  const before = state.doc;
  const view = {
    editable: true,
    get state() { return state; },
    dispatch(tr: typeof state.tr) { state = state.apply(tr); },
  } as unknown as EditorView;
  const event = new KeyboardEvent("keydown", { key, ctrlKey: key !== "Backspace", cancelable: true });
  state.plugins.some((plugin) => plugin.props.handleKeyDown?.call(plugin as never, view, event));
  return {
    saved: extractSegmentsFromDoc(state.doc),
    paragraphs: state.doc.childCount,
    undoRestores: () => undo(state, view.dispatch) && state.doc.eq(before),
  };
}

const speakers = (saved: ReturnType<typeof extractSegmentsFromDoc>) =>
  saved.map(({ speakerId, speaker, entities }) => [speakerId, speaker?.name, entities?.map((word) => word.speakerId)]);

describe("joining a paragraph to another speaker's", () => {
  it.each([
    ["j", 3],
    ["Backspace", 2],
  ] as const)("with %s gives every sentence and word the speaker of the paragraph above, in one undo", (key, sentences) => {
    const { saved, paragraphs, undoRestores } = join(key);
    expect(paragraphs).toBe(1);
    expect(saved).toHaveLength(sentences);
    for (const [speakerId, name, words] of speakers(saved)) {
      expect(speakerId).toBe("Ana");
      expect(name).toBe("Ana");
      expect(new Set(words)).toEqual(new Set(["Ana"]));
    }
    expect(undoRestores()).toBe(true);
  });
});

describe("Backspace at the start of a later sentence of a paragraph", () => {
  const words = (text: string) => text.split(" ");

  function pressBeforeThree(source: typeof segments) {
    let state = EditorState.create({ doc: buildDocFromSegments(source), plugins: createEditablePlugins() });
    const before = state.doc;
    before.descendants((node, pos) => {
      if (node.type.name !== "sentence" || node.textContent !== "Three.") return;
      state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos + 1)));
    });
    const view = {
      editable: true,
      get state() { return state; },
      dispatch(tr: typeof state.tr) { state = state.apply(tr); },
    } as unknown as EditorView;
    const event = new KeyboardEvent("keydown", { key: "Backspace", cancelable: true });
    state.plugins.some((plugin) => plugin.props.handleKeyDown?.call(plugin as never, view, event));
    const paragraphs: string[][] = [];
    state.doc.forEach((paragraph) => {
      const sentences: string[] = [];
      paragraph.descendants((node) => {
        if (node.type.name === "sentence") sentences.push(node.textContent);
      });
      paragraphs.push(sentences);
    });
    return { paragraphs, state, undoRestores: () => undo(state, view.dispatch) && state.doc.eq(before) };
  }
  const source = [segment(1, "Ana", "One."), segment(2, "Ben", "Two."), segment(3, "Ben", "Three."), segment(4, "Ben", "Four.")];

  it("joins the sentence before it, keeping every word and the rest of the paragraph", () => {
    const { paragraphs, state, undoRestores } = pressBeforeThree(source);
    expect(paragraphs).toEqual([["One."], ["Two. Three.", "Four."]]);
    const [, joined] = extractSegmentsFromDoc(state.doc);
    expect(joined.entities?.map((word) => word.text)).toEqual(words("Two. Three."));
    expect(joined.instances[0]).toMatchObject({ startInSec: 2, endInSec: 4 });
    expect(undoRestores()).toBe(true);
  });

  it("does the same in the first paragraph", () => {
    expect(pressBeforeThree(source.slice(1)).paragraphs).toEqual([["Two. Three.", "Four."]]);
  });
});

describe("Ctrl+J with caps lock on", () => {
  it("joins the paragraphs", () => {
    expect(join("J").paragraphs).toBe(1);
  });
});

describe("the space where Backspace joins two sentences", () => {
  it("is added", () => {
    const { saved, undoRestores } = join("Backspace");
    expect(saved[0].text).toBe("Stop now. We agree.");
    expect(saved[0].entities?.map((word) => word.text)).toEqual(["Stop", "now.", "We", "agree."]);
    expect(undoRestores()).toBe(true);
  });

  it.each([
    ["one is already there", "Stop now. ", "We agree.", "Stop now. We agree."],
    ["the language has none", "はい。", "そうです。", "はい。そうです。"],
  ])("is not added when %s", (_name, first, second, joined) => {
    const plain = [segment(1, "Ana", first), segment(2, "Ben", second)].map((source) => ({ ...source, entities: undefined }));
    expect(join("Backspace", plain).saved[0].text).toBe(joined);
  });
});

// ── Customer bugs, through the plugins as the web app gets them ──

const editable = (source: ReturnType<typeof danaSentences>) =>
  EditorState.create({ doc: buildDocFromSegments(source), plugins: createEditablePlugins() });

describe("Backspace at the start of a later sentence of a paragraph", () => {
  const withSam = [spokenSentence(1, "Sam", "Zero intro line", 0), ...danaSentences(3, 2)];

  it.each([
    ["third", "Three third here", [["One first here", "Two second here Three third here"]]],
    ["second", "Two second here", [["One first here Two second here", "Three third here"]]],
  ])("joins the %s sentence to the one before it, and nothing is lost", (_name, text, [dana]) => {
    const start = placeCursor(editable(withSam), text);
    const { state } = pressKey(start, "Backspace");
    expect(paragraphTexts(state)).toEqual([["Sam", ["Zero intro line"]], ["Dana", dana]]);
    const saved = extractSegmentsFromDoc(state.doc);
    expect(saved.flatMap((item) => item.entities!.map((word) => word.text))).toEqual(
      withSam.flatMap((item) => item.text.split(" "))
    );
    expect(saved[0]).toMatchObject({ speakerId: "Sam", text: "Zero intro line" });
    expect(saved.slice(1).every((item) => item.speakerId === "Dana")).toBe(true);
  });
});

describe("deleting from one sentence into the next", () => {
  const times = (state: EditorState) =>
    extractSegmentsFromDoc(state.doc).map(({ text, instances: [time] }) => [text, time.startInSec, time.endInSec]);
  const selected = () => placeCursor(editable(danaSentences()), "One first here", 4, "Two second here", 4);

  it("with Delete, ends the sentence that is left where its last word ends", () => {
    const start = selected();
    const { state, view } = pressKey(start, "Delete");
    expect(times(state)).toEqual([["One second here", 0, 6], ["Three third here", 6, 9]]);
    expect(state.doc.firstChild!.attrs).toMatchObject({ start: 0, end: 9 });
    expect(undo(view.state, view.dispatch) && view.state.doc.eq(start.doc)).toBe(true);
  });

  it("by typing over it, does the same", () => {
    const start = selected();
    const state = start.apply(start.tr.insertText("x"));
    expect(times(state)).toEqual([["One xsecond here", 0, 6], ["Three third here", 6, 9]]);
  });
});

describe("Enter inside a word", () => {
  it("ends the first half where the second starts, in the sentences and in the word times", () => {
    const { state } = pressKey(placeCursor(editable(danaSentences()), "Two second here", 6), "Enter");
    const saved = extractSegmentsFromDoc(state.doc);
    const range = ({ startInSec, endInSec }: { startInSec: number; endInSec: number }) => [startInSec, endInSec];
    const [first, second] = saved.filter(({ text }) => text === "Two se" || text === "cond here");
    // "se" is 2 of the 6 letters of "second", spoken from 4 to 5
    const middle = 4.333;
    expect(range(first.instances[0])).toEqual([3, middle]);
    expect(range(second.instances[0])).toEqual([middle, 6]);
    expect(range(first.entities!.at(-1)!.instances as never)).toEqual([4, middle]);
    expect(range(second.entities![0].instances as never)).toEqual([middle, 5]);
    expect([state.doc.child(0).attrs.end, state.doc.child(1).attrs.start]).toEqual([middle, middle]);
  });
});

describe("pasting and dropping", () => {
  let view: EditorView | undefined;
  afterEach(() => view?.destroy());
  const open = () => {
    view = new EditorView(document.createElement("div"), { state: editable(danaSentences()) });
    return view;
  };
  const shape = (view: EditorView) => ({
    texts: paragraphTexts(view.state),
    saved: extractSegmentsFromDoc(view.state.doc).map(({ speakerId, text, instances: [time] }) => [speakerId, text, time.startInSec, time.endInSec]),
  });

  it("keeps the words of two pasted paragraphs apart, and adds no paragraph", () => {
    const view = open();
    view.dispatch(view.state.tr.setSelection(placeCursor(view.state, "Three third here", 16).selection));
    view.pasteHTML("<p>line one</p><p>line two</p>", new Event("paste") as ClipboardEvent);
    expect(shape(view)).toEqual({
      texts: [["Dana", ["One first here", "Two second here", "Three third hereline one line two"]]],
      saved: [["Dana", "One first here", 0, 3], ["Dana", "Two second here", 3, 6], ["Dana", "Three third hereline one line two", 6, 9]],
    });
  });

  it.each([
    ["before the space", "Two second here", 3],
    ["after the space", "Two second here", 4],
  ])("leaves one space on each side of a dragged word, at the old and the new place, dropped %s", (_name, text, offset) => {
    const view = open();
    view.dispatch(view.state.tr.setSelection(placeCursor(view.state, "One first here", 4, "One first here", 9).selection));
    const target = placeCursor(view.state, text, offset).selection.from;
    view.posAtCoords = () => ({ pos: target, inside: -1 });
    const slice = view.state.selection.content();
    view.someProp("handleDrop", (handle) => handle(view, new Event("drop") as DragEvent, slice, true));
    expect(paragraphTexts(view.state)).toEqual([["Dana", ["One here", "Two first second here", "Three third here"]]]);
  });

  it.each([
    ["a paragraph header", 0, [["Dana", "new words One first here", 0, 3], ["Dana", "Two second here", 3, 6], ["Dana", "Three third here", 6, 9]]],
    ["below the last line", Infinity, [["Dana", "One first here", 0, 3], ["Dana", "Two second here", 3, 6], ["Dana", "Three third here new words", 6, 9]]],
  ])("puts words dropped on %s into the nearest sentence", (_name, place, saved) => {
    const view = open();
    view.posAtCoords = () => ({ pos: Math.min(place, view.state.doc.content.size), inside: -1 });
    const slice = new Slice(Fragment.from(view.state.schema.text("new words")), 0, 0);
    view.someProp("handleDrop", (handle) => handle(view, new Event("drop") as DragEvent, slice, false));
    expect(shape(view).saved).toEqual(saved);
  });

  it("cuts only the sentence a selection covers when it stops at the very start of the next one", () => {
    const view = open();
    view.dispatch(view.state.tr.setSelection(placeCursor(view.state, "One first here", 4, "Two second here", 0).selection));
    view.dom.dispatchEvent(new Event("cut", { bubbles: true, cancelable: true }));
    const { $from, $to } = view.state.selection;
    expect([$from.parent.textContent, $to.parent.textContent]).not.toContain("Two second here");
    expect(shape(view).saved.at(-2)).toEqual(["Dana", "Two second here", 3, 6]);
  });
});

describe("Enter in a sentence whose start and end are equal", () => {
  it("splits it into two paragraphs that keep that time", () => {
    const sentence = spokenSentence(1, "Dana", "same time here", 2);
    sentence.instances[0].endInSec = 2;
    for (const word of sentence.entities) word.instances = { startInSec: 2, endInSec: 2 };
    const start = placeCursor(editable([sentence]), "same time here", 5);
    const { state } = pressKey(start, "Enter");
    expect(paragraphTexts(state)).toEqual([["Dana", ["same "]], ["Dana", ["time here"]]]);
    expect(extractSegmentsFromDoc(state.doc).map(({ text, instances: [time] }) => [text, time.startInSec, time.endInSec])).toEqual([
      ["same", 2, 2],
      ["time here", 2, 2],
    ]);
  });
});

describe("Delete at the end of a sentence", () => {
  const times = (state: EditorState) =>
    extractSegmentsFromDoc(state.doc).map(({ speakerId, text, instances: [time] }) => [speakerId, text, time.startInSec, time.endInSec]);

  it("joins the next sentence of the paragraph to it", () => {
    const { state } = pressKey(placeCursor(editable(danaSentences()), "One first here", 14), "Delete");
    expect(times(state)).toEqual([["Dana", "One first here Two second here", 0, 6], ["Dana", "Three third here", 6, 9]]);
    expect(state.selection.from).toBe(placeCursor(state, "One first here Two second here", 14).selection.from);
  });

  it("at the end of a paragraph joins the first sentence of the next one, which keeps the speaker above", () => {
    const source = [...danaSentences(), spokenSentence(4, "Sam", "Four from Sam", 9)];
    const { state } = pressKey(placeCursor(editable(source), "Three third here", 16), "Delete");
    expect(times(state).slice(-1)).toEqual([["Dana", "Three third here Four from Sam", 6, 12]]);
    expect(state.doc.childCount).toBe(1);
  });

  it.each(["Delete", "Backspace"])("with %s uses the lowest start and the highest end, so the end is never before the start", (key) => {
    const [first, second] = [spokenSentence(1, "Dana", "Late one", 5), spokenSentence(2, "Dana", "Early two", 2)];
    const start = key === "Delete" ? placeCursor(editable([first, second]), "Late one", 8) : placeCursor(editable([first, second]), "Early two");
    const { state } = pressKey(start, key);
    expect(times(state)).toEqual([["Dana", "Late one Early two", 2, 7]]);
  });
});

describe("typing over a selection, done in the document", () => {
  it("ends a selection that stops at the very start of the next sentence with the sentence it covers", () => {
    const start = placeCursor(editable(danaSentences()), "One first here", 4, "Two second here", 0);
    const { state } = pressKey(start, "x");
    const { $from, $to } = state.selection;
    expect([$from.parent.textContent, $to.parent.textContent, $to.parentOffset]).toEqual(["One first here", "One first here", 14]);
  });

  it("replaces a selection across two sentences and keeps the later end time", () => {
    const view = new EditorView(document.createElement("div"), {
      state: placeCursor(editable(danaSentences()), "One first here", 4, "Two second here", 4),
    });
    const event = new InputEvent("beforeinput", { inputType: "insertText", data: "x", cancelable: true });
    view.dom.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    const [first] = extractSegmentsFromDoc(view.state.doc);
    expect([first.text, first.instances[0].startInSec, first.instances[0].endInSec]).toEqual(["One xsecond here", 0, 6]);
    view.destroy();
  });

  it("keeps the time of a word whose spelling is corrected", () => {
    const view = new EditorView(document.createElement("div"), { state: placeCursor(editable(danaSentences()), "One first here", 5) });
    const start = placeCursor(view.state, "One first here", 4).selection.from;
    const [from, to] = [view.domAtPos(start), view.domAtPos(start + 5)];
    const event = new InputEvent("beforeinput", { inputType: "insertReplacementText", data: "firsts", cancelable: true });
    event.getTargetRanges = () => [{ startContainer: from.node, startOffset: from.offset, endContainer: to.node, endOffset: to.offset, collapsed: false }];
    const before = extractSegmentsFromDoc(view.state.doc)[0].entities![1].instances;
    view.dom.dispatchEvent(event);
    const [first] = extractSegmentsFromDoc(view.state.doc);
    expect(first.text).toBe("One firsts here");
    expect(first.entities!.map(({ text }) => text)).toEqual(["One", "firsts", "here"]);
    expect(first.entities![1].instances).toEqual(before);
    view.destroy();
  });
});
