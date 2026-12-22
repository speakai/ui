/**
 * Integration tests — paragraph-header-view NodeView.
 *
 * Uses a real ProseMirror EditorView mounted in jsdom to verify:
 *   - edit-mode: timestamp inputs + delete button rendered, no .transcript-paragraph-actions
 *   - valid blur: dispatches setNodeMarkup on block + container + re-times sentences/words
 *   - invalid/NaN: shows .time-editor-error, does NOT dispatch
 *   - delete button: dispatches tr.delete + fires onParagraphDeleted
 *   - update() focus guard: does not clobber focused input on decoration dispatch
 *   - view mode: renders play button, no inputs
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EditorView } from "prosemirror-view";
import { EditorState } from "prosemirror-state";
import { history, undo, undoDepth } from "prosemirror-history";
import { spokenSentence } from "./helpers";
import { buildDocFromSegments, extractSegmentsFromDoc, transcriptSchema } from "../../src/transcript";
import { applyPendingTimes, createTranscriptNodeViews, ParagraphHeaderNodeView } from "../../src/transcript/editor/paragraph-header-view";

function buildTestDoc(
  startInSec = 10,
  endInSec = 20,
  wordStart = 11,
  wordEnd = 12
) {
  const wordMark = transcriptSchema.mark("word", {
    entityId: "e1",
    startInSec: wordStart,
    endInSec: wordEnd,
    confidence: 1,
    speakerId: "1",
  });

  const sentence = transcriptSchema.node("sentence", {
    sentenceId: "s1",
    speakerId: "1",
    startInSec,
    endInSec,
  }, [transcriptSchema.text("hello", [wordMark])]);

  const block = transcriptSchema.node("transcript_block", {
    paragraphId: 1,
    sentenceId: "s1",
    speakerId: "1",
    speaker: { name: "Alice" },
    text: "hello",
    startInSec,
    endInSec,
    startTime: startInSec,
    endTime: endInSec,
    isParagraphStart: true,
    isLastSentence: true,
    language: "en",
  }, [sentence]);

  const container = transcriptSchema.node("paragraph_container", {
    speakerId: "1",
    speaker: { name: "Alice" },
    paragraphId: 1,
    start: startInSec,
    end: endInSec,
    language: "en",
  }, [block]);

  return transcriptSchema.node("doc", null, [container]);
}

function mountEditor(
  isEditing: boolean,
  callbacks = {}
): { view: EditorView; mount: HTMLDivElement } {
  const mount = document.createElement("div");
  document.body.appendChild(mount);

  const doc = buildTestDoc();
  const state = EditorState.create({
    doc,
    plugins: [history()],
  });

  const nodeViews = createTranscriptNodeViews(
    () => ({ onSeek: vi.fn(), ...callbacks }),
    isEditing
  );

  const view = new EditorView(mount, {
    state,
    editable: () => isEditing,
    nodeViews,
  });

  return { view, mount };
}

describe("ParagraphHeaderNodeView", () => {
  let view: EditorView;
  let mount: HTMLDivElement;

  afterEach(() => {
    view?.destroy();
    document.body.textContent = "";
  });

  describe("view mode (isEditing = false)", () => {
    beforeEach(() => {
      ({ view, mount } = mountEditor(false));
    });

    it("renders the play button", () => {
      expect(mount.querySelector(".transcript-paragraph-play")).not.toBeNull();
    });

    it("does NOT render timestamp inputs", () => {
      expect(mount.querySelector(".transcript-time-editor")).toBeNull();
      expect(mount.querySelector(".time-input")).toBeNull();
    });

    it("renders .transcript-paragraph-actions (scissors/copy)", () => {
      expect(mount.querySelector(".transcript-paragraph-actions")).not.toBeNull();
    });
  });

  describe("copy button feedback", () => {
    const getCopyBtn = () =>
      mount.querySelector<HTMLButtonElement>(
        'button[aria-label="Copy paragraph text"]',
      )!;

    it("swaps to the check icon, then restores the copy icon after 1.5s (callback path)", () => {
      vi.useFakeTimers();
      try {
        const onCopyParagraph = vi.fn();
        ({ view, mount } = mountEditor(false, { onCopyParagraph }));
        const btn = getCopyBtn();
        btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));

        expect(onCopyParagraph).toHaveBeenCalledWith("hello");
        expect(btn.classList.contains("copy-feedback-success")).toBe(true);
        expect(btn.querySelector("polyline")).not.toBeNull();
        expect(btn.title).toBe("Copied");
        const status = mount.querySelector('[role="status"]');
        expect(status?.textContent).toBe("Copied");

        vi.advanceTimersByTime(1500);
        expect(btn.classList.contains("copy-feedback-success")).toBe(false);
        expect(btn.querySelector("rect")).not.toBeNull();
        expect(btn.title).toBe("Copy text");
        expect(status?.textContent).toBe("");
      } finally {
        vi.useRealTimers();
      }
    });

    it("writes to the clipboard and shows the check icon on success", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
      });
      try {
        ({ view, mount } = mountEditor(false));
        const btn = getCopyBtn();
        btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));

        expect(writeText).toHaveBeenCalledWith("hello");
        await vi.waitFor(() =>
          expect(btn.classList.contains("copy-feedback-success")).toBe(true),
        );
      } finally {
        // @ts-expect-error jsdom has no clipboard; remove the stub entirely
        delete navigator.clipboard;
      }
    });

    it("shows the error icon when the clipboard write is rejected", async () => {
      const writeText = vi.fn().mockRejectedValue(new Error("denied"));
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
      });
      try {
        ({ view, mount } = mountEditor(false));
        const btn = getCopyBtn();
        btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));

        expect(writeText).toHaveBeenCalledWith("hello");
        await vi.waitFor(() =>
          expect(btn.classList.contains("copy-feedback-error")).toBe(true),
        );
        expect(btn.querySelector("line")).not.toBeNull();
        expect(btn.title).toBe("Copy failed");
        expect(mount.querySelector('[role="status"]')?.textContent).toBe(
          "Copy failed",
        );
      } finally {
        // @ts-expect-error jsdom has no clipboard; remove the stub entirely
        delete navigator.clipboard;
      }
    });
  });

  describe("edit mode (isEditing = true) — DOM", () => {
    beforeEach(() => {
      ({ view, mount } = mountEditor(true));
    });

    it("renders .transcript-time-editor", () => {
      expect(mount.querySelector(".transcript-time-editor")).not.toBeNull();
    });

    it("renders two .time-input elements", () => {
      const inputs = mount.querySelectorAll(".time-input");
      expect(inputs.length).toBe(2);
    });

    it("renders the delete button", () => {
      expect(mount.querySelector(".transcript-delete-btn")).not.toBeNull();
    });

    it("does NOT render .transcript-paragraph-actions (scissors/copy)", () => {
      expect(mount.querySelector(".transcript-paragraph-actions")).toBeNull();
    });

    it("start input has aria-label 'Start time'", () => {
      const inputs = mount.querySelectorAll<HTMLInputElement>(".time-input");
      expect(inputs[0].getAttribute("aria-label")).toBe("Start time");
    });

    it("end input has aria-label 'End time'", () => {
      const inputs = mount.querySelectorAll<HTMLInputElement>(".time-input");
      expect(inputs[1].getAttribute("aria-label")).toBe("End time");
    });
  });

  describe("delete button", () => {
    it("dispatches tr.delete and fires onParagraphDeleted", () => {
      const onParagraphDeleted = vi.fn();
      ({ view, mount } = mountEditor(true, { onParagraphDeleted }));

      const deleteBtn = mount.querySelector<HTMLButtonElement>(".transcript-delete-btn");
      expect(deleteBtn).not.toBeNull();

      const dispatchSpy = vi.spyOn(view, "dispatch");
      deleteBtn!.click();

      expect(dispatchSpy).toHaveBeenCalledTimes(1);
      const tr = dispatchSpy.mock.calls[0][0];
      expect(tr.docChanged).toBe(true);

      expect(onParagraphDeleted).toHaveBeenCalledTimes(1);
    });
  });

  describe("timestamp save — valid", () => {
    it("dispatches setNodeMarkup on block and container with new times", () => {
      ({ view, mount } = mountEditor(true));
      const inputs = mount.querySelectorAll<HTMLInputElement>(".time-input");
      const startInput = inputs[0];
      const endInput = inputs[1];

      // New times: 00:05 = 5s, 00:15 = 15s
      startInput.value = "00:05";
      endInput.value = "00:15";

      const dispatchSpy = vi.spyOn(view, "dispatch");

      // Trigger blur on endInput — the save-on-blur debounce fires after 100ms
      // but we call the save synchronously by blurring both and checking.
      // Since both inputs are not focused, saving happens after setTimeout(100).
      vi.useFakeTimers();
      endInput.dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(150);
      vi.useRealTimers();

      expect(dispatchSpy).toHaveBeenCalledTimes(1);
      const tr = dispatchSpy.mock.calls[0][0];
      expect(tr.docChanged).toBe(true);

      // Assert actual node attribute values after dispatch.
      // Doc structure: paragraph_container at pos 0, transcript_block at pos 1.
      const doc = view.state.doc;
      // paragraph_container is the first child of doc → offset 0 inside doc
      const containerNode = doc.nodeAt(0);
      expect(containerNode?.type.name).toBe("paragraph_container");
      expect(containerNode?.attrs.start).toBe(5);
      expect(containerNode?.attrs.end).toBe(15);

      // transcript_block is the first child of paragraph_container → pos 1
      const blockNode = doc.nodeAt(1);
      expect(blockNode?.type.name).toBe("transcript_block");
      expect(blockNode?.attrs.startInSec).toBe(5);
      expect(blockNode?.attrs.endInSec).toBe(15);
    });
  });

  describe("the time of a paragraph with several sentences", () => {
    const sentence = (id: number, startInSec: number, endInSec: number) => ({
      id, speakerId: "1", text: `S${id}`, confidence: 1,
      instances: [{ start: "", end: "", startInSec, endInSec }],
      entities: [{ text: `S${id}`, instances: { startInSec, endInSec } }],
    });

    function retime(source: ReturnType<typeof sentence>[], values: [string?, string?]) {
      mount = document.createElement("div");
      document.body.appendChild(mount);
      view = new EditorView(mount, {
        state: EditorState.create({ doc: buildDocFromSegments(source), plugins: [history()] }),
        nodeViews: createTranscriptNodeViews(() => ({ onSeek: vi.fn() }), true),
      });
      const before = view.state.doc;
      const inputs = mount.querySelectorAll<HTMLInputElement>(".time-input");
      values.forEach((value, index) => {
        if (value) inputs[index].value = value;
      });
      vi.useFakeTimers();
      inputs[1].dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(150);
      vi.useRealTimers();
      const saved = extractSegmentsFromDoc(view.state.doc);
      const range = ({ startInSec, endInSec }: { startInSec: number; endInSec: number }) => [startInSec, endInSec];
      return {
        isSame: view.state.doc.eq(before),
        undoRestores: () => undo(view.state, view.dispatch) && view.state.doc.eq(before),
        sentences: saved.map((item) => range(item.instances[0])),
        words: saved.map((item) => range(item.entities![0].instances as never)),
        paragraph: [view.state.doc.firstChild!.attrs.start, view.state.doc.firstChild!.attrs.end],
      };
    }
    const three = [sentence(1, 10, 12), sentence(2, 12, 16), sentence(3, 17, 20)];

    it("moves every sentence and word in proportion, in one undo", () => {
      const result = retime(three, ["00:20", "00:40"]);
      expect(result.sentences).toEqual([[20, 24], [24, 32], [34, 40]]);
      expect(result.words).toEqual([[20, 24], [24, 32], [34, 40]]);
      expect(result.paragraph).toEqual([20, 40]);
      expect(result.undoRestores()).toBe(true);
    });

    it("changes nothing when a field is left as it was, also when the exact time has more digits than shown", () => {
      expect(retime([sentence(1, 10.12345, 12), sentence(2, 12, 20.98765)], []).isSame).toBe(true);
    });

    it("shares the new time evenly when the old one has no length", () => {
      const result = retime([sentence(1, 5, 5), sentence(2, 5, 5)], ["00:10", "00:20"]);
      expect(result.sentences).toEqual([[10, 15], [15, 20]]);
    });

    it("stays out of the undo of an edit made right after it at the end of the paragraph", () => {
      retime(three, ["00:08", "00:30"]);
      const retimed = view.state.doc;
      view.dispatch(view.state.tr.insert(retimed.firstChild!.nodeSize, retimed.firstChild!));
      undo(view.state, view.dispatch);
      expect(view.state.doc.eq(retimed)).toBe(true);
    });
  });

  describe("applyPendingTimes", () => {
    const typeEnd = (value: string) => {
      ({ view, mount } = mountEditor(true));
      const end = mount.querySelectorAll<HTMLInputElement>(".time-input")[1];
      end.focus();
      end.value = value;
      return end;
    };
    const endTime = () => view.state.doc.firstChild!.attrs.end;

    it("stores a time typed in a field that still has the focus, once", () => {
      const end = typeEnd("00:30");
      const dispatch = vi.spyOn(view, "dispatch");
      expect(applyPendingTimes(view)).toBe(true);
      expect([endTime(), end.value]).toEqual([30, "00:00:30.000"]);
      end.blur();
      expect(applyPendingTimes(view)).toBe(true);
      expect(dispatch).toHaveBeenCalledTimes(1);
    });

    it("says no and stores nothing when the time is not valid", () => {
      typeEnd("soon");
      expect(applyPendingTimes(view)).toBe(false);
      expect(endTime()).toBe(20);
      expect(mount.querySelector<HTMLElement>(".time-editor-error")!.style.display).not.toBe("none");
    });

    it("changes nothing when no time was typed", () => {
      ({ view, mount } = mountEditor(true));
      const before = view.state.doc;
      expect(applyPendingTimes(view)).toBe(true);
      expect(view.state.doc).toBe(before);
    });
  });

  it("Shift+Tab in the start field goes back to the control before it, not to the end field", () => {
    mount = document.createElement("div");
    document.body.appendChild(mount);
    view = new EditorView(mount, {
      state: EditorState.create({ doc: buildTestDoc() }),
      nodeViews: createTranscriptNodeViews(() => ({ onSeek: vi.fn() }), true),
    });
    const [start, end] = mount.querySelectorAll<HTMLInputElement>(".time-input");
    start.focus();
    const event = new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, cancelable: true });
    start.dispatchEvent(event);
    expect([event.defaultPrevented, document.activeElement === end]).toEqual([false, false]);
  });

  it("with playButtonWhileEditing shows a play button beside the time fields that seeks", () => {
    mount = document.createElement("div");
    document.body.appendChild(mount);
    const onSeek = vi.fn();
    view = new EditorView(mount, {
      state: EditorState.create({ doc: buildTestDoc() }),
      nodeViews: createTranscriptNodeViews(() => ({ onSeek }), true, { playButtonWhileEditing: true }),
    });
    const play = mount.querySelector<HTMLButtonElement>(".transcript-paragraph-play")!;
    expect(play.getAttribute("aria-label")).toBe("Play from 00:10");
    play.click();
    expect(onSeek).toHaveBeenCalledWith(10);
  });

  it("stores a typed time on leaving both fields, not on going from one to the other", () => {
    mount = document.createElement("div");
    document.body.appendChild(mount);
    view = new EditorView(mount, {
      state: EditorState.create({ doc: buildTestDoc() }),
      nodeViews: createTranscriptNodeViews(() => ({ onSeek: vi.fn() }), true),
    });
    const before = view.state.doc;
    const [start, end] = mount.querySelectorAll<HTMLInputElement>(".time-input");
    start.focus();
    start.value = "00:01";
    end.focus();
    expect(view.state.doc).toBe(before);
    end.value = "00:09";
    end.blur();
    expect([view.state.doc.child(0).attrs.start, view.state.doc.child(0).attrs.end]).toEqual([1, 9]);
  });

  it("stores nothing when the browser fires blur because the paragraph is removed", () => {
    mount = document.createElement("div");
    document.body.appendChild(mount);
    const [first, second] = [buildTestDoc().child(0), buildTestDoc(30, 40).child(0)];
    view = new EditorView(mount, {
      state: EditorState.create({ doc: transcriptSchema.node("doc", null, [first, second]) }),
      nodeViews: createTranscriptNodeViews(() => ({ onSeek: vi.fn() }), true),
    });
    const start = mount.querySelectorAll<HTMLInputElement>(".time-input")[2];
    start.value = "00:31";
    const onError = vi.fn((event: ErrorEvent) => event.preventDefault());
    window.addEventListener("error", onError);
    // jsdom fires no blur for a removed field, so fire it where Chromium does: while ProseMirror removes the paragraph.
    const blurOnRemove = vi.spyOn(view.dom, "removeChild").mockImplementationOnce((child) => {
      start.dispatchEvent(new FocusEvent("blur"));
      return Element.prototype.removeChild.call(view.dom, child) as typeof child;
    });
    view.dispatch(view.state.tr.delete(first.nodeSize, first.nodeSize + second.nodeSize));
    window.removeEventListener("error", onError);
    expect(blurOnRemove).toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(view.state.doc.childCount).toBe(1);
  });

  describe("timestamp save — invalid input", () => {
    it("shows .time-editor-error and does NOT dispatch when start > end", () => {
      ({ view, mount } = mountEditor(true));
      const inputs = mount.querySelectorAll<HTMLInputElement>(".time-input");

      inputs[0].value = "00:20";
      inputs[1].value = "00:10";

      const dispatchSpy = vi.spyOn(view, "dispatch");

      vi.useFakeTimers();
      inputs[1].dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(150);
      vi.useRealTimers();

      expect(dispatchSpy).not.toHaveBeenCalled();

      const errorEl = mount.querySelector<HTMLElement>(".time-editor-error");
      expect(errorEl?.style.display).toBe("block");
    });

    it("adds .time-input-error class to both inputs on invalid save", () => {
      ({ view, mount } = mountEditor(true));
      const inputs = mount.querySelectorAll<HTMLInputElement>(".time-input");

      inputs[0].value = "00:20";
      inputs[1].value = "00:05";

      vi.useFakeTimers();
      inputs[1].dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(150);
      vi.useRealTimers();

      for (const input of inputs) {
        expect(input.classList.contains("time-input-error")).toBe(true);
      }
    });
  });

  describe("update() focus guard", () => {
    it("does not clobber input value when an input is focused during update", () => {
      ({ view, mount } = mountEditor(true));
      const inputs = mount.querySelectorAll<HTMLInputElement>(".time-input");
      const startInput = inputs[0];

      startInput.value = "00:99";
      startInput.dispatchEvent(new Event("focus"));

      // Simulate a decoration-only dispatch (no timestamp change)
      // by dispatching an empty transaction
      const tr = view.state.tr;
      view.dispatch(tr);

      expect(startInput.value).toBe("00:99");
    });
  });

  describe("posAtDOM fallback — getPos returns undefined", () => {
    it("bails cleanly (no dispatch) when getPos is undefined and DOM is detached", () => {
      // Build a real EditorView so we have a valid schema + state, but instantiate
      // the NodeView with getPos = () => undefined to exercise the fallback path.
      ({ view, mount } = mountEditor(true));

      // Build a standalone node view with getPos always returning undefined
      // and a DOM element that is NOT attached to the document (posAtDOM will
      // throw or return an out-of-document position → bail path).
      const doc = view.state.doc;
      const containerNode = doc.nodeAt(0)!;
      const detachedMount = document.createElement("div");
      // Do NOT append detachedMount to document.body — it stays detached.

      const nodeView = new ParagraphHeaderNodeView(
        containerNode,
        view,
        () => undefined,          // getPos always undefined
        () => ({ onSeek: vi.fn() }),
        true
      );

      // Place the NodeView's DOM in the detached mount (not in document)
      detachedMount.appendChild(nodeView.dom);

      const dispatchSpy = vi.spyOn(view, "dispatch");

      // Trigger save via fake blur on end input — should bail cleanly, no dispatch
      const inputs = nodeView.dom.querySelectorAll<HTMLInputElement>(".time-input");
      inputs[0].value = "00:01";
      inputs[1].value = "00:05";

      vi.useFakeTimers();
      inputs[1].dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(150);
      vi.useRealTimers();

      expect(dispatchSpy).not.toHaveBeenCalled();

      // Also test delete: bail cleanly, no dispatch
      dispatchSpy.mockClear();
      const deleteBtn = nodeView.dom.querySelector<HTMLButtonElement>(".transcript-delete-btn");
      expect(deleteBtn).not.toBeNull();
      deleteBtn!.click();
      expect(dispatchSpy).not.toHaveBeenCalled();
    });

    it("reaches posAtDOM branch when getPos is undefined but DOM is in document", () => {
      // The NodeView's DOM is attached to the document, so posAtDOM resolves to a
      // number. However, because this NodeView is standalone (not truly wired into the
      // ProseMirror document structure), the resolved position may not point to a valid
      // transcript_block — saveTimestamp will bail at the invariant guard. The important
      // thing is that posAtDOM is reached and does not throw (no-dispatch bail is clean).
      ({ view, mount } = mountEditor(true));

      const doc = view.state.doc;
      const containerNode = doc.nodeAt(0)!;

      // Build a NodeView whose getPos closure always returns undefined.
      const posAtDOMSpy = vi.spyOn(view, "posAtDOM");

      const nodeView = new ParagraphHeaderNodeView(
        containerNode,
        view,
        () => undefined,          // getPos always undefined
        () => ({ onSeek: vi.fn() }),
        true
      );

      // Append the NodeView DOM inside the live editor mount so posAtDOM resolves
      // to a number (exercises the fallback path, not the bail-undefined path).
      mount.appendChild(nodeView.dom);

      const inputs = nodeView.dom.querySelectorAll<HTMLInputElement>(".time-input");
      inputs[0].value = "00:01";
      inputs[1].value = "00:05";

      const dispatchSpy = vi.spyOn(view, "dispatch");

      vi.useFakeTimers();
      inputs[1].dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(150);
      vi.useRealTimers();

      // posAtDOM must have been called (the fallback branch was reached)
      expect(posAtDOMSpy).toHaveBeenCalled();
      // dispatch is not called because the position does not resolve to a valid
      // transcript_block structure in this standalone-node setup — bail is clean.
      expect(dispatchSpy).not.toHaveBeenCalled();
    });
  });

  describe("speaker color (--speaker-hue)", () => {
    // A → B → A: same speaker split by another speaker's turn.
    function buildMultiSpeakerDoc() {
      const makeContainer = (speakerId: string, name: string, paragraphId: number) => {
        const sentence = transcriptSchema.node(
          "sentence",
          { sentenceId: `s${paragraphId}`, speakerId, startInSec: 0, endInSec: 1 },
          [transcriptSchema.text("hi")],
        );
        const block = transcriptSchema.node(
          "transcript_block",
          {
            paragraphId,
            sentenceId: `s${paragraphId}`,
            speakerId,
            speaker: { name },
            text: "hi",
            startInSec: 0,
            endInSec: 1,
            startTime: 0,
            endTime: 1,
            isParagraphStart: true,
            isLastSentence: true,
            language: "en",
          },
          [sentence],
        );
        return transcriptSchema.node(
          "paragraph_container",
          { speakerId, speaker: { name }, paragraphId, start: 0, end: 1, language: "en" },
          [block],
        );
      };
      return transcriptSchema.node("doc", null, [
        makeContainer("1", "Alice", 1),
        makeContainer("2", "Bob", 2),
        makeContainer("1", "Alice", 3),
      ]);
    }

    function mountDoc(doc: ReturnType<typeof buildMultiSpeakerDoc>) {
      const m = document.createElement("div");
      document.body.appendChild(m);
      const state = EditorState.create({ doc, plugins: [history()] });
      const nodeViews = createTranscriptNodeViews(() => ({ onSeek: vi.fn() }), false);
      const v = new EditorView(m, { state, editable: () => false, nodeViews });
      return { view: v, mount: m };
    }

    it("gives the same speaker the same color even across other speakers' turns", () => {
      ({ view, mount } = mountDoc(buildMultiSpeakerDoc()));

      const paras = mount.querySelectorAll<HTMLElement>(".transcript-paragraph");
      expect(paras.length).toBe(3);

      const hueFor = (el: HTMLElement) => el.style.getPropertyValue("--speaker-hue");
      const speakerFor = (el: HTMLElement) => el.getAttribute("data-para-speaker-id");

      // Old paragraphId logic gave these different colors; identity-based must match.
      expect(speakerFor(paras[0])).toBe("1");
      expect(speakerFor(paras[2])).toBe("1");
      expect(hueFor(paras[0])).toBe(hueFor(paras[2]));
      expect(hueFor(paras[1])).not.toBe(hueFor(paras[0]));
    });
  });

  describe("word mark re-timing", () => {
    it("re-times word marks proportionally when block timestamps change", () => {
      ({ view, mount } = mountEditor(true));
      const inputs = mount.querySelectorAll<HTMLInputElement>(".time-input");

      // Old: start=10, end=20 (10s duration). Word: 11-12 (10% offset, 10% duration).
      // New: start=0, end=10 (10s duration).
      // Expected new sentence: startRatio=(10-10)/10=0, endRatio=(20-10)/10=1
      //   → newSentenceStart=0, newSentenceEnd=10
      // Expected new word: oldSentenceDuration=max(10,1e-6)=10
      //   relStart=(11-10)/10=0.1, relEnd=(12-10)/10=0.2
      //   adjustedStart=0+0.1*10=1.0, adjustedEnd=0+0.2*10=2.0
      inputs[0].value = "00:00";
      inputs[1].value = "00:10";

      const dispatchSpy = vi.spyOn(view, "dispatch");

      vi.useFakeTimers();
      inputs[1].dispatchEvent(new Event("blur"));
      vi.advanceTimersByTime(150);
      vi.useRealTimers();

      expect(dispatchSpy).toHaveBeenCalledTimes(1);
      const tr = dispatchSpy.mock.calls[0][0];
      expect(tr.docChanged).toBe(true);

      // Assert actual re-timed values in the new document state.
      const doc = view.state.doc;

      // transcript_block at pos 1 should have new timestamps
      const blockNode = doc.nodeAt(1);
      expect(blockNode?.type.name).toBe("transcript_block");
      expect(blockNode?.attrs.startInSec).toBe(0);
      expect(blockNode?.attrs.endInSec).toBe(10);

      // paragraph_container at pos 0 should have new start/end
      const containerNode = doc.nodeAt(0);
      expect(containerNode?.attrs.start).toBe(0);
      expect(containerNode?.attrs.end).toBe(10);

      // sentence at pos 2, inside transcript_block
      const sentenceNode = doc.nodeAt(2);
      expect(sentenceNode?.type.name).toBe("sentence");
      expect(sentenceNode?.attrs.startInSec).toBe(0);
      expect(sentenceNode?.attrs.endInSec).toBe(10);

      // Walk the sentence to find the word mark and assert re-timed values.
      // text "hello" is at pos 3 (sentence content starts at 3).
      const textNode = doc.nodeAt(3);
      expect(textNode).not.toBeNull();
      const wordMark = textNode!.marks.find((m) => m.type.name === "word");
      expect(wordMark).not.toBeNull();
      // Expected: adjustedStart=1.0, adjustedEnd=2.0 (see comment above)
      expect(wordMark!.attrs.startInSec).toBeCloseTo(1.0, 5);
      expect(wordMark!.attrs.endInSec).toBeCloseTo(2.0, 5);
    });
  });
});

// ── Customer bugs, with the paragraph view as the web app gets it ──

describe("leaving a paragraph time field", () => {
  let view: EditorView;
  let mount: HTMLDivElement;
  afterEach(() => {
    view.destroy();
    mount.remove();
    vi.useRealTimers();
  });

  function open() {
    mount = document.createElement("div");
    document.body.appendChild(mount);
    const source = [
      spokenSentence(1, "Dana", "Two words", 2),
      spokenSentence(2, "Dana", "Two more", 4),
      spokenSentence(3, "Dana", "Two last", 6),
    ];
    view = new EditorView(mount, {
      state: EditorState.create({ doc: buildDocFromSegments(source), plugins: [history()] }),
      nodeViews: createTranscriptNodeViews(() => ({ onSeek: vi.fn() }), true),
    });
    return mount.querySelectorAll<HTMLInputElement>(".time-input");
  }
  const sentences = () => extractSegmentsFromDoc(view.state.doc).map(({ instances: [time] }) => [time.startInSec, time.endInSec]);

  it("changes nothing when nothing was typed: no new times, no undo step", () => {
    const [, end] = open();
    const before = view.state.doc;
    vi.useFakeTimers();
    end.focus();
    end.blur();
    vi.advanceTimersByTime(150);
    expect(sentences()).toEqual([[2, 4], [4, 6], [6, 8]]);
    expect(view.state.doc).toBe(before);
    expect(undoDepth(view.state)).toBe(0);
  });

  it("moves every sentence in proportion when a time was really changed", () => {
    const [start, end] = open();
    vi.useFakeTimers();
    end.focus();
    [start.value, end.value] = ["00:04", "00:16"];
    end.blur();
    vi.advanceTimersByTime(150);
    expect(sentences()).toEqual([[4, 8], [8, 12], [12, 16]]);
  });

  it("stores a typed time as soon as the field is left, so a save right after has it", () => {
    const [, end] = open();
    end.focus();
    end.value = "00:12";
    end.blur();
    expect(sentences().at(-1)![1]).toBe(12);
  });
});

describe("the header parts an editor builds on", () => {
  /** Reads the protected fields as an editor that extends the view does; a renamed field fails here. */
  class ExtendedHeader extends ParagraphHeaderNodeView {
    parts() {
      return {
        ".transcript-paragraph-name": this.nameEl,
        ".transcript-paragraph-avatar": this.avatarEl,
        ".transcript-paragraph-play": this.playButton,
        ".transcript-delete-btn": this.deleteButton,
        ".time-separator": this.timeSeparator,
        ".time-input": [this.startInput, this.endInput],
      };
    }
  }

  it("are fields that hold the elements with the class names editors look for", () => {
    const mount = document.createElement("div");
    document.body.appendChild(mount);
    let header: ExtendedHeader | undefined;
    const view = new EditorView(mount, {
      state: EditorState.create({ doc: buildDocFromSegments([spokenSentence(1, "Dana", "One first here", 0)]) }),
      nodeViews: {
        paragraph_container: (node, view, getPos) =>
          (header = new ExtendedHeader(node, view, getPos, () => ({ onSeek: vi.fn() }), true, { playButtonWhileEditing: true })),
      },
    });
    for (const [selector, parts] of Object.entries(header!.parts())) {
      expect([...view.dom.querySelectorAll(selector)], selector).toEqual([parts].flat());
    }
    view.destroy();
    mount.remove();
  });
});
