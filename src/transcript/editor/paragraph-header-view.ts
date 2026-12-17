import type {
  NodeView,
  EditorView,
  ViewMutationRecord,
} from "prosemirror-view";
import type { Node as PMNode } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { validateTimestampPair } from "../utils/entities";
import { formatDuration, formatTimecode, toSeconds as parseTimeToSeconds } from "../utils/time";
import { speakerDisplayName, speakerHue } from "../utils/speaker";

export interface ParagraphHeaderOptions {
  /** Show the play button beside the time fields in edit mode too. Default false. */
  playButtonWhileEditing?: boolean;
  /** A new time moves every sentence in proportion, and an unchanged field changes nothing. Without this the first sentence takes the whole time. Default false. */
  timesMoveWholeParagraph?: boolean;
  /** Shift+Tab in the start field goes back to the control before it. Without this it goes to the end field, so the keyboard cannot leave the two fields backwards. Default false. */
  shiftTabLeavesTimeFields?: boolean;
  /** Store a typed time as soon as the focus leaves both fields. Without this it waits 100 ms, and the time is lost when the paragraph is drawn again in that time. Default false. */
  storeTimesOnBlur?: boolean;
}

export interface ParagraphHeaderCallbacks {
  onSeek: (seconds: number) => void;
  onSpeakerClick?: (
    speakerName: string,
    speakerId: string,
    anchorRect: DOMRect,
    segmentIds: number[],
  ) => void;
  onCopyParagraph?: (text: string) => void;
  onAddToClip?: (start: number, end: number, text: string) => void;
  onParagraphDeleted?: () => void;
}

/** Display name for a paragraph's speaker (shared resolver, same as the chips). */
function resolveSpeakerName(node: PMNode): string {
  const attrs = node.attrs as {
    speaker?: { name?: string };
    speakerId?: string;
  };
  return speakerDisplayName(attrs.speakerId, attrs.speaker?.name);
}

function computeInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return ((words[0][0] ?? "") + (words[1][0] ?? "")).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

/** Create an SVG element from a literal string. */
function svgFromLiteral(svgString: string): SVGSVGElement {
  const template = document.createElement("template");
  template.innerHTML = svgString;
  return template.content.firstElementChild as SVGSVGElement;
}

const SCISSORS_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none"',
  ' stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
  '<circle cx="6" cy="6" r="3"></circle>',
  '<circle cx="6" cy="18" r="3"></circle>',
  '<line x1="20" y1="4" x2="8.12" y2="15.88"></line>',
  '<line x1="14.47" y1="14.48" x2="20" y2="20"></line>',
  '<line x1="8.12" y1="8.12" x2="12" y2="12"></line>',
  "</svg>",
].join("");

const COPY_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none"',
  ' stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
  '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>',
  '<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>',
  "</svg>",
].join("");

const CHECK_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none"',
  ' stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
  '<polyline points="20 6 9 17 4 12"></polyline>',
  "</svg>",
].join("");

const COPY_FAILED_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none"',
  ' stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
  '<line x1="18" y1="6" x2="6" y2="18"></line>',
  '<line x1="6" y1="6" x2="18" y2="18"></line>',
  "</svg>",
].join("");

const PLAY_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24"',
  ' fill="currentColor" aria-hidden="true">',
  '<path d="M8 5v14l11-7z"></path>',
  "</svg>",
].join("");

const TRASH_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none"',
  ' stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"',
  ' aria-hidden="true">',
  '<polyline points="3 6 5 6 21 6"></polyline>',
  '<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>',
  '<path d="M10 11v6"></path><path d="M14 11v6"></path>',
  '<path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>',
  "</svg>",
].join("");

const editableHeaders = new WeakMap<EditorView, Set<ParagraphHeaderNodeView>>();

/**
 * Store times that are typed but not stored yet. A field stores its time 100 ms after it loses focus, so call this
 * before reading the document to save it.
 * @returns False when a field holds a time that cannot be stored; that field shows the error.
 */
export function applyPendingTimes(view: EditorView): boolean {
  return [...(editableHeaders.get(view) ?? [])].map((header) => header.applyTimes()).every(Boolean);
}

