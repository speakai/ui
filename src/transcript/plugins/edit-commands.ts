/**
 * ProseMirror plugin for transcript-specific editing commands.
 *
 * Commands:
 * - Mod-j          → merge current paragraph_container with previous (unconditional)
 * - Mod-Shift-d    → duplicate current paragraph_container, place after, move cursor
 * - Backspace      → merge sentence/paragraph at sentence boundary
 * - Delete         → at the end of a sentence, merge the next sentence or paragraph into it
 * - Enter          → split sentence at cursor, creating a new paragraph_container
 * - Tab            → jump cursor to next sentence
 *
 * Schema hierarchy: doc > paragraph_container > transcript_block > sentence > text*
 */

import { Plugin, TextSelection } from "prosemirror-state";
import type { EditorState, Transaction } from "prosemirror-state";
import type { Slice } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { validateTimestampPair, splitTextNodesWithMarks } from "../utils/entities";
import { maxParagraphId, maxSentenceId, parseNumericId } from "../utils/ids";
import { stripAnchorMarks } from "./labels";
import { NO_SPACE_SCRIPT } from "../utils/scripts";

// ── Helpers ───────────────────────────────────────────────────────

const seconds = (value: unknown) => Number(value) || 0;

function isMod(event: KeyboardEvent) {
  return event.metaKey || event.ctrlKey;
}

/**
 * Walk up the resolve path to find a node of the given type name.
 * Returns { node, pos, depth } or null.
 */
function findAncestorOfType(
  state: EditorState,
  typeName: string
): { node: import("prosemirror-model").Node; pos: number; depth: number } | null {
  const { $from } = state.selection;
  for (let d = $from.depth; d >= 0; d--) {
    const node = $from.node(d);
    if (node.type.name === typeName) {
      return { node, pos: $from.before(d), depth: d };
    }
  }
  return null;
}

type PMNode = import("prosemirror-model").Node;

/** The blocks with the kept paragraph's speaker on every block, sentence and word. */
function withSpeakerOf(kept: PMNode, blocks: readonly PMNode[]): PMNode[] {
  const { speakerId, speaker } = kept.attrs;
  return blocks.map((block) => {
    const sentences: PMNode[] = [];
    block.forEach((sentence) => {
      const content: PMNode[] = [];
      sentence.forEach((child) => {
        const marks = child.marks.map((mark) =>
          mark.type.name === "word" ? mark.type.create({ ...mark.attrs, speakerId }) : mark
        );
        content.push(child.mark(marks));
      });
      sentences.push(sentence.type.create({ ...sentence.attrs, speakerId }, content, sentence.marks));
    });
    return block.type.create({ ...block.attrs, speakerId, speaker }, sentences, block.marks);
  });
}

const sameSpeaker = (a: PMNode, b: PMNode) => String(a.attrs.speakerId ?? "") === String(b.attrs.speakerId ?? "");


function needsJoinSpace(before: string, after: string): boolean {
  const edges = before.slice(-1) + after.slice(0, 1);
  return before !== "" && after !== "" && !/\s/.test(edges) && !NO_SPACE_SCRIPT.test(edges);
}

/** Two joined sentences or blocks take the lowest start and the highest end, so the end is never before the start. */
function joinedTimes(first: PMNode, second: PMNode): [start: number, end: number] {
  const time = (node: PMNode, name: "start" | "end") => seconds(node.attrs[`${name}InSec`] ?? node.attrs[`${name}Time`]);
  return [Math.min(time(first, "start"), time(second, "start")), Math.max(time(first, "end"), time(second, "end"))];
}

/** A join keeps a sentence without length, but not times that cannot be read. */
const canJoin = (start: number, end: number) => Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end >= start;

// ── Commands ──────────────────────────────────────────────────────

/** Merge current paragraph_container into the previous one (unconditional). */
function mergeParagraphsCommand(
  state: EditorState,
  dispatch?: (tr: Transaction) => void
): boolean {
  const current = findAncestorOfType(state, "paragraph_container");
  if (!current) return false;

  // Find the node just before the current paragraph_container
  const { doc } = state;
  const prevEnd = current.pos;
  if (prevEnd === 0) return false;

  // Resolve position just before current paragraph_container
  const $prevEnd = doc.resolve(prevEnd - 1);
  let prevDepth = $prevEnd.depth;
  while (prevDepth > 0 && $prevEnd.node(prevDepth).type.name !== "paragraph_container") {
    prevDepth--;
  }
  const prevNode = $prevEnd.node(prevDepth);
  if (prevNode.type.name !== "paragraph_container") return false;

  // Mod-j merges unconditionally (Angular parity); merged paragraph
  // keeps the previous paragraph's speaker attrs.
  if (!dispatch) return true;

  const prevPos = $prevEnd.before(prevDepth);

  // Collect all transcript_block children from current paragraph_container
  const tr = state.tr;
  const insertPos = prevPos + prevNode.nodeSize - 1; // inside prevNode, before closing

  let children: import("prosemirror-model").Node[] = [];
  current.node.forEach((child) => children.push(child));
  // The joined paragraph takes the speaker of the one above, on its sentences and words too.
  if (!sameSpeaker(prevNode, current.node)) children = withSpeakerOf(prevNode, children);

  tr.delete(current.pos, current.pos + current.node.nodeSize);

  let offset = 0;
  for (const child of children) {
    tr.insert(insertPos + offset, child);
    offset += child.nodeSize;
  }

  // Recompute the previous paragraph_container's start/end attrs. The transplant ran
  // tr.delete + tr.insert which shifts positions — re-map before setNodeMarkup.
  const mappedPrevPos = tr.mapping.map(prevPos);
  const updatedPrevNode = tr.doc.nodeAt(mappedPrevPos);
  if (updatedPrevNode && updatedPrevNode.type.name === "paragraph_container") {
    let blockStart: number | null = null;
    let blockEnd: number | null = null;
    updatedPrevNode.forEach((block) => {
      const bStart = typeof block.attrs.startInSec === "number" ? block.attrs.startInSec : parseFloat(block.attrs.startInSec || "0");
      const bEnd = typeof block.attrs.endInSec === "number" ? block.attrs.endInSec : parseFloat(block.attrs.endInSec || "0");
      if (blockStart === null || bStart < blockStart) blockStart = bStart;
      if (blockEnd === null || bEnd > blockEnd) blockEnd = bEnd;
    });
    if (blockStart !== null && blockEnd !== null) {
      tr.setNodeMarkup(mappedPrevPos, undefined, {
        ...updatedPrevNode.attrs,
        start: blockStart,
        end: blockEnd,
      });
    }
  }

  dispatch(tr.scrollIntoView());
  return true;
}

