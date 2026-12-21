/**
 * Table widget body (presentational) — a spec-driven data table with client-side
 * sorting, optional search, per-cell threshold coloring, and optional row
 * navigation to a media item. Reuses the package Table primitives; all
 * user-facing strings are injected via `labels`.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import type { DashboardProfileImageShape } from "@speakai/shared";
import { cn } from "../../utils/cn";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
  TableSortHead,
  TableEmpty,
  type SortDirection,
} from "../Table";
import { AVATAR_SHAPE_PROPS, Avatar } from "../Avatar";
import { Popover } from "../Popover";
import { WidgetError, WidgetEmpty } from "./widget-states";
import { BarChart3Icon, ChevronDownIcon } from "./icons";
import {
  resolveThresholdStatus,
  THRESHOLD_TEXT_CLASS,
  type SpecThreshold,
} from "./spec-thresholds";
import { formatCount, formatDurationHuman, formatPercentShare } from "./format";
import { useDashboardDecimals } from "./number-format-context";
import { DashboardLinkCell, isLinkColumn } from "./link-cell";
import {
  SessionCardGrid,
  SessionCardGridSkeleton,
  type SessionCardConfig,
  type SessionCardData,
  type SessionCardLabels,
} from "./session-cards";

// ── Data contract ────────────────────────────────────────────────────────────

export interface TableWidgetColumn {
  header: string;
  thresholds?: SpecThreshold[];
  format?: "number" | "duration" | "percent";
  /** A link column: each cell is an https URL built by the server, shown as `linkLabel`. Not searched, sorted or put on cards. */
  kind?: "link";
  linkLabel?: string;
}

export interface TableWidgetRow {
  name?: string;
  mediaId?: string;
  durationSec?: number;
  mediaType?: "video" | "audio";
  mediaUrl?: string;
  thumbnailUrl?: string;
  cells: (string | number | null)[];
}

export interface TableWidgetData {
  columns: TableWidgetColumn[];
  rows: TableWidgetRow[];
  total: number;
}

// ── Props ────────────────────────────────────────────────────────────────────

export interface TableWidgetConfig {
  sort?: { column: string; dir: "asc" | "desc" };
  searchable?: boolean;
  rowClick?: "openMedia" | "none";
  /** Rows shown per page before the pager appears. Defaults to 25. */
  pageSize?: number;
  display?: "table" | "cards";
  card?: SessionCardConfig;
}

export interface TableWidgetLabels {
  title: string;
  empty: string;
  emptyDescription?: string;
  error: string;
  retry?: string;
  searchPlaceholder: string;
  nameHeader: string;
  totalCaption?: string;
  /** Trigger label on clamped text cells. Defaults to "Read more". */
  readMore?: string;
  /** Pager: rows-per-page select label. Defaults to "Rows per page". */
  rowsPerPage?: string;
  /** Pager: previous-page button label. Defaults to "Previous page". */
  previousPage?: string;
  /** Pager: next-page button label. Defaults to "Next page". */
  nextPage?: string;
  /** Pager: range summary. Defaults to "{from}–{to} of {total}". */
  pageSummary?: (from: number, to: number, total: number) => string;
  /** Screen-reader suffix on link-column links. Defaults to "(opens in a new tab)". */
  opensInNewTab?: string;
  audioOnly?: string;
  cardLabels?: SessionCardLabels;
}

export interface TableWidgetProps {
  data?: TableWidgetData;
  isLoading: boolean;
  isError: boolean;
  config: TableWidgetConfig;
  labels: TableWidgetLabels;
  onRowClick?: (mediaId: string) => void;
  /** Group rows (rowsAre: "groups") become clickable and report the group's value, e.g. an Account ID. */
  onGroupRowClick?: (groupName: string) => void;
  rowAvatar?: (rowName: string) => string | undefined;
  cardAvatar?: (value: string) => string | undefined;
  avatarShape?: DashboardProfileImageShape;
  onRetry?: () => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const NAME_SORT_KEY = "name";

function columnSortKey(index: number): string {
  return `col-${index}`;
}

function cellText(cell: string | number | null): string {
  return cell == null ? "" : String(cell);
}

function compareCells(
  a: string | number | null,
  b: string | number | null,
): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { sensitivity: "base" });
}

