/**
 * Transcript search has to span word nodes.
 *
 * Every transcript word is its own text node (each carries a `word` mark with
 * ASR timings), so a phrase like "recording to see" is split across several
 * nodes. Matching node-by-node could only ever hit inside a single word, so
 * any multi-word query reported "No matches found".
 */
import { afterEach, describe, it, expect } from "vitest";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, undo } from "prosemirror-history";
import {
  buildDocFromSegments,
  createFindReplacePlugin,
  createSpeakerFilterPlugin,
  getMatchCount,
  nextMatch,
  replaceAllMatches,
  replaceCurrentMatch,
  setSearchQuery,
  setSpeakerFilter,
} from "../../src/transcript";
import { makeEditorState, spokenSentence } from "./helpers";
import { findMatchesForTest } from "../../src/transcript/plugins/find-replace";

const TEXT = "I'm just doing this test recording to see if it";

/** One segment whose words each become a separately marked text node. */
function docWithWords(text = TEXT) {
  const words = text.split(" ");
  let t = 0;
  const entities = words.map((w) => {
    const e = { text: w, startInSec: t, endInSec: t + 1 };
    t += 1;
    return e;
  });
  return makeEditorState([{ text, speakerId: "0", entities }]).doc;
}

describe("findMatches", () => {
  it("matches a phrase spanning several word nodes", () => {
    const doc = docWithWords();
    const matches = findMatchesForTest(doc, "recording to see", false);
    expect(matches).toHaveLength(1);
    expect(doc.textBetween(matches[0].from, matches[0].to)).toBe("recording to see");
  });

  it("still matches a single word", () => {
    const doc = docWithWords();
    const matches = findMatchesForTest(doc, "recording", false);
    expect(matches).toHaveLength(1);
    expect(doc.textBetween(matches[0].from, matches[0].to)).toBe("recording");
  });

  it("is case-insensitive by default and exact when caseSensitive", () => {
    const doc = docWithWords();
    expect(findMatchesForTest(doc, "RECORDING TO SEE", false)).toHaveLength(1);
    expect(findMatchesForTest(doc, "RECORDING TO SEE", true)).toHaveLength(0);
  });

  it("supports regex across word nodes", () => {
    const doc = docWithWords();
    const matches = findMatchesForTest(doc, "recording\\s+to", false, true);
    expect(matches).toHaveLength(1);
    expect(doc.textBetween(matches[0].from, matches[0].to)).toBe("recording to");
  });

  it("returns nothing for a phrase that is not present", () => {
    expect(findMatchesForTest(docWithWords(), "recording to hear", false)).toHaveLength(0);
  });

  it("finds every occurrence of a repeated phrase", () => {
    const doc = docWithWords("go now and go now please");
    expect(findMatchesForTest(doc, "go now", false)).toHaveLength(2);
  });

  it("does not match across separate segments", () => {
    const state = makeEditorState([
      { text: "hook or not.", speakerId: "0" },
      { text: "I will start", speakerId: "0" },
    ]);
    expect(findMatchesForTest(state.doc, "not. I will", false)).toHaveLength(0);
  });
});

let view: EditorView | undefined;
afterEach(() => view?.destroy());

function open(...texts: string[]) {
  const segments = texts.map((text, id) => ({
    id, speakerId: String(id), text, confidence: 1,
    instances: [{ start: "", end: "", startInSec: id, endInSec: id + 1 }],
    entities: text.split(" ").map((word) => ({ text: word, instances: { startInSec: id, endInSec: id + 1 } })),
  }));
  const state = EditorState.create({ doc: buildDocFromSegments(segments), plugins: [history(), createFindReplacePlugin()] });
  view = new EditorView(document.createElement("div"), { state });
  return view;
}

const texts = ({ state }: EditorView) => {
  const out: string[] = [];
  state.doc.forEach((paragraph) => out.push(paragraph.textContent));
  return out;
};

describe("a blank replacement", () => {
  it("deletes the current match (it used to throw)", () => {
    const view = open("so um yes", "um no");
    setSearchQuery(view, "um ");
    replaceCurrentMatch(view, "");
    expect(texts(view)).toEqual(["so yes", "um no"]);
  });

  it("deletes every match, and one undo brings them all back", () => {
    const view = open("so um yes", "um no um");
    const before = view.state.doc;
    setSearchQuery(view, "um");
    replaceAllMatches(view, "");
    expect(texts(view).join()).not.toContain("um");
    undo(view.state, view.dispatch);
    expect(view.state.doc.eq(before)).toBe(true);
  });
});