function cloneParagraphWithNewIds(
  paragraph: import("prosemirror-model").Node,
  doc: import("prosemirror-model").Node
): import("prosemirror-model").Node {
  let nextSegmentId = maxSentenceId(doc) + 1;
  const remapped = new Map<number, number>();
  const mintFor = (oldValue: unknown): number => {
    const oldId = parseNumericId(oldValue);
    if (oldId === null) return nextSegmentId++;
    const existing = remapped.get(oldId);
    if (existing !== undefined) return existing;
    const minted = nextSegmentId++;
    remapped.set(oldId, minted);
    return minted;
  };

  const newParagraphId = maxParagraphId(doc) + 1;
  const blocks: import("prosemirror-model").Node[] = [];
  paragraph.forEach((block) => {
    const blockId = mintFor(block.attrs.sentenceId);
    const sentences: import("prosemirror-model").Node[] = [];
    block.forEach((sentence) => {
      sentences.push(
        sentence.type.create(
          { ...sentence.attrs, sentenceId: String(mintFor(sentence.attrs.sentenceId)) },
          // The copy is new text, so it must not carry the original passage's label anchors
          stripAnchorMarks(sentence.content, sentence.type.schema.marks.anchor),
          sentence.marks
        )
      );
    });
    blocks.push(
      block.type.create(
        { ...block.attrs, paragraphId: newParagraphId, sentenceId: blockId },
        sentences,
        block.marks
      )
    );
  });
  return paragraph.type.create({ ...paragraph.attrs, paragraphId: newParagraphId }, blocks, paragraph.marks);
}

/** Duplicate the current paragraph_container and insert it after, moving cursor into the copy. */
export function duplicateParagraphCommand(
  state: EditorState,
  dispatch?: (tr: Transaction) => void
): boolean {
  const current = findAncestorOfType(state, "paragraph_container");
  if (!current) return false;

  if (!dispatch) return true;

  const copy = cloneParagraphWithNewIds(current.node, state.doc);
  const insertAt = current.pos + current.node.nodeSize;

  const tr = state.tr.insert(insertAt, copy);

  // Place cursor at the start of the new paragraph_container
  const newPos = insertAt + 2; // skip outer node + first transcript_block open tag
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(newPos, tr.doc.content.size - 1))));

  dispatch(tr.scrollIntoView());
  return true;
}

/**
 * Handle Backspace at a sentence boundary — merges sentences/paragraphs preserving word marks.
 *
 * Port of Angular enhancedKeymap Backspace (transcript-editor.service.ts:604-821).
 * Two cases:
 *   Case 1, sentenceIndexInBlock > 0: merge with previous sibling sentence in same block.
 *   Case 2, sentenceIndexInBlock === 0: merge first sentence of block into the last sentence of the
 *             block before it in the same paragraph, or, for the first block, of the paragraph above.
 *
 * view.editable is checked at the call site in handleKeyDown.
 */
