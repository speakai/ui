"use client";

import {
  forwardRef,
  HTMLAttributes,
  KeyboardEvent,
  ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../utils/cn";

// ── Position maps ────────────────────────────────────────────────────────────

type Side = "top" | "bottom" | "left" | "right";
type Align = "start" | "center" | "end";

const sideStyles: Record<Side, string> = {
  top: "bottom-full mb-2",
  bottom: "top-full mt-2",
  left: "right-full mr-2",
  right: "left-full ml-2",
};

const alignHorizontalStyles: Record<Align, string> = {
  start: "left-0",
  center: "left-1/2 -translate-x-1/2",
  end: "right-0",
};

const alignVerticalStyles: Record<Align, string> = {
  start: "top-0",
  center: "top-1/2 -translate-y-1/2",
  end: "bottom-0",
};

// ── Portal positioning ───────────────────────────────────────────────────────

const GAP = 8;
const VIEWPORT_PADDING = 8;
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const oppositeSide: Record<Side, Side> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
};

// useLayoutEffect warns in SSR, so the server falls back to useEffect.
const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

function alignOffset(start: number, triggerSize: number, contentSize: number, align: Align): number {
  if (align === "start") return start;
  if (align === "end") return start + triggerSize - contentSize;
  return start + (triggerSize - contentSize) / 2;
}

function clampToViewport(position: number, size: number, viewport: number): number {
  const max = viewport - size - VIEWPORT_PADDING;
  return Math.max(VIEWPORT_PADDING, Math.min(position, max));
}

/**
 * Viewport coordinates for portalled content: the preferred side, flipped to
 * the opposite side when that has more room, then shifted along the other axis
 * so the content stays on screen.
 */
function portalPosition(
  trigger: DOMRect,
  content: DOMRect,
  side: Side,
  align: Align,
): { top: number; left: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const room: Record<Side, number> = {
    top: trigger.top,
    bottom: vh - trigger.bottom,
    left: trigger.left,
    right: vw - trigger.right,
  };
  const isVertical = side === "top" || side === "bottom";
  const needed = (isVertical ? content.height : content.width) + GAP;
  const placement =
    room[side] < needed && room[oppositeSide[side]] > room[side]
      ? oppositeSide[side]
      : side;

  if (isVertical) {
    const top =
      placement === "bottom" ? trigger.bottom + GAP : trigger.top - content.height - GAP;
    const left = clampToViewport(alignOffset(trigger.left, trigger.width, content.width, align), content.width, vw);
    return { top, left };
  }
  const left =
    placement === "right" ? trigger.right + GAP : trigger.left - content.width - GAP;
  const top = clampToViewport(alignOffset(trigger.top, trigger.height, content.height, align), content.height, vh);
  return { top, left };
}

// ── Types ────────────────────────────────────────────────────────────────────

export interface PopoverProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Element that triggers the popover */
  trigger: ReactNode;
  /** Popover content */
  children: ReactNode;
  /** Which side to position the popover */
  side?: Side;
  /** Alignment along the side axis */
  align?: Align;
  /** Controlled open state */
  open?: boolean;
  /** Called when open state changes */
  onOpenChange?: (open: boolean) => void;
  /**
   * Render the content in `document.body` with fixed positioning, flipped to
   * the other side when it does not fit and shifted to stay on screen. Use it
   * when the trigger sits in a scroll container or a parent that clips
   * overflow, such as a table. Focus moves into the content on open and back
   * to the trigger on Escape or Tab out.
   */
  portal?: boolean;
}

// ── Popover ──────────────────────────────────────────────────────────────────

