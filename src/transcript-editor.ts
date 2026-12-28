/**
 * @speakai/ui/transcript-editor — the editing hook and its plugin set.
 *
 * Needs every prosemirror peer dep. Apart from @speakai/ui/transcript, so apps that only show a transcript
 * do not need prosemirror-commands, -history and -keymap.
 */

export { useTranscriptProseMirror, createEditablePlugins } from "./transcript/editor/use-transcript-prosemirror";
export type { UseTranscriptProseMirrorParams } from "./transcript/editor/use-transcript-prosemirror";
