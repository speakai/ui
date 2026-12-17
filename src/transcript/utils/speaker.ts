/** Speaker names and colours: one resolver each, so a speaker reads and looks the same everywhere. */

import type { CSSProperties } from "react";
import { SPEAKER_PALETTE } from "@speakai/shared";

/**
 * Speaker display name — prefers a real `speaker.name`; falls back to `Speaker ${speakerId}`
 * only when the id is purely numeric — a non-numeric id (already a stable,
 * meaningful identifier) is shown as-is rather than getting a redundant
 * "Speaker" prefix.
 */
export function speakerDisplayName(
  speakerId: string | number | null | undefined,
  name?: string | null,
): string {
  const trimmed = name?.trim();
  // A bare index is what diarisation emits before anyone is named, and it can
  // arrive as the name as readily as the id — "0" on its own reads as noise.
  if (trimmed && !/^\d+$/.test(trimmed)) return trimmed;
  const id = String(trimmed || speakerId || "").trim();
  if (!id) return "Speaker";
  return /^\d+$/.test(id) ? `Speaker ${id}` : id;
}

interface SpeakerLike {
  speakerId?: string | number | null;
  speaker?: { name?: string | null } | null;
}

/**
 * Unique speakers in first-appearance order, each with its best available name:
 * the first non-empty `speaker.name` found across ALL of that speaker's
 * segments (not just the first), so a name that appears only later still shows.
 */
export function buildSpeakerList(
  segments: SpeakerLike[],
): Array<{ id: string; name: string }> {
  const order: string[] = [];
  const names = new Map<string, string>();
  for (const seg of segments) {
    const id = String(seg.speakerId ?? "").trim();
    if (!id) continue;
    if (!names.has(id)) {
      order.push(id);
      names.set(id, "");
    }
    const name = seg.speaker?.name?.trim();
    if (name && !names.get(id)) names.set(id, name);
  }
  return order.map((id) => ({ id, name: speakerDisplayName(id, names.get(id)) }));
}

/**
 * Stable hue (0-359) for a speaker. Numeric ids spread around the wheel by the
 * golden angle, so adjacent speakers stay far apart and the wheel never runs
 * out. Other ids fall back to a character-code hash. The same id always yields
 * the same hue.
 */
export function speakerHue(speakerId: string | number | null | undefined): number {
  const id = String(speakerId ?? "").trim();
  const ordinal = /^\d+$/.test(id)
    ? Number(id)
    : id.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return Math.round((ordinal * SPEAKER_PALETTE.hueStep) % 360);
}

/** Inline style setting `--speaker-hue` for `.speaker-fill` consumers. */
export function speakerHueStyle(
  speakerId: string | number | null | undefined,
): CSSProperties {
  return { "--speaker-hue": speakerHue(speakerId) } as CSSProperties;
}
