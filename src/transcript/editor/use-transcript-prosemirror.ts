import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { EditorView, type DirectEditorProps } from "prosemirror-view";
import { EditorState, type Transaction } from "prosemirror-state";
import { createConfidencePlugin, setConfidenceHighlight } from "./confidence-plugin";
import { createCommentAnchorsPlugin } from "./comment-anchors-plugin";
import type { SavedParagraph } from "../utils/paragraphs";
import { NO_BANDS, type ConfidenceBands } from "../utils/confidence";
import { history, undo, redo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { baseKeymap } from "prosemirror-commands";
import { createHighlightPlugin, updateHighlightTime } from "../plugins/highlight";
import {
  createFindReplacePlugin,
  setSearchQuery as pmSetSearchQuery,
  nextMatch,
  prevMatch,
  getMatchCount,
} from "../plugins/find-replace";
import { createSpeakerFilterPlugin, setSpeakerFilter } from "../plugins/speaker-filter";
import {
  createContextMenuPlugin,
  contextMenuPluginKey,
  hideContextMenu as pmHideContextMenu,
  type ContextMenuState,
} from "../plugins/context-menu";
import {
  createMediaKeymapPlugin,
  type MediaKeymapCallbacks,
  type MediaKeymapOptions,
} from "../plugins/media-keymap";
import { createEditCommandsPlugin, type EditCommandOptions } from "../plugins/edit-commands";
import { createClipSelectionPlugin, setClipMode, getClipTimesFromSelection } from "../plugins/clip-selection";
import { createLabelsPlugin, labelsPluginKey } from "../plugins/labels";
import type { ITranscriptSegment } from "@speakai/shared";
import { buildDocFromSegments } from "./build-doc";
import { buildSpeakerList } from "../utils/speaker";
import { createTranscriptNodeViews } from "./paragraph-header-view";
import { writeTextAndHtml } from "../utils/clipboard";
import { formatTranscriptAsHtml, formatTranscriptAsText } from "../utils/copy-text";

export interface UseTranscriptProseMirrorParams {
  segments: ITranscriptSegment[];
  /** Saved paragraphs to rebuild instead of grouping by speaker, pause and length. Keep its identity stable, like `segments`. */
  savedParagraphs?: readonly SavedParagraph[];
  currentTime: number;
  onSeek: (timeInSeconds: number) => void;
  editable: boolean;
  /** False lets a click on the text only place the cursor; a play button then shows beside the time fields while editing. Default true. Read when the editor is built. */
  seekOnTextClick?: boolean;
  /** A new paragraph time moves every sentence in proportion instead of only the first one. Default false. Read when the editor is built. */
  timesMoveWholeParagraph?: boolean;
  /** Shift+Tab in a start time field goes back to the control before it instead of to the end field. Default false. Read when the editor is built. */
  shiftTabLeavesTimeFields?: boolean;
  /** Store a typed paragraph time as soon as the focus leaves the time fields instead of 100 ms later. Default false. Read when the editor is built. */
  storeTimesOnBlur?: boolean;
  /** What joining two paragraphs does to their speaker and spacing. Read when the editor is built. */
  editCommandOptions?: EditCommandOptions;
  /** Which confidence levels to mark. Both off means nothing is marked. */
  confidenceBands?: ConfidenceBands;
  editorRef: React.RefObject<HTMLDivElement | null>;
  // Media keymap callbacks (F4–F10)
  onPlayPause?: () => void;
  onSpeedDown?: () => void;
  onSpeedUp?: () => void;
  onSkipBack?: (seconds: number) => void;
  onSkipForward?: (seconds: number) => void;
  onPause?: () => void;
  onResetSpeed?: () => void;
  /** Jump length and key choices for the media keys; a change applies to the next key press. */
  mediaKeymapOptions?: MediaKeymapOptions;
  // Clip mode
  isClipMode?: boolean;
  clipSegments?: { start: number; end: number; order: number }[];
  onClipSelection?: (start: number, end: number, text: string) => void;
  // Speaker click — fired when user clicks the speaker header area.
  // anchorRect is the viewport-relative bounding rect of the clicked element.
  onSpeakerClick?: (speakerName: string, speakerId: string, anchorRect: DOMRect, segmentIds: number[]) => void;
  // Paragraph-level hover actions (scissors / copy icons in header row)
  onCopyParagraph?: (text: string) => void;
  onAddParagraphToClip?: (start: number, end: number, text: string) => void;
  // Fired after a paragraph is deleted via the NodeView delete button (edit mode)
  onParagraphDeleted?: () => void;
  onViewChange?: (view: EditorView | null) => void;
}

/**
 * Editing plugins, in the order ProseMirror consults them.
 *
 * Exported so the ordering contract is covered by a test that dispatches through
 * the real chain — asserting against a hand-rebuilt copy of this array would not
 * catch a regression here.
 */
export function createEditablePlugins(options: EditCommandOptions = {}) {
  return [
    history(),
    keymap({
      "Mod-z": undo,
      "Mod-y": redo,
      "Mod-Shift-z": redo,
    }),
    // Must precede baseKeymap: ProseMirror stops at the first plugin whose
    // handleKeyDown returns true, and baseKeymap's Enter (splitBlock) would
    // otherwise shadow handleEnterKey and split into sentences instead of
    // paragraphs, saving both halves with the original timestamps.
    createEditCommandsPlugin(options),
    keymap(baseKeymap),
  ];
}

export function useTranscriptProseMirror({
  segments,
  savedParagraphs,
  currentTime,
  onSeek,
  editable,
  seekOnTextClick = true,
  timesMoveWholeParagraph = false,
  shiftTabLeavesTimeFields = false,
  storeTimesOnBlur = false,
  editCommandOptions,
  confidenceBands,
  editorRef,
  onPlayPause,
  onSpeedDown,
  onSpeedUp,
  onSkipBack,
  onSkipForward,
  onPause,
  onResetSpeed,
  mediaKeymapOptions,
  isClipMode,
  clipSegments,
  onClipSelection,
  onSpeakerClick,
  onCopyParagraph,
  onAddParagraphToClip,
  onParagraphDeleted,
  onViewChange,
}: UseTranscriptProseMirrorParams) {
  const viewRef = useRef<EditorView | null>(null);

  // Refs to avoid stale closures in ProseMirror handleClick (view is created once)
  const isClipModeRef = useRef(isClipMode);
  const onClipSelectionRef = useRef(onClipSelection);
  const onSpeakerClickRef = useRef(onSpeakerClick);
  const onSeekRef = useRef(onSeek);
  const onCopyParagraphRef = useRef(onCopyParagraph);
  const onAddParagraphToClipRef = useRef(onAddParagraphToClip);
  const onParagraphDeletedRef = useRef(onParagraphDeleted);
  const onViewChangeRef = useRef(onViewChange);
  const mediaKeymapOptionsRef = useRef(mediaKeymapOptions);
  // Read once when the view is built; later changes go through a transaction instead so the
  // editor is never rebuilt and the reader keeps their place.
  const confidenceBandsRef = useRef<ConfidenceBands>(confidenceBands ?? NO_BANDS);
  useEffect(() => {
    const next = confidenceBands ?? NO_BANDS;
    confidenceBandsRef.current = next;
    setConfidenceHighlight(viewRef.current, next);
  }, [confidenceBands]);
  useEffect(() => { isClipModeRef.current = isClipMode; }, [isClipMode]);
  useEffect(() => { onClipSelectionRef.current = onClipSelection; }, [onClipSelection]);
  useEffect(() => { onSpeakerClickRef.current = onSpeakerClick; }, [onSpeakerClick]);
  useEffect(() => { onSeekRef.current = onSeek; }, [onSeek]);
  useEffect(() => { onCopyParagraphRef.current = onCopyParagraph; }, [onCopyParagraph]);
  useEffect(() => { onAddParagraphToClipRef.current = onAddParagraphToClip; }, [onAddParagraphToClip]);
  useEffect(() => { onParagraphDeletedRef.current = onParagraphDeleted; }, [onParagraphDeleted]);
  useEffect(() => { onViewChangeRef.current = onViewChange; }, [onViewChange]);
  useEffect(() => { mediaKeymapOptionsRef.current = mediaKeymapOptions; }, [mediaKeymapOptions]);

  const [autoScroll, setAutoScroll] = useState(!editable);
  const [searchQuery, setSearchQuery] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [matchInfo, setMatchInfo] = useState({ count: 0, currentIndex: -1 });
  const [filteredSpeakers, setFilteredSpeakers] = useState<Set<string>>(
    new Set()
  );
  const [isDirty, setIsDirty] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [contextMenuState, setContextMenuState] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    hasSelection: false,
    mediaLabelIds: [],
  });

  // Unique speakers, names resolved the same way as the transcript rows.
  const speakers = useMemo(() => buildSpeakerList(segments), [segments]);

  // Build ProseMirror document from segments
  const doc = useMemo(() => buildDocFromSegments(segments, { paragraphs: savedParagraphs }), [segments, savedParagraphs]);

  // A refetch hands back a new array identity, which would rebuild the view and
  // throw away uncommitted edits plus the undo history. Freeze rebuilds while
  // the editor holds unsaved work; the save path resets isDirty and lets the
  // next server doc through.
  const isDirtyRef = useRef(false);
  isDirtyRef.current = isDirty;
  const frozenDocRef = useRef(doc);
  if (!isDirtyRef.current) frozenDocRef.current = doc;
  const activeDoc = editable && isDirtyRef.current ? frozenDocRef.current : doc;

  // Initialize ProseMirror EditorView
  useEffect(() => {
    if (!editorRef.current) return;

    try {
      const highlightPlugin = createHighlightPlugin();
      const findReplacePlugin = createFindReplacePlugin();
      const speakerFilterPlugin = createSpeakerFilterPlugin();
      const contextMenuPlugin = createContextMenuPlugin();
      const clipPlugin = createClipSelectionPlugin();

      const confidencePlugin = createConfidencePlugin(confidenceBandsRef.current);
      const labelsPlugin = createLabelsPlugin({ visible: false });
      const commentAnchorsPlugin = createCommentAnchorsPlugin();
      const plugins = [
        highlightPlugin,
        findReplacePlugin,
        speakerFilterPlugin,
        contextMenuPlugin,
        clipPlugin,
        confidencePlugin,
        labelsPlugin,
        commentAnchorsPlugin,
      ];

      if (editable) {
        plugins.push(...createEditablePlugins(editCommandOptions));
      }

      // Media keymap: add if any callback is provided
      if (
        onPlayPause ||
        onSpeedDown ||
        onSpeedUp ||
        onSkipBack ||
        onSkipForward ||
        onPause ||
        onResetSpeed
      ) {
        const callbacks: MediaKeymapCallbacks = {
          onPlayPause: onPlayPause ?? (() => {}),
          onSpeedDown: onSpeedDown ?? (() => {}),
          onSpeedUp: onSpeedUp ?? (() => {}),
          onBack: onSkipBack ?? (() => {}),
          onForward: onSkipForward ?? (() => {}),
          onPause: onPause ?? (() => {}),
          onResetSpeed: onResetSpeed ?? (() => {}),
        };
        plugins.push(createMediaKeymapPlugin(callbacks, () => mediaKeymapOptionsRef.current));
      }

      const state = EditorState.create({ doc: activeDoc, plugins });

      // NodeView wiring — `paragraph_container` renders a full header row
      // (avatar, name, play-timestamp, hover actions) instead of the schema's
      // default data-attr pseudo-elements. Callbacks are forwarded via refs so
      // the view isn't recreated when the parent re-renders.
      // NodeView owns the `navigator.clipboard` fallback for copy when no
      // `onCopyParagraph` is wired by the caller, so only forward the copy
      // callback when the caller actually supplied one at the time of the
      // click (avoids a duplicate fallback layer in this hook).
      const nodeViews = createTranscriptNodeViews(() => ({
        onSeek: (seconds: number) => onSeekRef.current?.(seconds),
        onSpeakerClick: (name: string, id: string, anchorRect: DOMRect, segmentIds: number[]) => {
          onSpeakerClickRef.current?.(name, id, anchorRect, segmentIds);
        },
        onCopyParagraph: onCopyParagraphRef.current
          ? (text: string) => onCopyParagraphRef.current?.(text)
          : undefined,
        onAddToClip: onAddParagraphToClipRef.current
          ? (start, end, text) =>
              onAddParagraphToClipRef.current?.(start, end, text)
          : undefined,
        onParagraphDeleted: onParagraphDeletedRef.current
          ? () => onParagraphDeletedRef.current?.()
          : undefined,
      }), editable, { playButtonWhileEditing: !seekOnTextClick, timesMoveWholeParagraph, shiftTabLeavesTimeFields, storeTimesOnBlur });

      const viewConfig: DirectEditorProps = {
        state,
        editable: () => editable,
        nodeViews,
        handleClick: (view: EditorView, _pos: number, event: MouseEvent) => {
          const target = event.target as HTMLElement;
          // Speaker header click still falls back to the wrapper for clicks on
          // whitespace within the header row (NodeView buttons handle their own).
          if (target.classList.contains("transcript-paragraph") && onSpeakerClickRef.current) {
            const speakerName = target.getAttribute("data-para-speaker-name") ?? "";
            const speakerId = target.getAttribute("data-para-speaker-id") ?? "";
            const anchorRect = target.getBoundingClientRect();
            // Same paragraph scope the NodeView reports, read from the DOM here.
            const container = target.closest("[data-para-start]");
            const segmentIds = container
              ? [...container.querySelectorAll("[data-sentence-id]")]
                  .map((el) => Number(el.getAttribute("data-sentence-id")))
                  .filter((id) => Number.isFinite(id))
              : [];
            onSpeakerClickRef.current(speakerName, speakerId, anchorRect, [...new Set(segmentIds)]);
            event.preventDefault();
            return true;
          }

          // In clip mode: capture selection times instead of seeking
          if (isClipModeRef.current && onClipSelectionRef.current) {
            const clipTimes = getClipTimesFromSelection(view);
            if (clipTimes) {
              onClipSelectionRef.current(clipTimes.start, clipTimes.end, clipTimes.text);
              return true;
            }
          }

          const block = target.closest(".transcript-block");
          if (block) {
            if (!seekOnTextClick) return false;
            const start = parseFloat(
              block.getAttribute("data-start") || "0"
            );
            onSeek(start);
            return !editable; // In viewer: prevent default; in editor: allow editing
          }
          return false;
        },
      };

      viewConfig.dispatchTransaction = function (this: EditorView, tr: Transaction) {
        const newState = this.state.apply(tr);
        this.updateState(newState);
        // Anchor marks carry labels through an edit; adding them is not a user change.
        if (editable && tr.docChanged && !tr.getMeta(labelsPluginKey)) {
          setIsDirty(true);
        }
        // Sync context menu state only when it actually changes. Without this
        // shallow-compare, every timeupdate highlight dispatch (~4Hz during
        // playback) would call setState and re-render the parent, causing
        // perceptible lag on the transcript pane while media plays.
        const menuState = contextMenuPluginKey.getState(newState);
        if (menuState) {
          setContextMenuState((prev) => {
            if (
              prev.visible === menuState.visible &&
              prev.hasSelection === menuState.hasSelection &&
              prev.x === menuState.x &&
              prev.y === menuState.y &&
              prev.mediaLabelIds.join(" ") === menuState.mediaLabelIds.join(" ")
            ) {
              return prev;
            }
            return { ...menuState };
          });
        }
      };

      const view = new EditorView(editorRef.current, viewConfig);

      viewRef.current = view;
      setEditorError(null);
      onViewChangeRef.current?.(view);

      return () => {
        onViewChangeRef.current?.(null);
        view.destroy();
        viewRef.current = null;
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to initialize transcript editor";
      setEditorError(message);
      console.error("ProseMirror initialization failed:", err);
    }
  }, [activeDoc, onSeek, editable, editorRef]);

  // Sync clip mode and segments to ProseMirror plugin
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    setClipMode(view, isClipMode ?? false, clipSegments ?? []);
  }, [isClipMode, clipSegments]);

  // Update highlight when currentTime changes
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    updateHighlightTime(view, currentTime);

    if (autoScroll) {
      const activeBlock = editorRef.current?.querySelector(
        ".transcript-block--active"
      );
      if (activeBlock) {
        activeBlock.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [currentTime, autoScroll, editorRef]);

  // Update search query
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    pmSetSearchQuery(view, searchQuery, caseSensitive, useRegex, wholeWord);
    const info = getMatchCount(view);
    setMatchInfo(info);
  }, [searchQuery, caseSensitive, useRegex, wholeWord]);

  // Update speaker filter
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    setSpeakerFilter(view, filteredSpeakers);
  }, [filteredSpeakers]);

  // Recenter the active match after the decoration DOM updates, so each jump
  // lands the current match at a consistent spot under the sticky toolbar.
  const scrollCurrentMatchIntoView = useCallback(() => {
    requestAnimationFrame(() => {
      editorRef.current
        ?.querySelector(".transcript-search-match--current")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, [editorRef]);

  const handleNextMatch = useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    nextMatch(view);
    setMatchInfo(getMatchCount(view));
    scrollCurrentMatchIntoView();
  }, [scrollCurrentMatchIntoView]);

  const handlePrevMatch = useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    prevMatch(view);
    setMatchInfo(getMatchCount(view));
    scrollCurrentMatchIntoView();
  }, [scrollCurrentMatchIntoView]);

  const handleCopy = useCallback(
    (includeSpeakers: boolean, includeTimestamps: boolean, groupBySpeaker = false) => {
      const options = { includeSpeakers, includeTimestamps, groupBySpeaker };
      writeTextAndHtml(formatTranscriptAsText(segments, options), formatTranscriptAsHtml(segments, options)).catch(() => {
        // clipboard API may fail in insecure context
      });
    },
    [segments]
  );

  const handleSpeakerToggle = useCallback(
    (speakerId: string) => {
      setFilteredSpeakers((prev) => {
        const next = new Set(prev);
        if (next.has(speakerId)) {
          next.delete(speakerId);
        } else {
          next.add(speakerId);
        }
        if (next.size === speakers.length) return new Set();
        return next;
      });
    },
    [speakers.length]
  );

  const handleHideContextMenu = useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    pmHideContextMenu(view);
  }, []);

  return {
    viewRef,
    speakers,
    autoScroll,
    setAutoScroll,
    searchQuery,
    setSearchQuery,
    caseSensitive,
    setCaseSensitive,
    useRegex,
    setUseRegex,
    wholeWord,
    setWholeWord,
    matchInfo,
    handleNextMatch,
    handlePrevMatch,
    handleCopy,
    filteredSpeakers,
    handleSpeakerToggle,
    isDirty,
    setIsDirty,
    editorError,
    contextMenuState,
    hideContextMenu: handleHideContextMenu,
  };
}
