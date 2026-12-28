import { describe, it, expect } from "vitest";
import { EditorState } from "prosemirror-state";
import { DecorationSet } from "prosemirror-view";
import { transcriptSchema } from "../../src/transcript";
import { buildDocFromSegments } from "../../src/transcript/editor/build-doc";
import { createConfidencePlugin, confidencePluginKey } from "../../src/transcript/editor/confidence-plugin";
import { ALL_BANDS, NO_BANDS } from "../../src/transcript/utils/confidence";
import type { ITranscriptSegment } from "@speakai/shared";

const segment = (id: number, text: string, confidence: number): ITranscriptSegment =>
  ({
    id,
    speakerId: "0",
    text,
    confidence,
    instances: [{ start: id, end: id + 1, startInSec: id, endInSec: id + 1 }],
  }) as ITranscriptSegment;

const stateWith = (segments: ITranscriptSegment[], enabled: boolean) =>
  EditorState.create({
    doc: buildDocFromSegments(segments),
    plugins: [createConfidencePlugin(enabled ? ALL_BANDS : NO_BANDS)],
  });

const decorationsOf = (state: EditorState): DecorationSet | null => {
  const plugin = state.plugins.find((p) => (p as { spec?: { key?: unknown } }).spec?.key === confidencePluginKey);
  return (plugin?.props?.decorations?.call(plugin, state) as DecorationSet | null) ?? null;
};

const countOf = (set: DecorationSet | null, doc: EditorState["doc"]): number =>
  set ? set.find(0, doc.content.size).length : 0;

describe("confidence plugin", () => {
  const mixed = [
    segment(1, "Clearly spoken.", 0.96),
    segment(2, "Harder to make out.", 0.6),
    segment(3, "Barely audible.", 0.4),
  ];

  it("marks only the sentences the engine was unsure about", () => {
    const state = stateWith(mixed, true);
    expect(countOf(decorationsOf(state), state.doc)).toBe(2);
  });

  it("marks nothing while the highlight is off", () => {
    const state = stateWith(mixed, false);
    expect(countOf(decorationsOf(state), state.doc)).toBe(0);
  });

  it("marks nothing when every sentence was confident", () => {
    const state = stateWith([segment(1, "Clear.", 0.98)], true);
    expect(countOf(decorationsOf(state), state.doc)).toBe(0);
  });

  // buildDocFromSegments defaults a missing confidence to 1, so an engine that reports nothing
  // must leave the transcript clean rather than shading all of it.
  it("leaves an unmeasured transcript clean", () => {
    const noConfidence = [{ ...segment(1, "No figure reported.", 0), confidence: undefined }];
    const state = stateWith(noConfidence as unknown as ITranscriptSegment[], true);
    expect(countOf(decorationsOf(state), state.doc)).toBe(0);
  });

  it("turns on and off through the plugin state without rebuilding the document", () => {
    const state = stateWith(mixed, false);
    expect(countOf(decorationsOf(state), state.doc)).toBe(0);

    const on = state.apply(state.tr.setMeta(confidencePluginKey, ALL_BANDS));
    expect(countOf(decorationsOf(on), on.doc)).toBe(2);
    expect(on.doc.eq(state.doc)).toBe(true);

    const off = on.apply(on.tr.setMeta(confidencePluginKey, NO_BANDS));
    expect(countOf(decorationsOf(off), off.doc)).toBe(0);
  });

  // The tint is a reading aid. If it ever entered the document it would survive a save and
  // reach exports, so the transcript text must be untouched either way.
  it("marks only the level that is switched on", () => {
    const worstOnly = EditorState.create({
      doc: buildDocFromSegments(mixed),
      plugins: [createConfidencePlugin({ low: false, veryLow: true })],
    });
    expect(countOf(decorationsOf(worstOnly), worstOnly.doc)).toBe(1);

    const reducedOnly = EditorState.create({
      doc: buildDocFromSegments(mixed),
      plugins: [createConfidencePlugin({ low: true, veryLow: false })],
    });
    expect(countOf(decorationsOf(reducedOnly), reducedOnly.doc)).toBe(1);
  });

  it("never changes the transcript text", () => {
    const off = stateWith(mixed, false);
    const on = stateWith(mixed, true);
    expect(on.doc.textContent).toBe(off.doc.textContent);
  });

  it("keeps an unrelated meta transaction from clearing the setting", () => {
    const on = stateWith(mixed, true);
    const after = on.apply(on.tr.setMeta("somethingElse", true));
    expect(countOf(decorationsOf(after), after.doc)).toBe(2);
  });
});
