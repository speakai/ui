import { ButtonHTMLAttributes, forwardRef, type FC } from "react";
import { cn } from "../utils/cn";

// ── Types ────────────────────────────────────────────────────────────────────

export type SSOProvider = "google" | "apple" | "microsoft" | "claude";

export interface SSOButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Which SSO provider this button represents. */
  provider: SSOProvider;
  /** Controls the button label: "Continue with" (login) vs "Sign up with" (register). */
  action?: "login" | "register";
  /** Show a loading spinner and disable the button. */
  isLoading?: boolean;
}

export interface SSOButtonsProps {
  /** Controls the label for all buttons. */
  action?: "login" | "register";
  /** Handler receiving the provider that was clicked. */
  onProviderClick?: (provider: SSOProvider) => void;
  /** Disable all buttons. */
  disabled?: boolean;
  /** Show loading state on all buttons. */
  isLoading?: boolean;
  /** Optional class for the wrapper. */
  className?: string;
}

// ── Provider config ──────────────────────────────────────────────────────────

const providerLabels: Record<SSOProvider, string> = {
  google: "Google",
  apple: "Apple",
  microsoft: "Microsoft",
  claude: "Claude",
};

const actionLabels: Record<NonNullable<SSOButtonProps["action"]>, string> = {
  login: "Continue with",
  register: "Sign up with",
};

const themedStyle = cn(
  "gap-3 border-input bg-background px-4 py-2.5 font-medium text-foreground",
  "hover:bg-accent hover:text-accent-foreground",
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
);

// The unlayered `* { border-color }` base rule in globals.css beats layered utilities, so the border colors need `!`.
const claudeStyle = cn(
  "min-h-10 gap-2.5 border-claude-border! bg-claude-fill px-3 py-2 font-claude font-medium text-claude-text",
  "hover:bg-claude-fill-hover",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-claude-text focus-visible:ring-2 focus-visible:ring-claude-fill",
  "dark:border-claude-dark-border! dark:bg-claude-dark-fill dark:text-claude-dark-text dark:hover:bg-claude-dark-fill-hover",
  "dark:focus-visible:outline-claude-dark-text dark:focus-visible:ring-claude-dark-fill",
);

// ── SVG Icons ────────────────────────────────────────────────────────────────

const GoogleIcon = () => (
  <svg
    className="h-5 w-5"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
      fill="#4285F4"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      fill="#34A853"
    />
    <path
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A11.96 11.96 0 0 0 1 12c0 1.94.46 3.77 1.18 5.07l3.66-2.98Z"
      fill="#FBBC05"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      fill="#EA4335"
    />
  </svg>
);

const AppleIcon = () => (
  <svg
    className="h-5 w-5"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09ZM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25Z" />
  </svg>
);

const MicrosoftIcon = () => (
  <svg
    className="h-5 w-5"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect x="1" y="1" width="10" height="10" fill="#F25022" />
    <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
    <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
    <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
  </svg>
);

