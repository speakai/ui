import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  TableWidget,
  type TableWidgetData,
} from "../../../src/components/dashboards/table-widget";
import { DashboardNumberFormatProvider } from "../../../src/components/dashboards/number-format-context";

const LABELS = {
  title: "Media table",
  empty: "No rows",
  emptyDescription: "Nothing matched.",
  error: "Could not load table",
  retry: "Retry",
  searchPlaceholder: "Search rows",
  nameHeader: "Name",
  totalCaption: "3 items total",
};

const DATA: TableWidgetData = {
  columns: [
    {
      header: "Score",
      format: "number",
      thresholds: [
        { when: { op: "gte", value: 90 }, status: "good", label: "Great" },
        { when: { op: "lt", value: 50 }, status: "critical" },
      ],
    },
    { header: "Duration", format: "duration" },
  ],
  rows: [
    { name: "Alpha", mediaId: "m1", cells: [95, 120] },
    { name: "Bravo", mediaId: "m2", cells: [40, 3700] },
    { name: "Charlie", cells: [70, 60] },
  ],
  total: 3,
};

function dataRows(container: HTMLElement): HTMLElement[] {
  const tbody = container.querySelector("tbody") as HTMLElement;
  return Array.from(tbody.querySelectorAll("tr")) as HTMLElement[];
}

describe("TableWidget", () => {
  it("renders headers, name column, and formatted rows", () => {
    render(
      <TableWidget
        data={DATA}
        isLoading={false}
        isError={false}
        config={{}}
        labels={LABELS}
      />,
    );
    expect(screen.getByText("Name")).toBeInTheDocument();
    expect(screen.getByText("Score")).toBeInTheDocument();
    expect(screen.getByText("Duration")).toBeInTheDocument();
    expect(screen.getByText("Alpha")).toHaveClass("whitespace-nowrap");
    expect(screen.getByText("Alpha")).not.toHaveClass("min-w-40");
    expect(document.querySelector(".line-clamp-3")).toBeNull();
    // duration column formats 3700s → "1h 1m"
    expect(screen.getByText("1h 1m")).toBeInTheDocument();
    expect(screen.getByText("3 items total")).toBeInTheDocument();
  });

  it("omits the name column when no row carries a name", () => {
    render(
      <TableWidget
        data={{
          columns: [{ header: "Score" }],
          rows: [{ cells: [1] }],
          total: 1,
        }}
        isLoading={false}
        isError={false}
        config={{}}
        labels={LABELS}
      />,
    );
    expect(screen.queryByText("Name")).toBeNull();
  });

  it("sorts by a numeric column when its header is clicked", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TableWidget
        data={DATA}
        isLoading={false}
        isError={false}
        config={{}}
        labels={LABELS}
      />,
    );
    await user.click(screen.getByText("Score"));
    let names = dataRows(container).map(
      (row) => row.querySelector("td")?.textContent,
    );
    expect(names).toEqual(["Bravo", "Charlie", "Alpha"]); // 40, 70, 95 asc

    await user.click(screen.getByText("Score"));
    names = dataRows(container).map((row) => row.querySelector("td")?.textContent);
    expect(names).toEqual(["Alpha", "Charlie", "Bravo"]); // 95, 70, 40 desc
  });

  it("applies the initial sort from config matched by header", () => {
    const { container } = render(
      <TableWidget
        data={DATA}
        isLoading={false}
        isError={false}
        config={{ sort: { column: "Score", dir: "desc" } }}
        labels={LABELS}
      />,
    );
    const names = dataRows(container).map(
      (row) => row.querySelector("td")?.textContent,
    );
    expect(names).toEqual(["Alpha", "Charlie", "Bravo"]);
  });

  it("reflects config sort on the header and row order when data loads after first paint", () => {
    // Simulates the real async query: first render has no data, data arrives later.
    const { container, rerender } = render(
      <TableWidget
        data={undefined}
        isLoading={true}
        isError={false}
        config={{ sort: { column: "Score", dir: "desc" } }}
        labels={LABELS}
      />,
    );
    rerender(
      <TableWidget
        data={DATA}
        isLoading={false}
        isError={false}
        config={{ sort: { column: "Score", dir: "desc" } }}
        labels={LABELS}
      />,
    );

    const scoreHeader = screen.getByText("Score").closest("th") as HTMLElement;
    expect(scoreHeader).toHaveAttribute("aria-sort", "descending");

    const names = dataRows(container).map(
      (row) => row.querySelector("td")?.textContent,
    );
    expect(names).toEqual(["Alpha", "Charlie", "Bravo"]);
  });

  it("clears an initial config sort when the user toggles the header off", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TableWidget
        data={DATA}
        isLoading={false}
        isError={false}
        config={{ sort: { column: "Score", dir: "desc" } }}
        labels={LABELS}
      />,
    );
    const scoreHeader = screen.getByText("Score").closest("th") as HTMLElement;
    expect(scoreHeader).toHaveAttribute("aria-sort", "descending");

    // desc → (toggle) off; must not fall back to the config sort
    await user.click(screen.getByText("Score"));
    expect(scoreHeader).not.toHaveAttribute("aria-sort");
    const names = dataRows(container).map(
      (row) => row.querySelector("td")?.textContent,
    );
    expect(names).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("applies the threshold text class and label badge to matching cells", () => {
    render(
      <TableWidget
        data={DATA}
        isLoading={false}
        isError={false}
        config={{}}
        labels={LABELS}
      />,
    );
    const goodCell = screen.getByText("95").closest("td") as HTMLElement;
    expect(goodCell.className).toContain("text-success");
    expect(within(goodCell).getByText("Great")).toBeInTheDocument();

    const criticalCell = screen.getByText("40").closest("td") as HTMLElement;
    expect(criticalCell.className).toContain("text-danger-text");

    const unmatchedCell = screen.getByText("70").closest("td") as HTMLElement;
    expect(unmatchedCell.className).not.toContain("text-success");
    expect(unmatchedCell.className).not.toContain("text-danger-text");
  });

  it("filters rows via the search input (case-insensitive)", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TableWidget
        data={DATA}
        isLoading={false}
        isError={false}
        config={{ searchable: true }}
        labels={LABELS}
      />,
    );
    await user.type(screen.getByLabelText("Search rows"), "bRaVo");
    const rows = dataRows(container);
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain("Bravo");
  });

  it("fires onRowClick with the mediaId only for rows that have one", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(
      <TableWidget
        data={DATA}
        isLoading={false}
        isError={false}
        config={{ rowClick: "openMedia" }}
        labels={LABELS}
        onRowClick={onRowClick}
      />,
    );
    await user.click(screen.getByText("Alpha"));
    expect(onRowClick).toHaveBeenCalledWith("m1");

    onRowClick.mockClear();
    await user.click(screen.getByText("Charlie")); // no mediaId
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("supports keyboard activation (Enter) on clickable rows", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(
      <TableWidget
        data={DATA}
        isLoading={false}
        isError={false}
        config={{ rowClick: "openMedia" }}
        labels={LABELS}
        onRowClick={onRowClick}
      />,
    );
    const row = screen.getByText("Alpha").closest("tr") as HTMLElement;
    row.focus();
    await user.keyboard("{Enter}");
    expect(onRowClick).toHaveBeenCalledWith("m1");
  });

  it("shows empty / error / loading states", () => {
    const empty = render(
      <TableWidget
        data={{ columns: [], rows: [], total: 0 }}
        isLoading={false}
        isError={false}
        config={{}}
        labels={LABELS}
      />,
    );
    expect(empty.getByText("No rows")).toBeInTheDocument();

    const error = render(
      <TableWidget isLoading={false} isError={true} config={{}} labels={LABELS} />,
    );
    expect(error.getByText("Could not load table")).toBeInTheDocument();

    const loading = render(
      <TableWidget isLoading={true} isError={false} config={{}} labels={LABELS} />,
    );
    expect(loading.container.querySelector(".animate-pulse")).not.toBeNull();
  });
});

