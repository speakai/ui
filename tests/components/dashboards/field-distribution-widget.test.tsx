import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { FieldDistributionWidget } from "../../../src/components/dashboards/field-distribution-widget";
import { DashboardNumberFormatProvider } from "../../../src/components/dashboards/number-format-context";

const DATA = {
  insights: [
    { text: "Cost or Insurance", nTimes: 2 },
    { text: "Comparing Providers", nTimes: 1 },
  ],
};
const LABELS = { title: "Why They Didn't Book", empty: "No data", error: "Error", retry: "Retry" };

function renderTable(decimals?: number) {
  return render(
    <DashboardNumberFormatProvider decimals={decimals}>
      <FieldDistributionWidget
        data={DATA as never}
        isLoading={false}
        isError={false}
        labels={LABELS as never}
        config={{ measure: "count", chartType: "table" } as never}
      />
    </DashboardNumberFormatProvider>,
  );
}

describe("FieldDistributionWidget table", () => {
  it("uses the shared table header style, not an all-caps header row", () => {
    renderTable();
    const header = screen.getByRole("columnheader", { name: "Category" });
    expect(header).toHaveClass("font-medium", "text-muted-foreground");
    expect(header.closest("tr")).not.toHaveClass("uppercase");
  });

  it("shows shares with two decimals by default and the dashboard's decimals when set", () => {
    const { unmount } = renderTable();
    expect(screen.getByText("66.67%")).toBeInTheDocument();
    unmount();
    renderTable(1);
    expect(screen.getByText("66.7%")).toBeInTheDocument();
    expect(screen.getByText("33.3%")).toBeInTheDocument();
  });
});
