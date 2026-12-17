import type { EditorView } from "prosemirror-view";

/**
 * Relabels a speaker across the open document.
 *
 * In edit mode the rename has to travel through ProseMirror rather than the
 * speakers endpoint: that endpoint rewrites the stored transcript and
 * invalidates the query, which would rebuild the editor and discard whatever
 * the user has not saved yet. Going through the doc keeps the change part of
 * the same save as the rest of the edit.
 *
 * Word marks are relabelled alongside the nodes — per-word entities carry their
 * own speakerId and are rebuilt from the marks on save, so skipping them would
 * leave every word attributed to the previous speaker.
 *
 * Matches on the label, mirroring how the transcript stores `speakerId`.
 *
 * @returns true when at least one node or mark changed.
 */
export function applySpeakerRename(
  view: EditorView,
  oldLabel: string,
  newName: string,
  /** Restricts the rename to these segment ids; omit to relabel every paragraph. */
  segmentIds?: number[]
): boolean {
  const nextLabel = newName.trim();
  // The server requires a non-empty speakerId on every segment, so an empty
  // rename would make the whole transcript save fail validation.
  if (!nextLabel || nextLabel === oldLabel) return false;

  const { state } = view;
  const wordMarkType = state.schema.marks.word;
  const tr = state.tr;
  let changed = false;
  const scoped = segmentIds?.length ? new Set(segmentIds) : null;

  // Positions of the blocks in scope, so nested nodes and marks can be limited
  // to the same paragraph rather than every occurrence of the speaker.
  const inScope: Array<[number, number]> = [];
  if (scoped) {
    state.doc.descendants((node, pos) => {
      if (node.type.name !== "transcript_block") return true;
      if (scoped.has(Number(node.attrs.sentenceId))) inScope.push([pos, pos + node.nodeSize]);
      return false;
    });
    if (!inScope.length) return false;
  }
  const within = (pos: number) => !scoped || inScope.some(([from, to]) => pos >= from && pos < to);

  // A container is renamed when the scope covers every block it labels with the
  // old name; otherwise its header would keep showing the previous speaker
  // while the paragraph beneath it reads as someone else.
  const fullyScopedContainers = new Set<number>();
  if (scoped) {
    state.doc.descendants((node, pos) => {
      if (node.type.name !== "paragraph_container") return true;
      let labelled = 0;
      let covered = 0;
      node.forEach((block) => {
        if (String(block.attrs.speakerId ?? "") !== oldLabel) return;
        labelled += 1;
        if (scoped.has(Number(block.attrs.sentenceId))) covered += 1;
      });
      if (labelled > 0 && labelled === covered) fullyScopedContainers.add(pos);
      return false;
    });
  }

  // Attribute-only edits leave the document size unchanged, so positions
  // collected during the walk stay valid for the whole transaction.
  state.doc.descendants((node, pos) => {
    const type = node.type.name;

    if (type === "paragraph_container" || type === "transcript_block" || type === "sentence") {
      const renameable =
        type === "paragraph_container"
          ? !scoped || fullyScopedContainers.has(pos)
          : within(pos);
      if (String(node.attrs.speakerId ?? "") === oldLabel && renameable) {
        const attrs: Record<string, unknown> = { ...node.attrs, speakerId: nextLabel };
        if (node.attrs.speaker && typeof node.attrs.speaker === "object") {
          attrs.speaker = { ...node.attrs.speaker, name: nextLabel };
        }
        tr.setNodeMarkup(pos, undefined, attrs);
        changed = true;
      }
      return true;
    }

    if (node.isText && wordMarkType) {
      const mark = node.marks.find((m) => m.type === wordMarkType);
      if (mark && String(mark.attrs.speakerId ?? "") === oldLabel && within(pos)) {
        const to = pos + node.nodeSize;
        tr.removeMark(pos, to, wordMarkType);
        tr.addMark(pos, to, wordMarkType.create({ ...mark.attrs, speakerId: nextLabel }));
        changed = true;
      }
    }

    return true;
  });

  if (!changed) return false;
  view.dispatch(tr);
  return true;
}