describe("TableWidget pagination", () => {
  const manyRows = (count: number): TableWidgetData => ({
    columns: [{ header: "Score", format: "number" }],
    rows: Array.from({ length: count }, (_, i) => ({
      name: `Row ${String(i + 1).padStart(3, "0")}`,
      mediaId: `m${i + 1}`,
      cells: [i + 1],
    })),
    total: count,
  });

  it("hides the pager when every row fits on one page", () => {
    render(
      <TableWidget data={DATA} isLoading={false} isError={false} config={{}} labels={LABELS} />,
    );
    expect(screen.queryByLabelText("Next page")).toBeNull();
  });

  it("shows 25 rows by default and pages through the rest", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TableWidget data={manyRows(54)} isLoading={false} isError={false} config={{}} labels={LABELS} />,
    );
    expect(dataRows(container)).toHaveLength(25);
    expect(screen.getByText("1–25 of 54")).toBeInTheDocument();
    expect(screen.getByLabelText("Previous page")).toBeDisabled();

    await user.click(screen.getByLabelText("Next page"));
    expect(dataRows(container)).toHaveLength(25);
    expect(screen.getByText("26–50 of 54")).toBeInTheDocument();
    expect(dataRows(container)[0].textContent).toContain("Row 026");

    await user.click(screen.getByLabelText("Next page"));
    expect(dataRows(container)).toHaveLength(4);
    expect(screen.getByText("51–54 of 54")).toBeInTheDocument();
    expect(screen.getByLabelText("Next page")).toBeDisabled();
  });

  it("honours config.pageSize and lets the viewer change rows per page", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TableWidget
        data={manyRows(54)}
        isLoading={false}
        isError={false}
        config={{ pageSize: 10 }}
        labels={LABELS}
      />,
    );
    expect(dataRows(container)).toHaveLength(10);
    await user.selectOptions(screen.getByLabelText("Rows per page"), "50");
    expect(dataRows(container)).toHaveLength(50);
    expect(screen.getByText("1–50 of 54")).toBeInTheDocument();
  });

  it("returns to the first page when the sort changes", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TableWidget data={manyRows(54)} isLoading={false} isError={false} config={{}} labels={LABELS} />,
    );
    await user.click(screen.getByLabelText("Next page"));
    expect(screen.getByText("26–50 of 54")).toBeInTheDocument();

    await user.click(screen.getByText("Score")); // asc
    await user.click(screen.getByText("Score")); // desc
    expect(screen.getByText("1–25 of 54")).toBeInTheDocument();
    expect(dataRows(container)[0].textContent).toContain("Row 054");
  });

  it("pages over the searched subset, not the full data set", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TableWidget
        data={manyRows(54)}
        isLoading={false}
        isError={false}
        config={{ searchable: true, pageSize: 10 }}
        labels={LABELS}
      />,
    );
    await user.click(screen.getByLabelText("Next page"));
    await user.type(screen.getByPlaceholderText("Search rows"), "Row 04");
    // Row 040..049 = 10 rows, so one page and the pager collapses
    expect(dataRows(container)).toHaveLength(10);
    expect(screen.queryByLabelText("Next page")).toBeNull();
  });

  it("uses custom pager labels when provided", () => {
    render(
      <TableWidget
        data={manyRows(30)}
        isLoading={false}
        isError={false}
        config={{}}
        labels={{
          ...LABELS,
          rowsPerPage: "Lignes par page",
          nextPage: "Suivant",
          previousPage: "Précédent",
          pageSummary: (from, to, total) => `${from} à ${to} sur ${total}`,
        }}
      />,
    );
    expect(screen.getByText("Lignes par page")).toBeInTheDocument();
    expect(screen.getByLabelText("Suivant")).toBeInTheDocument();
    expect(screen.getByText("1 à 25 sur 30")).toBeInTheDocument();
  });
});