describe("a blank replacement of a whole word", () => {
  it.each([
    ["in the middle", "so um yes", "so yes"],
    ["at the start and the end of a sentence", "um no um", "no"],
    ["twice in a row", "so um um yes", "so yes"],
  ])("also takes away one space beside it, %s", (_name, text, left) => {
    const view = open(text);
    setSearchQuery(view, "um", false, false, true);
    replaceAllMatches(view, "");
    expect(texts(view)).toEqual([left]);
  });

  it("does the same for the current match", () => {
    const view = open("so um yes");
    setSearchQuery(view, "um");
    replaceCurrentMatch(view, "");
    expect(texts(view)).toEqual(["so yes"]);
  });
});

it("replace all keeps the text after overlapping matches, and says how many it replaced", () => {
  const view = open("hahaha ok then", "next");
  setSearchQuery(view, "haha");
  expect(replaceAllMatches(view, "x")).toBe(1);
  expect(texts(view)).toEqual(["xha ok then", "next"]);
  expect(replaceAllMatches(view, "x")).toBe(0);
});

describe("whole word", () => {
  const count = (text: string, query: string, wholeWord?: boolean) => {
    const view = open(text);
    setSearchQuery(view, query, false, false, wholeWord);
    return getMatchCount(view).count;
  };

  it("is off by default, so parts of words match", () => {
    expect(count("We rely on donations on weekends.", "on")).toBe(4);
  });

  it.each([
    ["only whole words", "We rely on donations on weekends.", "on", 2],
    ["a one-letter word", "I said it is a plan", "a", 1],
    ["a name before an apostrophe", "Dana's plan, not Danas", "dana", 1],
    ["letters with accents as part of the word", "caféon on", "on", 1],
    ["a search that starts or ends with punctuation", "so (inaudible) then", "(inaudible)", 1],
    ["an unfinished tag, read as plain text", "so (inaudible) then", "(inaudible", 1],
  ])("finds %s", (_name, text, query, expected) => {
    expect(count(text, query, true)).toBe(expected);
  });

  it.each([
    ["Chinese", "我喜欢花园里的花", "花园"],
    ["Japanese", "私は花見に行きます", "花見"],
    ["Thai", "ฉันชอบสวนดอกไม้", "สวน"],
  ])("finds a word in %s, which puts no spaces between words, with it on or off", (_name, text, query) => {
    const counts = [true, false].map((wholeWord) => {
      view?.destroy();
      view = new EditorView(document.createElement("div"), {
        state: EditorState.create({ doc: buildDocFromSegments([spokenSentence(1, "Dana", text, 0)]), plugins: [createFindReplacePlugin()] }),
      });
      setSearchQuery(view, query, false, false, wholeWord);
      return getMatchCount(view).count;
    });
    expect(counts).toEqual([1, 1]);
  });

  it("is not needed to search for an opening bracket", () => {
    expect(count("so (inaudible) then", "(inaudible")).toBe(1);
  });
});

describe("with the speaker filter on", () => {
  function openFiltered() {
    const source = [spokenSentence(1, "Ana", "hello there", 0), spokenSentence(2, "Ben", "hello again", 2)];
    const state = EditorState.create({
      doc: buildDocFromSegments(source),
      plugins: [history(), createFindReplacePlugin(), createSpeakerFilterPlugin()],
    });
    view = new EditorView(document.createElement("div"), { state });
    setSpeakerFilter(view, new Set(["Ana"]));
    setSearchQuery(view, "hello");
    return view;
  }

  it("counts, visits and replaces only the shown matches", () => {
    const view = openFiltered();
    // jsdom has no scrolling
    view.dom.ownerDocument.defaultView!.HTMLElement.prototype.scrollIntoView ??= () => {};
    expect(getMatchCount(view).count).toBe(1);
    nextMatch(view);
    expect(getMatchCount(view).currentIndex).toBe(0);
    expect(replaceAllMatches(view, "hi")).toBe(1);
    expect(texts(view)).toEqual(["hi there", "hello again"]);
  });

  it("finds the hidden match again once its speaker is shown", () => {
    const view = openFiltered();
    setSpeakerFilter(view, new Set());
    expect(getMatchCount(view).count).toBe(2);
  });
});
