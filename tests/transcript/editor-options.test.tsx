import { createRef } from "react";
import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { EditorView } from "prosemirror-view";
import { useTranscriptProseMirror } from "../../src/transcript";
import type { UseTranscriptProseMirrorParams } from "../../src/transcript";

const segments = [
  {
    id: 1,
    speakerId: "Maya",
    text: "Unsure words",
    confidence: 0.4,
    instances: [{ start: "", end: "", startInSec: 0, endInSec: 2 }],
  },
];
const editorRef = createRef<HTMLDivElement>();
const onSeek = vi.fn();
const onSkipBack = vi.fn();
let view: EditorView | null = null;
const onViewChange = (next: EditorView | null) => { if (next) view = next; };

function Editor(props: Partial<UseTranscriptProseMirrorParams>) {
  useTranscriptProseMirror({
    segments, currentTime: 0, onSeek, editable: true, editorRef, onSkipBack, onViewChange, ...props,
  });
  return <div ref={editorRef} />;
}

const pressF7 = () =>
  act(() => { view!.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "F7", bubbles: true, cancelable: true })); });

describe("useTranscriptProseMirror while editing", () => {
  it("marks unsure sentences only when confidenceBands asks for it", () => {
    const { container, rerender } = render(<Editor />);
    expect(container.querySelector(".confidence-very-low")).toBeNull();

    rerender(<Editor confidenceBands={{ low: true, veryLow: true }} />);
    expect(container.querySelector(".confidence-very-low")?.textContent).toBe("Unsure words");
  });

  it("uses a changed jump length on the next key press without rebuilding the editor", () => {
    const { rerender } = render(<Editor />);
    const first = view;
    pressF7();
    expect(onSkipBack).toHaveBeenLastCalledWith(5);

    rerender(<Editor mediaKeymapOptions={{ jumpSeconds: 2 }} />);
    pressF7();
    expect(onSkipBack).toHaveBeenLastCalledWith(2);
    expect(view).toBe(first);
  });
});