export function handleBackspaceKey(
  state: EditorState,
  dispatch?: (tr: Transaction) => void
): boolean {
  const { selection, schema } = state;

  // Pre-dispatch guard 1: non-empty selection → defer to baseKeymap.
  if (!selection.empty) return false;

  const { $from } = selection;

  // Pre-dispatch guard 2: only merge at the true start of a sentence. parentOffset
  // is an offset into the parent's content, so 1 is already past the first
  // character and must delete it rather than merge paragraphs.
  if (!($from.parent.type.name === "sentence" && $from.parentOffset === 0)) return false;

  // Resolve sentence, block, paragraph nodes and positions.
  let sentenceNode: import("prosemirror-model").Node | null = null;
  let sentencePos: number | null = null;
  let blockNode: import("prosemirror-model").Node | null = null;
  let paragraphNode: import("prosemirror-model").Node | null = null;
  let paragraphPos: number | null = null;

  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === "sentence" && !sentenceNode) {
      sentenceNode = node;
      sentencePos = $from.before(depth);
    } else if (node.type.name === "transcript_block" && !blockNode) {
      blockNode = node;
    } else if (node.type.name === "paragraph_container" && !paragraphNode) {
      paragraphNode = node;
      paragraphPos = $from.before(depth);
    }
  }

  // Pre-dispatch guard 3: sentencePos === 0 means the sentence opens at doc position 0 — nothing to merge into.
  if (!sentenceNode || sentencePos === null || sentencePos === 0) return false;
  if (!blockNode || !paragraphNode || paragraphPos === null) return false;

  const $sentencePos = state.doc.resolve(sentencePos);
  const parentBlock = $sentencePos.parent;
  const sentenceIndexInBlock = $sentencePos.index();
  const cursorBlockIndex = $sentencePos.index($sentencePos.depth - 1);
  // Before a later sentence of a paragraph, the sentence before it is joined, not the paragraph above.
  const staysInParagraph = cursorBlockIndex > 0;

  // For Case 2 (first sentence in block), check that a previous paragraph exists.
  // This check is surfaced before dispatch so probes also return false correctly.
  if (sentenceIndexInBlock === 0 && !staysInParagraph) {
    if (paragraphPos === 0) return false;
    const $paragraphPosCheck = state.doc.resolve(paragraphPos);
    if ($paragraphPosCheck.index() === 0) return false;
  }

  if (dispatch) {
    const tr = state.tr;
    const joinedText = sentenceNode.textContent;
    // A space between the two joined sentences, unless there is one or the script uses none.
    const joinSpace = (previous: PMNode) =>
      needsJoinSpace(previous.textContent, joinedText) ? [schema.text(" ")] : [];

    // Case 1: merge with previous sentence in the same block.
    if (sentenceIndexInBlock > 0) {
      const prevSentenceNode = parentBlock.child(sentenceIndexInBlock - 1);
      const prevSentencePos = sentencePos - prevSentenceNode.nodeSize;

      const [mergedStartTime, mergedEndTime] = joinedTimes(prevSentenceNode, sentenceNode);

      if (!canJoin(mergedStartTime, mergedEndTime)) {
        // invalid timestamps — claim the key, no-op (do not let baseKeymap merge unchecked)
        return true;
      }

      const prevTextNodes = splitTextNodesWithMarks(
        prevSentenceNode,
        0,
        prevSentenceNode.textContent.length,
        schema,
      );
      const currentTextNodes = splitTextNodesWithMarks(
        sentenceNode,
        0,
        sentenceNode.textContent.length,
        schema,
      );

      const mergedSentenceNode = schema.node(
        "sentence",
        { ...prevSentenceNode.attrs, startInSec: mergedStartTime, endInSec: mergedEndTime },
        [...prevTextNodes, ...joinSpace(prevSentenceNode), ...currentTextNodes],
      );

      const replaceStart = prevSentencePos;
      const replaceEnd = sentencePos + sentenceNode.nodeSize;

      if (replaceStart < 0 || replaceEnd > tr.doc.content.size) {
        console.error("[Backspace] Case 1: position out of bounds", { replaceStart, replaceEnd });
        return false;
      }

      try {
        tr.replaceWith(replaceStart, replaceEnd, mergedSentenceNode);
        // Cursor at junction: start of merged sentence + prev text length.
        const cursorPos = prevSentencePos + prevSentenceNode.textContent.length + 1;
        const clampedCursor = Math.min(cursorPos, tr.doc.content.size);
        tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, clampedCursor))));
        dispatch(tr.scrollIntoView());
      } catch (e) {
        console.error("[Backspace] Case 1 dispatch error", e);
      }

      return true;
    }

    // Case 2: the pre-dispatch guard already verified that there is a block or paragraph to merge into.
    const prevParagraphNode = staysInParagraph ? paragraphNode : state.doc.resolve(paragraphPos).nodeBefore!;
    const prevParagraphPos = staysInParagraph ? paragraphPos : paragraphPos - prevParagraphNode.nodeSize;

    // Get the last block and last sentence ahead of the cursor's block.
    const prevBlockIndex = (staysInParagraph ? cursorBlockIndex : prevParagraphNode.childCount) - 1;
    const prevBlock = prevParagraphNode.child(prevBlockIndex);
    const lastSentenceInPrevBlock = prevBlock.child(prevBlock.childCount - 1);

    const [mergedStartTime, mergedEndTime] = joinedTimes(lastSentenceInPrevBlock, sentenceNode);

    if (!canJoin(mergedStartTime, mergedEndTime)) {
      // invalid timestamps — claim the key, no-op (do not let baseKeymap merge unchecked)
      return true;
    }

    const prevTextNodes = splitTextNodesWithMarks(
      lastSentenceInPrevBlock,
      0,
      lastSentenceInPrevBlock.textContent.length,
      schema,
    );
    const currentTextNodes = splitTextNodesWithMarks(
      sentenceNode,
      0,
      sentenceNode.textContent.length,
      schema,
    );

    const mergedSentenceNode = schema.node(
      "sentence",
      { ...lastSentenceInPrevBlock.attrs, startInSec: mergedStartTime, endInSec: mergedEndTime },
      [...prevTextNodes, ...joinSpace(lastSentenceInPrevBlock), ...currentTextNodes],
    );

    // Rebuild the previous block: [its sentences except last] + merged + current block's
    // remaining sentences (sentences after the first in the current block).
    const newBlockSentences: import("prosemirror-model").Node[] = [];
    for (let i = 0; i < prevBlock.childCount - 1; i++) {
      newBlockSentences.push(prevBlock.child(i));
    }
    newBlockSentences.push(mergedSentenceNode);
    for (let i = 1; i < parentBlock.childCount; i++) {
      newBlockSentences.push(parentBlock.child(i));
    }

    const feedback = [prevBlock.attrs.feedback, parentBlock.attrs.feedback].filter(Boolean).join("\n") || prevBlock.attrs.feedback;
    const newBlock = schema.node("transcript_block", { ...prevBlock.attrs, feedback }, newBlockSentences);

    // The replace range below spans both paragraphs in full, so every block that
    // is not part of the merge has to be carried over — only the previous
    // paragraph's last block and the cursor's block are consumed by it.
    const blocksBeforeMerge: import("prosemirror-model").Node[] = [];
    for (let i = 0; i < prevBlockIndex; i++) {
      blocksBeforeMerge.push(prevParagraphNode.child(i));
    }

    const blocksAfterMerge: import("prosemirror-model").Node[] = [];
    for (let i = cursorBlockIndex + 1; i < paragraphNode.childCount; i++) {
      blocksAfterMerge.push(paragraphNode.child(i));
    }

    const replaceStart = prevParagraphPos;
    const replaceEnd = paragraphPos + paragraphNode.nodeSize;

    if (replaceStart < 0 || replaceEnd > tr.doc.content.size) {
      console.error("[Backspace] Case 2: position out of bounds", { replaceStart, replaceEnd });
      return false;
    }

    // Recompute timing attrs on the merged block and paragraph: the lowest start and the highest end of both blocks.
    const [mergedBlockStart, mergedBlockEnd] = joinedTimes(prevBlock, parentBlock);

    const finalBlock = schema.node("transcript_block", {
      ...newBlock.attrs,
      startInSec: mergedBlockStart,
      endInSec: mergedBlockEnd,
    }, newBlockSentences);

    // The replace range spans both paragraphs in full, so the blocks that the
    // merge did not consume have to be carried into the replacement or they are
    // deleted along with the paragraph break.
    let finalBlocks = [...blocksBeforeMerge, finalBlock, ...blocksAfterMerge];
    // The joined paragraph takes the speaker of the one above, on its sentences and words too.
    if (!sameSpeaker(prevParagraphNode, paragraphNode)) {
      finalBlocks = withSpeakerOf(prevParagraphNode, finalBlocks);
    }
    const numeric = (value: unknown, fallback: number) => {
      const n = typeof value === "number" ? value : parseFloat(String(value ?? ""));
      return Number.isFinite(n) ? n : fallback;
    };
    const mergedParagraphStart = finalBlocks.reduce(
      (min, blk) => Math.min(min, numeric(blk.attrs.startInSec, mergedBlockStart)),
      mergedBlockStart
    );
    const mergedParagraphEnd = finalBlocks.reduce(
      (max, blk) => Math.max(max, numeric(blk.attrs.endInSec, mergedBlockEnd)),
      mergedBlockEnd
    );

    const finalParagraph = schema.node("paragraph_container", {
      ...prevParagraphNode.attrs,
      start: mergedParagraphStart,
      end: mergedParagraphEnd,
    }, finalBlocks);

    try {
      tr.replaceWith(replaceStart, replaceEnd, finalParagraph);

      // Sentences ahead of the merged one inside the merged block: everything
      // the previous block contributed except its last sentence.
      const prevSentencesSize = newBlockSentences
        .slice(0, prevBlock.childCount - 1)
        .reduce((sum, s) => sum + s.nodeSize, 0);
      const blocksBeforeSize = blocksBeforeMerge.reduce((sum, b) => sum + b.nodeSize, 0);
      const cursorPos =
        prevParagraphPos +
        1 + // paragraph_container open
        blocksBeforeSize +
        1 + // transcript_block open
        prevSentencesSize +
        1 + // merged sentence open
        lastSentenceInPrevBlock.textContent.length;

      const clampedCursor = Math.min(cursorPos, tr.doc.content.size);
      tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, clampedCursor))));
      dispatch(tr.scrollIntoView());
    } catch (e) {
      console.error("[Backspace] Case 2 dispatch error", e);
    }
  }

  return true;
}

