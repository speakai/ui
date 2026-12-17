/**
 * @speakai/ui/transcript — ProseMirror schema, plugins, and utilities for transcript editing.
 *
 * Requires prosemirror peer deps. Separate entry to avoid forcing them on UI-only consumers.
 *
 *   import { transcriptSchema, createHighlightPlugin } from "@speakai/ui/transcript"
 */

export { transcriptSchema } from "./transcript/schema";

export {
  createHighlightPlugin,
  highlightPluginKey,
  updateHighlightTime,
} from "./transcript/plugins/highlight";

export {
  createFindReplacePlugin,
  findReplacePluginKey,
  setSearchQuery,
  nextMatch,
  prevMatch,
  replaceCurrentMatch,
  replaceAllMatches,
  getMatchCount,
} from "./transcript/plugins/find-replace";

export {
  createSpeakerFilterPlugin,
  speakerFilterPluginKey,
  setSpeakerFilter,
} from "./transcript/plugins/speaker-filter";

export {
  createContextMenuPlugin,
  contextMenuPluginKey,
  getContextMenuState,
  hideContextMenu,
} from "./transcript/plugins/context-menu";
export type { ContextMenuState } from "./transcript/plugins/context-menu";

export { createMediaKeymapPlugin } from "./transcript/plugins/media-keymap";
export type { MediaKeymapCallbacks, MediaKeymapOptions } from "./transcript/plugins/media-keymap";

export { createEditCommandsPlugin } from "./transcript/plugins/edit-commands";
export type { EditCommandOptions } from "./transcript/plugins/edit-commands";

export {
  createClipSelectionPlugin,
  clipSelectionPluginKey,
  setClipMode,
  updateClipDecorations,
  getClipTimesFromSelection,
} from "./transcript/plugins/clip-selection";
export type { ClipSegmentInput } from "./transcript/plugins/clip-selection";

export {
  createLabelsPlugin,
  labelsPluginKey,
  setLabels,
  addMediaLabel,
  updateMediaLabel,
  removeMediaLabel,
  setLabelsEditMode,
  getMediaLabelsAt,
  getMediaLabelsInRange,
  selectionToWordRange,
  applyAnchorMarks,
  removeAnchorMarks,
  mapAnchorsOnSave,
  LABEL_DOM,
  MAX_LABEL_STRIPES,
} from "./transcript/plugins/labels";
export type {
  LabelsPluginOptions,
  LabelsPluginState,
  SetLabelsPayload,
  WordRange,
  MappedAnchor,
} from "./transcript/plugins/labels";

export { getWordIndex } from "./transcript/utils/word-index";
export type { WordIndex, WordIndexBlock } from "./transcript/utils/word-index";

export { extractSegmentsFromDoc, validateTimestampPair } from "./transcript/utils/entities";
export type { ExtractSegmentsOptions, TranscriptSegmentWithFeedback } from "./transcript/utils/entities";

export { buildDocFromSegments } from "./transcript/editor/build-doc";
export type { BuildDocOptions } from "./transcript/editor/build-doc";

export { applyPendingTimes, createTranscriptNodeViews, ParagraphHeaderNodeView } from "./transcript/editor/paragraph-header-view";
export type { ParagraphHeaderCallbacks, ParagraphHeaderOptions } from "./transcript/editor/paragraph-header-view";

export {
  createConfidencePlugin,
  confidencePluginKey,
  setConfidenceHighlight,
} from "./transcript/editor/confidence-plugin";

export {
  createCommentAnchorsPlugin,
  commentAnchorsPluginKey,
  setCommentAnchors,
  COMMENT_DOM,
} from "./transcript/editor/comment-anchors-plugin";
export type { CommentAnchorRange, CommentAnchorsState } from "./transcript/editor/comment-anchors-plugin";

export { applySpeakerRename } from "./transcript/editor/apply-speaker-rename";

export { useTranscriptProseMirror, createEditablePlugins } from "./transcript/editor/use-transcript-prosemirror";
export type { UseTranscriptProseMirrorParams } from "./transcript/editor/use-transcript-prosemirror";

export * from "./transcript-utils";