export class ParagraphHeaderNodeView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private node: PMNode;
  private view: EditorView;
  private getPos: () => number | undefined;
  private isEditing: boolean;
  private nameEl!: HTMLSpanElement;
  private avatarEl!: HTMLSpanElement;
  private timeBtn?: HTMLButtonElement;
  private timeEditor!: HTMLDivElement;
  private startInput!: HTMLInputElement;
  private endInput!: HTMLInputElement;
  private errorEl!: HTMLDivElement;
  private deleteBtn!: HTMLButtonElement;
  /** True while the user is mid-edit in the timestamp inputs. */
  private isEditingTimestamp = false;
  /** Timer id for the 5-second error auto-hide. */
  private errorHideTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * Set to true when Enter triggers a save; cleared after 150ms (after the
   * 100ms blur-debounce window). Prevents saveOnBlur from firing a second
   * save for the same Enter keystroke — one save, one undo step, per Enter.
   */
  private saveInProgress = false;
  /** Raised by `applyTimes`, so a blur save that was already waiting does not store the same time again. */
  private appliedCount = 0;
  /** Timer id for reverting the copy button's success/failure icon. */
  private copyFeedbackTimer: ReturnType<typeof setTimeout> | null = null;
  /** Visually-hidden role="status" element announcing copy success/failure. */
  private copyStatusEl: HTMLSpanElement | null = null;

  /**
   * Swap the copy icon to a check (success) or X (failure) for 1.5s so the
   * click has visible feedback — clipboard writes produce no DOM change of
   * their own, which reads as a dead click. Also
   * mirrors the outcome to a visually-hidden status region for screen readers.
   */
  private showCopyFeedback(btn: HTMLButtonElement, ok: boolean): void {
    if (this.copyFeedbackTimer) clearTimeout(this.copyFeedbackTimer);
    btn.replaceChildren(svgFromLiteral(ok ? CHECK_SVG : COPY_FAILED_SVG));
    btn.classList.toggle("copy-feedback-success", ok);
    btn.classList.toggle("copy-feedback-error", !ok);
    btn.title = ok ? "Copied" : "Copy failed";
    if (this.copyStatusEl) this.copyStatusEl.textContent = ok ? "Copied" : "Copy failed";
    this.copyFeedbackTimer = setTimeout(() => {
      btn.replaceChildren(svgFromLiteral(COPY_SVG));
      btn.classList.remove("copy-feedback-success", "copy-feedback-error");
      btn.title = "Copy text";
      if (this.copyStatusEl) this.copyStatusEl.textContent = "";
      this.copyFeedbackTimer = null;
    }, 1500);
  }

  constructor(
    node: PMNode,
    view: EditorView,
    getPos: () => number | undefined,
    private getCallbacks: () => ParagraphHeaderCallbacks,
    isEditing: boolean,
    private options: ParagraphHeaderOptions = {},
  ) {
    this.node = node;
    this.view = view;
    this.getPos = getPos;
    this.isEditing = isEditing;
    if (isEditing) {
      const headers = editableHeaders.get(view) ?? new Set();
      editableHeaders.set(view, headers.add(this));
    }

    // Outer paragraph wrapper — mirrors schema.ts toDOM output so existing CSS
    // (border-left color by --speaker-hue, filter hiding, etc.) works.
    const wrapper = document.createElement("div");
    wrapper.className = "transcript-paragraph";
    this.applyDataAttrs(wrapper, node);
    this.dom = wrapper;

    // Header row — contenteditable=false so PM ignores it for selection
    const header = document.createElement("div");
    header.className = "transcript-paragraph-header";
    header.setAttribute("contenteditable", "false");

    const speakerSection = document.createElement("div");
    speakerSection.className = "transcript-paragraph-speaker";

    const avatar = document.createElement("span");
    avatar.className = "transcript-paragraph-avatar";
    this.avatarEl = avatar;

    const name = document.createElement("span");
    name.className = "transcript-paragraph-name";
    this.nameEl = name;

    name.addEventListener("mousedown", (e) => e.preventDefault());
    const handleSpeakerClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const attrs = this.node.attrs as { speakerId?: string };
      const speakerName = resolveSpeakerName(this.node);
      const anchorRect = (
        event.currentTarget as HTMLElement
      ).getBoundingClientRect();
      // Segment ids for this paragraph, so a rename can be limited to it
      // rather than every paragraph the speaker appears in.
      const segmentIds: number[] = [];
      this.node.descendants((child) => {
        if (child.type.name !== "transcript_block") return true;
        const id = Number(child.attrs.sentenceId);
        if (Number.isFinite(id)) segmentIds.push(id);
        return false;
      });
      this.getCallbacks().onSpeakerClick?.(
        speakerName,
        String(attrs.speakerId ?? ""),
        anchorRect,
        segmentIds,
      );
    };
    name.addEventListener("click", handleSpeakerClick);
    avatar.addEventListener("click", handleSpeakerClick);

    speakerSection.appendChild(avatar);
    speakerSection.appendChild(name);

    if (isEditing) {
      if (options.playButtonWhileEditing) this.buildPlayButton(speakerSection);
      this.buildEditModeControls(speakerSection);
    } else {
      this.buildPlayButton(speakerSection);
    }

    if (!isEditing) {
      const actions = document.createElement("div");
      actions.className = "transcript-paragraph-actions";

      const clipBtn = document.createElement("button");
      clipBtn.type = "button";
      clipBtn.className = "transcript-paragraph-action";
      clipBtn.setAttribute("aria-label", "Add paragraph to clip");
      clipBtn.title = "Add to clip";
      clipBtn.appendChild(svgFromLiteral(SCISSORS_SVG));
      clipBtn.addEventListener("mousedown", (e) => e.preventDefault());
      clipBtn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const onAddToClip = this.getCallbacks().onAddToClip;
        if (!onAddToClip) return;
        const start = Number(this.node.attrs?.start ?? 0) || 0;
        const end = Number(this.node.attrs?.end ?? 0) || 0;
        const text = this.node.textContent;
        onAddToClip(start, end, text);
      });

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "transcript-paragraph-action";
      copyBtn.setAttribute("aria-label", "Copy paragraph text");
      copyBtn.title = "Copy text";
      copyBtn.appendChild(svgFromLiteral(COPY_SVG));
      copyBtn.addEventListener("mousedown", (e) => e.preventDefault());
      copyBtn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const text = this.node.textContent;
        const onCopyParagraph = this.getCallbacks().onCopyParagraph;
        if (onCopyParagraph) {
          onCopyParagraph(text);
          this.showCopyFeedback(copyBtn, true);
        } else if (navigator.clipboard) {
          navigator.clipboard.writeText(text).then(
            () => this.showCopyFeedback(copyBtn, true),
            () => this.showCopyFeedback(copyBtn, false),
          );
        } else {
          this.showCopyFeedback(copyBtn, false);
        }
      });

      actions.appendChild(clipBtn);
      actions.appendChild(copyBtn);

      // Live region must exist before its first announcement or some screen readers skip it.
      const copyStatus = document.createElement("span");
      copyStatus.className = "sr-only";
      copyStatus.setAttribute("role", "status");
      actions.appendChild(copyStatus);
      this.copyStatusEl = copyStatus;
      header.appendChild(speakerSection);
      header.appendChild(actions);
    } else {
      header.appendChild(speakerSection);
    }

    const content = document.createElement("div");
    content.className = "transcript-paragraph-content";
    this.contentDOM = content;

    wrapper.appendChild(header);
    wrapper.appendChild(content);

    this.renderHeaderText(node);
  }

  /** Build the play-timestamp button. */
  private buildPlayButton(speakerSection: HTMLElement): void {
    const timeBtn = document.createElement("button");
    timeBtn.type = "button";
    timeBtn.className = "transcript-paragraph-play";
    this.timeBtn = timeBtn;
    timeBtn.addEventListener("mousedown", (e) => e.preventDefault());
    timeBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const start = Number(this.node.attrs?.start ?? 0) || 0;
      this.getCallbacks().onSeek(start);
    });
    speakerSection.appendChild(timeBtn);
  }

  /** Build the edit-mode timestamp inputs + delete button (Angular parity). */
  private buildEditModeControls(speakerSection: HTMLElement): void {
    const timeEditor = document.createElement("div");
    timeEditor.className = "transcript-time-editor";
    timeEditor.setAttribute("contenteditable", "false");
    timeEditor.setAttribute("data-pm-ignore", "true");
    this.timeEditor = timeEditor;

    const startInput = document.createElement("input");
    startInput.type = "text";
    startInput.className = "time-input";
    startInput.placeholder = "00:00:00.000";
    startInput.maxLength = 12;
    startInput.setAttribute("aria-label", "Start time");
    startInput.setAttribute("data-pm-ignore", "true");
    this.startInput = startInput;

    const separator = document.createElement("span");
    separator.className = "time-separator";
    separator.textContent = " \u2013 "; // en-dash

    const endInput = document.createElement("input");
    endInput.type = "text";
    endInput.className = "time-input";
    endInput.placeholder = "00:00:00.000";
    endInput.maxLength = 12;
    endInput.setAttribute("aria-label", "End time");
    endInput.setAttribute("data-pm-ignore", "true");
    this.endInput = endInput;

    const errorEl = document.createElement("div");
    errorEl.className = "time-editor-error";
    errorEl.setAttribute("role", "alert");
    errorEl.setAttribute("aria-live", "polite");
    errorEl.style.display = "none";
    this.errorEl = errorEl;

    timeEditor.appendChild(startInput);
    timeEditor.appendChild(separator);
    timeEditor.appendChild(endInput);
    timeEditor.appendChild(errorEl);

    for (const input of [startInput, endInput]) {
      input.addEventListener("mousedown", (e) => e.stopPropagation());
      input.addEventListener("keydown", (e) => e.stopPropagation());
      input.addEventListener("input", (e) => e.stopPropagation());
    }

    const onFocus = () => {
      this.isEditingTimestamp = true;
    };
    startInput.addEventListener("focus", onFocus);
    endInput.addEventListener("focus", onFocus);

    startInput.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Tab" && e.shiftKey && this.options.shiftTabLeavesTimeFields) return;
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        endInput.focus();
      }
    });
    endInput.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        // Guard: set saveInProgress so the blur-debounce that fires after
        // endInput.blur() does not dispatch a second save for the same edit
        // (one save, one undo step per Enter).
        this.saveInProgress = true;
        setTimeout(() => {
          this.saveInProgress = false;
        }, 150);
        this.saveTimestamp(startInput.value, endInput.value);
        endInput.blur();
      }
    });

    // Save on blur — 100ms debounce so tabbing start→end doesn't trigger save.
    // Skip when saveInProgress is set (Enter already saved).
    const saveOnBlur = (event: FocusEvent) => {
      if (this.options.storeTimesOnBlur) {
        // The field stays the active element when only the window loses focus.
        const isStillEditing = [event.relatedTarget, document.activeElement].some((el) => el === startInput || el === endInput);
        // Browsers also fire blur while ProseMirror is removing this paragraph, when nothing can be stored.
        const isInDocument = editableHeaders.get(this.view)?.has(this);
        if (isInDocument && !isStillEditing && !this.saveInProgress) this.applyTimes();
        return;
      }
      const { appliedCount } = this;
      setTimeout(() => {
        if (
          !this.saveInProgress &&
          appliedCount === this.appliedCount &&
          document.activeElement !== startInput &&
          document.activeElement !== endInput
        ) {
          this.saveTimestamp(startInput.value, endInput.value);
        }
      }, 100);
    };
    startInput.addEventListener("blur", saveOnBlur);
    endInput.addEventListener("blur", saveOnBlur);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "transcript-delete-btn";
    deleteBtn.setAttribute("aria-label", "Delete paragraph (undoable)");
    deleteBtn.appendChild(svgFromLiteral(TRASH_SVG));
    deleteBtn.addEventListener("mousedown", (e) => e.preventDefault());
    deleteBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.deleteParagraph();
    });
    this.deleteBtn = deleteBtn;

    speakerSection.appendChild(timeEditor);
    speakerSection.appendChild(deleteBtn);
  }

  /** Store the typed times now; does nothing when the fields show the stored ones. False when they cannot be stored. */
  applyTimes(): boolean {
    const shown = () => [this.node.attrs.start, this.node.attrs.end].map((time) => formatTimecode(Number(time) || 0));
    const [start, end] = shown();
    if (this.startInput.value === start && this.endInput.value === end) return true;
    this.appliedCount++;
    if (!this.saveTimestamp(this.startInput.value, this.endInput.value)) return false;
    [this.startInput.value, this.endInput.value] = shown();
    return true;
  }

  /**
   * Save the edited timestamp. Called on blur (debounced) and on Enter in the
   * end-time input. Proportionally re-times child sentences and word marks in
   * the same transaction so playback positions stay coherent.
   * Returns false when the time could not be stored.
   */
  private saveTimestamp(startTimeStr: string, endTimeStr: string): boolean {
    // Explicit format guard (call-site only — parseTimeToSeconds has other callers
    // that rely on its `|| 0` fallback for bare numbers and must not be changed).
    // Accepts: H:MM:SS(.mmm), H:MM:SS, MM:SS, or a plain non-negative number.
    const TIME_FORMAT_RE =
      /^\d+:\d{2}:\d{2}(\.\d+)?$|^\d+:\d{2}(\.\d+)?$|^\d+(\.\d+)?$/;
    if (
      !TIME_FORMAT_RE.test(startTimeStr.trim()) ||
      !TIME_FORMAT_RE.test(endTimeStr.trim())
    ) {
      this.showError("Invalid time format. Use HH:MM:SS or MM:SS");
      return false;
    }

    const startInSec = parseTimeToSeconds(startTimeStr);
    const endInSec = parseTimeToSeconds(endTimeStr);

    // parseTimeToSeconds can return NaN for malformed strings; validateTimestampPair does not accept NaN
    if (isNaN(startInSec) || isNaN(endInSec)) {
      this.showError("Invalid time format. Use HH:MM:SS or HH:MM:SS.mmm");
      return false;
    }

    if (!validateTimestampPair(startInSec, endInSec)) {
      this.showError("Start time must be before end time");
      return false;
    }

    this.hideError();

    // getPos() can return undefined after a destroy; posAtDOM is the fallback.
    let containerPos: number | undefined;
    try {
      containerPos = this.getPos();
    } catch {
      containerPos = undefined;
    }
    if (typeof containerPos !== "number") {
      try {
        const fallback = this.view.posAtDOM(this.dom, 0);
        if (typeof fallback === "number") containerPos = fallback;
      } catch {
        containerPos = undefined;
      }
    }
    if (typeof containerPos !== "number" || containerPos < 0) return false;

    const blockPos = containerPos + 1;
    const blockNode = this.view.state.doc.nodeAt(blockPos);

    // Guard: fails loudly if the single-block-per-container invariant is ever
    // violated by a future schema change rather than silently corrupting data.
    if (!blockNode || blockNode.type.name !== "transcript_block") {
      console.error(
        "[saveTimestamp] invariant violated: no transcript_block at pos",
        blockPos,
      );
      return false;
    }

    const tr = this.view.state.tr;
    if (this.options.timesMoveWholeParagraph) {
      const { start, end } = this.node.attrs;
      // The fields round to milliseconds, so an unedited one must not replace the exact time
      const keepExact = (old: unknown, typed: number) =>
        formatTimecode(Number(old) || 0) === formatTimecode(typed) ? Number(old) || 0 : typed;
      const newStart = keepExact(start, startInSec);
      const newEnd = keepExact(end, endInSec);
      if (newStart === (Number(start) || 0) && newEnd === (Number(end) || 0)) return true;
      this.retimeParagraph(tr, containerPos, newStart, newEnd);
    } else {
      // Undo groups edits by the first and last step, so the paragraph goes between its block and the sentences
      this.setBlockTime(tr, blockPos, blockNode, startInSec, endInSec);
      tr.setNodeMarkup(containerPos, null, {
        ...this.node.attrs,
        start: startInSec,
        end: endInSec,
      });
      this.retimeSentences(tr, blockPos, blockNode, startInSec, endInSec);
    }

    this.view.dispatch(tr);
    return true;
  }

  /** Stretch every block from the paragraph's old time onto its new one. */
  private retimeParagraph(tr: Transaction, containerPos: number, start: number, end: number): void {
    const seconds = (value: unknown) => Number(value) || 0;
    const blocks: { node: PMNode; offset: number; from: number; to: number }[] = [];
    this.node.forEach((node, offset) => {
      const { startInSec, startTime, endInSec, endTime } = node.attrs;
      blocks.push({ node, offset, from: seconds(startInSec ?? startTime), to: seconds(endInSec ?? endTime) });
    });
    const oldStart = Math.min(...blocks.map(({ from }) => from));
    const oldDuration = Math.max(...blocks.map(({ to }) => to)) - oldStart;
    const duration = end - start;

    blocks.forEach(({ node, offset, from, to }, index) => {
      // Blocks without usable times share the new time evenly
      const place = (time: number, share: number) =>
        start + (oldDuration > 0 ? (time - oldStart) / oldDuration : share / blocks.length) * duration;
      const blockPos = containerPos + 1 + offset;
      const blockStart = place(from, index);
      const blockEnd = place(to, index + 1);
      this.setBlockTime(tr, blockPos, node, blockStart, blockEnd);
      this.retimeSentences(tr, blockPos, node, blockStart, blockEnd);
    });
    tr.setNodeMarkup(containerPos, null, { ...this.node.attrs, start, end });
  }

  private setBlockTime(tr: Transaction, blockPos: number, blockNode: PMNode, startInSec: number, endInSec: number): void {
    tr.setNodeMarkup(blockPos, null, {
      ...blockNode.attrs,
      startInSec,
      endInSec,
      startTime: startInSec,
      endTime: endInSec,
    });
  }

  /** Move a block's sentences and words onto its new time in proportion. */
  private retimeSentences(
    tr: Transaction,
    blockPos: number,
    blockNode: PMNode,
    startInSec: number,
    endInSec: number,
  ): void {
    const oldStartInSec: number =
      blockNode.attrs.startInSec ?? blockNode.attrs.startTime ?? 0;
    const oldEndInSec: number =
      blockNode.attrs.endInSec ?? blockNode.attrs.endTime ?? 0;
    const oldBlockDuration = oldEndInSec - oldStartInSec;
    const newBlockDuration = endInSec - startInSec;

    // Count sentences for the zero-duration even-distribution branch.
    let sentenceCount = 0;
    blockNode.forEach((n) => {
      if (n.type.name === "sentence") sentenceCount++;
    });
    let sentenceIndex = 0;

    // Ratio denominator: only apply the 1e-6 floor on the normal ratio path.
    // The zero-duration branch distributes evenly without the floor.
    const effectiveOldBlockDuration =
      oldBlockDuration > 0 ? Math.max(oldBlockDuration, 1e-6) : 0;

    blockNode.forEach((sentenceNode, sentenceOffset) => {
      if (sentenceNode.type.name !== "sentence") return;

      const oldSentenceStart: number =
        sentenceNode.attrs.startInSec ?? sentenceNode.attrs.startTime ?? 0;
      const oldSentenceEnd: number =
        sentenceNode.attrs.endInSec ?? sentenceNode.attrs.endTime ?? 0;

      let newSentenceStart: number;
      let newSentenceEnd: number;

      if (newBlockDuration <= 0) {
        newSentenceStart = startInSec;
        newSentenceEnd = endInSec;
      } else if (oldBlockDuration === 0) {
        // Zero-duration old block: distribute child sentences evenly by index.
        const sliceSize = newBlockDuration / Math.max(sentenceCount, 1);
        newSentenceStart = startInSec + sentenceIndex * sliceSize;
        newSentenceEnd = newSentenceStart + sliceSize;
      } else {
        const startRatio =
          (oldSentenceStart - oldStartInSec) / effectiveOldBlockDuration;
        const endRatio =
          (oldSentenceEnd - oldStartInSec) / effectiveOldBlockDuration;
        newSentenceStart = startInSec + startRatio * newBlockDuration;
        newSentenceEnd = startInSec + endRatio * newBlockDuration;
      }

      sentenceIndex++;

      const sentencePos = blockPos + sentenceOffset + 1;
      tr.setNodeMarkup(sentencePos, null, {
        ...sentenceNode.attrs,
        startInSec: newSentenceStart,
        endInSec: newSentenceEnd,
        startTime: newSentenceStart,
        endTime: newSentenceEnd,
      });

      const oldSentenceDuration = Math.max(
        oldSentenceEnd - oldSentenceStart,
        1e-6,
      );
      const newSentenceDuration = newSentenceEnd - newSentenceStart;

      sentenceNode.descendants((child, childPos) => {
        if (!child.isText) return true;
        if (!child.marks || child.marks.length === 0) return true;

        for (const mark of child.marks) {
          if (mark.type.name !== "word") continue;

          const wordStart: number = mark.attrs.startInSec ?? oldSentenceStart;
          const wordEnd: number = mark.attrs.endInSec ?? oldSentenceEnd;
          const relStart = (wordStart - oldSentenceStart) / oldSentenceDuration;
          const relEnd = (wordEnd - oldSentenceStart) / oldSentenceDuration;
          const adjustedStart =
            newSentenceStart + relStart * newSentenceDuration;
          const adjustedEnd = newSentenceStart + relEnd * newSentenceDuration;

          const from = sentencePos + childPos + 1;
          const to = from + child.nodeSize;
          tr.removeMark(from, to, mark.type);
          tr.addMark(
            from,
            to,
            mark.type.create({
              ...mark.attrs,
              startInSec: adjustedStart,
              endInSec: adjustedEnd,
            }),
          );
        }

        return true;
      });
    });
  }

  /**
   * Delete the entire `paragraph_container` from the document.
   * Guards on `typeof containerPos !== "number"` before dispatching.
   */
  private deleteParagraph(): void {
    let containerPos: number | undefined;
    try {
      containerPos = this.getPos();
    } catch {
      containerPos = undefined;
    }
    if (typeof containerPos !== "number") {
      try {
        const fallback = this.view.posAtDOM(this.dom, 0);
        if (typeof fallback === "number") containerPos = fallback;
      } catch {
        containerPos = undefined;
      }
    }

    if (typeof containerPos !== "number" || containerPos < 0) return;

    const tr = this.view.state.tr;
    tr.delete(containerPos, containerPos + this.node.nodeSize);
    this.view.dispatch(tr);
    this.getCallbacks().onParagraphDeleted?.();
  }

  /**
   * Show a validation error in the `.time-editor-error` element.
   * Auto-hides after 5 seconds. Adds `.time-input-error` to both inputs.
   */
  private showError(message: string): void {
    if (this.errorHideTimer !== null) {
      clearTimeout(this.errorHideTimer);
      this.errorHideTimer = null;
    }
    this.errorEl.textContent = message;
    this.errorEl.style.display = "block";
    this.startInput.classList.add("time-input-error");
    this.endInput.classList.add("time-input-error");
    this.isEditingTimestamp = true;

    this.errorHideTimer = setTimeout(() => {
      this.hideError();
      this.isEditingTimestamp = false;
      this.errorHideTimer = null;
    }, 5000);
  }

  /** Hide the error element and remove `.time-input-error` from inputs. */
  private hideError(): void {
    if (this.errorHideTimer !== null) {
      clearTimeout(this.errorHideTimer);
      this.errorHideTimer = null;
    }
    this.errorEl.style.display = "none";
    if (this.startInput) this.startInput.classList.remove("time-input-error");
    if (this.endInput) this.endInput.classList.remove("time-input-error");
  }

  /**
   * Sync data-* attrs and the speaker hue onto the wrapper. `--speaker-hue` is
   * keyed off speaker identity so a speaker keeps one color wherever they appear
   * (drives the avatar/border colors in transcript.css).
   */
  private applyDataAttrs(el: HTMLElement, node: PMNode) {
    const attrs = node.attrs as {
      speakerId?: string;
      paragraphId?: number | string;
      start?: number | string;
      end?: number | string;
    };
    const speakerName = resolveSpeakerName(node);
    const speakerKey = String(attrs.speakerId ?? "").trim() || speakerName;
    el.style.setProperty("--speaker-hue", String(speakerHue(speakerKey)));
    const initials = computeInitials(speakerName);
    el.setAttribute("data-para-speaker-id", String(attrs.speakerId ?? ""));
    el.setAttribute("data-para-speaker-name", speakerName);
    el.setAttribute("data-para-id", String(attrs.paragraphId ?? ""));
    el.setAttribute("data-para-start", String(attrs.start ?? 0));
    el.setAttribute("data-para-end", String(attrs.end ?? 0));
    el.setAttribute("data-speaker-initials", initials);
  }

  /** Populate header inner text (avatar initials, name, timestamp label). */
  private renderHeaderText(node: PMNode) {
    const name = resolveSpeakerName(node);
    const initials = computeInitials(name);
    this.avatarEl.textContent = initials;
    this.nameEl.textContent = name;

    if (this.isEditing) {
      const startInSec = Number(node.attrs?.start ?? 0) || 0;
      const endInSec = Number(node.attrs?.end ?? 0) || 0;
      // Skip update while the input has focus to avoid clobbering mid-type values
      if (document.activeElement !== this.startInput) {
        this.startInput.value = formatTimecode(startInSec);
      }
      if (document.activeElement !== this.endInput) {
        this.endInput.value = formatTimecode(endInSec);
      }
    }
    this.renderPlayButton(node);
  }

  /** Icon and time, or the icon alone in edit mode, where the time fields already show the time. */
  private renderPlayButton(node: PMNode) {
    if (!this.timeBtn) return;
    const start = Number(node.attrs?.start ?? 0) || 0;
    const formatted = formatDuration(start);
    this.timeBtn.setAttribute("data-start", String(start));
    this.timeBtn.setAttribute("aria-label", `Play from ${formatted}`);
    this.timeBtn.replaceChildren(svgFromLiteral(PLAY_SVG));
    if (this.isEditing) return;
    const timeSpan = document.createElement("span");
    timeSpan.className = "transcript-paragraph-play-time";
    timeSpan.textContent = formatted;
    this.timeBtn.appendChild(timeSpan);
  }

  /**
   * Called by ProseMirror when the node updates in place. Returning true keeps
   * the NodeView; returning false forces a rebuild. We handle in-place updates
   * so decorations (highlight, clip selection) don't thrash the header DOM.
   *
   * `isEditingTimestamp` 3-branch state machine:
   *   (a) input focused + isEditingTimestamp + timestamps changed → refresh inputs, clear flag
   *   (b) input focused + no timestamp change → skip DOM re-render, refresh this.node only
   *   (c) no input focused → normal re-render
   */
  update(node: PMNode): boolean {
    if (node.type.name !== this.node.type.name) return false;

    if (this.isEditing) {
      const activeEl = document.activeElement;
      const inputFocused =
        activeEl === this.startInput || activeEl === this.endInput;

      if (inputFocused) {
        if (this.isEditingTimestamp) {
          const oldStart = Number(this.node.attrs?.start ?? 0);
          const newStart = Number(node.attrs?.start ?? 0);
          const oldEnd = Number(this.node.attrs?.end ?? 0);
          const newEnd = Number(node.attrs?.end ?? 0);
          const timestampsChanged = oldStart !== newStart || oldEnd !== newEnd;

          if (timestampsChanged) {
            if (document.activeElement !== this.startInput) {
              this.startInput.value = formatTimecode(newStart);
            }
            if (document.activeElement !== this.endInput) {
              this.endInput.value = formatTimecode(newEnd);
            }
            this.isEditingTimestamp = false;
          }
        }
        this.node = node;
        this.applyDataAttrs(this.dom, node);
        this.renderPlayButton(node);
        return true;
      }
    }

    this.node = node;
    this.applyDataAttrs(this.dom, node);
    this.renderHeaderText(node);
    return true;
  }

  destroy(): void {
    if (this.copyFeedbackTimer) clearTimeout(this.copyFeedbackTimer);
    editableHeaders.get(this.view)?.delete(this);
  }

  /** Keep header DOM out of PM's mutation handling. */
  ignoreMutation(mutation: ViewMutationRecord): boolean {
    if (!this.contentDOM.contains(mutation.target)) return true;
    return false;
  }

  /**
   * Block PM events when the event originates inside `.transcript-time-editor`.
   * Only intercepts timestamp-editor events; all other NodeView events fall through.
   */
  stopEvent(event: Event): boolean {
    const target = event.target;
    // stopEvent receives every PM event; target may be a non-Element (document, text node).
    if (!(target instanceof Element)) return false;
    return target.closest(".transcript-time-editor") !== null;
  }
}

/**
 * Factory returning the `nodeViews` map for EditorView config.
 *
 * `getCallbacks()` is read on every constructor invocation so the same view
 * can be wired to the latest callback refs without recreating the editor.
 *
 * @param getCallbacks - Returns the current callback set (onSeek, onSpeakerClick, etc.)
 * @param isEditing - Whether the transcript is in edit mode. Captured at EditorView
 *   construction time; the EditorView is recreated when `editable` changes, so this
 *   stays consistent.
 * @param options - Extra header controls, off by default
 */
export function createTranscriptNodeViews(
  getCallbacks: () => ParagraphHeaderCallbacks,
  isEditing: boolean = false,
  options: ParagraphHeaderOptions = {},
) {
  return {
    // Trailing decorations/innerDecorations args are unused but required by the NodeViewConstructor signature.
    paragraph_container: (
      node: PMNode,
      view: EditorView,
      getPos: () => number | undefined,
      _decorations: readonly unknown[],
      _innerDecorations: unknown,
    ) =>
      new ParagraphHeaderNodeView(node, view, getPos, getCallbacks, isEditing, options),
  };
}