/**
 * Handle Delete at the end of a sentence: the same join as Backspace at the start of the next sentence, inside the
 * paragraph or, at its end, with the first sentence of the next paragraph. The cursor stays where it was.
 */
export function handleDeleteKey(
  state: EditorState,
  dispatch?: (tr: Transaction) => void
): boolean {
  const { selection } = state;
  if (!selection.empty) return false;
  const { $from } = selection;
  if ($from.parent.type.name !== "sentence" || $from.parentOffset !== $from.parent.content.size) return false;
  let next: number | null = null;
  state.doc.nodesBetween($from.after(), state.doc.content.size, (node, pos) => {
    if (next !== null) return false;
    if (node.type.name === "sentence") next = pos + 1;
    return true;
  });
  // At the end of the text there is nothing to join, and the default Delete would join blocks it must not.
  if (next === null) return true;
  const atNext = state.apply(state.tr.setSelection(TextSelection.create(state.doc, next)));
  return handleBackspaceKey(atNext, dispatch);
}

/**
 * A selected sentence often ends, unseen, before the first letter of the next one. Typing over that would pull the next
 * sentence in, so the selection ends with the last one it really covers.
 */
function trimSelection(view: EditorView): void {
  const { $from, $to, empty } = view.state.selection;
  if (empty || $to.parentOffset !== 0 || $from.sameParent($to) || $to.depth < 2) return;
  const end = TextSelection.findFrom(view.state.doc.resolve($to.before(2)), -1, true)?.$head;
  if (end && end.pos > $from.pos) view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, $from.pos, end.pos)));
}

/**
 * Typing over a selection, deleting, and spelling corrections, done in the document instead of by the browser.
 * A browser that empties a sentence also removes its element, and the next sentence would then be read as part of it.
 */
function applyInput(view: EditorView, event: InputEvent): boolean {
  if (!view.editable || view.composing || !event.cancelable) return false;
  const isDelete = event.inputType.startsWith("delete");
  const isCorrection = event.inputType === "insertReplacementText";
  if (!isDelete && !isCorrection && event.inputType !== "insertText") return false;

  trimSelection(view);
  const { $from, $to, empty } = view.state.selection;
  if (!$from.parent.isTextblock) return false;
  // Plain typing is the browser's: nothing can be lost there, and it is the fastest.
  if (empty && !isDelete && !isCorrection && $from.parent.content.size > 0) return false;

  let [from, to] = [$from.pos, $to.pos];
  if (empty && (isDelete || isCorrection)) {
    const [range] = event.getTargetRanges?.() ?? [];
    if (!range) return false;
    const inSentence = (pos: number) => Math.min($from.end(), Math.max($from.start(), pos));
    from = inSentence(view.posAtDOM(range.startContainer, range.startOffset));
    to = inSentence(view.posAtDOM(range.endContainer, range.endOffset));
  }
  const text = isDelete ? "" : (event.data ?? event.dataTransfer?.getData("text/plain") ?? "");
  event.preventDefault();
  const { tr, doc, schema } = view.state;
  if (from === to && !text) return true;
  if (!text) tr.delete(from, to);
  // A corrected word keeps its marks, because they hold its time.
  else if (isCorrection && from < to) tr.replaceWith(from, to, schema.text(text, doc.nodeAt(from)?.marks));
  else tr.insertText(text, from, to);
  view.dispatch(tr.scrollIntoView());
  return true;
}

/**
 * Handle Enter — splits sentence at cursor, creating a new paragraph_container.
 *
 * Port of Angular handleEnterKey (transcript-editor.service.ts:1386-1678).
 * The split creates a real new paragraph_container so extractSegmentsFromDoc emits
 * two segments — fixing the save round-trip data loss.
 *
 * view.editable is checked at the call site in handleKeyDown.
 */