function formatCell(
  cell: string | number | null,
  format: TableWidgetColumn["format"],
  decimals?: number,
): string {
  if (cell == null) return "—";
  if (typeof cell !== "number") return cell;
  if (format === "duration") return formatDurationHuman(cell);
  if (format === "percent") return formatPercentShare(cell * 100, decimals);
  return formatCount(cell, decimals);
}

function cardLine(
  cell: string | number | null | undefined,
  format: TableWidgetColumn["format"],
  decimals?: number,
): string | null {
  if (cell == null || cell === "") return null;
  return formatCell(cell, format, decimals);
}

function toCard(
  row: TableWidgetRow,
  index: number,
  columns: TableWidgetColumn[],
  card: SessionCardConfig | undefined,
  cardAvatar?: (value: string) => string | undefined,
  avatarShape?: DashboardProfileImageShape,
  decimals?: number,
): SessionCardData {
  // A link cell is a URL, never card text.
  const lineFor = (header: string): string | null => {
    const col = columns.findIndex((c) => c.header === header);
    return col < 0 || isLinkColumn(columns[col]) ? null : cardLine(row.cells[col], columns[col].format, decimals);
  };
  const linesFor = (headers: string[] = []): string[] =>
    headers.map(lineFor).filter((line): line is string => !!line);

  const textColumns = columns.filter((c) => !isLinkColumn(c));
  const configuredTitle = card?.titleColumn ? lineFor(card.titleColumn) : null;
  // Without a card config the first two text columns become the detail lines.
  const detailHeaders = card ? card.detailColumns : textColumns.slice(0, 2).map((c) => c.header);

  const avatarName = card?.imageColumn && cardAvatar ? lineFor(card.imageColumn) : null;
  const avatarSrc = avatarName ? cardAvatar?.(avatarName) : undefined;

  return {
    key: row.mediaId ?? `${row.name ?? ""}-${index}`,
    group: card?.rowBy ? (lineFor(card.rowBy) ?? undefined) : undefined,
    mediaId: row.mediaId,
    mediaType: row.mediaType,
    mediaUrl: row.mediaUrl,
    thumbnailUrl: row.thumbnailUrl,
    durationSec: row.durationSec,
    title: configuredTitle ?? row.name ?? (textColumns[0] ? lineFor(textColumns[0].header) : null) ?? "—",
    subtitles: linesFor(card?.subtitleColumns),
    details: linesFor(detailHeaders),
    ...(avatarSrc && avatarName ? { avatarSrc, avatarName, avatarShape } : {}),
  };
}

/** Text cells up to this length render on one line (dates, outcomes, stage names). */
const SHORT_TEXT_LIMIT = 24;
/** Text cells past this length get a wider 16rem to 28rem column (uncapped in the last column). */
const LONG_TEXT_LIMIT = 140;
/** Minimum width of a text column, for wrapping and empty cells alike. */
const TEXT_COLUMN_MIN_WIDTH = "min-w-[12rem]";

/** Rows per page when the config sets none. */
const DEFAULT_PAGE_SIZE = 25;

/** Page-size choices offered in the pager. */
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

function normalizePageSize(size: number | undefined): number {
  if (typeof size !== "number" || !Number.isFinite(size) || size < 1) return DEFAULT_PAGE_SIZE;
  return Math.floor(size);
}

/**
 * Horizontal scrollbar mirrored above a wide table. Wide codebook-style tables
 * otherwise only expose a scrollbar below the last row, which is off-screen
 * for any table taller than the viewport. The bar renders only while the
 * table overflows, and scroll position is kept in sync in both directions.
 */
