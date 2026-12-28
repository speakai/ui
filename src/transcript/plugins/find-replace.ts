/**
 * ProseMirror plugin for find & replace in transcripts.
 *
 * Manages search state, decorations for matches, and navigation between matches.
 * Used by TranscriptEditor when findReplaceEnabled is true.
 */

import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Transaction, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Node as PMNode } from "prosemirror-model";
import { speakerFilterPluginKey } from "./speaker-filter";
import { NO_SPACE_SCRIPT } from "../utils/scripts";

export const findReplacePluginKey = new PluginKey("findReplace");

interface FindReplacePluginState {
  searchQuery: string;
  caseSensitive: boolean;
  useRegex: boolean;
  wholeWord: boolean;
  matches: Array<{ from: number; to: number }>;
  currentMatchIndex: number;
  decorations: DecorationSet;
}

interface FindReplaceMeta {
  searchQuery?: string;
  caseSensitive?: boolean;
  useRegex?: boolean;
  wholeWord?: boolean;
  currentMatchIndex?: number;
}

/**
 * A textblock's inline text flattened into one string, with the map needed to
 * translate an offset in that string back to a document position.
 */
interface FlatBlock {
  text: string;
  runs: Array<{ flatStart: number; docPos: number; length: number }>;
}

function flattenTextblock(node: PMNode, blockPos: number): FlatBlock {
  let text = "";
  const runs: FlatBlock["runs"] = [];
  node.forEach((child, offset) => {
    if (child.isText && child.text) {
      runs.push({ flatStart: text.length, docPos: blockPos + 1 + offset, length: child.text.length });
      text += child.text;
    }
  });
  return { text, runs };
}

/** Map an offset in the flattened string back to a document position. */
function flatOffsetToDocPos({ runs }: FlatBlock, offset: number): number | null {
  for (const run of runs) {
    if (offset >= run.flatStart && offset <= run.flatStart + run.length) {
      return run.docPos + (offset - run.flatStart);
    }
  }
  return null;
}

const WORD_CHAR = /[\p{L}\p{N}\p{M}_]/u;

/**
 * A match edge counts as a word edge unless letters or digits run through it, so "(inaudible" and "Dana" in "Dana's" both
 * match. Chinese, Japanese and Thai put no spaces between words, so there every edge counts.
 */
function isWholeWord(text: string, start: number, end: number): boolean {
  const runsThrough = (index: number) => {
    const [before, after] = [text.charAt(index - 1), text.charAt(index)];
    return WORD_CHAR.test(before) && WORD_CHAR.test(after) && !NO_SPACE_SCRIPT.test(before + after);
  };
  return !runsThrough(start) && !runsThrough(end);
}

/**
 * Find every match of `query` in the document.
 *
 * Each transcript word is its own text node, so a multi-word phrase spans
 * several nodes. Matching is done against each textblock's flattened text and
 * mapped back to document positions; searching node-by-node would only ever
 * match within a single word.
 */
function findMatches(
  doc: PMNode,
  query: string,
  caseSensitive: boolean,
  useRegex = false,
  wholeWord = false,
  shownSpeakers: ReadonlySet<string> = new Set()
): Array<{ from: number; to: number }> {
  // One letter matches almost everywhere, unless it has to be a word of its own
  if (!query || (query.length < 2 && !(wholeWord && !useRegex))) return [];

  const matches: Array<{ from: number; to: number }> = [];

  let regex: RegExp | null = null;
  if (useRegex) {
    try {
      regex = new RegExp(query, caseSensitive ? "g" : "gi");
    } catch {
      return [];
    }
  }
  const searchStr = caseSensitive ? query : query.toLowerCase();

  const pushMatch = (block: FlatBlock, start: number, end: number) => {
    const from = flatOffsetToDocPos(block, start);
    const to = flatOffsetToDocPos(block, end);
    if (from != null && to != null && to > from) matches.push({ from, to });
  };

  doc.descendants((node, pos) => {
    // The speaker filter hides these paragraphs, so their matches are not counted, visited or replaced.
    if (node.type.name === "paragraph_container" && shownSpeakers.size > 0 && !shownSpeakers.has(String(node.attrs.speakerId))) return false;
    if (!node.isTextblock) return true;

    const block = flattenTextblock(node, pos);
    if (!block.text) return false;

    if (regex) {
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(block.text)) !== null) {
        if (match.index === regex.lastIndex) regex.lastIndex++;
        if (match[0].length > 0) pushMatch(block, match.index, match.index + match[0].length);
      }
    } else {
      const haystack = caseSensitive ? block.text : block.text.toLowerCase();
      let index = haystack.indexOf(searchStr);
      while (index !== -1) {
        const end = index + searchStr.length;
        if (!wholeWord || isWholeWord(block.text, index, end)) pushMatch(block, index, end);
        index = haystack.indexOf(searchStr, index + 1);
      }
    }

    // Textblock content is already covered by the flattened scan.
    return false;
  });

  return matches;
}

