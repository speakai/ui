import { describe, it, expect } from "vitest";
import { EditorState, TextSelection } from "prosemirror-state";
import type { ITranscriptSegment } from "@speakai/shared";
import { buildDocFromSegments } from "../../src/transcript/editor/build-doc";
import { createEditablePlugins } from "../../src/transcript/editor/use-transcript-prosemirror";

/**
 * Enter must reach handleEnterKey in @speakai/ui, which splits a sentence into a
 * new paragraph_container with recomputed timings. prosemirror-view consults
 * plugins in array order and stops at the first handleKeyDown returning true, so
 * registering keymap(baseKeymap) ahead of the edit-commands plugin lets
 * splitBlock win: the paragraph is never created and both halves are saved
 * carrying the original segment's timestamps.
 *
 * These assertions go through the real plugin chain deliberately. Calling
 * handleEnterKey directly passes under either ordering and cannot catch this.
 */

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
        end: "0:00:10.000",
        startInSec: 0,
        endInSec: 10,
      },
    ],
    speaker: { name: "Alice", userId: "u1" },
    ...overrides,
  };
}

/** Places the cursor inside the first sentence at `offset` characters in. */
function stateWithCursorInFirstSentence(offset: number): EditorState {
  const doc = buildDocFromSegments([makeSegment({ id: 1, text: "ABCDEF" })]);
  const state = EditorState.create({ doc, plugins: createEditablePlugins() });

  let sentencePos: number | null = null;
  state.doc.descendants((node, pos) => {
    if (sentencePos === null && node.type.name === "sentence") sentencePos = pos;
    return sentencePos === null;
  });
  if (sentencePos === null) throw new Error("fixture has no sentence node");

  return state.apply(
    state.tr.setSelection(
      TextSelection.near(state.doc.resolve(sentencePos + 1 + offset))
    )
  );
}

/** Mirrors prosemirror-view someProp("handleKeyDown"): first truthy wins. */
function pressEnter(state: EditorState): EditorState {
  let current = state;
  const view = {
    editable: true,
    get state() {
      return current;
    },
    dispatch: (tr: unknown) => {
      current = current.apply(tr as never);
    },
    hasFocus: () => true,
    endOfTextblock: () => true,
  };
  const event = {
    key: "Enter",
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    preventDefault() {},
    stopPropagation() {},
  };

  for (const plugin of state.plugins) {
    const handler = plugin.props?.handleKeyDown;
    if (handler?.(view as never, event as never)) break;
  }
  return current;
}

function paragraphContainers(state: EditorState) {
  const containers: { start: number; end: number; text: string }[] = [];
  state.doc.descendants((node) => {
    if (node.type.name !== "paragraph_container") return true;
    containers.push({
      start: Number(node.attrs.start),
      end: Number(node.attrs.end),
      text: node.textContent,
    });
    return false;
  });
  return containers;
}

describe("createEditablePlugins — Enter ordering contract", () => {
  it("splits into a second paragraph_container rather than a second sentence", () => {
    const containers = paragraphContainers(pressEnter(stateWithCursorInFirstSentence(3)));

    expect(containers).toHaveLength(2);
    expect(containers[0].text).toBe("ABC");
    expect(containers[1].text).toBe("DEF");
  });

  it("gives each half its own timing instead of duplicating the original range", () => {
    const containers = paragraphContainers(pressEnter(stateWithCursorInFirstSentence(3)));

    expect(containers[0].start).toBe(0);
    expect(containers[0].end).toBeLessThan(10);
    expect(containers[1].start).toBeGreaterThan(0);
    expect(containers[1].end).toBe(10);
    expect(containers[0].end).toBeLessThanOrEqual(containers[1].start);
  });
});