function useMirroredScrollbar(tableRef: RefObject<HTMLTableElement | null>, revision: unknown) {
  const topRef = useRef<HTMLDivElement | null>(null);
  const [scrollWidth, setScrollWidth] = useState(0);
  const [overflows, setOverflows] = useState(false);
  const syncing = useRef(false);

  const scrollContainer = useCallback(
    () => tableRef.current?.parentElement ?? null,
    [tableRef],
  );

  useEffect(() => {
    const table = tableRef.current;
    const container = scrollContainer();
    if (!table || !container) return;

    const measure = () => {
      setScrollWidth(table.scrollWidth);
      setOverflows(table.scrollWidth > container.clientWidth + 1);
    };
    measure();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(table);
    observer.observe(container);
    return () => observer.disconnect();
    // `revision` re-measures once the table mounts after loading and whenever
    // the rendered rows or columns change.
  }, [tableRef, scrollContainer, revision]);

  useEffect(() => {
    const container = scrollContainer();
    if (!container) return;
    const onScroll = () => {
      if (syncing.current || !topRef.current) return;
      syncing.current = true;
      topRef.current.scrollLeft = container.scrollLeft;
      syncing.current = false;
    };
    container.addEventListener("scroll", onScroll, { passive: true });
    return () => container.removeEventListener("scroll", onScroll);
  }, [scrollContainer, overflows]);

  const onTopScroll = useCallback(() => {
    const container = scrollContainer();
    if (syncing.current || !container || !topRef.current) return;
    syncing.current = true;
    container.scrollLeft = topRef.current.scrollLeft;
    syncing.current = false;
  }, [scrollContainer]);

  return { topRef, scrollWidth, overflows, onTopScroll };
}

// useLayoutEffect warns in SSR, so the server falls back to useEffect.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type ClampObserve = (element: HTMLElement, onResize: () => void) => () => void;

/**
 * One ResizeObserver per table for every clamped text cell, so a 100-row
 * page does not create 100 observers. Updates run in flushSync because
 * ResizeObserver callbacks fire before paint: the Read more button appears or
 * disappears in the same frame as the resize, with no flicker.
 */
