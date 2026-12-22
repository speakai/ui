import { useState } from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfidenceMenu } from "../../src/transcript";
import type { ConfidenceBands } from "../../src/transcript";

const NONE = { low: false, veryLow: false };
const COUNTS = { measured: 43, low: 25, veryLow: 13 };

describe("ConfidenceMenu", () => {
  it("is a group named by its title, with each level's threshold and count in the tick box name", () => {
    render(<ConfidenceMenu bands={NONE} onBandsChange={vi.fn()} counts={COUNTS} />);
    expect(screen.getByRole("group", { name: "Transcription confidence" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /^Low\s*under 55%\s*13$/ })).toBe(screen.getByTestId("confidence-band-veryLow"));
    expect(screen.getByRole("checkbox", { name: /^Reduced\s*under 75%\s*25$/ })).toBe(screen.getByTestId("confidence-band-low"));
  });

  it("switches each level on its own from the keyboard and updates the status", async () => {
    const user = userEvent.setup();
    const onBandsChange = vi.fn();
    function Menu() {
      const [bands, setBands] = useState<ConfidenceBands>(NONE);
      return (
        <ConfidenceMenu
          bands={bands}
          onBandsChange={(next) => {
            onBandsChange(next);
            setBands(next);
          }}
          counts={COUNTS}
        />
      );
    }
    render(<Menu />);
    expect(screen.getByText("38 of 43 sentences can be marked. Tick a level to see them.")).toBeInTheDocument();

    await user.tab();
    await user.keyboard(" ");
    expect(onBandsChange).toHaveBeenLastCalledWith({ low: false, veryLow: true });
    expect(screen.getByText("Marking 13 of 43 sentences.")).toBeInTheDocument();

    await user.tab();
    await user.keyboard(" ");
    expect(onBandsChange).toHaveBeenLastCalledWith({ low: true, veryLow: true });
    expect(screen.getByText("Marking 38 of 43 sentences.")).toBeInTheDocument();
  });

  it.each([
    ["no figures", NONE, { measured: 0, low: 0, veryLow: 0 }, "This transcript carries no confidence figures."],
    ["nothing to mark", NONE, { measured: 9, low: 0, veryLow: 0 }, "Transcription was confident throughout this file."],
    ["one sentence, unmarked", NONE, { measured: 1, low: 1, veryLow: 0 }, "1 of 1 sentence can be marked. Tick a level to see it."],
    ["one sentence, marked", { low: true, veryLow: false }, { measured: 1, low: 1, veryLow: 0 }, "Marking 1 of 1 sentence."],
  ])("says what the file contains: %s", (_name, bands, counts, status) => {
    render(<ConfidenceMenu bands={bands} onBandsChange={vi.fn()} counts={counts} />);
    expect(screen.getByText(status)).toBeInTheDocument();
  });

  it("uses the labels it is given and keeps English for the rest", () => {
    render(
      <ConfidenceMenu
        bands={NONE}
        onBandsChange={vi.fn()}
        counts={COUNTS}
        labels={{ title: "Confiance", low: "Faible", markable: (flagged, count) => `${flagged} sur ${count}` }}
      />,
    );
    expect(screen.getByRole("group", { name: "Confiance" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /^Faible\s*under 55%\s*13$/ })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /^Reduced\s*under 75%\s*25$/ })).toBeInTheDocument();
    expect(screen.getByText("38 sur 43")).toBeInTheDocument();
  });
});
