import type { IWordEntity } from "@speakai/shared";

export interface TranscriptTextRun {
  text: string;
  word?: {
    entityId: string | number;
    startInSec: number;
    endInSec: number;
    confidence: number;
    speakerId: string | number;
  };
}

/**
 * Locates `word` in `text` at or after `cursor`, preferring a whole-word hit.
 *
 * A bare indexOf matches inside other words — a one-letter entity lands inside
 * the next long word, which shifts the cursor and misaligns every following
 * word's timing. Typographic apostrophes are folded so ASCII entity text still
 * matches curly text.
 */
function findWordAt(text: string, word: string, cursor: number): number {
  const fold = (v: string) => v.replace(/[\u2018\u2019\u02BC]/g, "'").replace(/[\u201C\u201D]/g, '"');
  const haystack = fold(text);
  const needle = fold(word);
  const isBoundary = (index: number) => {
    const before = index === 0 ? " " : haystack[index - 1];
    const after = index + needle.length >= haystack.length ? " " : haystack[index + needle.length];
    return !/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after);
  };

  let from = cursor;
  while (from <= haystack.length) {
    const idx = haystack.indexOf(needle, from);
    if (idx === -1) break;
    if (isBoundary(idx)) return idx;
    from = idx + 1;
  }
  // Fall back to a loose hit so a punctuation-glued word still gets its timing.
  return haystack.indexOf(needle, cursor);
}

export function transcriptTextRuns(text: string, entities: readonly IWordEntity[], speakerId: string): TranscriptTextRun[] {
  const runs: TranscriptTextRun[] = [];
  let cursor = 0;

  for (const entity of entities) {
    const wordText = entity.text?.trim();
    if (!wordText) continue;
    // A word missing from the sentence text is never shown, or a save would write it into the transcript
    const idx = findWordAt(text, wordText, cursor);
    if (idx === -1) continue;
    if (idx > cursor) runs.push({ text: text.slice(cursor, idx) });
    runs.push({
      text: wordText,
      word: {
        entityId: entity.id ?? "",
        startInSec: entity.instances?.startInSec ?? 0,
        endInSec: entity.instances?.endInSec ?? 0,
        confidence: entity.confidence ?? 1,
        speakerId: entity.speakerId ?? speakerId,
      },
    });
    cursor = idx + wordText.length;
  }

  if (cursor < text.length) runs.push({ text: text.slice(cursor) });
  return runs;
}