export const Popover = forwardRef<HTMLDivElement, PopoverProps>(
  (
    {
      className,
      trigger,
      children,
      side = "bottom",
      align = "center",
      open: controlledOpen,
      onOpenChange,
      portal = false,
      ...props
    },
    ref,
  ) => {
    const [internalOpen, setInternalOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

    const isControlled = controlledOpen !== undefined;
    const isOpen = isControlled ? controlledOpen : internalOpen;

    const setOpen = useCallback(
      (next: boolean) => {
        if (!isControlled) {
          setInternalOpen(next);
        }
        onOpenChange?.(next);
      },
      [isControlled, onOpenChange],
    );

    const handleToggle = useCallback(() => {
      setOpen(!isOpen);
    }, [isOpen, setOpen]);

    /** Moves focus to the trigger's own focusable element, e.g. the button passed as `trigger`. */
    const focusTrigger = useCallback(() => {
      const wrapper = triggerRef.current;
      const target = wrapper?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ?? wrapper;
      target?.focus({ preventScroll: true });
    }, []);

    // Close on outside click. Portalled content lives outside the container.
    useEffect(() => {
      if (!isOpen) return;

      const handleClickOutside = (e: MouseEvent) => {
        const target = e.target as Node;
        if (
          containerRef.current &&
          !containerRef.current.contains(target) &&
          !contentRef.current?.contains(target)
        ) {
          setOpen(false);
        }
      };

      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }, [isOpen, setOpen]);

    // Close on Escape
    useEffect(() => {
      if (!isOpen) return;

      const handleKeyDown = (e: globalThis.KeyboardEvent) => {
        if (e.key === "Escape") {
          const focusWasInside = !!contentRef.current?.contains(document.activeElement);
          setOpen(false);
          if (focusWasInside) focusTrigger();
        }
      };

      document.addEventListener("keydown", handleKeyDown);
      return () => document.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, setOpen, focusTrigger]);

    // Portalled content is placed before paint, so it never shows at 0,0.
    // It follows the trigger when any ancestor scrolls or the window resizes.
    useIsoLayoutEffect(() => {
      if (!portal || !isOpen) {
        setCoords(null);
        return;
      }
      const place = () => {
        const trigger = triggerRef.current;
        const content = contentRef.current;
        if (!trigger || !content) return;
        setCoords(
          portalPosition(trigger.getBoundingClientRect(), content.getBoundingClientRect(), side, align),
        );
      };
      place();
      window.addEventListener("scroll", place, true);
      window.addEventListener("resize", place);
      return () => {
        window.removeEventListener("scroll", place, true);
        window.removeEventListener("resize", place);
      };
    }, [portal, isOpen, side, align]);

    // Portalled content sits at the end of the body, out of the tab order, so
    // focus moves into it on open. It waits for the first placement: the
    // browser refuses to focus content that is still visibility: hidden.
    const placed = coords !== null;
    useEffect(() => {
      if (portal && isOpen && placed) contentRef.current?.focus({ preventScroll: true });
    }, [portal, isOpen, placed]);

    // Tabbing past either end of portalled content returns to the trigger.
    const handleContentKeyDown = useCallback(
      (e: KeyboardEvent<HTMLDivElement>) => {
        if (!portal || e.key !== "Tab" || !contentRef.current) return;
        const focusables = Array.from(
          contentRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        const active = document.activeElement;
        const leaving = e.shiftKey
          ? active === contentRef.current || active === focusables[0]
          : focusables.length === 0 || active === focusables[focusables.length - 1];
        if (!leaving) return;
        e.preventDefault();
        setOpen(false);
        focusTrigger();
      },
      [portal, setOpen, focusTrigger],
    );

    // Determine alignment styles based on side
    const isVerticalSide = side === "top" || side === "bottom";
    const alignStyles = isVerticalSide
      ? alignHorizontalStyles[align]
      : alignVerticalStyles[align];

    const portalContent =
      portal && isOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={contentRef}
              role="dialog"
              tabIndex={-1}
              onKeyDown={handleContentKeyDown}
              data-side={side}
              style={{
                position: "fixed",
                top: coords?.top ?? 0,
                left: coords?.left ?? 0,
                visibility: coords ? "visible" : "hidden",
              }}
              className="z-50 min-w-[8rem] overflow-hidden rounded-lg border border-border bg-card shadow-md focus:outline-hidden"
            >
              {children}
            </div>,
            document.body,
          )
        : null;

    return (
      <div
        ref={ref}
        className={cn("relative inline-block", className)}
        {...props}
      >
        <div ref={containerRef}>
          {/* Trigger */}
          <div
            ref={triggerRef}
            onClick={handleToggle}
            className="inline-flex cursor-pointer"
            aria-expanded={isOpen}
            aria-haspopup="true"
          >
            {trigger}
          </div>

          {/* Content */}
          {portalContent}
          {isOpen && !portal && (
            <div
              className={cn(
                "absolute z-50 min-w-[8rem] overflow-hidden rounded-lg border border-border bg-card shadow-md",
                sideStyles[side],
                alignStyles,
              )}
              role="dialog"
            >
              {children}
            </div>
          )}
        </div>
      </div>
    );
  },
);

Popover.displayName = "Popover";