export function handleEnterKey(
  state: EditorState,
  dispatch?: (tr: Transaction) => void
): boolean {
  const { selection, schema } = state;

  // Guard 1: require collapsed selection.
  if (!selection.empty) return false;

  const { $from } = selection;

  // Find sentence and paragraph_container ancestors.
  let sentenceNode: import("prosemirror-model").Node | null = null;
  let sentencePos: number | null = null;
  let blockNode: import("prosemirror-model").Node | null = null;
  let blockPos: number | null = null;
  let paragraphContainer: import("prosemirror-model").Node | null = null;
  let paragraphPos: number | null = null;

  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === "sentence" && !sentenceNode) {
      sentenceNode = node;
      sentencePos = $from.before(depth);
    } else if (node.type.name === "transcript_block" && !blockNode) {
      blockNode = node;
      blockPos = $from.before(depth);
    } else if (node.type.name === "paragraph_container" && !paragraphContainer) {
      paragraphContainer = node;
      paragraphPos = $from.before(depth);
    }
  }

  if (!sentenceNode || sentencePos === null || !blockNode || blockPos === null || !paragraphContainer || paragraphPos === null) {
    return false;
  }

  // Calculate cursor offset within the sentence.
  const sentenceStart = sentencePos + 1; // +1 for the sentence node's opening token
  const relativePos = $from.pos - sentenceStart;
  const totalTextLength = sentenceNode.textContent.length;
  const textBefore = sentenceNode.textContent.substring(0, relativePos);
  const textAfter = sentenceNode.textContent.substring(relativePos);

  if (textBefore.trim().length === 0 && textAfter.trim().length === 0) return false;

  const startInSec: number = sentenceNode.attrs.startInSec ?? sentenceNode.attrs.startTime ?? 0;
  const endInSec: number = sentenceNode.attrs.endInSec ?? sentenceNode.attrs.endTime ?? 0;

  let splitTime: number = startInSec;
  let foundWordMark = false;

  if (relativePos >= totalTextLength) {
    splitTime = startInSec + 0.95 * (endInSec - startInSec);
  } else {
    let charPos = 0;
    sentenceNode.forEach((child) => {
      if (!child.isText) return;
      const childEnd = charPos + child.text!.length;
      if (charPos <= relativePos) {
        for (const mark of child.marks) {
          if (mark.type.name === "word") {
            const mEnd = typeof mark.attrs.endInSec === "number"
              ? mark.attrs.endInSec
              : parseFloat(mark.attrs.endInSec ?? "0") || 0;
            splitTime = mEnd;
            foundWordMark = true;
          }
        }
      }
      charPos = childEnd;
    });

    if (!foundWordMark) {
      const safeLen = Math.max(totalTextLength, 1);
      splitTime = startInSec + (relativePos / safeLen) * (endInSec - startInSec);
    }
  }

  if (splitTime >= endInSec) {
    splitTime = startInSec + 0.90 * (endInSec - startInSec);
  }

  // A sentence without length is split at its one time, and both halves keep it.
  const hasNoLength = Number.isFinite(startInSec) && startInSec >= 0 && endInSec === startInSec;
  if (hasNoLength) splitTime = startInSec;
  if (
    !hasNoLength &&
    (!validateTimestampPair(startInSec, splitTime) ||
      !validateTimestampPair(splitTime, endInSec) ||
      !(splitTime > startInSec && splitTime < endInSec))
  ) {
    // Claim the key: the default Enter would split the sentence inside its block, which is not saved as a split.
    return true;
  }

  if (!dispatch) return true;

  // Word marks carry absolute transcription timings; splitting a paragraph does
  // not change when the words were spoken, so they are copied rather than
  // re-timed onto the two new windows.
  const textBeforeNodes = splitTextNodesWithMarks(sentenceNode, 0, relativePos, schema);
  const textAfterNodes = splitTextNodesWithMarks(sentenceNode, relativePos, totalTextLength, schema);

  const $sentPos = state.doc.resolve(sentencePos);
  const sentenceIndexInBlock = $sentPos.index();
  const remainingSentences: import("prosemirror-model").Node[] = [];
  for (let i = sentenceIndexInBlock + 1; i < blockNode.childCount; i++) {
    remainingSentences.push(blockNode.child(i));
  }

  // A paragraph_container holds one transcript_block per source segment, so the
  // blocks following the cursor's block must move to the new paragraph too —
  // leaving them behind strands the split-off text after them in reading order.
  const blockIndexInParagraph = state.doc.resolve(blockPos).index();
  const remainingBlocks: import("prosemirror-model").Node[] = [];
  for (let i = blockIndexInParagraph + 1; i < paragraphContainer.childCount; i++) {
    remainingBlocks.push(paragraphContainer.child(i));
  }

  const tr = state.tr;

  const computeSentenceTiming = (
    nodes: import("prosemirror-model").Node[],
    fallbackStart: number,
    fallbackEnd: number
  ): { startInSec: number; endInSec: number } => {
    let minStart = Number.POSITIVE_INFINITY;
    let maxEnd = Number.NEGATIVE_INFINITY;
    for (const n of nodes) {
      for (const mark of n.marks) {
        if (mark.type.name === "word") {
          const ms = typeof mark.attrs.startInSec === "number" ? mark.attrs.startInSec : parseFloat(mark.attrs.startInSec ?? "0") || 0;
          const me = typeof mark.attrs.endInSec === "number" ? mark.attrs.endInSec : parseFloat(mark.attrs.endInSec ?? "0") || ms;
          if (ms < minStart) minStart = ms;
          if (me > maxEnd) maxEnd = me;
        }
      }
    }
    return {
      startInSec: minStart !== Number.POSITIVE_INFINITY ? minStart : fallbackStart,
      endInSec: maxEnd !== Number.NEGATIVE_INFINITY ? maxEnd : fallbackEnd,
    };
  };

  const beforeTiming = computeSentenceTiming(textBeforeNodes, startInSec, splitTime);
  const afterTiming = computeSentenceTiming(textAfterNodes, splitTime, endInSec);

  const updatedCurrentSentence = schema.node(
    "sentence",
    {
      ...sentenceNode.attrs,
      startInSec: beforeTiming.startInSec,
      endInSec: beforeTiming.endInSec,
    },
    textBeforeNodes,
  );

  const sentenceEnd = sentencePos + sentenceNode.nodeSize;
  if (sentencePos < 0 || sentenceEnd > tr.doc.content.size) {
    console.error("[Enter] sentence position out of bounds");
    return false;
  }
  tr.replaceWith(sentencePos, sentenceEnd, updatedCurrentSentence);
  
  if (remainingSentences.length > 0) {
    const mappedBlockPos = tr.mapping.map(blockPos);
    const updatedBlock = tr.doc.nodeAt(mappedBlockPos);
    if (!updatedBlock) {
      console.error("[Enter] Could not find updated block");
      return false;
    }

    // Find end of updated current sentence in the block.
    let removeStart = mappedBlockPos + 1;
    for (let i = 0; i <= sentenceIndexInBlock; i++) {
      removeStart += updatedBlock.child(i).nodeSize;
    }
    const removeEnd = mappedBlockPos + updatedBlock.nodeSize - 1;

    if (removeStart < removeEnd) {
      tr.delete(removeStart, removeEnd);
    }
  }

  if (remainingBlocks.length > 0) {
    const mappedParaPos = tr.mapping.map(paragraphPos);
    const updatedPara = tr.doc.nodeAt(mappedParaPos);
    if (!updatedPara) {
      console.error("[Enter] Could not find updated paragraph for block move");
      return false;
    }

    let removeStart = mappedParaPos + 1;
    for (let i = 0; i <= blockIndexInParagraph; i++) {
      removeStart += updatedPara.child(i).nodeSize;
    }
    const removeEnd = mappedParaPos + updatedPara.nodeSize - 1;

    if (removeStart < removeEnd) {
      tr.delete(removeStart, removeEnd);
    }
  }

  // Recompute timing for the current block (level ii).
  const mappedBlockPos2 = tr.mapping.map(blockPos);
  const currentBlockNode = tr.doc.nodeAt(mappedBlockPos2);
  let currentBlockStart = startInSec;
  let currentBlockEnd = beforeTiming.endInSec;
  if (currentBlockNode) {
    let minBS = Number.POSITIVE_INFINITY;
    let maxBE = Number.NEGATIVE_INFINITY;
    currentBlockNode.forEach((s) => {
      const ss = typeof s.attrs.startInSec === "number" ? s.attrs.startInSec : parseFloat(s.attrs.startInSec || "0");
      const se = typeof s.attrs.endInSec === "number" ? s.attrs.endInSec : parseFloat(s.attrs.endInSec || "0");
      if (ss < minBS) minBS = ss;
      if (se > maxBE) maxBE = se;
    });
    if (minBS !== Number.POSITIVE_INFINITY) currentBlockStart = minBS;
    if (maxBE !== Number.NEGATIVE_INFINITY) currentBlockEnd = maxBE;
    tr.setNodeMarkup(mappedBlockPos2, undefined, {
      ...currentBlockNode.attrs,
      startInSec: currentBlockStart,
      endInSec: currentBlockEnd,
    });
  }

  // Recompute timing for the current paragraph_container (level iii).
  const mappedParaPos = tr.mapping.map(paragraphPos);
  const currentParaNode = tr.doc.nodeAt(mappedParaPos);
  if (currentParaNode && currentParaNode.type.name === "paragraph_container") {
    let minPS = Number.POSITIVE_INFINITY;
    let maxPE = Number.NEGATIVE_INFINITY;
    currentParaNode.forEach((blk) => {
      const bs = typeof blk.attrs.startInSec === "number" ? blk.attrs.startInSec : parseFloat(blk.attrs.startInSec || "0");
      const be = typeof blk.attrs.endInSec === "number" ? blk.attrs.endInSec : parseFloat(blk.attrs.endInSec || "0");
      if (bs < minPS) minPS = bs;
      if (be > maxPE) maxPE = be;
    });
    tr.setNodeMarkup(mappedParaPos, undefined, {
      ...currentParaNode.attrs,
      start: minPS !== Number.POSITIVE_INFINITY ? minPS : startInSec,
      end: maxPE !== Number.NEGATIVE_INFINITY ? maxPE : currentBlockEnd,
    });
  }

  // speakerId via Angular's 4-way fallback (Angular :1598-1603).
  const speakerId: string =
    blockNode.attrs.speakerId ||
    paragraphContainer.attrs.speakerId ||
    sentenceNode.attrs.speakerId ||
    blockNode.attrs.speaker?.userId ||
    "";

  // Speaker object copied from the block attrs (Angular :1597).
  const preservedSpeaker = blockNode.attrs.speaker
    ? { ...blockNode.attrs.speaker }
    : {
        speakerImg: "",
        name: speakerId ? `Speaker ${speakerId}` : "",
        userId: speakerId || "",
      };

  // Ids must stay numeric and unique: a non-numeric id is unreadable on save and collides with real ids.
  const newSegmentId = maxSentenceId(tr.doc) + 1;
  const newParagraphId = maxParagraphId(tr.doc) + 1;

  // Build the new sentence (textAfter + remainingSentences in the new block).
  const newSentence = schema.node(
    "sentence",
    {
      sentenceId: String(newSegmentId),
      speakerId: speakerId,
      startInSec: afterTiming.startInSec,
      endInSec: afterTiming.endInSec,
    },
    textAfterNodes,
  );

  const newBlock = schema.node(
    "transcript_block",
    {
      paragraphId: newParagraphId,
      sentenceId: newSegmentId,
      speakerId: speakerId,
      speaker: preservedSpeaker,
      // Both halves came from one segment, so they share its sentiment until it is re-analysed.
      score: blockNode.attrs.score ?? null,
      confidence: blockNode.attrs.confidence,
      language: blockNode.attrs.language,
      isParagraphStart: true,
      startInSec: afterTiming.startInSec,
      endInSec: afterTiming.endInSec,
    },
    [newSentence, ...remainingSentences],
  );

  // Recompute new block timing from its sentences (level ii for new block).
  let newBlockStart = afterTiming.startInSec;
  let newBlockEnd = afterTiming.endInSec;
  {
    let minBS = Number.POSITIVE_INFINITY;
    let maxBE = Number.NEGATIVE_INFINITY;
    newBlock.forEach((s) => {
      const ss = typeof s.attrs.startInSec === "number" ? s.attrs.startInSec : parseFloat(s.attrs.startInSec || "0");
      const se = typeof s.attrs.endInSec === "number" ? s.attrs.endInSec : parseFloat(s.attrs.endInSec || "0");
      if (ss < minBS) minBS = ss;
      if (se > maxBE) maxBE = se;
    });
    if (minBS !== Number.POSITIVE_INFINITY) newBlockStart = minBS;
    if (maxBE !== Number.NEGATIVE_INFINITY) newBlockEnd = maxBE;
  }

  const finalNewBlock = schema.node(
    "transcript_block",
    {
      ...newBlock.attrs,
      startInSec: newBlockStart,
      endInSec: newBlockEnd,
    },
    newBlock.content,
  );

  const newParagraphBlocks = [finalNewBlock, ...remainingBlocks];
  const newParagraphEnd = newParagraphBlocks.reduce((latest, blk) => {
    const be = typeof blk.attrs.endInSec === "number" ? blk.attrs.endInSec : parseFloat(blk.attrs.endInSec || "0");
    return Number.isFinite(be) && be > latest ? be : latest;
  }, newBlockEnd);

  const newParagraph = schema.node(
    "paragraph_container",
    {
      speakerId: speakerId,
      speaker: preservedSpeaker,
      paragraphId: newParagraphId,
      start: newBlockStart,
      end: newParagraphEnd,
    },
    newParagraphBlocks,
  );

  // Insert new paragraph immediately after the current one.
  const finalMappedParaPos = tr.mapping.map(paragraphPos);
  const finalCurrentPara = tr.doc.nodeAt(finalMappedParaPos);
  if (!finalCurrentPara) {
    console.error("[Enter] Could not find final current paragraph");
    return false;
  }
  const insertPos = finalMappedParaPos + finalCurrentPara.nodeSize;

  if (insertPos < 0 || insertPos > tr.doc.content.size) {
    console.error("[Enter] insertPos out of bounds", insertPos);
    return false;
  }

  tr.insert(insertPos, newParagraph);

  // Cursor at start of the new sentence (inside new paragraph > block > sentence).
  const newParaInsertedPos = tr.mapping.map(insertPos);
  // newParagraph + 1(para open) + 1(block open) + 1(sentence open) = inside sentence
  const newCursorPos = newParaInsertedPos + 1 + 1 + 1;
  const clampedCursor = Math.min(newCursorPos, tr.doc.content.size - 1);

  try {
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, clampedCursor))));
  } catch {
    // Fallback to end of document on stale position.
  }
  shareSplitWord(tr);

  dispatch(tr.scrollIntoView());
  return true;
}

