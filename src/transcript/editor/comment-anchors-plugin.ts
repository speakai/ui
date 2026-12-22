import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Node as PMNode } from "prosemirror-model";
import { getWordIndex } from "../utils/word-index";

export interface CommentAnchorRange {
  commentId: string;
  start: number;
  end: number;
}

export interface CommentAnchorsState {
  ranges: CommentAnchorRange[];
  /** Accessible name and tooltip for a paragraph's badge, e.g. "2 comments · Click to open" */
  badgeLabel: (count: number) => string;
}

export const COMMENT_DOM = {
  runClass: "transcript-comment",
  blockClass: "transcript-block--commented",
  badgeClass: "transcript-comment-badge",
  commentIdsAttr: "data-comment-ids",
  countAttr: "data-comment-count",
} as const;

const SVG_NS = "http://www.w3.org/2000/svg";
// lucide MessageSquare (the icon on the Comment action); widgets are plain DOM, so the path is drawn here
const MESSAGE_SQUARE_PATH =
  "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z";

interface CommentAnchorsPluginState {
  anchors: CommentAnchorsState;
  decorations: DecorationSet | null;
}

const EMPTY_STATE: CommentAnchorsPluginState = { anchors: { ranges: [], badgeLabel: String }, decorations: null };

export const commentAnchorsPluginKey = new PluginKey<CommentAnchorsPluginState>("commentAnchors");

/** Decorations only (comments never enter the document); ranges are doc word positions from mapWordPositions(). */
export const createCommentAnchorsPlugin = () =>
  new Plugin<CommentAnchorsPluginState>({
    key: commentAnchorsPluginKey,
    state: {
      init: () => EMPTY_STATE,
      apply(tr, value, _oldState, newState) {
        const next = tr.getMeta(commentAnchorsPluginKey) as CommentAnchorsState | undefined;
        if (!next && !tr.docChanged) return value;
        const anchors = next ?? value.anchors;
        return { anchors, decorations: anchors.ranges.length === 0 ? null : buildCommentDecorations(newState.doc, anchors) };
      },
    },
    props: {
      decorations: (state) => commentAnchorsPluginKey.getState(state)?.decorations ?? null,
    },
  });

function buildCommentDecorations(doc: PMNode, { ranges, badgeLabel }: CommentAnchorsState): DecorationSet | null {
  const index = getWordIndex(doc);
  if (index.count === 0) return null;
  const decorations: Decoration[] = [];
  const commentedBlocks = new Set<number>();
  // One badge per paragraph, keyed by the paragraph's doc position; ids are unique and in transcript order
  const perParagraph = new Map<number, Set<string>>();

  const ordered = [...ranges].sort((a, b) => a.start - b.start);
  for (const range of ordered) {
    if (!Number.isInteger(range.start) || !Number.isInteger(range.end) || range.start < 0) continue;
    if (range.start >= index.count || range.end < range.start) continue;
    const end = Math.min(range.end, index.count - 1);
    decorations.push(
      Decoration.inline(index.starts[range.start], index.ends[end], {
        class: COMMENT_DOM.runClass,
        [COMMENT_DOM.commentIdsAttr]: range.commentId,
      }),
    );
    for (let block = index.blockOf[range.start]; block <= index.blockOf[end]; block++) {
      commentedBlocks.add(block);
      const paragraphPos = paragraphPosOf(doc, index.blocks[block].pos);
      const ids = perParagraph.get(paragraphPos) ?? new Set<string>();
      ids.add(range.commentId);
      perParagraph.set(paragraphPos, ids);
    }
  }

  for (const block of commentedBlocks) {
    const { pos, end } = index.blocks[block];
    decorations.push(Decoration.node(pos, end, { class: COMMENT_DOM.blockClass }));
  }

  for (const [paragraphPos, idSet] of perParagraph) {
    const ids = [...idSet];
    const label = badgeLabel(ids.length);
    decorations.push(
      // Inside the paragraph's first sentence block so the badge sits on its first line, beside the label stripe
      Decoration.widget(firstBlockStart(doc, paragraphPos), () => createBadge(ids, label), {
        side: -1,
        key: `comment-badge:${ids.join(",")}:${label}`,
        ignoreSelection: true,
        stopEvent: () => true,
      }),
    );
  }

  return decorations.length ? DecorationSet.create(doc, decorations) : null;
}

/** Doc position of the paragraph container holding the transcript block that starts at `blockPos`. */
function paragraphPosOf(doc: PMNode, blockPos: number): number {
  const $block = doc.resolve(blockPos);
  return $block.depth > 0 ? $block.before($block.depth) : blockPos;
}

/** Position just inside the paragraph's first child block, where a widget renders on the paragraph's first line. */
function firstBlockStart(doc: PMNode, paragraphPos: number): number {
  const paragraph = doc.nodeAt(paragraphPos);
  const firstChild = paragraph?.firstChild;
  return firstChild && !firstChild.isText ? paragraphPos + 2 : paragraphPos + 1;
}

/** A real button so keyboard and screen readers reach it; the count is drawn by CSS so copied text stays clean. */
function createBadge(commentIds: string[], label: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = COMMENT_DOM.badgeClass;
  button.setAttribute("aria-label", label);
  button.setAttribute(COMMENT_DOM.commentIdsAttr, commentIds.join(" "));
  button.setAttribute(COMMENT_DOM.countAttr, String(commentIds.length));

  const svg = document.createElementNS(SVG_NS, "svg");
  for (const [name, value] of Object.entries({
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  })) {
    svg.setAttribute(name, value);
  }
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", MESSAGE_SQUARE_PATH);
  svg.appendChild(path);
  button.appendChild(svg);
  return button;
}

export const setCommentAnchors = (view: EditorView | null, anchors: CommentAnchorsState): void => {
  if (!view) return;
  view.dispatch(view.state.tr.setMeta(commentAnchorsPluginKey, anchors));
};
