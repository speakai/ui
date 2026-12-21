import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { buildDocFromSegments, createMediaKeymapPlugin } from "../../src/transcript";
import { createEditablePlugins } from "../../src/transcript-editor";
import type { MediaKeymapOptions } from "../../src/transcript";
import { setCursor } from "./helpers";

const segment = (id: number, speakerId: string) => ({
  id,
  speakerId,
  text: `Sentence ${id}`,
  confidence: 1,
  instances: [{ start: "", end: "", startInSec: id, endInSec: id + 1 }],
});

let view: EditorView | undefined;
afterEach(() => view?.destroy());

function mount(options?: MediaKeymapOptions) {
  const calls = {
    onPlayPause: vi.fn(), onSpeedDown: vi.fn(), onSpeedUp: vi.fn(), onBack: vi.fn(),
    onForward: vi.fn(), onPause: vi.fn(), onResetSpeed: vi.fn(),
  };
  const state = EditorState.create({
    doc: buildDocFromSegments([segment(1, "A"), segment(2, "B")]),
    plugins: [...createEditablePlugins(), createMediaKeymapPlugin(calls, () => options)],
  });
  view = new EditorView(document.createElement("div"), { state });
  return { view, calls };
}

/** Goes through the view's own plugin order, as a real key press does. Returns whether the editor used the key. */
function press(target: EditorView, key: string, modifiers: KeyboardEventInit = {}): boolean {
  const event = new KeyboardEvent("keydown", { key, cancelable: true, ...modifiers });
  return Boolean(target.someProp("handleKeyDown", (handle) => handle(target, event) || undefined));
}

describe("media keys by default", () => {
  it("jump by 5 seconds and leave the Alt+arrow keys to the browser", () => {
    const { view, calls } = mount();
    press(view, "F7");
    press(view, "F8");
    expect(calls.onBack).toHaveBeenCalledWith(5);
    expect(calls.onForward).toHaveBeenCalledWith(5);

    for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) press(view, key, { altKey: true });
    expect(calls.onBack).toHaveBeenCalledTimes(1);
    expect(calls.onForward).toHaveBeenCalledTimes(1);
    expect(calls.onSpeedUp).not.toHaveBeenCalled();
    expect(calls.onSpeedDown).not.toHaveBeenCalled();
  });

  it("jump back on Ctrl+J in the first paragraph, where there is nothing to join", () => {
    const { view, calls } = mount();
    view.updateState(setCursor(view.state, 0, 2));
    press(view, "j", { ctrlKey: true });
    expect(calls.onBack).toHaveBeenCalledTimes(1);
  });
});

describe("media key options", () => {
  it("map Alt+arrows to the jump and speed keys with the chosen length", () => {
    const { view, calls } = mount({ altArrowKeys: true, jumpSeconds: 2 });
    for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) {
      expect(press(view, key, { altKey: true }), key).toBe(true);
    }
    expect(calls.onBack).toHaveBeenCalledWith(2);
    expect(calls.onForward).toHaveBeenCalledWith(2);
    expect(calls.onSpeedUp).toHaveBeenCalledTimes(1);
    expect(calls.onSpeedDown).toHaveBeenCalledTimes(1);
  });

  it("leave Alt+Shift, Ctrl+Alt and plain arrows alone", () => {
    const { view, calls } = mount({ altArrowKeys: true });
    press(view, "ArrowLeft", { altKey: true, shiftKey: true });
    press(view, "ArrowLeft", { altKey: true, ctrlKey: true });
    press(view, "ArrowLeft");
    expect(calls.onBack).not.toHaveBeenCalled();
  });

  it("give Ctrl+J one meaning: it joins, and in the first paragraph it does nothing", () => {
    const { view, calls } = mount({ jumpBackOnModJ: false });
    view.updateState(setCursor(view.state, 0, 2));
    press(view, "j", { ctrlKey: true });
    press(view, "J", { ctrlKey: true, shiftKey: true });
    expect(view.state.doc.childCount).toBe(2);

    view.updateState(setCursor(view.state, 1, 2));
    press(view, "j", { ctrlKey: true });
    expect(view.state.doc.childCount).toBe(1);
    expect(calls.onBack).not.toHaveBeenCalled();
  });
});
