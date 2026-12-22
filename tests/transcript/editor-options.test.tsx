import { createRef } from "react";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { EditorView } from "prosemirror-view";
import { useTranscriptProseMirror } from "../../src/transcript-editor";
import type { UseTranscriptProseMirrorParams } from "../../src/transcript-editor";

const segments = [
  {
    id: 1,
    speakerId: "Maya",
    text: "Unsure words",
    confidence: 0.4,
    instances: [{ start: "", end: "", startInSec: 4, endInSec: 6 }],
  },
];
const editorRef = createRef<HTMLDivElement>();
const onSeek = vi.fn();
let view: EditorView | null = null;
const onViewChange = (next: EditorView | null) => { if (next) view = next; };

function Editor(props: Partial<UseTranscriptProseMirrorParams>) {
  useTranscriptProseMirror({
    segments, currentTime: 0, onSeek, editable: true, editorRef, onViewChange, ...props,
  });
  return <div ref={editorRef} />;
}

/** ProseMirror finds the clicked text from coordinates, which jsdom has not got, so the click handler is called directly. */
function clickText(container: HTMLElement) {
  const event = { target: container.querySelector(".transcript-text") } as unknown as MouseEvent;
  return view!.someProp("handleClick", (handle) => handle(view!, 3, event));
}

describe("clicking the text while editing", () => {
  it("seeks, with no play button in the header", () => {
    const { container } = render(<Editor />);
    clickText(container);
    expect(onSeek).toHaveBeenCalledWith(4);
    expect(container.querySelector(".transcript-paragraph-play")).toBeNull();
  });
});

describe("useTranscriptProseMirror while editing", () => {
  it("marks unsure sentences only when confidenceBands asks for it", () => {
    const { container, rerender } = render(<Editor />);
    expect(container.querySelector(".confidence-very-low")).toBeNull();

    rerender(<Editor confidenceBands={{ low: true, veryLow: true }} />);
    expect(container.querySelector(".confidence-very-low")?.textContent).toBe("Unsure words");
  });
});