/** Exposed for unit tests; not part of the public plugin surface. */
export const findMatchesForTest = findMatches;

function buildDecorations(
  doc: PMNode,
  matches: Array<{ from: number; to: number }>,
  currentIndex: number
): DecorationSet {
  if (matches.length === 0) return DecorationSet.empty;

  const decorations = matches.map((match, i) =>
    Decoration.inline(match.from, match.to, {
      class:
        i === currentIndex
          ? "transcript-search-match transcript-search-match--current"
          : "transcript-search-match",
    })
  );

  return DecorationSet.create(doc, decorations);
}

export function createFindReplacePlugin() {
  return new Plugin({
    key: findReplacePluginKey,
    state: {
      init(): FindReplacePluginState {
        return {
          searchQuery: "",
          caseSensitive: false,
          useRegex: false,
          wholeWord: false,
          matches: [],
          currentMatchIndex: -1,
          decorations: DecorationSet.empty,
        };
      },
      apply(
        tr: Transaction,
        value: FindReplacePluginState,
        oldState: EditorState,
        newState: EditorState
      ): FindReplacePluginState {
        const meta = tr.getMeta(findReplacePluginKey) as FindReplaceMeta | undefined;
        // Read from the change itself, as the speaker filter may update its state after this plugin.
        const filterMeta = tr.getMeta(speakerFilterPluginKey) as { filteredSpeakers?: Set<string> } | undefined;
        const shown: ReadonlySet<string> =
          filterMeta?.filteredSpeakers ??
          (speakerFilterPluginKey.getState(oldState) as { filteredSpeakers?: Set<string> } | undefined)?.filteredSpeakers ??
          new Set();

        if (!meta) {
          // If doc changed or other speakers are shown, find the matches again
          if (tr.docChanged || filterMeta) {
            const matches = findMatches(
              newState.doc,
              value.searchQuery,
              value.caseSensitive,
              value.useRegex,
              value.wholeWord,
              shown
            );
            const currentIndex = Math.min(
              value.currentMatchIndex,
              matches.length - 1
            );
            return {
              ...value,
              matches,
              currentMatchIndex: currentIndex >= 0 ? currentIndex : -1,
              decorations: buildDecorations(newState.doc, matches, currentIndex),
            };
          }
          return value;
        }

        const searchQuery = meta.searchQuery ?? value.searchQuery;
        const caseSensitive = meta.caseSensitive ?? value.caseSensitive;
        const useRegex = meta.useRegex ?? value.useRegex;
        const wholeWord = meta.wholeWord ?? value.wholeWord;

        // Recalculate matches if query changed
        const queryChanged =
          searchQuery !== value.searchQuery ||
          caseSensitive !== value.caseSensitive ||
          useRegex !== value.useRegex ||
          wholeWord !== value.wholeWord;

        const matches = queryChanged || filterMeta
          ? findMatches(newState.doc, searchQuery, caseSensitive, useRegex, wholeWord, shown)
          : value.matches;

        let currentIndex =
          meta.currentMatchIndex ?? (queryChanged ? 0 : value.currentMatchIndex);
        if (matches.length === 0) currentIndex = -1;
        else if (currentIndex >= matches.length) currentIndex = 0;
        else if (currentIndex < 0) currentIndex = matches.length - 1;

        return {
          searchQuery,
          caseSensitive,
          useRegex,
          wholeWord,
          matches,
          currentMatchIndex: currentIndex,
          decorations: buildDecorations(newState.doc, matches, currentIndex),
        };
      },
    },
    props: {
      decorations(state) {
        return this.getState(state)?.decorations ?? DecorationSet.empty;
      },
    },
  });
}

// ── Public API ────────────────────────────────────────────────────

/** @param wholeWord - Skip matches inside a longer word. Ignored when `useRegex` is on. */
export function setSearchQuery(
  view: EditorView,
  query: string,
  caseSensitive = false,
  useRegex = false,
  wholeWord = false
) {
  view.dispatch(
    view.state.tr.setMeta(findReplacePluginKey, {
      searchQuery: query,
      caseSensitive,
      useRegex,
      wholeWord,
    })
  );
}

