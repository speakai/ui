/**
 * Transcript timing helpers.
 *
 * Segment and sentence boundaries arrive as `string | number`: either a plain
 * seconds value or an `HH:MM:SS.mmm` timecode. `parseFloat` on the timecode
 * form yields the leading hour field (0 for almost every segment), so parsing
 * has to be explicit.
 */
export { formatTimecode, parseTranscriptTime, toSeconds } from "@speakai/shared";