describe("TableWidget long text", () => {
  // jsdom has no layout: a clamped cell reports a taller scrollHeight than
  // clientHeight while `overflow.has(text)`.
  const overflow = new Set<string>();
  const CLIENT_HEIGHT = 60;
  beforeEach(() => {
    overflow.clear();
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get: () => CLIENT_HEIGHT,
    });
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return overflow.has(this.textContent ?? "") ? CLIENT_HEIGHT + 20 : CLIENT_HEIGHT;
      },
    });
  });
  afterEach(() => {
    delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
    delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight;
  });

  const FITS = "a".repeat(200);
  const CUT = "b".repeat(200);
  const SHORT = "c".repeat(24);
  /** Medium text, under the wide-column cut-off, that still wraps past 3 lines in a narrow column. */
  const MEDIUM = "d".repeat(120);
  /** Replaces ResizeObserver with a fake that records each instance's callback and targets. */
  const mockResizeObservers = () => {
    const observers: { callback: ResizeObserverCallback; targets: Element[] }[] = [];
    window.ResizeObserver = class {
      targets: Element[] = [];
      constructor(callback: ResizeObserverCallback) {
        observers.push({ callback, targets: this.targets });
      }
      observe(target: Element) {
        this.targets.push(target);
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    return observers;
  };
  const noteData = (...notes: string[]): TableWidgetData => ({
    columns: [{ header: "Notes" }],
    rows: notes.map((note, i) => ({ name: `Row ${i + 1}`, mediaId: `m${i + 1}`, cells: [note] })),
    total: notes.length,
  });

  it("clamps long text to 3 lines and shows Read more only on cells whose text is cut off", () => {
    overflow.add(CUT);
    render(
      <TableWidget data={noteData(FITS, CUT, SHORT)} isLoading={false} isError={false} config={{}} labels={LABELS} />,
    );
    expect(screen.getAllByRole("button", { name: "Read more" })).toHaveLength(1);
    const cutCell = screen.getByText(CUT).closest("td") as HTMLElement;
    expect(within(cutCell).getByRole("button", { name: "Read more" })).toBeInTheDocument();
    expect(screen.getByText(FITS)).toHaveClass("line-clamp-3");
    expect(screen.getByText(CUT)).toHaveClass("line-clamp-3");
    expect(screen.getByText(SHORT)).not.toHaveClass("line-clamp-3");
  });

  it("clamps a medium text cell that overflows a narrow column and shows Read more", () => {
    overflow.add(MEDIUM);
    render(
      <TableWidget data={noteData(MEDIUM)} isLoading={false} isError={false} config={{}} labels={LABELS} />,
    );
    expect(screen.getByText(MEDIUM)).toHaveClass("line-clamp-3");
    const cell = screen.getByText(MEDIUM).closest("td") as HTMLElement;
    expect(within(cell).getByRole("button", { name: "Read more" })).toBeInTheDocument();
  });

  it("lets long text in the last column fill its cell but caps it in an earlier column", () => {
    const earlier = "e".repeat(200);
    const last = "f".repeat(200);
    const data: TableWidgetData = {
      columns: [{ header: "Summary" }, { header: "Notes" }],
      rows: [{ name: "Row 1", cells: [earlier, last] }],
      total: 1,
    };
    render(<TableWidget data={data} isLoading={false} isError={false} config={{}} labels={LABELS} />);
    const earlierWrapper = screen.getByText(earlier).parentElement as HTMLElement;
    const lastWrapper = screen.getByText(last).parentElement as HTMLElement;
    expect(earlierWrapper).toHaveClass("min-w-[16rem]", "max-w-md");
    expect(lastWrapper).toHaveClass("min-w-[16rem]");
    expect(lastWrapper).not.toHaveClass("max-w-md");
  });

  it("lets long text fill its cell when only a link column follows it", () => {
    const note = "g".repeat(200);
    const data: TableWidgetData = {
      columns: [{ header: "What to do" }, { header: "Record", kind: "link", linkLabel: "Open record" }],
      rows: [{ name: "Row 1", cells: [note, "https://app.example.com/r/1"] }],
      total: 1,
    };
    render(<TableWidget data={data} isLoading={false} isError={false} config={{}} labels={LABELS} />);
    const wrapper = screen.getByText(note).parentElement as HTMLElement;
    expect(wrapper).toHaveClass("min-w-[16rem]");
    expect(wrapper).not.toHaveClass("max-w-md");
  });

  it("opens the full text from Read more without firing the row click", async () => {
    overflow.add(CUT);
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(
      <TableWidget
        data={noteData(CUT)}
        isLoading={false}
        isError={false}
        config={{ rowClick: "openMedia" }}
        labels={LABELS}
        onRowClick={onRowClick}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Read more" }));
    expect(screen.getAllByText(CUT)).toHaveLength(2);
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("re-checks cells when a web font finishes loading", () => {
    const fonts = new EventTarget();
    Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
    try {
      render(
        <TableWidget data={noteData(CUT)} isLoading={false} isError={false} config={{}} labels={LABELS} />,
      );
      expect(screen.queryByRole("button", { name: "Read more" })).toBeNull();
      overflow.add(CUT);
      act(() => {
        fonts.dispatchEvent(new Event("loadingdone"));
      });
      expect(screen.getByRole("button", { name: "Read more" })).toBeInTheDocument();
    } finally {
      delete (document as { fonts?: unknown }).fonts;
    }
  });

  it("re-checks cells once fonts are ready, for a font that loaded before the listener was added", async () => {
    let resolveReady: () => void = () => {};
    const fonts = Object.assign(new EventTarget(), {
      ready: new Promise<void>((resolve) => {
        resolveReady = resolve;
      }),
    });
    Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
    try {
      render(
        <TableWidget data={noteData(CUT)} isLoading={false} isError={false} config={{}} labels={LABELS} />,
      );
      expect(screen.queryByRole("button", { name: "Read more" })).toBeNull();
      overflow.add(CUT);
      await act(async () => {
        resolveReady();
        await fonts.ready;
      });
      expect(screen.getByRole("button", { name: "Read more" })).toBeInTheDocument();
    } finally {
      delete (document as { fonts?: unknown }).fonts;
    }
  });

  it("keeps an open Read more popover when a resize makes the text fit", async () => {
    const original = window.ResizeObserver;
    const observers = mockResizeObservers();
    try {
      overflow.add(CUT);
      const user = userEvent.setup();
      render(
        <TableWidget data={noteData(CUT)} isLoading={false} isError={false} config={{}} labels={LABELS} />,
      );
      await user.click(screen.getByRole("button", { name: "Read more" }));
      expect(screen.getAllByText(CUT)).toHaveLength(2);

      // The column widens: the text now fits, but the open popover stays.
      overflow.delete(CUT);
      const clampObserver = observers.find((o) => o.targets.some((t) => t.classList.contains("line-clamp-3")));
      act(() => {
        clampObserver?.callback(
          clampObserver.targets.map((target) => ({ target }) as ResizeObserverEntry),
          {} as ResizeObserver,
        );
      });
      expect(screen.getAllByText(CUT)).toHaveLength(2);
    } finally {
      window.ResizeObserver = original;
    }
  });

  it("re-checks every cell through one ResizeObserver per table", () => {
    const original = window.ResizeObserver;
    const observers = mockResizeObservers();
    try {
      render(
        <TableWidget data={noteData(FITS, CUT)} isLoading={false} isError={false} config={{}} labels={LABELS} />,
      );
      const clampObservers = observers.filter((o) => o.targets.some((t) => t.classList.contains("line-clamp-3")));
      expect(clampObservers).toHaveLength(1);
      expect(clampObservers[0].targets).toHaveLength(2);
      expect(screen.queryByRole("button", { name: "Read more" })).toBeNull();

      // The column narrows: the clamp now cuts the text.
      overflow.add(CUT);
      act(() => {
        const { callback, targets } = clampObservers[0];
        callback(
          targets.map((target) => ({ target }) as ResizeObserverEntry),
          {} as ResizeObserver,
        );
      });
      expect(screen.getAllByRole("button", { name: "Read more" })).toHaveLength(1);
    } finally {
      window.ResizeObserver = original;
    }
  });
});

describe("TableWidget top scrollbar", () => {
  it("renders a mirrored top scrollbar only when the table overflows its container", () => {
    const { container, rerender } = render(
      <TableWidget data={DATA} isLoading={false} isError={false} config={{}} labels={LABELS} />,
    );
    // jsdom reports 0 for scrollWidth/clientWidth: no overflow, no bar.
    expect(screen.queryByTestId("table-top-scrollbar")).toBeNull();

    const table = container.querySelector("table") as HTMLTableElement;
    const wrapper = table.parentElement as HTMLElement;
    Object.defineProperty(table, "scrollWidth", { configurable: true, value: 1600 });
    Object.defineProperty(wrapper, "clientWidth", { configurable: true, value: 800 });

    // A data change re-measures; the bar appears sized to the table width.
    rerender(
      <TableWidget
        data={{ ...DATA, rows: [...DATA.rows] }}
        isLoading={false}
        isError={false}
        config={{}}
        labels={LABELS}
      />,
    );
    const bar = screen.getByTestId("table-top-scrollbar");
    expect(bar).toBeInTheDocument();
    expect((bar.firstElementChild as HTMLElement).style.width).toBe("1600px");
  });
});

describe("TableWidget cards", () => {
  const CARD_DATA: TableWidgetData = {
    columns: [{ header: "Track" }, { header: "Speaker" }, { header: "Room" }],
    rows: [
      {
        name: "Opening keynote",
        mediaId: "m1",
        mediaType: "video",
        mediaUrl: "https://media.example/m1.mp4",
        durationSec: 3725,
        cells: ["Health", "Ada", "Hall A"],
      },
      { name: "Podcast live", mediaId: "m2", mediaType: "audio", cells: ["Tech", "Grace", "Hall B"] },
    ],
    total: 2,
  };
  const cardConfig = {
    display: "cards" as const,
    rowClick: "openMedia" as const,
    card: { subtitleColumns: ["Track", "Speaker"], detailColumns: ["Room"] },
  };

  const PLAY_OVERLAY = '[data-testid="session-card-play"]';

  it("shows a card skeleton grid while loading, then a card per row with a topic chip and play overlay that opens the media on click", async () => {
    const onRowClick = vi.fn();
    const { container, rerender } = render(
      <TableWidget data={undefined} isLoading={true} isError={false} config={cardConfig} labels={LABELS} />,
    );
    expect(container.querySelectorAll(".aspect-video")).toHaveLength(3);

    rerender(
      <TableWidget
        data={CARD_DATA}
        isLoading={false}
        isError={false}
        config={cardConfig}
        labels={LABELS}
        onRowClick={onRowClick}
      />,
    );
    expect(container.querySelector("table")).toBeNull();
    expect(screen.getByRole("heading", { name: "Opening keynote" })).toBeInTheDocument();
    expect(screen.getByText("Health")).toBeInTheDocument();
    expect(screen.getByText("Ada").tagName).toBe("P");
    expect(screen.getByText("Hall A")).toBeInTheDocument();
    expect(screen.getByText("1:02:05")).toBeInTheDocument();
    expect(container.querySelectorAll(PLAY_OVERLAY)).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Opening keynote" }));
    expect(onRowClick).toHaveBeenCalledWith("m1");
  });

  it("renders plain cards without a play overlay when row click is off and the shared empty state when search matches nothing", async () => {
    const { container } = render(
      <TableWidget
        data={CARD_DATA}
        isLoading={false}
        isError={false}
        config={{ ...cardConfig, rowClick: "none", searchable: true }}
        labels={LABELS}
      />,
    );
    expect(screen.getByRole("heading", { name: "Opening keynote" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.querySelector(PLAY_OVERLAY)).toBeNull();

    await userEvent.type(screen.getByRole("searchbox"), "zzz");
    expect(screen.getByText("No rows")).toBeInTheDocument();
    expect(screen.getByText("Nothing matched.")).toBeInTheDocument();
  });

  it("loads the poster only once in view, skips audio, and falls back to hidden title initials when the video fails", async () => {
    const observers: Array<(entries: Array<{ isIntersecting: boolean }>) => void> = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
          observers.push(cb);
        }
        observe() {}
        disconnect() {}
      },
    );
    const { container } = render(
      <TableWidget data={CARD_DATA} isLoading={false} isError={false} config={cardConfig} labels={LABELS} />,
    );
    expect(container.querySelector("video")).toBeNull();

    act(() => observers.forEach((cb) => cb([{ isIntersecting: true }])));
    expect(container.querySelectorAll("video")).toHaveLength(1);
    expect(screen.getByText("Audio")).toBeInTheDocument();

    const video = container.querySelector("video") as HTMLVideoElement;
    expect(video.getAttribute("src")).toBe("https://media.example/m1.mp4#t=3");
    fireEvent.error(video);
    await waitFor(() => expect(container.querySelector("video")).toBeNull());
    expect(screen.getByText("OK")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByText("PL")).toBeNull();
    vi.unstubAllGlobals();
  });


  it("shows the thumbnail, falls back to a video frame, and loads at most two frames, freeing slots on metadata, data, error, timeout or unmount", () => {
    const posterRows = Array.from({ length: 6 }, (_, i) => ({
      name: `Session ${i + 1}`,
      mediaId: `m${i + 1}`,
      mediaType: "video" as const,
      mediaUrl: `https://media.example/${i + 1}.mp4`,
      cells: [],
    }));
    const renderPosters = (rows: TableWidgetData["rows"]) =>
      render(
        <TableWidget
          data={{ columns: [], rows, total: rows.length }}
          isLoading={false}
          isError={false}
          config={{ display: "cards" }}
          labels={LABELS}
        />,
      );
    vi.useFakeTimers();
    try {
      const grid = renderPosters(posterRows);
      const videos = () => Array.from(grid.container.querySelectorAll("video"));
      const srcs = () => videos().map((v) => v.getAttribute("src"));
      expect(videos()).toHaveLength(2);
      act(() => {
        fireEvent.loadedMetadata(videos()[0]);
      });
      expect(videos()).toHaveLength(3);
      act(() => {
        fireEvent.loadedData(videos()[1]);
      });
      expect(videos()).toHaveLength(4);
      act(() => {
        fireEvent.error(videos()[2]);
      });
      expect(srcs()).toContain("https://media.example/5.mp4#t=3");
      expect(srcs()).not.toContain("https://media.example/6.mp4#t=3");
      act(() => {
        vi.advanceTimersByTime(8000);
      });
      expect(srcs()).toContain("https://media.example/6.mp4#t=3");

      const thumb = renderPosters([{ ...posterRows[0], mediaId: "t", thumbnailUrl: "https://media.example/t.jpg" }]);
      const img = thumb.container.querySelector("img") as HTMLImageElement;
      expect(img).toHaveAttribute("src", "https://media.example/t.jpg");
      expect(img).toHaveAttribute("loading", "lazy");
      expect(img).toHaveAttribute("alt", "");
      expect(thumb.container.querySelector("video")).toBeNull();
      fireEvent.error(img);
      expect(thumb.container.querySelector("img")).toBeNull();
      expect(thumb.container.querySelector("video")).toHaveAttribute("src", "https://media.example/1.mp4#t=3");

      const waiting = renderPosters([{ ...posterRows[0], mediaId: "w", mediaUrl: "https://media.example/w.mp4" }]);
      expect(waiting.container.querySelector("video")).toBeNull();
      grid.unmount();
      expect(waiting.container.querySelector("video")).toHaveAttribute("src", "https://media.example/w.mp4#t=3");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("TableWidget cards: hero and rows", () => {
  const ROW_DATA: TableWidgetData = {
    columns: [{ header: "Track" }, { header: "Speaker" }, { header: "Room" }, { header: "Notes" }],
    rows: [
      { name: "Session A", mediaId: "a", mediaType: "video", mediaUrl: "https://media.example/a.mp4", durationSec: 60, cells: ["Health", "Ada", "Hall 1"] },
      { name: "Session B", mediaId: "b", mediaType: "video", cells: ["Tech", "Grace", "Hall 2"] },
      { name: "Session C", mediaId: "c", mediaType: "video", cells: ["Tech", "Linus", "Hall 2"] },
      { name: "Session D", mediaId: "d", mediaType: "video", cells: ["Tech", "Ada", "Hall 3"] },
      { name: "Session E", mediaId: "e", mediaType: "video", cells: ["Culture", "Grace", "Hall 3"] },
      { name: "Session F", mediaId: "f", mediaType: "video", cells: [null, "Ada", "Hall 3"] },
    ],
    total: 6,
  };
  const LABELS_X = {
    ...LABELS,
    cardLabels: { play: "Watch", otherRow: "More", rowCount: (n: number) => `${n} sessions` },
  };
  const base = {
    display: "cards" as const,
    rowClick: "openMedia" as const,
    card: { subtitleColumns: ["Track", "Speaker"], detailColumns: ["Room"] },
  };
  const renderWidget = (card: Record<string, unknown>, extra: Record<string, unknown> = {}, onRowClick = vi.fn()) =>
    render(
      <TableWidget
        data={ROW_DATA}
        isLoading={false}
        isError={false}
        config={{ ...base, ...extra, card: { ...base.card, ...card } }}
        labels={LABELS_X}
        onRowClick={onRowClick}
      />,
    );
  const rowHeadings = () =>
    screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent)
      .filter((t) => /sessions$/.test(t ?? ""));

  it("groups cards into ordered rows with a trailing blank row, scrolls and opens them, and falls back to the paged grid without row values", async () => {
    for (const rowBy of [undefined, "Missing header", "Notes"]) {
      const { unmount } = renderWidget({ layout: "rows", rowBy }, { pageSize: 2 });
      expect(screen.queryAllByTestId("session-card-row")).toHaveLength(0);
      expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(2);
      expect(screen.getByLabelText("Next page")).toBeInTheDocument();
      unmount();
    }

    const ordered = renderWidget({ layout: "rows", rowBy: "Track", rowOrder: ["Culture", "Missing", "Health"] });
    expect(rowHeadings()).toEqual(["Culture1 sessions", "Health1 sessions", "Tech3 sessions", "More1 sessions"]);
    ordered.unmount();

    const scrollBy = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollBy", { configurable: true, value: scrollBy });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, value: 400 });
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, value: 1600 });
    try {
      const onRowClick = vi.fn();
      renderWidget({ layout: "rows", rowBy: "Track" }, { pageSize: 2 }, onRowClick);
      expect(screen.getAllByTestId("session-card-row")).toHaveLength(4);
      expect(rowHeadings()).toEqual(["Tech3 sessions", "Health1 sessions", "Culture1 sessions", "More1 sessions"]);
      expect(screen.queryByLabelText("Next page")).toBeNull();
      expect(screen.getByRole("button", { name: "Scroll left: Tech" })).toBeDisabled();
      await userEvent.click(screen.getByRole("button", { name: "Scroll right: Tech" }));
      expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: 360 }));
      await userEvent.click(screen.getByRole("button", { name: "Session E" }));
      expect(onRowClick).toHaveBeenCalledWith("e");
    } finally {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollBy;
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth;
    }
  });

  it("shows the first sorted record as a hero that opens on Play, leaves it out of the grid and rows, and drops Play when row click is off", async () => {
    const onRowClick = vi.fn();
    const grid = renderWidget({ hero: true }, {}, onRowClick);
    const hero = screen.getByTestId("session-card-hero");
    expect(within(hero).getByRole("heading", { name: "Session A" })).toBeInTheDocument();
    expect(within(hero).getByText("Health")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { name: "Session A" })).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(6);
    await userEvent.click(within(hero).getByRole("button", { name: /Watch/ }));
    expect(onRowClick).toHaveBeenCalledWith("a");
    grid.unmount();

    renderWidget(
      { hero: true, layout: "rows", rowBy: "Track" },
      { rowClick: "none", sort: { column: "Room", dir: "desc" } },
    );
    const sortedHero = screen.getByTestId("session-card-hero");
    expect(within(sortedHero).queryByRole("button")).toBeNull();
    const heroTitle = within(sortedHero).getByRole("heading").textContent ?? "";
    expect(heroTitle).not.toBe("Session A");
    expect(screen.getAllByRole("heading", { name: heroTitle })).toHaveLength(1);
  });
});