/**
 * A split inside a word leaves both halves with the time of the whole word, so the paragraphs overlap. This shares
 * that time by letters. Expects the cursor at the start of the second paragraph.
 */
function shareSplitWord(tr: Transaction): void {
  const { $from } = tr.selection;
  if ($from.depth < 3 || $from.index(0) === 0) return;
  const { doc } = tr;
  const secondPos = $from.before(1);
  const first = doc.child($from.index(0) - 1);
  const second = doc.child($from.index(0));
  // The last text of the first paragraph and the first of the second, each with its place.
  const lastNode = first.lastChild?.lastChild?.lastChild;
  const firstNode = second.firstChild?.firstChild?.firstChild;
  if (!lastNode?.isText || !firstNode?.isText) return;
  const lastPos = secondPos - 3 - lastNode.nodeSize;
  const firstPos = secondPos + 3;
  const wordOf = (node: PMNode) => node.marks.find(({ type }) => type.name === "word");
  const [left, right] = [wordOf(lastNode), wordOf(firstNode)];
  if (!left || !right || left.attrs.startInSec !== right.attrs.startInSec || left.attrs.endInSec !== right.attrs.endInSec) return;

  const [start, end] = [seconds(left.attrs.startInSec), seconds(left.attrs.endInSec)];
  const [before, after] = [lastNode.nodeSize, firstNode.nodeSize];
  const middle = Math.round((start + ((end - start) * before) / (before + after)) * 1000) / 1000;
  // Word marks may lie over each other, so a new one does not take the place of the old one by itself.
  tr.removeMark(lastPos, lastPos + before, left).addMark(lastPos, lastPos + before, left.type.create({ ...left.attrs, endInSec: middle }));
  tr.removeMark(firstPos, firstPos + after, right).addMark(firstPos, firstPos + after, right.type.create({ ...right.attrs, startInSec: middle }));
  const set = (pos: number, attrs: object) => tr.setNodeMarkup(pos, undefined, { ...tr.doc.nodeAt(pos)!.attrs, ...attrs });
  const firstParagraphPos = secondPos - first.nodeSize;
  const lastBlockPos = secondPos - 1 - first.lastChild!.nodeSize;
  set(firstParagraphPos, { end: middle });
  set(lastBlockPos, { endInSec: middle, endTime: middle });
  set(secondPos - 2 - first.lastChild!.lastChild!.nodeSize, { endInSec: middle });
  set(secondPos, { start: middle });
  set(secondPos + 1, { startInSec: middle, startTime: middle });
  set(secondPos + 2, { startInSec: middle });
}