function useClampObserver(): ClampObserve {
  const observerRef = useRef<ResizeObserver | null>(null);
  const callbacks = useRef(new Map<Element, () => void>());

  // Cells register in their own layout effects, which run before this
  // component's effects, so the observer is created on first use.
  const observe = useCallback<ClampObserve>((element, onResize) => {
    if (typeof ResizeObserver === "undefined") return () => {};
    if (!observerRef.current) {
      observerRef.current = new ResizeObserver((entries) => {
        flushSync(() => {
          for (const entry of entries) callbacks.current.get(entry.target)?.();
        });
      });
    }
    const observer = observerRef.current;
    callbacks.current.set(element, onResize);
    observer.observe(element);
    return () => {
      callbacks.current.delete(element);
      observer.unobserve(element);
    };
  }, []);

  // A web font that loads after first paint can change whether text overflows
  // while the clamped box keeps its 3-line height, which the observer misses.
  // `ready` covers a font that finished between the cells' measure and this effect,
  // when its loadingdone event already fired.
  useEffect(() => {
    const fonts = typeof document === "undefined" ? undefined : document.fonts;
    let active = true;
    const recheck = () => {
      if (!active) return;
      flushSync(() => {
        for (const onResize of callbacks.current.values()) onResize();
      });
    };
    fonts?.addEventListener?.("loadingdone", recheck);
    fonts?.ready?.then(recheck, () => {});
    return () => {
      active = false;
      fonts?.removeEventListener?.("loadingdone", recheck);
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
  }, []);

  return observe;
}

/** True when the clamp hides text. The 1px allowance absorbs subpixel rounding; a hidden line is far taller. */
function isClamped(element: HTMLElement): boolean {
  return element.scrollHeight > element.clientHeight + 1;
}

interface TablePagerProps {
  page: number;
  pageSize: number;
  total: number;
  labels: TableWidgetLabels;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

function TablePager({ page, pageSize, total, labels, onPageChange, onPageSizeChange }: TablePagerProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : page * pageSize + 1;
  const to = Math.min(total, (page + 1) * pageSize);
  const summary = labels.pageSummary
    ? labels.pageSummary(from, to, total)
    : `${from}\u2013${to} of ${total}`;
  const buttonClass =
    "h-8 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";
  const sizeOptions = PAGE_SIZE_OPTIONS.includes(pageSize as (typeof PAGE_SIZE_OPTIONS)[number])
    ? [...PAGE_SIZE_OPTIONS]
    : [...PAGE_SIZE_OPTIONS, pageSize].sort((a, b) => a - b);

  return (
    // Left-aligned on purpose: shared dashboards float a chat button in the
    // bottom-right corner, which would sit on top of right-aligned controls.
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
      <label className="flex items-center gap-2">
        <span>{labels.rowsPerPage ?? "Rows per page"}</span>
        {/* A native <select> keeps keyboard and screen reader behaviour. The browser arrow is hidden so
            the chevron matches the dashboard filter selects: same icon, size, colour and right inset
            (the select's padding plus its 1px border, since the chevron sits on the borderless wrapper).
            Plain px insets and my-auto centring keep every class in the generated safelist. */}
        <span className="relative inline-flex">
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-8 appearance-none rounded-md border border-border bg-background pl-2 pr-7 text-xs text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:pl-3 sm:pr-9"
          >
            {sizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <ChevronDownIcon className="pointer-events-none absolute inset-y-0 right-[9px] my-auto h-3.5 w-3.5 text-muted-foreground sm:right-[13px] sm:h-4 sm:w-4" />
        </span>
      </label>
      <div className="flex items-center gap-2">
        <span aria-live="polite">{summary}</span>
        <button
          type="button"
          className={buttonClass}
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 0}
          aria-label={labels.previousPage ?? "Previous page"}
        >
          {"\u2039"}
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount - 1}
          aria-label={labels.nextPage ?? "Next page"}
        >
          {"\u203a"}
        </button>
      </div>
    </div>
  );
}

/**
 * Clamped preview of a wrapping text cell with the full text in a popover, so
 * narrative fields (briefs, summaries, coaching notes) keep table rows scannable.
 * The trigger stops click propagation so opening it never fires the row's
 * openMedia navigation.
 */
function ClampedTextCell({
  text,
  wide,
  lastColumn,
  readMoreLabel,
  observe,
}: {
  text: string;
  /** Long narrative text gets a wider, capped column. */
  wide: boolean;
  /**
   * In the last text column the wide text drops its 28rem cap and fills the cell, since
   * only fixed-width link columns can follow it and the cap would only leave an empty band.
   */
  lastColumn: boolean;
  readMoreLabel: string;
  observe: ClampObserve;
}) {
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [clamped, setClamped] = useState(false);
  // Keeps an open popover mounted when a resize makes the text fit.
  const [open, setOpen] = useState(false);

  // Measured before paint, so the first frame already shows or hides Read more.
  useIsoLayoutEffect(() => {
    const element = textRef.current;
    if (element) setClamped(isClamped(element));
  }, [text]);

  useIsoLayoutEffect(() => {
    const element = textRef.current;
    if (!element) return;
    return observe(element, () => setClamped(isClamped(element)));
  }, [observe]);

  return (
    <div className={wide ? cn("min-w-[16rem]", !lastColumn && "max-w-md") : TEXT_COLUMN_MIN_WIDTH}>
      <span ref={textRef} className="line-clamp-3 whitespace-pre-line">
        {text}
      </span>
      {(clamped || open) && (
        <span onClick={(e) => e.stopPropagation()}>
          <Popover
            open={open}
            onOpenChange={setOpen}
            side="bottom"
            align="start"
            trigger={
              <button
                type="button"
                className="mt-1 text-xs font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                {readMoreLabel}
              </button>
            }
          >
            <div className="max-h-72 w-80 max-w-[80vw] overflow-y-auto whitespace-pre-line p-1 text-sm text-popover-foreground">
              {text}
            </div>
          </Popover>
        </span>
      )}
    </div>
  );
}

// ── Component ────────────────────────────────────────────────────────────────

export function TableWidget({
  data,
  isLoading,
  isError,
  config,
  labels,
  onRowClick,
  onGroupRowClick,
  rowAvatar,
  cardAvatar,
  avatarShape = "round",
  onRetry,
}: TableWidgetProps) {
  const columns = data?.columns ?? [];
  const decimals = useDashboardDecimals();
  // Link columns are fixed-width, so the last column holding text is the one that may fill the row.
  const lastTextColumn = columns.reduce((last, column, index) => (isLinkColumn(column) ? last : index), -1);

  const initialSort = useMemo(() => {
    if (!config.sort) return null;
    const index = columns.findIndex((c) => c.header === config.sort?.column);
    if (index < 0 || isLinkColumn(columns[index])) return null;
    return { key: columnSortKey(index), dir: config.sort.dir as SortDirection };
  }, [config.sort, columns]);

  // `null` until the user interacts with a header, so the sort derived from
  // freshly-loaded data (`initialSort`) is reflected on first paint. A lazy
  // useState initializer would capture the pre-data `null` and never re-sync.
  const [userSort, setUserSort] = useState<{
    key: string | null;
    dir: SortDirection;
  } | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(() => normalizePageSize(config.pageSize));
  const observeClamp = useClampObserver();
  const tableRef = useRef<HTMLTableElement | null>(null);
  const { topRef, scrollWidth, overflows, onTopScroll } = useMirroredScrollbar(tableRef, data);

  const sortKey = userSort ? userSort.key : initialSort?.key ?? null;
  const sortDir = userSort ? userSort.dir : initialSort?.dir ?? null;

  const rows = data?.rows ?? [];
  const hasNameColumn = rows.some((row) => row.name != null);
  const clickable = config.rowClick === "openMedia" && !!onRowClick;

  const visibleRows = useMemo(() => {
    let result = rows;

    if (config.searchable && search.trim() !== "") {
      const query = search.trim().toLowerCase();
      result = result.filter(
        (row) =>
          (row.name ?? "").toLowerCase().includes(query) ||
          row.cells.some((cell, i) => !isLinkColumn(columns[i]) && cellText(cell).toLowerCase().includes(query)),
      );
    }

    if (sortKey && sortDir) {
      const direction = sortDir === "asc" ? 1 : -1;
      const colIndex = sortKey.startsWith("col-")
        ? Number(sortKey.slice(4))
        : null;
      result = [...result].sort((a, b) => {
        const cmp =
          colIndex == null
            ? compareCells(a.name ?? null, b.name ?? null)
            : compareCells(a.cells[colIndex] ?? null, b.cells[colIndex] ?? null);
        return cmp * direction;
      });
    }

    return result;
  }, [rows, columns, config.searchable, search, sortKey, sortDir]);

  // A new search, sort, page size or data set restarts from the first page so
  // the viewer never lands on a page that no longer exists.
  useEffect(() => {
    setPage(0);
  }, [search, sortKey, sortDir, pageSize, data?.rows]);

  const pageCount = Math.max(1, Math.ceil(visibleRows.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pagedRows = useMemo(
    () => visibleRows.slice(currentPage * pageSize, (currentPage + 1) * pageSize),
    [visibleRows, currentPage, pageSize],
  );
  const rowByIndex = config.card?.rowBy ? columns.findIndex((column) => column.header === config.card?.rowBy) : -1;
  const asRows =
    config.display === "cards" &&
    config.card?.layout === "rows" &&
    rowByIndex >= 0 &&
    visibleRows.some((row) => !!cardLine(row.cells[rowByIndex], columns[rowByIndex].format, decimals)?.trim());
  const showPager = !asRows && visibleRows.length > Math.min(pageSize, PAGE_SIZE_OPTIONS[0]);

  if (isLoading) {
    if (config.display === "cards") return <SessionCardGridSkeleton hero={config.card?.hero} />;
    return <div className="h-80 w-full animate-pulse rounded-xl bg-muted" aria-hidden="true" />;
  }

  if (isError) {
    return (
      <WidgetError
        labels={{ errorTitle: labels.error, retryLabel: labels.retry }}
        onRetry={onRetry}
      />
    );
  }

  const emptyState = (
    <WidgetEmpty
      icon={<BarChart3Icon className="h-10 w-10" />}
      title={labels.empty}
      description={labels.emptyDescription}
    />
  );

  if (!data || rows.length === 0) return emptyState;

  const handleSort = (key: string, direction: SortDirection) => {
    setUserSort({ key: direction ? key : null, dir: direction });
  };

  const columnCount = columns.length + (hasNameColumn ? 1 : 0);
  const asCards = config.display === "cards";
  const cardSource = asRows
    ? visibleRows.map((row, index) => ({ row, index }))
    : pagedRows.map((row, i) => ({ row, index: currentPage * pageSize + i }));
  const heroRow = asCards && config.card?.hero && cardSource[0]?.index === 0 ? cardSource[0] : undefined;
  const cardRows = heroRow ? cardSource.slice(1) : cardSource;

  return (
    <div className="flex w-full flex-col gap-3">
      {config.searchable && (
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={labels.searchPlaceholder}
          aria-label={labels.searchPlaceholder}
          className="h-9 w-full max-w-xs rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        />
      )}
      {asCards && visibleRows.length === 0 && emptyState}
      {asCards && visibleRows.length > 0 && (
        <SessionCardGrid
          cards={cardRows.map(({ row, index }) => toCard(row, index, columns, config.card, cardAvatar, avatarShape, decimals))}
          hero={heroRow ? toCard(heroRow.row, heroRow.index, columns, config.card, cardAvatar, avatarShape, decimals) : undefined}
          config={config.card}
          clickable={clickable}
          audioOnlyLabel={labels.audioOnly}
          labels={labels.cardLabels}
          asRows={asRows}
          onOpen={onRowClick}
        />
      )}
      {!asCards && overflows && (
        <div
          ref={topRef}
          onScroll={onTopScroll}
          className="scrollbar-visible w-full overflow-x-auto overflow-y-hidden"
          aria-hidden="true"
          data-testid="table-top-scrollbar"
        >
          <div style={{ width: scrollWidth, height: 1 }} />
        </div>
      )}
      {!asCards && (
        <Table ref={tableRef} aria-label={labels.title}>
          <TableHeader>
            <TableRow>
              {hasNameColumn && (
                <TableSortHead
                  sortKey={NAME_SORT_KEY}
                  activeSort={sortKey}
                  direction={sortDir}
                  onSort={handleSort}
                >
                  {labels.nameHeader}
                </TableSortHead>
              )}
              {columns.map((column, i) =>
                isLinkColumn(column) ? (
                  <TableHead key={`${column.header}-${i}`}>
                    <span className="whitespace-nowrap">{column.header}</span>
                  </TableHead>
                ) : (
                  <TableSortHead
                    key={`${column.header}-${i}`}
                    sortKey={columnSortKey(i)}
                    activeSort={sortKey}
                    direction={sortDir}
                    onSort={handleSort}
                  >
                    <span className="whitespace-nowrap">{column.header}</span>
                  </TableSortHead>
                ),
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.length === 0 ? (
              <TableEmpty colSpan={columnCount} title={labels.empty} />
            ) : (
              pagedRows.map((row, rowIndex) => {
                const groupClickable =
                  !row.mediaId && row.name != null && !!onGroupRowClick;
                const rowClickable = (clickable && !!row.mediaId) || groupClickable;
                return (
                  <TableRow
                    key={row.mediaId ?? `${row.name ?? ""}-${rowIndex}`}
                    clickable={rowClickable}
                    // Non-clickable rows keep a lighter hover so every dashboard
                    // table reads consistently, matching the app's media table.
                    className={rowClickable ? undefined : "hover:bg-muted/40"}
                    onClick={
                      rowClickable
                        ? () =>
                            row.mediaId
                              ? onRowClick?.(row.mediaId as string)
                              : onGroupRowClick?.(row.name as string)
                        : undefined
                    }
                  >
                    {hasNameColumn && (
                      <TableCell
                        className={cn(
                          rowAvatar ? "min-w-40" : "whitespace-nowrap",
                          "align-top font-medium text-foreground",
                        )}
                      >
                        {rowAvatar && !row.mediaId && row.name != null ? (
                          <span className="flex max-w-xs items-center gap-2">
                            <Avatar
                              name={row.name}
                              src={rowAvatar(row.name)}
                              size="sm"
                              {...AVATAR_SHAPE_PROPS[avatarShape]}
                              aria-hidden="true"
                              className="shrink-0"
                              imgReferrerPolicy="no-referrer"
                              imgLoading="lazy"
                            />
                            <span className="line-clamp-3 min-w-0 break-words" title={row.name}>
                              {row.name}
                            </span>
                          </span>
                        ) : rowAvatar ? (
                          <span className="line-clamp-3 max-w-xs break-words" title={row.name ?? undefined}>
                            {row.name ?? "—"}
                          </span>
                        ) : (
                          (row.name ?? "—")
                        )}
                      </TableCell>
                    )}
                    {columns.map((column, colIndex) => {
                      const cell = row.cells[colIndex] ?? null;
                      if (isLinkColumn(column)) {
                        return (
                          <TableCell key={colIndex} className="whitespace-nowrap align-top">
                            <DashboardLinkCell
                              href={cell}
                              label={column.linkLabel ?? column.header}
                              newTabLabel={labels.opensInNewTab}
                              fallback="—"
                            />
                          </TableCell>
                        );
                      }
                      const match =
                        typeof cell === "number"
                          ? resolveThresholdStatus(cell, column.thresholds)
                          : null;
                      const formatted = formatCell(cell, column.format, decimals);
                      // Numbers, dates and short labels never wrap; every longer text
                      // wraps, so it is clamped and measured for Read more.
                      const wraps = typeof cell === "string" && cell.length > SHORT_TEXT_LIMIT;
                      // An empty cell keeps a text column's minimum width.
                      const sizing = wraps ? undefined : cell == null ? TEXT_COLUMN_MIN_WIDTH : "whitespace-nowrap";
                      return (
                        <TableCell
                          key={colIndex}
                          className={cn("align-top", sizing, match && THRESHOLD_TEXT_CLASS[match.status])}
                        >
                          {wraps ? (
                            <ClampedTextCell
                              text={formatted}
                              wide={cell.length > LONG_TEXT_LIMIT}
                              lastColumn={colIndex === lastTextColumn}
                              readMoreLabel={labels.readMore ?? "Read more"}
                              observe={observeClamp}
                            />
                          ) : (
                            formatted
                          )}
                          {match?.label && (
                            <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {match.label}
                            </span>
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      )}
      {showPager && (
        <TablePager
          page={currentPage}
          pageSize={pageSize}
          total={visibleRows.length}
          labels={labels}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      )}
      {labels.totalCaption && (
        <p className="text-xs text-muted-foreground">{labels.totalCaption}</p>
      )}
    </div>
  );
}