describe("TableWidget speaker avatars", () => {
  const PHOTO = "https://photos.example/alex.jpg";
  const lookup = (name: string) => (name === "Alex Rivera" ? PHOTO : undefined);
  const LONG_NAME = "A very long media name ".repeat(8).trim();

  it("shows lazy no-referrer photos or initials on group rows and cards, round by default and square on request, only when a lookup is given", async () => {
    const onGroupRowClick = vi.fn();
    const groups = render(
      <TableWidget
        data={{
          columns: [{ header: "Sessions", format: "number" }],
          rows: [
            { name: "Alex Rivera", cells: [4] },
            { name: "Sam Chen", cells: [2] },
            { name: LONG_NAME, mediaId: "m9", cells: [1] },
          ],
          total: 3,
        }}
        isLoading={false}
        isError={false}
        config={{}}
        labels={LABELS}
        rowAvatar={lookup}
        onGroupRowClick={onGroupRowClick}
      />,
    );
    const imgs = groups.container.querySelectorAll("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toHaveAttribute("src", PHOTO);
    expect(imgs[0]).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(imgs[0]).toHaveAttribute("loading", "lazy");
    expect(screen.getByText("SC")).toBeInTheDocument();
    expect(screen.getByTitle(LONG_NAME)).toHaveTextContent(LONG_NAME);
    expect(screen.queryByText("AV")).toBeNull();
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    await userEvent.click(screen.getByText("Alex Rivera"));
    expect(onGroupRowClick).toHaveBeenCalledWith("Alex Rivera");
    groups.unmount();

    const cardData: TableWidgetData = {
      columns: [{ header: "Track" }, { header: "Speaker" }],
      rows: [
        { name: "Opening keynote", mediaId: "m1", mediaType: "audio", cells: ["Health", "Alex Rivera"] },
        { name: "Panel", mediaId: "m2", mediaType: "audio", cells: ["Tech", "Sam Chen"] },
      ],
      total: 2,
    };
    const cardConfig = { display: "cards" as const, card: { subtitleColumns: ["Track"], imageColumn: "Speaker" } };
    const cards = render(
      <TableWidget data={cardData} isLoading={false} isError={false} config={cardConfig} labels={LABELS} cardAvatar={lookup} avatarShape="square" />,
    );
    const cardImgs = cards.container.querySelectorAll("img");
    expect(cardImgs).toHaveLength(1);
    expect(cardImgs[0]).toHaveAttribute("src", PHOTO);
    expect(cardImgs[0]).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    cards.unmount();

    const plain = render(
      <TableWidget data={cardData} isLoading={false} isError={false} config={cardConfig} labels={LABELS} />,
    );
    expect(plain.container.querySelector("img")).toBeNull();
  });
});

describe("TableWidget link columns", () => {
  const URL_1 = "https://app.example.com/v2/location/LOC1/contacts/detail/CON1?center=conversations";
  const LINK_DATA: TableWidgetData = {
    columns: [
      { header: "Outcome" },
      { header: "Record", kind: "link", linkLabel: "Open record" },
    ],
    rows: [
      { name: "Alpha", mediaId: "m1", cells: ["Booked", URL_1] },
      { name: "Bravo", mediaId: "m2", cells: ["Lost", null] },
      { name: "Charlie", mediaId: "m3", cells: ["Lost", "http://app.example.com/x"] },
      { name: "Delta", mediaId: "m4", cells: ["Lost", "javascript:alert(1)"] },
    ],
    total: 4,
  };

  const renderLinks = (config = {}, onRowClick = vi.fn()) => {
    const utils = render(
      <TableWidget
        data={LINK_DATA}
        isLoading={false}
        isError={false}
        config={{ rowClick: "openMedia", ...config }}
        labels={LABELS}
        onRowClick={onRowClick}
      />,
    );
    return { ...utils, onRowClick };
  };

  it("renders an https cell as a new-tab link named by its label and the new-tab notice", () => {
    renderLinks();
    const link = screen.getByRole("link", { name: "Open record (opens in a new tab)" });
    expect(link).toHaveAttribute("href", URL_1);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.queryByText(URL_1)).toBeNull();
  });

  it("renders an empty, http or javascript: cell as a dash with no link", () => {
    const { container } = renderLinks();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    const rows = dataRows(container);
    for (const row of rows.slice(1)) {
      expect(row.querySelectorAll("td")[2].textContent).toBe("—");
    }
  });

  it("opens the link and never the row on click", async () => {
    const { onRowClick } = renderLinks();
    await userEvent.click(screen.getByRole("link", { name: /Open record/ }));
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("does not turn Enter or Space on the link into a row click", async () => {
    const user = userEvent.setup();
    const { onRowClick } = renderLinks();
    const link = screen.getByRole("link", { name: /Open record/ });
    link.focus();
    const enter = fireEvent.keyDown(link, { key: "Enter" });
    fireEvent.keyDown(link, { key: " " });
    expect(enter).toBe(true); // not default-prevented, so the browser follows the link
    expect(onRowClick).not.toHaveBeenCalled();

    // The row itself still opens with Enter.
    (link.closest("tr") as HTMLElement).focus();
    await user.keyboard("{Enter}");
    expect(onRowClick).toHaveBeenCalledWith("m1");
  });

  it("gives the link column a plain header that does not sort", async () => {
    renderLinks();
    const header = screen.getByRole("columnheader", { name: "Record" });
    await userEvent.click(header);
    expect(header).not.toHaveAttribute("aria-sort");
    expect(screen.getByRole("columnheader", { name: "Outcome" })).toHaveClass("cursor-pointer");
    expect(header).not.toHaveClass("cursor-pointer");
  });

  it("ignores a configured sort on the link column", () => {
    const { container } = renderLinks({ sort: { column: "Record", dir: "asc" } });
    expect(dataRows(container).map((r) => r.querySelector("td")?.textContent)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  });

  it("does not match search text inside a link URL", async () => {
    const { container } = renderLinks({ searchable: true });
    await userEvent.type(screen.getByLabelText("Search rows"), "LOC1");
    expect(screen.getByText("No rows")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Search rows"));
    await userEvent.type(screen.getByLabelText("Search rows"), "booked");
    expect(dataRows(container)).toHaveLength(1);
  });

  it("leaves the link column off card lines", () => {
    render(
      <TableWidget
        data={{
          columns: [
            { header: "Record", kind: "link", linkLabel: "Open record" },
            { header: "Outcome" },
          ],
          rows: [{ mediaId: "m1", cells: [URL_1, "Booked"] }],
          total: 1,
        }}
        isLoading={false}
        isError={false}
        config={{ display: "cards" }}
        labels={LABELS}
      />,
    );
    expect(screen.getByRole("heading", { name: "Booked" })).toBeInTheDocument();
    expect(screen.queryByText(URL_1)).toBeNull();
  });
});

describe("TableWidget dashboard decimals", () => {
  const SCORES: TableWidgetData = {
    columns: [{ header: "Avg score" }, { header: "Share", format: "percent" }],
    rows: [{ name: "Amy", cells: [53.7, 1 / 3] }],
    total: 1,
  };

  it("keeps two decimals by default", () => {
    render(<TableWidget data={SCORES} isLoading={false} isError={false} config={{}} labels={LABELS} />);
    expect(screen.getByText("53.70")).toBeInTheDocument();
    expect(screen.getByText("33.33%")).toBeInTheDocument();
  });

  it("shows the dashboard's own decimals without trailing zeros", () => {
    render(
      <DashboardNumberFormatProvider decimals={1}>
        <TableWidget data={SCORES} isLoading={false} isError={false} config={{}} labels={LABELS} />
      </DashboardNumberFormatProvider>,
    );
    expect(screen.getByText("53.7")).toBeInTheDocument();
    expect(screen.getByText("33.3%")).toBeInTheDocument();
  });
});
