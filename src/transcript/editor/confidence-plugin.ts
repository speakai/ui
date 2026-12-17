import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { confidenceBand } from "@speakai/shared";
import {
  anyBandEnabled,
  bandEnabled,
  confidenceClass,
  confidenceLabel,
  confidencePercent,
  NO_BANDS,
  type ConfidenceBands,
} from "../utils/confidence";

export const confidencePluginKey = new PluginKey<ConfidenceBands>("confidenceHighlight");

/**
 * Tints the sentences the transcription engine was unsure of.
 *
 * A decoration rather than a mark or a node attribute: the tint is a reading aid, not part of
 * the transcript, so it must never enter the document, survive a save, or appear in an export.
 * `transcript_block` already carries `confidence` from buildDocFromSegments, so nothing new has
 * to be threaded through the schema.
 *
 * Toggling dispatches through the plugin state instead of rebuilding the editor, so the
 * viewer keeps its scroll position, selection, and playback highlight.
 */
export const createConfidencePlugin = (initialBands: ConfidenceBands = NO_BANDS) =>
  new Plugin<ConfidenceBands>({
    key: confidencePluginKey,
    state: {
      init: () => initialBands,
      apply(tr, value) {
        const next = tr.getMeta(confidencePluginKey) as ConfidenceBands | undefined;
        return next && typeof next === "object" ? next : value;
      },
    },
    props: {
      decorations(state) {
        const bands = confidencePluginKey.getState(state);
        if (!bands || !anyBandEnabled(bands)) return null;

        const decorations: Decoration[] = [];
        state.doc.descendants((node, pos) => {
          if (node.type.name !== "transcript_block") return true;

          const confidence = node.attrs?.confidence;
          const band = confidenceBand(confidence);
          if (!bandEnabled(bands, band)) return false;

          decorations.push(
            Decoration.node(pos, pos + node.nodeSize, {
              class: confidenceClass(band),
              "data-confidence": confidencePercent(confidence),
              title: confidenceLabel(band, Number(confidence)),
            }),
          );
          // Blocks do not nest, so there is nothing below one worth walking.
          return false;
        });

        return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
      },
    },
  });

/** Change which levels are marked without rebuilding the editor. */
export const setConfidenceHighlight = (view: EditorView | null, bands: ConfidenceBands): void => {
  if (!view) return;
  view.dispatch(view.state.tr.setMeta(confidencePluginKey, bands));
};
