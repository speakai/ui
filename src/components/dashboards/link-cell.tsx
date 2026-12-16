import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { cn } from "../../utils/cn";
import { ExternalLinkIcon } from "./icons";
import { safeHttpsUrl } from "./linkify";

export interface DashboardLinkCellProps {
  /** The URL the server built for this record. Anything but https renders nothing. */
  href: string | number | null | undefined;
  /** Visible text, e.g. "Open in CRM". The accessible name is this plus `newTabLabel`. */
  label: string;
  /** Screen-reader suffix announcing the new tab. Defaults to "(opens in a new tab)". */
  newTabLabel?: string;
  /** Rendered instead when the URL is missing or not https. Defaults to nothing. */
  fallback?: ReactNode;
  className?: string;
}

/**
 * Stops the row from also handling the event. Table rows that open a record
 * turn Enter into a row click and call preventDefault, so without this a
 * keyboard user pressing Enter on the link would open the record instead.
 */
function stopRowHandling(event: MouseEvent | KeyboardEvent) {
  event.stopPropagation();
}

/**
 * A link-column cell: an https URL opened in a new tab, shown as its label with
 * an external-link icon. Clicks and key presses never reach the row.
 * Renders `fallback` when the URL is missing or not https.
 */
export function DashboardLinkCell({
  href,
  label,
  newTabLabel = "(opens in a new tab)",
  fallback = null,
  className,
}: DashboardLinkCellProps) {
  const safe = typeof href === "string" ? safeHttpsUrl(href) : null;
  if (!safe) return <>{fallback}</>;
  return (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer"
      onClick={stopRowHandling}
      onKeyDown={stopRowHandling}
      // The name starts with the visible label (WCAG 2.5.3) and says it opens a new tab.
      aria-label={`${label} ${newTabLabel}`}
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      {label}
      <ExternalLinkIcon className="h-3.5 w-3.5 shrink-0" />
    </a>
  );
}

/** True for a column the server marked as a link column. */
export function isLinkColumn(column: { kind?: string } | undefined): boolean {
  return column?.kind === "link";
}
