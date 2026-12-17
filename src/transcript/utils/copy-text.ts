import type { ITranscriptSegment } from "@speakai/shared";
import { speakerDisplayName } from "./speaker";

export type TranscriptCopyOptions = { includeSpeakers?: boolean; includeTimestamps?: boolean; groupBySpeaker?: boolean };

/** Escape text for HTML element content and quoted attribute values. */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/'/g, "&#39;");
}

/** One output line: the timestamp and speaker label are set only when the options include them. */
function buildTranscriptLines(
  segments: ITranscriptSegment[],
  options: TranscriptCopyOptions
): { timestamp?: string; speaker?: string; text: string }[] {
  const { includeSpeakers = false, includeTimestamps = false, groupBySpeaker = false } = options;

  const turns: { seg: ITranscriptSegment; text: string }[] = [];
  for (const seg of segments) {
    const last = turns[turns.length - 1];
    if (includeSpeakers && groupBySpeaker && seg.speakerId && last && last.seg.speakerId === seg.speakerId) {
      last.text = `${last.text} ${seg.text}`;
    } else {
      turns.push({ seg, text: seg.text });
    }
  }

  return turns.map(({ seg, text }) => ({
    timestamp: includeTimestamps && seg.instances?.[0] ? `[${seg.instances[0].start}]` : undefined,
    speaker: includeSpeakers && seg.speakerId ? speakerDisplayName(seg.speakerId, seg.speaker?.name) : undefined,
    text,
  }));
}

/**
 * Format transcript segments as plain text, one line per segment, or one line per speaker turn when
 * `groupBySpeaker` is set with speakers on.
 * Used by: copy transcript, export TXT, and editor copy.
 */
export function formatTranscriptAsText(segments: ITranscriptSegment[], options: TranscriptCopyOptions = {}): string {
  return buildTranscriptLines(segments, options)
    .map(({ timestamp, speaker, text }) => {
      const parts: string[] = [];
      if (timestamp) parts.push(timestamp);
      if (speaker !== undefined) parts.push(`${speaker}:`);
      parts.push(text);
      return parts.join(" ");
    })
    .join("\n");
}

/**
 * Format transcript segments as HTML with the same lines as `formatTranscriptAsText`, one `<p>` per
 * line and each speaker name in `<strong>`, so rich editors (Word, Outlook, Google Docs) keep the
 * names bold on paste.
 */
export function formatTranscriptAsHtml(segments: ITranscriptSegment[], options: TranscriptCopyOptions = {}): string {
  return buildTranscriptLines(segments, options)
    .map(({ timestamp, speaker, text }) => {
      const parts: string[] = [];
      if (timestamp) parts.push(escapeHtml(timestamp));
      if (speaker !== undefined) parts.push(`<strong>${escapeHtml(speaker)}</strong>:`);
      parts.push(escapeHtml(text).replace(/\r?\n/g, "<br>"));
      return `<p>${parts.join(" ")}</p>`;
    })
    .join("");
}
