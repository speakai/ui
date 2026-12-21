import { describe, expect, it } from "vitest";

import {
  formatCount,
  formatDurationHuman,
  formatPercentShare,
  roundHalfUp,
} from "../../src/components/dashboards/format";

describe("formatCount", () => {
  it("keeps two decimal places on fractional values", () => {
    expect(formatCount(4.8)).toBe("4.80");
    expect(formatCount(2.539)).toBe("2.54");
    expect(formatCount(4.999)).toBe("5.00");
    expect(formatCount(0.5)).toBe("0.50");
  });

  it("renders integers without decimals", () => {
    expect(formatCount(1)).toBe("1");
    expect(formatCount(13)).toBe("13");
    expect(formatCount(1327)).toBe("1,327");
    expect(formatCount(0)).toBe("0");
  });

  it("keeps compact notation for very large values", () => {
    expect(formatCount(1_500_000)).toBe("1.5M");
  });

  it("passes through non-numeric input", () => {
    expect(formatCount(NaN)).toBe("NaN");
  });
});

describe("formatDurationHuman", () => {
  it("is unchanged by the decimal work", () => {
    expect(formatDurationHuman(59)).toBe("59s");
    expect(formatDurationHuman(3600)).toBe("1h");
  });
});

describe("formatCount with a dashboard's decimals", () => {
  it("rounds half up on the written digits and drops trailing zeros", () => {
    expect(formatCount(48.85, 1)).toBe("48.9");
    expect(formatCount(2.7, 1)).toBe("2.7");
    expect(formatCount(2.04, 1)).toBe("2");
    expect(formatCount(38, 1)).toBe("38");
    expect(formatCount(-1.25, 1)).toBe("-1.3");
    expect(formatCount(1234.56, 0)).toBe("1,235");
  });

  it("formats a share of 100 as a percent", () => {
    expect(formatPercentShare(100 / 3)).toBe("33.33%");
    expect(formatPercentShare(100 / 3, 1)).toBe("33.3%");
    expect(formatPercentShare(50)).toBe("50%");
  });

  it("rounds 1.005 to 1.01 where toFixed gives 1.00", () => {
    expect(roundHalfUp(1.005, 2)).toBe(1.01);
  });
});