/** Jump cursor to the start of the next sentence. */
function jumpToNextSentenceCommand(
  state: EditorState,
  dispatch?: (tr: Transaction) => void
): boolean {
  const { selection, schema, doc } = state;
  const sentenceType = schema.nodes["sentence"];
  if (!sentenceType) return false;

  const { $from } = selection;

  // Find current sentence
  let sentenceDepth = -1;
  for (let d = $from.depth; d >= 0; d--) {
    if ($from.node(d).type === sentenceType) {
      sentenceDepth = d;
      break;
    }
  }
  if (sentenceDepth === -1) return false;

  const currentSentenceEnd = $from.after(sentenceDepth);

  // Find next sentence by walking the doc from currentSentenceEnd
  let nextSentencePos: number | null = null;
  doc.nodesBetween(currentSentenceEnd, doc.content.size, (node, pos) => {
    if (nextSentencePos !== null) return false;
    if (node.type === sentenceType) {
      nextSentencePos = pos + 1;
      return false;
    }
    return true;
  });

  if (nextSentencePos === null) return false;
  if (!dispatch) return true;

  const tr = state.tr.setSelection(
    TextSelection.near(state.tr.doc.resolve(nextSentencePos))
  );
  dispatch(tr.scrollIntoView());
  return true;
}

/**
 * Text deleted from one sentence into a later one leaves one sentence that holds the end of the later one.
 * It ends when that one did, in the sentence, its block and its paragraph.
 */