export function nextMatch(view: EditorView) {
  const state = findReplacePluginKey.getState(view.state) as FindReplacePluginState | undefined;
  if (!state || state.matches.length === 0) return;

  const next = (state.currentMatchIndex + 1) % state.matches.length;
  view.dispatch(
    view.state.tr.setMeta(findReplacePluginKey, { currentMatchIndex: next })
  );

  // Scroll to the current match
  const match = state.matches[next];
  if (match) {
    const dom = view.domAtPos(match.from);
    if (dom.node instanceof HTMLElement) {
      dom.node.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
}

export function prevMatch(view: EditorView) {
  const state = findReplacePluginKey.getState(view.state) as FindReplacePluginState | undefined;
  if (!state || state.matches.length === 0) return;

  const prev =
    (state.currentMatchIndex - 1 + state.matches.length) %
    state.matches.length;
  view.dispatch(
    view.state.tr.setMeta(findReplacePluginKey, { currentMatchIndex: prev })
  );
}

/**
 * The match with one of the spaces around it, when removing it alone would leave two, or one at an edge of the
 * sentence. `previousEnd` is where the match before it ends, so two matches do not both take the space between them.
 */
function withSpace(doc: PMNode, { from, to }: { from: number; to: number }, previousEnd: number): [from: number, to: number] {
  const $from = doc.resolve(from);
  const $to = doc.resolve(to);
  if (!$from.sameParent($to)) return [from, to];
  const isGap = (letter: string) => letter === "" || letter === " ";
  const text = $from.parent.textContent;
  const [before, after] = [text.charAt($from.parentOffset - 1), text.charAt($to.parentOffset)];
  if (!isGap(before) || !isGap(after)) return [from, to];
  if (after) return [from, to + 1];
  return before && previousEnd < from ? [from - 1, to] : [from, to];
}

/**
 * Replaces the match, or deletes it with a space beside it when `replacement` is blank (a text node cannot be empty).
 * The new text inherits the marks of the text it replaces.
 *
 * Word marks carry per-word timings and are the only source `extractWordEntities`
 * reads, so unmarked replacement text silently deletes that word's timing on save.
 */
function replaceMatch(tr: Transaction, match: { from: number; to: number }, replacement: string, previousEnd = 0) {
  if (!replacement) return tr.delete(...withSpace(tr.doc, match, previousEnd));
  const marks = tr.doc.nodeAt(match.from)?.marks ?? [];
  return tr.replaceWith(match.from, match.to, tr.doc.type.schema.text(replacement, marks));
}

/** Replaces the current match. Matches in paragraphs the speaker filter hides are never current. */
export function replaceCurrentMatch(view: EditorView, replacement: string) {
  const state = findReplacePluginKey.getState(view.state) as FindReplacePluginState | undefined;
  if (!state || state.currentMatchIndex < 0) return;

  const match = state.matches[state.currentMatchIndex];
  if (!match) return;

  view.dispatch(replaceMatch(view.state.tr, match, replacement));
}

/**
 * Replaces every match in one undo step, leaving out those in paragraphs the speaker filter hides, and the second of
 * two that overlap.
 * @returns How many matches were replaced, which is fewer than `getMatchCount` when matches overlap.
 */
export function replaceAllMatches(view: EditorView, replacement: string): number {
  const state = findReplacePluginKey.getState(view.state) as FindReplacePluginState | undefined;
  if (!state || state.matches.length === 0) return 0;

  // Matches can overlap ("haha" in "hahaha"); replacing both would eat the text after them
  const separate: typeof state.matches = [];
  for (const match of state.matches) {
    if (separate.length === 0 || match.from >= separate[separate.length - 1].to) separate.push(match);
  }

  // Replace from end to start to preserve positions
  const tr = view.state.tr;
  for (let index = separate.length - 1; index >= 0; index--) {
    replaceMatch(tr, separate[index], replacement, separate[index - 1]?.to ?? 0);
  }

  view.dispatch(tr);
  return separate.length;
}

export function getMatchCount(view: EditorView): {
  count: number;
  currentIndex: number;
} {
  const state = findReplacePluginKey.getState(view.state) as FindReplacePluginState | undefined;
  return {
    count: state?.matches.length ?? 0,
    currentIndex: state?.currentMatchIndex ?? -1,
  };
}