const ClaudeIcon = () => (
  <svg
    className="h-5 w-5 shrink-0"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path
      fill="#D97757"
      d="M11.376 24L10.776 23.544L10.44 22.8L10.776 21.312L11.16 19.392L11.472 17.856L11.76 15.96L11.928 15.336L11.904 15.288L11.784 15.312L10.344 17.28L8.16 20.232L6.432 22.056L6.024 22.224L5.304 21.864L5.376 21.192L5.784 20.616L8.16 17.568L9.6 15.672L10.536 14.592L10.512 14.448H10.464L4.128 18.576L3 18.72L2.496 18.264L2.568 17.52L2.808 17.28L4.704 15.96L9.432 13.32L9.504 13.08L9.432 12.96H9.192L8.4 12.912L5.712 12.84L3.384 12.744L1.104 12.624L0.528 12.504L0 11.784L0.048 11.424L0.528 11.112L1.224 11.16L2.736 11.28L5.016 11.424L6.672 11.52L9.12 11.784H9.504L9.552 11.616L9.432 11.52L9.336 11.424L6.96 9.84L4.416 8.16L3.072 7.176L2.352 6.672L1.992 6.216L1.848 5.208L2.496 4.488L3.384 4.56L3.6 4.608L4.488 5.304L6.384 6.768L8.88 8.616L9.24 8.904L9.408 8.808V8.736L9.24 8.472L7.896 6.024L6.456 3.528L5.808 2.496L5.64 1.872C5.576 1.656 5.544 1.416 5.544 1.152L6.288 0.144001L6.696 0L7.704 0.144001L8.112 0.504001L8.736 1.92L9.72 4.152L11.28 7.176L11.736 8.088L11.976 8.904L12.072 9.168H12.24V9.024L12.36 7.296L12.6 5.208L12.84 2.52L12.912 1.752L13.296 0.840001L14.04 0.360001L14.616 0.624001L15.096 1.32L15.024 1.752L14.76 3.6L14.184 6.504L13.824 8.472H14.04L14.28 8.208L15.264 6.912L16.92 4.848L17.64 4.032L18.504 3.12L19.056 2.688H20.088L20.832 3.816L20.496 4.992L19.44 6.336L18.552 7.464L17.28 9.168L16.512 10.536L16.584 10.632H16.752L19.608 10.008L21.168 9.744L22.992 9.432L23.832 9.816L23.928 10.2L23.592 11.016L21.624 11.496L19.32 11.952L15.888 12.768L15.84 12.792L15.888 12.864L17.424 13.008L18.096 13.056H19.728L22.752 13.272L23.544 13.8L24 14.424L23.928 14.928L22.704 15.528L21.072 15.144L17.232 14.232L15.936 13.92H15.744V14.016L16.848 15.096L18.84 16.896L21.36 19.224L21.48 19.8L21.168 20.28L20.832 20.232L18.624 18.552L17.76 17.808L15.84 16.2H15.72V16.368L16.152 17.016L18.504 20.544L18.624 21.624L18.456 21.96L17.832 22.176L17.184 22.056L15.792 20.136L14.376 17.952L13.224 16.008L13.104 16.104L12.408 23.352L12.096 23.712L11.376 24Z"
    />
  </svg>
);

const providerIcons: Record<SSOProvider, FC> = {
  google: GoogleIcon,
  apple: AppleIcon,
  microsoft: MicrosoftIcon,
  claude: ClaudeIcon,
};

// Claude's button follows Anthropic's brand rules: fixed colors, system font and sizes, never the theme color.
const providerStyles: Record<SSOProvider, string> = {
  google: themedStyle,
  apple: themedStyle,
  microsoft: themedStyle,
  claude: claudeStyle,
};

// ── SSOButton ────────────────────────────────────────────────────────────────

export const SSOButton = forwardRef<HTMLButtonElement, SSOButtonProps>(
  (
    {
      className,
      provider,
      action = "login",
      isLoading = false,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    const Icon = providerIcons[provider];
    const isDisabled = disabled || isLoading;

    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          "inline-flex w-full items-center justify-center rounded-lg border text-sm transition-colors",
          providerStyles[provider],
          "disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
        disabled={isDisabled}
        aria-busy={isLoading || undefined}
        {...props}
      >
        {isLoading ? (
          <svg
            className="h-5 w-5 animate-spin"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        ) : (
          <Icon />
        )}
        <span>
          {actionLabels[action]} {providerLabels[provider]}
        </span>
      </button>
    );
  },
);

SSOButton.displayName = "SSOButton";

// ── SSOButtons (group) ──────────────────────────────────────────────────────

const providers: SSOProvider[] = ["google", "apple", "microsoft"];

export const SSOButtons = forwardRef<HTMLDivElement, SSOButtonsProps>(
  (
    {
      className,
      action = "login",
      onProviderClick,
      disabled,
      isLoading,
    },
    ref,
  ) => {
    return (
      <div ref={ref} className={cn("flex flex-col gap-3", className)}>
        {providers.map((provider) => (
          <SSOButton
            key={provider}
            provider={provider}
            action={action}
            disabled={disabled}
            isLoading={isLoading}
            onClick={() => onProviderClick?.(provider)}
          />
        ))}
        <div className="relative my-2">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-background px-2 text-muted-foreground">
              or
            </span>
          </div>
        </div>
      </div>
    );
  },
);

SSOButtons.displayName = "SSOButtons";