export function keepEndTimes(transactions: readonly Transaction[], newState: EditorState): Transaction | null {
  let fixed: Transaction | null = null;
  // An undo needs no care: putting text back never joins two sentences, and a redo finds the end already right.
  transactions.forEach((tr, trIndex) => {
    tr.steps.forEach((_step, stepIndex) => {
      const before = tr.docs[stepIndex];
      tr.mapping.maps[stepIndex].forEach((from, to) => {
        const $from = before.resolve(from);
        const $to = before.resolve(to);
        if ($from.depth < 3 || $to.depth < 3 || $from.before(2) === $to.before(2)) return;
        let pos = tr.mapping.slice(stepIndex + 1).map($from.before(2));
        for (const later of transactions.slice(trIndex + 1)) pos = later.mapping.map(pos);
        // Setting attributes moves nothing, so a place in the new state is a place in the fix too.
        const doc = fixed?.doc ?? newState.doc;
        const block = doc.nodeAt(pos);
        if (block?.type.name !== "transcript_block") return;
        const endInSec = seconds($to.node(2).attrs.endInSec);
        if (seconds(block.attrs.endInSec) >= endInSec) return;
        fixed ??= newState.tr;
        fixed.setNodeMarkup(pos, undefined, { ...block.attrs, endInSec, endTime: endInSec });
        const sentencePos = pos + 1 + block.content.size - (block.lastChild?.nodeSize ?? 0);
        const sentence = fixed.doc.nodeAt(sentencePos);
        if (sentence?.type.name === "sentence" && seconds(sentence.attrs.endInSec) < endInSec) {
          fixed.setNodeMarkup(sentencePos, undefined, { ...sentence.attrs, endInSec });
        }
        const $pos = fixed.doc.resolve(pos);
        const paragraph = $pos.parent;
        fixed.setNodeMarkup($pos.before(), undefined, { ...paragraph.attrs, end: Math.max(seconds(paragraph.attrs.end), endInSec) });
      });
    });
  });
  return fixed;
}

/** Puts text from the clipboard or a drag in as words: a pasted paragraph would come without its speaker and times. */
function insertPlain(view: EditorView, text: string, tr: Transaction = view.state.tr, at?: number): void {
  const words = text.replace(/\s+/g, " ");
  if (words.trim() === "") return;
  view.dispatch(tr.insertText(words, ...(at === undefined ? [] : [at])).scrollIntoView());
}

const isGap = (letter: string) => letter === "" || /\s/.test(letter);

/** After a word is taken out at `pos`, leaves one space where there are two, and none at an edge of the sentence. */
function tidySpaceAt(tr: Transaction, pos: number): void {
  const $pos = tr.doc.resolve(pos);
  if (!$pos.parent.isTextblock) return;
  const text = $pos.parent.textContent;
  const [before, after] = [text.charAt($pos.parentOffset - 1), text.charAt($pos.parentOffset)];
  if (!isGap(before) || !isGap(after) || (before === "" && after === "")) return;
  if (after !== "") tr.delete(pos, pos + 1);
  else tr.delete(pos - 1, pos);
}

/** The dragged words with a space on each side where the text there has none. */
function spacedAt(tr: Transaction, pos: number, text: string): string {
  const words = text.replace(/\s+/g, " ").trim();
  const $pos = tr.doc.resolve(pos);
  if (!$pos.parent.isTextblock) return words;
  const all = $pos.parent.textContent;
  const [before, after] = [all.charAt($pos.parentOffset - 1), all.charAt($pos.parentOffset)];
  const needs = (letter: string) => !isGap(letter) && !NO_SPACE_SCRIPT.test(letter + words);
  return `${needs(before) ? " " : ""}${words}${needs(after) && /[\p{L}\p{N}]/u.test(after) ? " " : ""}`;
}

// ── Plugin ────────────────────────────────────────────────────────

export function createEditCommandsPlugin() {
  return new Plugin({
    appendTransaction: (transactions, _oldState, newState) => keepEndTimes(transactions, newState),
    props: {
      handleDOMEvents: {
        beforeinput: (view: EditorView, event: Event) => applyInput(view, event as InputEvent),
        // Composed text cannot be held back, so what it replaces goes first.
        compositionstart(view: EditorView) {
          trimSelection(view);
          if (view.editable && !view.state.selection.empty) view.dispatch(view.state.tr.deleteSelection());
          return false;
        },
        cut(view: EditorView) {
          if (view.editable) trimSelection(view);
          return false;
        },
      },
      handleKeyDown(view: EditorView, event: KeyboardEvent) {
        if (!view.editable) return false;
        if (!isMod(event) && (event.key.length === 1 || ["Backspace", "Delete", "Enter"].includes(event.key))) trimSelection(view);

        const { state, dispatch } = view;

        // Mod-j → merge paragraphs, also with caps lock on
        if (isMod(event) && !event.shiftKey && event.key.toLowerCase() === "j") {
          event.preventDefault();
          return mergeParagraphsCommand(state, dispatch);
        }

        // Mod-Shift-d → duplicate paragraph
        if (isMod(event) && event.shiftKey && event.key.toLowerCase() === "d") {
          event.preventDefault();
          return duplicateParagraphCommand(state, dispatch);
        }

        // Backspace → custom sentence/paragraph merge (crosses the isolating block)
        if (!isMod(event) && !event.shiftKey && event.key === "Backspace") {
          return handleBackspaceKey(state, dispatch);
        }

        // Delete at the end of a sentence → join the next one to it
        if (!isMod(event) && !event.shiftKey && !event.altKey && event.key === "Delete") {
          return handleDeleteKey(state, dispatch);
        }

        // Enter → split sentence
        if (!isMod(event) && !event.shiftKey && event.key === "Enter") {
          return handleEnterKey(state, dispatch);
        }

        // Tab → jump to next sentence
        if (!isMod(event) && !event.shiftKey && event.key === "Tab") {
          event.preventDefault();
          return jumpToNextSentenceCommand(state, dispatch);
        }

        return false;
      },
      handlePaste(view: EditorView, event: ClipboardEvent, slice: Slice) {
        if (!view.editable) return false;
        trimSelection(view);
        const text = event.clipboardData?.getData("text/plain") || slice.content.textBetween(0, slice.content.size, "\n", " ");
        insertPlain(view, text);
        return true;
      },
      handleDrop(view: EditorView, event: DragEvent, slice: Slice, moved: boolean) {
        if (!view.editable) return false;
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        if (at === undefined) return true;
        const text = slice.content.size > 0
          ? slice.content.textBetween(0, slice.content.size, " ", " ")
          : (event.dataTransfer?.getData("text/plain") ?? "");
        if (text.trim() === "") return true;
        if (moved) trimSelection(view);
        const tr = view.state.tr;
        if (moved && !view.state.selection.empty) {
          const { from } = view.state.selection;
          tr.deleteSelection();
          tidySpaceAt(tr, tr.mapping.map(from));
        }
        // A place outside the sentences, such as a paragraph header, becomes the nearest one inside.
        const pos = TextSelection.near(tr.doc.resolve(tr.mapping.map(at))).head;
        insertPlain(view, spacedAt(tr, pos, text), tr, pos);
        return true;
      },
    },
  });
}
