import { useId } from "react";
import { confidenceClass, type ConfidenceBands } from "../transcript/utils/confidence";
import { cn } from "../utils/cn";

export interface ConfidenceMenuLabels {
  title: string;
  low: string;
  reduced: string;
  under: string;
  unmeasured: string;
  clean: string;
  markable: (flagged: number, count: number) => string;
  marking: (shown: number, count: number) => string;
}

export interface ConfidenceMenuProps {
  bands: ConfidenceBands;
  onBandsChange: (bands: ConfidenceBands) => void;
  /** How many sentences have a confidence figure, and how many fall in each level. */
  counts?: { measured: number; low: number; veryLow: number };
  /** Translated text; anything left out stays in English. */
  labels?: Partial<ConfidenceMenuLabels>;
  className?: string;
}

const DEFAULT_LABELS: ConfidenceMenuLabels = {
  title: "Transcription confidence",
  low: "Low",
  reduced: "Reduced",
  under: "under",
  unmeasured: "This transcript carries no confidence figures.",
  clean: "Transcription was confident throughout this file.",
  markable: (flagged, count) =>
    count === 1
      ? `${flagged} of ${count} sentence can be marked. Tick a level to see it.`
      : `${flagged} of ${count} sentences can be marked. Tick a level to see them.`,
  marking: (shown, count) => `Marking ${shown} of ${count} ${count === 1 ? "sentence" : "sentences"}.`,
};

/** The content of a confidence menu. The trigger button and the popover box belong to the app. */
export function ConfidenceMenu({ bands, onBandsChange, counts, labels, className }: ConfidenceMenuProps) {
  const titleId = useId();
  const text = { ...DEFAULT_LABELS, ...labels };
  const { measured, low, veryLow } = counts ?? { measured: undefined, low: 0, veryLow: 0 };
  const flagged = low + veryLow;
  const shown = (bands.low ? low : 0) + (bands.veryLow ? veryLow : 0);

  const levels = [
    { key: "veryLow", swatch: confidenceClass("very-low"), label: text.low, under: "55%", count: veryLow },
    { key: "low", swatch: confidenceClass("low"), label: text.reduced, under: "75%", count: low },
  ] as const;

  let status: string;
  if (measured === 0) status = text.unmeasured;
  else if (flagged === 0) status = text.clean;
  else if (shown === 0) status = text.markable(flagged, measured ?? 0);
  else status = text.marking(shown, measured ?? 0);

  return (
    <div role="group" aria-labelledby={titleId} className={className}>
      <p id={titleId} className="text-xs font-medium text-foreground mb-2">
        {text.title}
      </p>

      {levels.map((level) => (
        <label key={level.key} className="flex items-center gap-2 text-xs text-foreground cursor-pointer mb-2">
          <input
            type="checkbox"
            checked={bands[level.key]}
            onChange={(e) => onBandsChange({ ...bands, [level.key]: e.target.checked })}
            className="form-checkbox rounded border-border bg-background text-primary accent-primary"
            data-testid={`confidence-band-${level.key}`}
          />
          <span className={cn("w-3 h-3 rounded-[2px] shrink-0", level.swatch)} aria-hidden="true" />
          <span className="flex-1">{level.label}</span>
          <span className="text-muted-foreground">
            {text.under} {level.under}
          </span>
          <span className="tabular-nums font-medium w-6 text-right">{level.count}</span>
        </label>
      ))}

      <p className="text-[11px] text-muted-foreground border-t border-border pt-2 mt-1">{status}</p>
    </div>
  );
}
