# @speakai/ui

[![npm version](https://img.shields.io/npm/v/@speakai/ui.svg)](https://www.npmjs.com/package/@speakai/ui)
[![npm downloads](https://img.shields.io/npm/dm/@speakai/ui.svg)](https://www.npmjs.com/package/@speakai/ui)
[![license](https://img.shields.io/npm/l/@speakai/ui.svg)](https://www.npmjs.com/package/@speakai/ui)

Speak AI's design system — 45+ React + Tailwind components with dark/light mode, WCAG AA accessibility, and full CSS variable customization.

Live demo: [speakai.github.io/ui](https://speakai.github.io/ui)

> **LLM NOTE:** This README is the authoritative reference for every component, prop, type, and theming rule. When generating code with `@speakai/ui`, consult the prop tables below — do not guess props. All color styling **must** use CSS variable tokens (e.g. `text-foreground`, `bg-background`). Never use hardcoded Tailwind color classes (`text-gray-500`, `bg-white`, `bg-zinc-900`, etc.) — these break dark mode.

---

## Table of Contents

- [Install](#install)
- [Setup](#setup) (including [sub-path imports](#4-sub-path-imports-recommended))
- [Theming Rules](#theming-rules)
  - [CSS Variables — Full Reference](#css-variables--full-reference)
  - [Tailwind Token → Class Mapping](#tailwind-token--class-mapping)
  - [Correct vs Incorrect Color Usage](#correct-vs-incorrect-color-usage)
  - [Override Your Brand](#override-your-brand)
- [Quick Reference — All Exports](#quick-reference--all-exports)
- [Component Reference](#component-reference)
  - [Auth: AuthCard, SSOButton, SSOButtons, PasswordInput, OTPInput, AuthDivider](#auth-components)
  - [Forms: Button, Input, SearchInput, Select, Textarea, Switch, Checkbox, RadioGroup, ColorPicker, ImageUploader, FileDropzone, Chips, Slider](#form-components)
  - [Layout: Card, Sidebar, SidePanel, PageHeader, SectionHeader, Tabs, Accordion, Stepper](#layout-components)
  - [Data Display: Table system, StatCard, Badge, InfoCard, Breadcrumb](#data-display-components)
  - [Feedback: Toast, Dialog, ConfirmDialog, BottomSheet, EmptyState, ErrorState](#feedback-components)
  - [Skeleton: PageSkeleton, GridSkeleton, FormSkeleton, TableSkeleton, Skeleton](#skeleton-components)
  - [Selectors: LanguageSelector, PhoneInput, DatePicker, TimePicker](#selector-components)
  - [Utilities: Tooltip, Popover, DropdownMenu, Avatar, Progress, ThemeToggle, ThemeSelector](#utility-components)
  - [Media: MediaPlayer, useMediaSync, TranscriptView](#media-components)
- [Charts and Dashboard Widgets](#charts-and-dashboard-widgets)
- [Z-Index Layering](#z-index-layering)
- [Accessibility](#accessibility)
- [Development](#development)
- [Releases](#releases)
- [Contributing](#contributing)

---

## Install

```bash
npm install @speakai/ui
```

Peer dependencies: `react` and `react-dom` 18 or newer and `tailwindcss` 4. Some entry points need optional peers, which you install only if you import them:

| You import | Also install |
|---|---|
| Chart entries (`@speakai/ui/analytics-bar-chart`, `analytics-line-chart`, `sentiment-pie-chart`, `sentiment-comparison-bar-chart`) or `@speakai/ui/dashboard-widgets` | `recharts` (2.15 or newer) |
| `@speakai/ui/analytics-word-cloud` | `@isoterik/react-word-cloud` |
| `@speakai/ui/transcript` | `prosemirror-model`, `prosemirror-state`, `prosemirror-view` |
| `@speakai/ui/transcript-editor` | The three above, `prosemirror-commands`, `prosemirror-history`, `prosemirror-keymap` |

## Setup

### 1. Import styles

The library targets Tailwind CSS v4, which is configured in CSS (there is no `tailwind.config.ts`). Import Tailwind, then the library styles:

```css
/* globals.css */
@import "tailwindcss";
@import "@speakai/ui/styles.css";
```

`styles.css` defines every theme token (light and dark), the `dark` variant, the animations and a few utilities.

### 2. Tailwind class detection

You do not need to point Tailwind at `node_modules`. Every build of the library scans its compiled output and writes the classes its components use into an `@source inline(...)` block at the top of `styles.css`, so Tailwind generates them even though it never scans the package. Your own `@source` rules only need to cover your app code.

### 3. Dark mode

The library uses class-based dark mode (`.dark` on `<html>`). Works with `next-themes`:

```tsx
// app/layout.tsx
import { ThemeProvider } from "next-themes";
import { ToastProvider } from "@speakai/ui/toast";

export default function RootLayout({ children }) {
  return (
    <html suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
```

### 4. Sub-path imports (recommended)

Each component is available as a standalone sub-path export. This avoids pulling the entire barrel and significantly improves cold compilation in bundlers like Turbopack.

```tsx
// Instead of: import { Button, Card } from "@speakai/ui"
import { Button } from "@speakai/ui/button";
import { Card } from "@speakai/ui/card";
import { Dialog, DialogHeader } from "@speakai/ui/dialog";
import { cn } from "@speakai/ui/cn";
```

The barrel import (`from "@speakai/ui"`) still works for backward compatibility.

<details>
<summary>All available sub-paths</summary>

| Sub-path | Components |
|---|---|
| `@speakai/ui/accordion` | Accordion, AccordionItem |
| `@speakai/ui/analytics-bar-chart` | AnalyticsBarChart (needs `recharts`) |
| `@speakai/ui/analytics-line-chart` | AnalyticsLineChart (needs `recharts`) |
| `@speakai/ui/analytics-word-cloud` | AnalyticsWordCloud, hasWordCloudExport (needs `@isoterik/react-word-cloud`) |
| `@speakai/ui/auth-card` | AuthCard |
| `@speakai/ui/auth-divider` | AuthDivider |
| `@speakai/ui/avatar` | Avatar |
| `@speakai/ui/badge` | Badge, StatusBadge |
| `@speakai/ui/bottom-sheet` | BottomSheet |
| `@speakai/ui/breadcrumb` | Breadcrumb |
| `@speakai/ui/button` | Button |
| `@speakai/ui/card` | Card |
| `@speakai/ui/checkbox` | Checkbox |
| `@speakai/ui/chips` | Chips |
| `@speakai/ui/cn` | cn (utility) |
| `@speakai/ui/color-picker` | ColorPicker |
| `@speakai/ui/confirm-dialog` | ConfirmDialog |
| `@speakai/ui/dashboard-widgets` | DashboardWidgetView, every dashboard widget, metric registries and format helpers (needs `recharts`) |
| `@speakai/ui/date-picker` | DatePicker |
| `@speakai/ui/dialog` | Dialog, DialogHeader, DialogBody, DialogFooter, DialogCloseButton |
| `@speakai/ui/dropdown-menu` | DropdownMenu, DropdownMenuItem, DropdownMenuHeader, DropdownMenuDivider, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, MoreButton |
| `@speakai/ui/empty-state` | EmptyState |
| `@speakai/ui/error-state` | ErrorState |
| `@speakai/ui/field-error` | FieldError |
| `@speakai/ui/file-dropzone` | FileDropzone |
| `@speakai/ui/image-uploader` | ImageUploader |
| `@speakai/ui/info-card` | InfoCard |
| `@speakai/ui/input` | Input, SearchInput, Select, Textarea |
| `@speakai/ui/language-selector` | LanguageSelector |
| `@speakai/ui/media` | MediaPlayer, useMediaSync, TranscriptView |
| `@speakai/ui/otp-input` | OTPInput |
| `@speakai/ui/page-header` | PageHeader, SectionHeader |
| `@speakai/ui/password-input` | PasswordInput |
| `@speakai/ui/phone-input` | PhoneInput |
| `@speakai/ui/popover` | Popover |
| `@speakai/ui/progress` | Progress |
| `@speakai/ui/radio-group` | RadioGroup |
| `@speakai/ui/sentiment-comparison-bar-chart` | SentimentComparisonBarChart (needs `recharts`) |
| `@speakai/ui/sentiment-pie-chart` | SentimentPieChart (needs `recharts`) |
| `@speakai/ui/side-panel` | SidePanel |
| `@speakai/ui/sidebar` | Sidebar, SidebarProvider, SidebarLayout, SidebarUser, useSidebar |
| `@speakai/ui/skeleton` | Skeleton, SkeletonText, PageHeaderSkeleton, StatCardSkeleton, StatCardsSkeletonGrid, PageSkeleton, CardSkeleton, GridSkeleton, FormSkeleton |
| `@speakai/ui/slider` | Slider |
| `@speakai/ui/sso-button` | SSOButton, SSOButtons |
| `@speakai/ui/stat-card` | StatCard, StatCardGrid |
| `@speakai/ui/stepper` | Stepper |
| `@speakai/ui/switch` | Switch |
| `@speakai/ui/table` | Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableSkeleton, TableActions, TableActionButton, TableSortHead, TablePagination, TableEmpty, useSort |
| `@speakai/ui/tabs` | Tabs, TabsList, TabsTrigger, TabsContent |
| `@speakai/ui/theme-toggle` | ThemeToggle, ThemeSelector |
| `@speakai/ui/time-picker` | TimePicker |
| `@speakai/ui/toast` | ToastContainer, ToastProvider, useToast |
| `@speakai/ui/tooltip` | Tooltip |
| `@speakai/ui/transcript` | transcriptSchema, the document builder (`buildDocFromSegments`), paragraph headers and the ProseMirror plugins (highlight, find-replace, clip selection, context menu, labels, confidence, comments); needs `prosemirror-model`, `-state`, `-view` and `@speakai/ui/transcript.css` |
| `@speakai/ui/transcript-editor` | The editing hook `useTranscriptProseMirror` and its plugin set `createEditablePlugins`; needs every `prosemirror-*` peer |
| `@speakai/ui/transcript-utils` | Transcript helpers with no ProseMirror dependency: speaker names and colors, confidence levels, paragraph grouping, time formatting, copy as text or HTML |

</details>

---

## Theming Rules

> **CRITICAL — Read before writing any JSX with this library.**

### CSS Variables — Full Reference

All color tokens are CSS variables named `--color-*`, holding full color values (`hsl(...)`). `styles.css` sets them in `:root` for light mode and again in `.dark`, and registers them with Tailwind through `@theme inline`, so the utilities read them at runtime and flip with the theme. The light-mode defaults are a neutral zinc palette:

```css
:root {
  /* Surfaces and text */
  --color-background: hsl(0 0% 100%);            /* page background */
  --color-foreground: hsl(240 10% 3.9%);         /* default text */
  --color-card: hsl(0 0% 100%);
  --color-card-foreground: hsl(240 10% 3.9%);
  --color-popover: hsl(0 0% 100%);               /* dropdown / tooltip background */
  --color-popover-foreground: hsl(240 10% 3.9%);
  --color-secondary: hsl(240 4.8% 95.9%);
  --color-secondary-foreground: hsl(240 5.9% 10%);
  --color-muted: hsl(240 4.8% 95.9%);            /* subtle backgrounds */
  --color-muted-foreground: hsl(240 3.8% 46.1%); /* placeholder / help text */
  --color-accent: hsl(240 4.8% 95.9%);           /* hover highlight */
  --color-accent-foreground: hsl(240 5.9% 10%);
  --color-border: hsl(240 5.9% 90%);
  --color-input: hsl(240 5.9% 90%);              /* input borders */

  /* Brand (override these per product) */
  --color-primary: hsl(240 5.9% 10%);
  --color-primary-foreground: hsl(0 0% 98%);
  --color-ring: hsl(240 5.9% 10%);               /* focus ring */
  --color-gradient-from: hsl(240 5.9% 10%);
  --color-gradient-to: hsl(240 4% 35%);
  --color-gradient-accent: hsl(240 4% 25%);

  /* Status */
  --color-danger: hsl(0 84.2% 60.2%);            /* --color-destructive has the same value */
  --color-danger-foreground: hsl(0 0% 100%);
  --color-danger-text: hsl(0 73.7% 41.8%);       /* error text, at least 4.5:1 on background/card/popover */
  --color-success: hsl(160 84% 39%);
  --color-success-foreground: hsl(0 0% 100%);
  --color-warning: hsl(38 92% 50%);
  --color-warning-foreground: hsl(0 0% 0%);
  --color-info: hsl(217 91% 60%);
  --color-info-foreground: hsl(0 0% 100%);

  /* Skeleton */
  --skeleton-bg: hsl(240 5% 91%);
  --skeleton-highlight: hsl(240 5% 96%);

  /* Charts: --color-chart-1 … --color-chart-5, plus
     --color-chart-sentiment-{very-positive, positive, slightly-positive, neutral,
     slightly-negative, negative, very-negative} */
}
```

Typography tokens live in `@theme`: `--font-sans` (Inter, then system fonts) and `--font-mono` (JetBrains Mono, then system monospace). Border radius uses Tailwind's default scale. The `.dark` block in [`src/styles/globals.css`](src/styles/globals.css) has the dark-mode values.

### Tailwind Token → Class Mapping

| Token | Tailwind class |
|-------|---------------|
| `--color-background` | `bg-background` / `text-background` |
| `--color-foreground` | `text-foreground` / `bg-foreground` |
| `--color-primary` | `bg-primary` / `text-primary` / `border-primary` |
| `--color-primary-foreground` | `text-primary-foreground` |
| `--color-secondary` | `bg-secondary` |
| `--color-secondary-foreground` | `text-secondary-foreground` |
| `--color-card` | `bg-card` |
| `--color-card-foreground` | `text-card-foreground` |
| `--color-popover` | `bg-popover` |
| `--color-popover-foreground` | `text-popover-foreground` |
| `--color-muted` | `bg-muted` |
| `--color-muted-foreground` | `text-muted-foreground` |
| `--color-accent` | `bg-accent` |
| `--color-accent-foreground` | `text-accent-foreground` |
| `--color-border` | `border-border` |
| `--color-input` | `border-input` |
| `--color-ring` | `ring-ring` |
| `--color-danger` / `--color-destructive` | `text-danger` / `bg-danger` / `border-danger` (or `-destructive`) |
| `--color-danger-text` | `text-danger-text` (error and helper text; use it instead of `text-danger` for small text) |
| `--color-success` | `text-success` / `bg-success` |
| `--color-warning` | `text-warning` / `bg-warning` |
| `--color-info` | `text-info` / `bg-info` |
| `--color-gradient-from` / `-to` / `-accent` | `from-gradient-from`, `to-gradient-to`, and the `gradient-text` utility |
| `--color-chart-1` … `--color-chart-5` | `fill-chart-1`, `bg-chart-1`, and so on |

### Correct vs Incorrect Color Usage

```tsx
// ❌ WRONG — hardcoded colors break dark mode
<div className="bg-white text-gray-900 border-gray-200">
<p className="text-gray-500">Help text</p>
<button className="bg-zinc-800 text-white">Submit</button>

// ✅ CORRECT — CSS variables flip automatically
<div className="bg-background text-foreground border-border">
<p className="text-muted-foreground">Help text</p>
<button className="bg-foreground text-background">Submit</button>
```

### Override Your Brand

Redefine the tokens after importing `@speakai/ui/styles.css`. Set the dark-mode values in `.dark` as well, because `styles.css` sets them there too:

```css
@import "tailwindcss";
@import "@speakai/ui/styles.css";

:root {
  --color-primary: hsl(263 70% 50%);          /* your brand color */
  --color-primary-foreground: hsl(0 0% 100%);
  --color-ring: hsl(263 70% 50%);
  --color-gradient-from: hsl(263 70% 50%);
  --color-gradient-to: hsl(330 81% 60%);
  --font-sans: "Geist", sans-serif;
}

.dark {
  --color-primary: hsl(263 70% 65%);
  --color-primary-foreground: hsl(0 0% 100%);
  --color-ring: hsl(263 70% 65%);
}
```

---

## Quick Reference — All Exports

**Sub-path imports (recommended)** — each import pulls only that component's code:

```ts
// Auth
import { AuthCard } from "@speakai/ui/auth-card";
import { SSOButton, SSOButtons } from "@speakai/ui/sso-button";
import { PasswordInput } from "@speakai/ui/password-input";
import { OTPInput } from "@speakai/ui/otp-input";
import { AuthDivider } from "@speakai/ui/auth-divider";

// Forms
import { Button } from "@speakai/ui/button";
import { Input, SearchInput, Select, Textarea } from "@speakai/ui/input";
import { FieldError } from "@speakai/ui/field-error";
import { Switch } from "@speakai/ui/switch";
import { Checkbox } from "@speakai/ui/checkbox";
import { RadioGroup } from "@speakai/ui/radio-group";
import { ColorPicker } from "@speakai/ui/color-picker";
import { ImageUploader } from "@speakai/ui/image-uploader";
import { FileDropzone } from "@speakai/ui/file-dropzone";
import { Chips } from "@speakai/ui/chips";
import { Slider } from "@speakai/ui/slider";

// Layout
import { Card } from "@speakai/ui/card";
import { Sidebar, SidebarProvider, SidebarLayout, SidebarUser } from "@speakai/ui/sidebar";
import { SidePanel } from "@speakai/ui/side-panel";
import { PageHeader, SectionHeader } from "@speakai/ui/page-header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@speakai/ui/tabs";
import { Accordion, AccordionItem } from "@speakai/ui/accordion";
import { Stepper } from "@speakai/ui/stepper";

// Data Display
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableSortHead, TableActions, TableActionButton, TableEmpty, TablePagination, TableSkeleton } from "@speakai/ui/table";
import { StatCard, StatCardGrid } from "@speakai/ui/stat-card";
import { Badge, StatusBadge } from "@speakai/ui/badge";
import { InfoCard } from "@speakai/ui/info-card";
import { Breadcrumb } from "@speakai/ui/breadcrumb";

// Feedback
import { ToastProvider, useToast } from "@speakai/ui/toast";
import { Dialog, DialogHeader, DialogBody, DialogFooter, DialogCloseButton } from "@speakai/ui/dialog";
import { ConfirmDialog } from "@speakai/ui/confirm-dialog";
import { BottomSheet } from "@speakai/ui/bottom-sheet";
import { EmptyState } from "@speakai/ui/empty-state";
import { ErrorState } from "@speakai/ui/error-state";

// Skeleton
import { Skeleton, SkeletonText, PageHeaderSkeleton, StatCardSkeleton, StatCardsSkeletonGrid, PageSkeleton, CardSkeleton, GridSkeleton, FormSkeleton } from "@speakai/ui/skeleton";

// Selectors
import { LanguageSelector } from "@speakai/ui/language-selector";
import { PhoneInput } from "@speakai/ui/phone-input";
import { DatePicker } from "@speakai/ui/date-picker";
import { TimePicker } from "@speakai/ui/time-picker";

// Utilities
import { Tooltip } from "@speakai/ui/tooltip";
import { Popover } from "@speakai/ui/popover";
import { DropdownMenu, DropdownMenuItem, DropdownMenuDivider, DropdownMenuHeader, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, MoreButton } from "@speakai/ui/dropdown-menu";
import { Avatar } from "@speakai/ui/avatar";
import { Progress } from "@speakai/ui/progress";
import { ThemeToggle, ThemeSelector } from "@speakai/ui/theme-toggle";
import { cn } from "@speakai/ui/cn";

// Media (separate entry, not in the barrel)
import { MediaPlayer, useMediaSync, TranscriptView } from "@speakai/ui/media";

// Charts and dashboard widgets (need the optional recharts peer; the word cloud needs @isoterik/react-word-cloud)
import { AnalyticsBarChart } from "@speakai/ui/analytics-bar-chart";
import { AnalyticsLineChart } from "@speakai/ui/analytics-line-chart";
import { AnalyticsWordCloud } from "@speakai/ui/analytics-word-cloud";
import { SentimentPieChart } from "@speakai/ui/sentiment-pie-chart";
import { SentimentComparisonBarChart } from "@speakai/ui/sentiment-comparison-bar-chart";
import { DashboardWidgetView } from "@speakai/ui/dashboard-widgets";

// Transcript editing (ProseMirror; needs the prosemirror-* peers)
import { extractSegmentsFromDoc } from "@speakai/ui/transcript";
import { useTranscriptProseMirror } from "@speakai/ui/transcript-editor";
import { speakerDisplayName } from "@speakai/ui/transcript-utils";
```

<details>
<summary>Barrel import (legacy — pulls entire bundle)</summary>

```ts
import {
  Button, Card, Badge, Input, Table, Dialog, // ... all 75+ exports
} from "@speakai/ui";
```

</details>

---

## Component Reference

All components support the `className` prop for Tailwind overrides unless noted. All accept `ref` via `forwardRef`.

---

### Auth Components

#### `AuthCard`

Centered card layout for login, register, and verify pages.

```tsx
<AuthCard logo={<Logo />} title="Welcome back" subtitle="Sign in to continue">
  <Input placeholder="Email" />
  <Button variant="primary">Sign In</Button>
</AuthCard>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `title` | `string` | — | Yes |
| `subtitle` | `string` | — | No |
| `logo` | `ReactNode` | — | No |
| `children` | `ReactNode` | — | No |
| `className` | `string` | — | No |

---

#### `SSOButton`

Single SSO provider button with built-in icon.

```tsx
<SSOButton provider="google" action="login" onClick={handleGoogle} />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `provider` | `"google" \| "apple" \| "microsoft"` | — | Yes |
| `action` | `"login" \| "register"` | `"login"` | No |
| `isLoading` | `boolean` | `false` | No |
| `disabled` | `boolean` | — | No |

---

#### `SSOButtons`

Renders all three SSO buttons (Google, Apple, Microsoft) with a shared click handler.

```tsx
<SSOButtons action="register" onProviderClick={(p) => handleSSO(p)} />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `action` | `"login" \| "register"` | `"login"` | No |
| `onProviderClick` | `(provider: "google" \| "apple" \| "microsoft") => void` | — | No |
| `isLoading` | `boolean` | `false` | No |
| `disabled` | `boolean` | — | No |
| `className` | `string` | — | No |

---

#### `PasswordInput`

Input with show/hide password toggle.

```tsx
<PasswordInput
  label="Password"
  placeholder="Enter password"
  error="Password is too short"
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `error` | `boolean \| string` | — | No |
| `label` | `string` | — | No |
| `disabled` | `boolean` | — | No |

Accepts all native `<input>` props.

---

#### `OTPInput`

Multi-digit code input with auto-focus advance, paste and autofill support. The first box has `autocomplete="one-time-code"`, so iOS and Android offer the code from mail or SMS. A code that arrives in one box (autofill or paste) is spread across the boxes from that box onward; a full-length code always starts at the first box.

```tsx
<OTPInput length={6} value={code} onChange={setCode} autoFocus />
<OTPInput length={4} value={code} onChange={setCode} error="Invalid code" />
{/* Point at an error you render yourself */}
<OTPInput value={code} onChange={setCode} aria-invalid={!!err} aria-describedby="code-error" />
<FieldError id="code-error" role="alert">{err}</FieldError>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `value` | `string` | — | Yes |
| `onChange` | `(value: string) => void` | — | Yes |
| `length` | `number` | `6` | No |
| `error` | `boolean \| string` | — | No |
| `disabled` | `boolean` | `false` | No |
| `autoFocus` | `boolean` | `false` | No |
| `aria-label` | `string` | `"Verification code"` | No |
| `aria-labelledby` | `string` | — | No |
| `aria-describedby` | `string` | — | No |
| `aria-invalid` | `boolean` | — | No |

A string `error` is shown with `role="alert"` and linked to every box with `aria-describedby`. `aria-label` and `aria-labelledby` name the group of boxes; `aria-describedby` and `aria-invalid` go on every box, and `aria-invalid` also shows the error border.

---

#### `AuthDivider`

Horizontal rule with centered label for separating auth options.

```tsx
<AuthDivider />                  {/* renders "or" */}
<AuthDivider text="continue with" />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `text` | `string` | `"or"` | No |
| `className` | `string` | — | No |

---

### Form Components

#### `Button`

Primary action element. Extend all native `<button>` props.

```tsx
<Button variant="primary" size="md">Save Changes</Button>
<Button variant="primary" isLoading={saving}>Submit</Button>
<Button variant="danger" size="sm">Delete</Button>
<Button variant="ghost" size="icon"><TrashIcon /></Button>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `variant` | `"primary" \| "secondary" \| "danger" \| "ghost" \| "outline" \| "glass" \| "solid"` | `"primary"` | No |
| `size` | `"sm" \| "md" \| "lg" \| "icon"` | `"md"` | No |
| `isLoading` | `boolean` | `false` | No |
| `disabled` | `boolean` | — | No |
| `children` | `ReactNode` | — | No |

`glass` is for Mac desktop chrome only (sidebar, toolbars and window chrome over Electron vibrancy, the macOS Liquid Glass look). Never use it on content, on web or on mobile.

**Size reference:** `sm` = h-9, `md` = h-10, `lg` = h-11, `icon` = h-10 w-10

---

#### `Input`

Standard text input. Extends all native `<input>` props.

```tsx
<Input placeholder="Email address" />
<Input error={true} />                          {/* red border only */}
<Input error="Email is required" />             {/* red border + message */}
<Input label="Full name" value={name} onChange={e => setName(e.target.value)} />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `error` | `boolean \| string` | — | No |
| `label` | `string` | — | No |
| `disabled` | `boolean` | — | No |

When `error` is a string, the message renders in a `FieldError` and the control's `aria-describedby` points at it (after any ids you pass yourself). The same applies to `Select`, `Textarea`, `PasswordInput`, `PhoneInput`, `DatePicker`, `TimePicker`, `LanguageSelector`, `Checkbox`, `OTPInput`, `FileDropzone` and `ImageUploader`.

---

#### `FieldError`

Error message under a form control, in `text-danger-text`. Renders nothing when it has no content. Use it for errors next to your own controls.

```tsx
<input aria-invalid={!!err} aria-describedby="email-error" />
<FieldError id="email-error">{err}</FieldError>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `id` | `string` | — | No |
| `children` | `ReactNode` | — | No |
| `className` | `string` | — | No |

Extends all native `<p>` props, so `role="alert"` can be passed for errors that appear after a user action.

---

#### `SearchInput`

Input pre-configured with a search icon on the left.

```tsx
<SearchInput
  placeholder="Search agents..."
  value={query}
  onChange={e => setQuery(e.target.value)}
  containerClassName="w-64"
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `containerClassName` | `string` | — | No |

Accepts all native `<input>` props.

---

#### `Select`

Dropdown selector. Supports both `options` array and children syntax.

```tsx
{/* Options array */}
<Select
  options={[{ value: "en", label: "English" }, { value: "es", label: "Spanish" }]}
  placeholder="Select language"
  value={lang}
  onChange={e => setLang(e.target.value)}
/>

{/* Children syntax */}
<Select value={role} onChange={e => setRole(e.target.value)}>
  <option value="admin">Admin</option>
  <option value="member">Member</option>
</Select>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `options` | `Array<{ value: string; label: string }>` | — | No |
| `placeholder` | `string` | — | No |
| `error` | `boolean \| string` | — | No |
| `label` | `string` | — | No |
| `disabled` | `boolean` | — | No |
| `children` | `ReactNode` | — | No |
| `labels` | `FileRejectionLabels` | English text | No |

`labels` replaces the error text for refused files, for example to translate it. `invalidType(count)` covers files that do not match `accept` (drag and drop included) and `tooLarge(count, limit)` covers files over `maxSize`, with `limit` formatted like `"2.0 MB"`. Leave a function out to keep the English default. `ImageUploader` takes the same prop, with `count` always 1.

```tsx
<FileDropzone
  accept=".csv"
  onFiles={importCsv}
  labels={{ invalidType: () => t("import.csvOnly") }}
/>
```

---

#### `Textarea`

Multi-line text input. Extends all native `<textarea>` props.

```tsx
<Textarea placeholder="Describe your agent..." rows={4} />
<Textarea error="Description is required" label="Bio" />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `error` | `boolean \| string` | — | No |
| `label` | `string` | — | No |
| `rows` | `number` | — | No |
| `disabled` | `boolean` | — | No |

---

#### `Switch`

Toggle control.

```tsx
<Switch checked={enabled} onChange={setEnabled} label="Enable notifications" />
<Switch checked={active} onChange={setActive} size="sm" />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `checked` | `boolean` | — | Yes |
| `onChange` | `(checked: boolean) => void` | — | Yes |
| `size` | `"sm" \| "default"` | `"default"` | No |
| `label` | `string` | — | No |
| `disabled` | `boolean` | `false` | No |
| `id` | `string` | — | No |

---

#### `Checkbox`

Checkbox with optional label and description.

```tsx
<Checkbox
  checked={agreed}
  onChange={e => setAgreed(e.target.checked)}
  label="I agree to the terms"
  description="By checking this box you agree..."
/>
<Checkbox size="sm" error="You must agree to continue" />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `checked` | `boolean` | — | No |
| `onChange` | `(e: ChangeEvent<HTMLInputElement>) => void` | — | No |
| `label` | `string` | — | No |
| `description` | `string` | — | No |
| `size` | `"sm" \| "default" \| "lg"` | `"default"` | No |
| `error` | `boolean \| string` | — | No |
| `disabled` | `boolean` | — | No |
| `id` | `string` | — | No |

---

#### `RadioGroup`

Group of radio buttons with keyboard navigation. Supports default (flat list) and card (bordered selection) variants.

```tsx
{/* Default — flat list */}
<RadioGroup
  value={plan}
  onChange={setPlan}
  options={[
    { value: "free", label: "Free", description: "For personal use" },
    { value: "pro", label: "Pro", description: "For teams" },
    { value: "enterprise", label: "Enterprise", disabled: true },
  ]}
/>

{/* Card variant — bordered containers with selection highlighting */}
<RadioGroup
  variant="card"
  value={timing}
  onChange={setTiming}
  options={[
    { value: "start", label: "At Start", description: "Collect before conversation begins" },
    { value: "during", label: "During", description: "Collect naturally during conversation" },
    { value: "end", label: "At End", description: "Collect before ending" },
  ]}
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `value` | `string` | — | Yes |
| `onChange` | `(value: string) => void` | — | Yes |
| `options` | `RadioOption[]` | — | Yes |
| `orientation` | `"horizontal" \| "vertical"` | `"vertical"` | No |
| `variant` | `"default" \| "card"` | `"default"` | No |
| `name` | `string` | — | No |
| `disabled` | `boolean` | `false` | No |
| `submitOnEnter` | `boolean` | `false` | No |

`submitOnEnter` makes Enter on an option submit the form around the group, as it does for native radio buttons.

**`RadioOption` interface:**
```ts
interface RadioOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}
```

> **Card variant:** Each option renders inside a bordered container. Selected option gets `border-primary bg-primary/5`. Unselected options get `border-border` with hover effect. Use for settings/config where each option needs visual separation.

---

#### `ColorPicker`

Native color picker with hex input and optional preset swatches.

```tsx
<ColorPicker
  value={color}
  onChange={setColor}
  label="Brand color"
  presetColors={["#a855f7", "#3b82f6", "#ef4444", "#10b981"]}
  showInput={true}
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `value` | `string` | — | Yes |
| `onChange` | `(color: string) => void` | — | Yes |
| `presetColors` | `string[]` | — | No |
| `showInput` | `boolean` | `true` | No |
| `label` | `string` | — | No |
| `disabled` | `boolean` | `false` | No |

---

#### `ImageUploader`

Drag-and-drop image upload with preview and remove button.

```tsx
<ImageUploader
  value={imageUrl}
  onChange={(file) => uploadAndSetUrl(file)}
  onRemove={() => setImageUrl(undefined)}
  maxSize={5 * 1024 * 1024}   // 5 MB
  variant="dropzone"
/>
<ImageUploader variant="avatar" value={avatarUrl} onChange={handleUpload} />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `onChange` | `(file: File) => void` | — | Yes |
| `value` | `string` | — | No |
| `onRemove` | `() => void` | — | No |
| `accept` | `string` | `"image/*"` | No |
| `maxSize` | `number` (bytes) | `10485760` (10 MB) | No |
| `placeholder` | `string` | `"Drop an image here or click to browse"` | No |
| `disabled` | `boolean` | `false` | No |
| `variant` | `"dropzone" \| "avatar"` | `"dropzone"` | No |
| `labels` | `FileRejectionLabels` | English text | No |

---

#### `FileDropzone`

Multi-file drag-and-drop upload zone.

```tsx
<FileDropzone
  onFiles={(files) => handleUpload(files)}
  accept=".pdf,.doc,.docx"
  multiple={true}
  maxSize={20 * 1024 * 1024}
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `onFiles` | `(files: File[]) => void` | — | Yes |
| `accept` | `string` | — | No |
| `multiple` | `boolean` | `true` | No |
| `maxSize` | `number` (bytes) | — | No |
| `disabled` | `boolean` | `false` | No |
| `children` | `ReactNode` | — | No |

---

#### `Chips`

Tag/chip input with autocomplete dropdown.

```tsx
<Chips
  value={tags}
  onChange={setTags}
  placeholder="Add tags..."
  suggestions={["react", "typescript", "tailwind", "nextjs"]}
  maxItems={10}
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `value` | `string[]` | — | Yes |
| `onChange` | `(value: string[]) => void` | — | Yes |
| `placeholder` | `string` | `"Type and press Enter"` | No |
| `suggestions` | `string[]` | — | No |
| `maxItems` | `number` | — | No |
| `disabled` | `boolean` | `false` | No |

**Keyboard:** Enter/comma to add, Backspace to remove last, Escape to close suggestions.

---

#### `Slider`

Range input with optional label and live value display. Supports inline mode for compact layouts and track overlays for media timelines.

```tsx
{/* Full-width with label */}
<Slider value={volume} onChange={setVolume} min={0} max={100} label="Volume" />

{/* Without value display */}
<Slider value={temperature} onChange={setTemperature} step={0.1} min={0} max={2} showValue={false} />

{/* Inline — compact, no header, for use in flex rows */}
<div className="flex items-center gap-2">
  <span>Weight: {weight}</span>
  <Slider inline value={weight} onChange={setWeight} min={1} max={10} showValue={false} className="w-20" />
</div>

{/* With track overlay content (markers, annotations) */}
<Slider
  value={position}
  onChange={setPosition}
  min={0}
  max={duration}
  trackChildren={
    <>
      {markers.map(m => (
        <div key={m.time} className="absolute top-0 h-full w-0.5 bg-primary" style={{ left: `${(m.time / duration) * 100}%` }} />
      ))}
    </>
  }
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `value` | `number` | — | Yes |
| `onChange` | `(value: number) => void` | — | Yes |
| `min` | `number` | `0` | No |
| `max` | `number` | `100` | No |
| `step` | `number` | `1` | No |
| `label` | `string` | — | No |
| `showValue` | `boolean` | `true` | No |
| `disabled` | `boolean` | `false` | No |
| `inline` | `boolean` | `false` | No |
| `trackChildren` | `ReactNode` | — | No |

> **Inline mode:** Renders as `inline-flex` without the label/value header row. The track fills the container width. Set a fixed width via `className="w-20"` for compact layouts.
>
> **Track children:** Content rendered inside the track `<div>` (positioned relative). Use absolute positioning for markers, annotations, or segment indicators.

---

### Layout Components

#### `Card`

Surface container with multiple visual styles.

```tsx
<Card variant="default">Content</Card>
<Card variant="elevated" showGradientAccent>Featured card</Card>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `variant` | `"default" \| "outline" \| "elevated" \| "glass"` | `"default"` | No |
| `showGradientAccent` | `boolean` | `false` | No |
| `children` | `ReactNode` | — | No |

`glass` is for Mac desktop chrome only (sidebar, toolbars and window chrome over Electron vibrancy, the macOS Liquid Glass look). Never use it on content, on web or on mobile.

---

#### `SidebarProvider` + `Sidebar` + `SidebarLayout`

Collapsible sidebar with mobile drawer support.

```tsx
// Wrap the entire layout
<SidebarProvider>
  <div className="flex h-screen">
    <Sidebar
      sections={[
        {
          id: "main",
          items: [
            { id: "dashboard", label: "Dashboard", icon: <HomeIcon />, href: "/", active: true },
            { id: "agents", label: "Agents", icon: <BotIcon />, href: "/agents" },
          ],
        },
      ]}
      header={<Logo />}
      footer={<SidebarUser name="John Doe" email="john@example.com" />}
      renderLink={({ href, children, className }) => (
        <Link href={href} className={className}>{children}</Link>
      )}
    />
    <SidebarLayout>
      <main>{/* page content */}</main>
    </SidebarLayout>
  </div>
</SidebarProvider>
```

**`SidebarProvider` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `children` | `ReactNode` | — | Yes |
| `defaultCollapsed` | `boolean` | `false` | No |
| `storageKey` | `string` | `"sidebar-collapsed"` | No |

**`Sidebar` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `sections` | `SidebarSection[]` | — | Yes |
| `header` | `ReactNode` | — | No |
| `footer` | `ReactNode` | — | No |
| `renderLink` | `(props: { href: string; children: ReactNode; className?: string }) => ReactNode` | — | No |
| `className` | `string` | — | No |

**`SidebarSection` interface:**
```ts
interface SidebarSection {
  id: string;
  label?: string;
  items: SidebarItem[];
}
```

**`SidebarItem` interface:**
```ts
interface SidebarItem {
  id: string;
  label: string;
  icon?: ReactNode;
  href?: string;
  onClick?: () => void;
  badge?: ReactNode;
  active?: boolean;
  disabled?: boolean;
  children?: SidebarItem[];  // nested items
}
```

**`SidebarUser` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `name` | `string` | — | Yes |
| `email` | `string` | — | No |
| `avatar` | `ReactNode` | — | No |
| `actions` | `ReactNode` | — | No |

**`SidebarLayout` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `children` | `ReactNode` | — | Yes |
| `className` | `string` | — | No |

---

#### `SidePanel`

Slide-over drawer from left or right edge.

```tsx
<SidePanel open={open} onClose={() => setOpen(false)} title="Edit Agent" size="lg">
  <form>...</form>
</SidePanel>

<SidePanel
  open={open}
  onClose={close}
  title="Step 2"
  showBack
  onBack={goBack}
  side="right"
  footer={<div className="flex gap-2"><Button>Save</Button></div>}
>
  ...
</SidePanel>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `open` | `boolean` | — | Yes |
| `onClose` | `() => void` | — | Yes |
| `title` | `string` | — | No |
| `side` | `"left" \| "right"` | `"right"` | No |
| `size` | `"sm" \| "default" \| "lg" \| "xl" \| "full"` | `"default"` | No |
| `showBack` | `boolean` | `false` | No |
| `onBack` | `() => void` | — | No |
| `backdrop` | `boolean` | `true` | No |
| `header` | `ReactNode` | — | No |
| `footer` | `ReactNode` | — | No |
| `children` | `ReactNode` | — | No |

---

#### `PageHeader`

Page-level heading with an optional description and action slot.

```tsx
<PageHeader
  title="Voice Agents"
  description="Build and manage your AI voice agents."
  action={<Button variant="primary">Create Agent</Button>}
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `title` | `string` | — | Yes |
| `description` | `string` | — | No |
| `action` | `ReactNode` | — | No |

---

#### `SectionHeader`

Section-level heading, smaller than `PageHeader`.

```tsx
<SectionHeader
  title="Team Members"
  description="Manage who has access."
  action={<Button size="sm">Invite</Button>}
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `title` | `string` | — | Yes |
| `description` | `string` | — | No |
| `action` | `ReactNode` | — | No |

---

#### `Tabs` + `TabsList` + `TabsTrigger` + `TabsContent`

Tabbed navigation with keyboard arrow support.

```tsx
<Tabs defaultTab="overview" onTabChange={setTab}>
  <TabsList variant="underline" styleTabs>
    <TabsTrigger value="overview">Overview</TabsTrigger>
    <TabsTrigger value="settings" icon={<SettingsIcon />}>Settings</TabsTrigger>
    <TabsTrigger value="logs" badge={<Badge variant="info">12</Badge>}>Logs</TabsTrigger>
  </TabsList>
  <TabsContent value="overview"><OverviewPanel /></TabsContent>
  <TabsContent value="settings"><SettingsPanel /></TabsContent>
  <TabsContent value="logs"><LogsPanel /></TabsContent>
</Tabs>
```

**`Tabs` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `defaultTab` | `string` | — | Yes |
| `onTabChange` | `(tab: string) => void` | — | No |
| `children` | `ReactNode` | — | No |

**`TabsList` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `variant` | `"default" \| "underline" \| "pills"` | `"default"` | No |
| `styleTabs` | `boolean` | `false` | No |
| `children` | `ReactNode` | — | No |

`styleTabs` gives the tabs the list's `variant` too. Without it an `underline` or `pills` list holds tabs in the default box style, so the active tab has no underline.

**`TabsTrigger` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `value` | `string` | — | Yes |
| `variant` | `"default" \| "underline" \| "pills"` | `"default"` | No |
| `icon` | `ReactNode` | — | No |
| `badge` | `ReactNode` | — | No |
| `disabled` | `boolean` | `false` | No |
| `children` | `ReactNode` | — | No |

**`TabsContent` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `value` | `string` | — | Yes |
| `children` | `ReactNode` | — | No |

---

#### `Accordion` + `AccordionItem`

Expandable content sections.

```tsx
<Accordion type="single">
  <AccordionItem title="What is a voice agent?" value="q1">
    A voice agent is an AI-powered...
  </AccordionItem>
  <AccordionItem title="How does billing work?" value="q2">
    Billing is monthly...
  </AccordionItem>
</Accordion>

<Accordion type="multiple" defaultOpen={["q1"]}>
  ...
</Accordion>
```

**`Accordion` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `type` | `"single" \| "multiple"` | `"single"` | No |
| `defaultOpen` | `string[]` | `[]` | No |
| `children` | `ReactNode` | — | No |

**`AccordionItem` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `title` | `string` | — | Yes |
| `children` | `ReactNode` | — | Yes |
| `value` | `string` | — | No |
| `defaultOpen` | `boolean` | — | No |
| `disabled` | `boolean` | `false` | No |

---

#### `Stepper`

Step progress indicator.

```tsx
<Stepper
  currentStep={1}
  orientation="horizontal"
  steps={[
    { label: "Account", description: "Basic info" },
    { label: "Profile", description: "Customize" },
    { label: "Done" },
  ]}
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `steps` | `StepperStep[]` | — | Yes |
| `currentStep` | `number` (0-indexed) | — | Yes |
| `orientation` | `"horizontal" \| "vertical"` | `"horizontal"` | No |

**`StepperStep` interface:**
```ts
interface StepperStep {
  label: string;
  description?: string;
}
```

---

### Data Display Components

#### `Table` system

Full table system with sorting, pagination, actions, and empty states.

```tsx
<Table scrollable>
  <TableHeader>
    <TableRow>
      <TableSortHead sortKey="name" activeSort={sort} direction={dir} onSort={handleSort}>Name</TableSortHead>
      <TableHead>Status</TableHead>
      <TableHead>Actions</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    {items.map(item => (
      <TableRow key={item.id} clickable onClick={() => openItem(item)}>
        <TableCell>{item.name}</TableCell>
        <TableCell><Badge variant="success">Active</Badge></TableCell>
        <TableCell>
          <TableActions>
            <TableActionButton label="Edit" onClick={() => edit(item)}>
              <EditIcon />
            </TableActionButton>
            <TableActionButton label="Delete" variant="danger" onClick={() => del(item)}>
              <TrashIcon />
            </TableActionButton>
          </TableActions>
        </TableCell>
      </TableRow>
    ))}
    {items.length === 0 && (
      <TableEmpty colSpan={3} title="No agents yet" description="Create your first agent." />
    )}
  </TableBody>
</Table>
<TablePagination page={page} pageSize={25} total={total} onPageChange={setPage} />
```

**`Table` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `scrollable` | `boolean` | `true` | No |
| `children` | `ReactNode` | — | No |

**`TableRow` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `clickable` | `boolean` | `false` | No |
| `onClick` | `(e: MouseEvent) => void` | — | No |
| `children` | `ReactNode` | — | No |

**`TableSortHead` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `sortKey` | `string` | — | Yes |
| `activeSort` | `string \| null` | — | No |
| `direction` | `"asc" \| "desc" \| null` | — | No |
| `onSort` | `(key: string, direction: "asc" \| "desc") => void` | — | No |
| `children` | `ReactNode` | — | No |

**`TableActionButton` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `label` | `string` (aria-label) | — | Yes |
| `variant` | `"default" \| "danger"` | `"default"` | No |
| `children` | `ReactNode` | — | No |

**`TableEmpty` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `colSpan` | `number` | — | Yes |
| `title` | `string` | `"No results"` | No |
| `description` | `string` | — | No |
| `icon` | `ReactNode` | — | No |
| `action` | `ReactNode` | — | No |

**`TablePagination` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `page` | `number` | — | Yes |
| `pageSize` | `number` | — | Yes |
| `total` | `number` | — | Yes |
| `onPageChange` | `(page: number) => void` | — | Yes |
| `onPageSizeChange` | `(size: number) => void` | — | No |
| `pageSizeOptions` | `number[]` | `[10, 25, 50, 100]` | No |

**`TableSkeleton` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `columns` | `number` | `4` | No |
| `rows` | `number` | `5` | No |

---

#### `StatCard` + `StatCardGrid`

Dashboard stat tiles.

```tsx
<StatCardGrid columns={4}>
  <StatCard
    label="Total Conversations"
    value="1,234"
    icon={<ChatIcon />}
    iconColor="purple"
    variant="gradient"
  />
  <StatCard label="Active Agents" value={8} icon={<BotIcon />} iconColor="blue" />
</StatCardGrid>
```

**`StatCard` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `label` | `string` | — | Yes |
| `value` | `string \| number` | — | Yes |
| `icon` | `ReactNode` | — | No |
| `iconColor` | `"purple" \| "pink" \| "blue" \| "green" \| "orange" \| "red"` | `"purple"` | No |
| `variant` | `"default" \| "gradient"` | `"default"` | No |
| `valueClassName` | `string` | — | No |

**`StatCardGrid` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `columns` | `2 \| 3 \| 4` | `4` | No |
| `children` | `ReactNode` | — | Yes |

---

#### `Badge`

Inline status labels.

```tsx
<Badge variant="success">Active</Badge>
<Badge variant="warning">Pending</Badge>
<Badge variant="error">Failed</Badge>
<Badge variant="info" size="sm">12 new</Badge>
<Badge color="purple">Custom</Badge>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `variant` | `"default" \| "success" \| "warning" \| "error" \| "info" \| "outline" \| "secondary"` | `"default"` | No |
| `color` | `"green" \| "yellow" \| "red" \| "blue" \| "purple" \| "pink" \| "orange" \| "gray"` | — | No |
| `size` | `"sm" \| "md"` | `"md"` | No |
| `children` | `ReactNode` | — | No |

#### `StatusBadge`

Maps a `status` string to a badge variant automatically.

```tsx
<StatusBadge status="active" />     {/* green */}
<StatusBadge status="pending" />    {/* yellow */}
<StatusBadge status="failed" />     {/* red */}
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `status` | `string` | — | Yes |

---

#### `InfoCard`

Colored callout card for alerts, tips, or highlights.

```tsx
<InfoCard color="purple" title="Pro Tip" description="Use structured outputs to extract data." />
<InfoCard color="red" title="Warning">Custom children content here.</InfoCard>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `color` | `"purple" \| "blue" \| "green" \| "yellow" \| "red" \| "gray"` | `"blue"` | No |
| `title` | `string` | — | No |
| `description` | `string` | — | No |
| `children` | `ReactNode` | — | No |

---

#### `Breadcrumb`

Navigation breadcrumbs with auto-truncation.

```tsx
<Breadcrumb
  items={[
    { label: "Home", href: "/" },
    { label: "Settings", href: "/settings" },
    { label: "Team" },
  ]}
  separator="›"
  maxItems={4}
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `items` | `BreadcrumbItem[]` | — | Yes |
| `separator` | `ReactNode` | `"/"` | No |
| `maxItems` | `number` | `0` (no limit) | No |

**`BreadcrumbItem` interface:**
```ts
interface BreadcrumbItem {
  label: string;
  href?: string;
  onClick?: () => void;
}
```

---

### Feedback Components

#### `ToastProvider` + `useToast`

Global toast notification system. Wrap your app in `<ToastProvider>` once, then call `useToast()` anywhere.

```tsx
// Setup (once, in root layout)
<ToastProvider>{children}</ToastProvider>

// Usage in any component
const { success, error, info, warning } = useToast();

success("Saved!", "Your changes have been saved.");
error("Failed", "Could not connect to server.");
info("Update available");
warning("Low credits", "You have fewer than 100 credits left.");
```

**`useToast` methods:**

| Method | Signature |
|--------|-----------|
| `success` | `(title: string, message?: string) => void` |
| `error` | `(title: string, message?: string) => void` |
| `info` | `(title: string, message?: string) => void` |
| `warning` | `(title: string, message?: string) => void` |

---

#### `Dialog`

Modal dialog with focus trap, backdrop, and 5 size options.

```tsx
<Dialog open={open} onClose={() => setOpen(false)} size="lg">
  <DialogHeader>
    <h2 className="text-lg font-semibold text-foreground">Edit Agent</h2>
    <DialogCloseButton onClose={() => setOpen(false)} />
  </DialogHeader>
  <DialogBody>
    <Input label="Agent name" />
  </DialogBody>
  <DialogFooter>
    <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
    <Button variant="primary" onClick={handleSave}>Save</Button>
  </DialogFooter>
</Dialog>
```

**`Dialog` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `open` | `boolean` | — | Yes |
| `onClose` | `() => void` | — | Yes |
| `size` | `"sm" \| "default" \| "lg" \| "xl" \| "full"` | `"default"` | No |
| `children` | `ReactNode` | — | No |

**`DialogCloseButton` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `onClose` | `() => void` | — | Yes |

---

#### `ConfirmDialog`

Pre-built confirmation modal for destructive or warning actions.

```tsx
<ConfirmDialog
  open={open}
  onClose={() => setOpen(false)}
  onConfirm={handleDelete}
  title="Delete agent?"
  description="This action cannot be undone."
  variant="danger"
  confirmLabel="Delete"
  isLoading={deleting}
/>
```

**Legacy prop aliases** (for backward compat): `isOpen` = `open`, `message` = `description`, `confirmText` = `confirmLabel`, `cancelText` = `cancelLabel`, `onCancel` = `onClose`.

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `open` | `boolean` | — | Yes |
| `onClose` | `() => void` | — | Yes |
| `onConfirm` | `() => void` | — | Yes |
| `title` | `string` | — | Yes |
| `description` | `string` | — | No |
| `variant` | `"danger" \| "warning" \| "info"` | `"danger"` | No |
| `confirmLabel` | `string` | `"Confirm"` | No |
| `cancelLabel` | `string` | `"Cancel"` | No |
| `isLoading` | `boolean` | `false` | No |
| `icon` | `ReactNode` | — | No |

---

#### `BottomSheet`

Mobile bottom sheet that slides up from the bottom of the screen. Supports drag-to-dismiss, snap points, backdrop overlay, focus trap, and body scroll lock.

```tsx
const [open, setOpen] = useState(false);

<BottomSheet open={open} onClose={() => setOpen(false)}>
  <div className="px-4 pb-6">
    <h2 className="text-lg font-semibold text-foreground">Sheet Title</h2>
    <p className="mt-2 text-sm text-muted-foreground">Sheet content here.</p>
  </div>
</BottomSheet>

{/* With snap points (heights in px, ascending) */}
<BottomSheet
  open={open}
  onClose={() => setOpen(false)}
  snapPoints={[200, 400, 600]}
>
  <div className="px-4 pb-6">Snappable content</div>
</BottomSheet>
```

**`BottomSheet` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `open` | `boolean` | -- | Yes |
| `onClose` | `() => void` | -- | Yes |
| `snapPoints` | `number[]` | -- | No |
| `children` | `ReactNode` | -- | Yes |
| `className` | `string` | -- | No |

**Behavior:**
- Drag the handle down past 30% of sheet height to dismiss
- With `snapPoints`, the sheet snaps to the nearest point on drag end
- Escape key closes the sheet
- Clicking the backdrop closes the sheet
- Body scroll is locked while open
- Focus is trapped inside the sheet (`role="dialog"`, `aria-modal`)

---

#### `EmptyState`

Illustrated empty state for lists and tables.

```tsx
<EmptyState
  icon={<BotIcon />}
  title="No agents yet"
  description="Create your first AI voice agent to get started."
  action={<Button variant="primary">Create Agent</Button>}
  height="lg"
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `title` | `string` | — | Yes |
| `description` | `string` | — | No |
| `icon` | `ReactNode` | — | No |
| `action` | `ReactNode` | — | No |
| `height` | `"sm" \| "md" \| "lg"` | `"md"` | No |

---

#### `ErrorState`

Error feedback in page, card, or inline variants.

```tsx
<ErrorState
  title="Failed to load agents"
  message="Check your connection and try again."
  onRetry={refetch}
  variant="card"
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `variant` | `"page" \| "card" \| "inline"` | `"card"` | No |
| `title` | `string` | `"Something went wrong"` | No |
| `message` | `string` | `"An unexpected error occurred. Please try again."` | No |
| `onRetry` | `() => void` | — | No |
| `retryLabel` | `string` | `"Try again"` | No |

---

### Skeleton Components

Placeholder loading states. Use before data arrives.

```tsx
// Full page loading state
<PageSkeleton showCards tableRows={8} />

// Stats grid
<StatCardsSkeletonGrid count={4} />

// Card grid
<GridSkeleton columns={3} count={6} variant="agent" />

// Form sections
<FormSkeleton sections={3} />

// Table only
<TableSkeleton columns={5} rows={10} />

// Raw skeleton block (compose your own)
<Skeleton className="h-4 w-32 rounded" />
<SkeletonText lines={3} />
```

**`PageSkeleton` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `showCards` | `boolean` | `true` | No |
| `cardCount` | `number` | `4` | No |
| `tableRows` | `number` | `5` | No |

**`GridSkeleton` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `columns` | `2 \| 3 \| 4` | `3` | No |
| `count` | `number` | — | No |
| `rows` | `number` | `1` | No |
| `variant` | `"default" \| "agent"` | `"default"` | No |

**`FormSkeleton` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `fields` | `number` | `4` | No |
| `sections` | `number` | — | No |
| `variant` | `"flat" \| "sections"` | `"flat"` | No |

**`SkeletonText` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `lines` | `number` | `3` | No |

---

### Selector Components

#### `LanguageSelector`

Searchable language dropdown.

```tsx
<LanguageSelector
  value={lang}
  onChange={setLang}
  searchable
  label="Language"
  languages={[
    { code: "en", name: "English" },
    { code: "es", name: "Spanish" },
    { code: "fr", name: "French" },
    { code: "de", name: "German" },
  ]}
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `value` | `string` | — | Yes |
| `onChange` | `(code: string) => void` | — | Yes |
| `languages` | `Array<{ code: string; name: string }>` | — | Yes |
| `placeholder` | `string` | `"Select language"` | No |
| `searchable` | `boolean` | `true` | No |
| `disabled` | `boolean` | `false` | No |
| `error` | `boolean \| string` | — | No |
| `label` | `string` | — | No |

---

#### `PhoneInput`

Phone number input with country code selector.

```tsx
<PhoneInput
  value={phone}
  onChange={setPhone}
  defaultCountry="US"
  label="Phone Number"
  error={phoneError}
/>
```

Built-in countries: US, GB, CA, AU, DE, FR, IN, JP, BR, MX (with flag emojis and dial codes).

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `value` | `string` | — | Yes |
| `onChange` | `(value: string) => void` | — | Yes |
| `defaultCountry` | `string` | `"US"` | No |
| `placeholder` | `string` | `"Phone number"` | No |
| `disabled` | `boolean` | `false` | No |
| `error` | `boolean \| string` | — | No |
| `label` | `string` | — | No |

---

#### `DatePicker`

Native date picker with `Date` object API.

```tsx
<DatePicker
  value={startDate}
  onChange={setStartDate}
  label="Start Date"
  min={new Date()}
  error={dateError}
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `onChange` | `(date: Date) => void` | — | Yes |
| `value` | `Date` | — | No |
| `min` | `Date` | — | No |
| `max` | `Date` | — | No |
| `label` | `string` | — | No |
| `error` | `boolean \| string` | — | No |
| `disabled` | `boolean` | `false` | No |
| `placeholder` | `string` | — | No |

---

#### `TimePicker`

Native time picker with `"HH:mm"` string API.

```tsx
<TimePicker
  value={startTime}
  onChange={setStartTime}
  label="Start Time"
  min="09:00"
  max="17:00"
  step={900}   // 15-minute increments
/>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `onChange` | `(time: string) => void` | — | Yes |
| `value` | `string` (`"HH:mm"`) | `""` | No |
| `min` | `string` (`"HH:mm"`) | — | No |
| `max` | `string` (`"HH:mm"`) | — | No |
| `step` | `number` (seconds) | `60` | No |
| `label` | `string` | — | No |
| `error` | `boolean \| string` | — | No |
| `disabled` | `boolean` | `false` | No |
| `placeholder` | `string` | — | No |

---

### Utility Components

#### `Tooltip`

Hover tooltip with 4 positions. Respects viewport edges.

```tsx
<Tooltip content="This will permanently delete the agent." side="top">
  <Button variant="danger">Delete</Button>
</Tooltip>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `content` | `ReactNode` | — | Yes |
| `children` | `ReactNode` | — | Yes |
| `side` | `"top" \| "bottom" \| "left" \| "right"` | `"top"` | No |
| `delayMs` | `number` | `300` | No |
| `disabled` | `boolean` | `false` | No |

---

#### `Popover`

Positioned content panel. Supports controlled and uncontrolled modes.

```tsx
{/* Uncontrolled */}
<Popover
  trigger={<Button variant="outline">Options</Button>}
  side="bottom"
  align="start"
>
  <div className="p-4 text-sm text-foreground">Popover content</div>
</Popover>

{/* Controlled */}
<Popover
  trigger={<Button>Open</Button>}
  open={open}
  onOpenChange={setOpen}
>
  ...
</Popover>
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `trigger` | `ReactNode` | — | Yes |
| `children` | `ReactNode` | — | Yes |
| `side` | `"top" \| "bottom" \| "left" \| "right"` | `"bottom"` | No |
| `align` | `"start" \| "center" \| "end"` | `"center"` | No |
| `open` | `boolean` | — | No |
| `onOpenChange` | `(open: boolean) => void` | — | No |

---

#### `DropdownMenu` + `DropdownMenuItem`

Full keyboard-navigable dropdown with ARIA roles.

```tsx
{/* With built-in trigger */}
<DropdownMenu trigger={<Button variant="ghost" size="icon"><MoreHorizontalIcon /></Button>} align="right">
  <DropdownMenuItem icon={<EditIcon />} onClick={() => edit(item)}>Edit</DropdownMenuItem>
  <DropdownMenuDivider />
  <DropdownMenuItem icon={<TrashIcon />} variant="danger" onClick={() => del(item)}>Delete</DropdownMenuItem>
</DropdownMenu>

{/* Controlled / external trigger */}
<DropdownMenu open={open} onOpenChange={setOpen} align="left" width="w-56">
  <DropdownMenuHeader>Workspace</DropdownMenuHeader>
  <DropdownMenuItem>Account Settings</DropdownMenuItem>
</DropdownMenu>
```

**`DropdownMenu` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `children` | `ReactNode` | — | Yes |
| `trigger` | `ReactNode` | — | No |
| `open` | `boolean` | — | No |
| `onOpenChange` | `(open: boolean) => void` | — | No |
| `align` | `"left" \| "right"` | `"right"` | No |
| `width` | `string` (Tailwind class) | `"w-48"` | No |

**`DropdownMenuItem` props:**

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `children` | `ReactNode` | — | No |
| `variant` | `"default" \| "danger"` | `"default"` | No |
| `icon` | `ReactNode` | — | No |
| `disabled` | `boolean` | `false` | No |
| `onClick` | `(e: MouseEvent) => void` | — | No |

**`DropdownMenuHeader` props:** `children`, `className`

**`DropdownMenuDivider` props:** `className`

#### `DropdownMenuSub` + `DropdownMenuSubTrigger` + `DropdownMenuSubContent`

A flyout sub-menu inside a `DropdownMenu`. It opens on hover, click, ArrowRight, Enter or Space, and closes on ArrowLeft or Escape (focus returns to the trigger). It opens beside the menu, flips to the other side near the screen edge, and covers the menu with a back row when there is no room on either side. Selecting an item inside it closes the whole menu.

```tsx
<DropdownMenu trigger={<Button>Account</Button>} side="top" width="w-56">
  <DropdownMenuSub>
    <DropdownMenuSubTrigger icon={<GlobeIcon />} hint="English">Language</DropdownMenuSubTrigger>
    <DropdownMenuSubContent width="w-56" backLabel="Back" aria-label="Language">
      <DropdownMenuItem onClick={() => setLanguage("en")}>English</DropdownMenuItem>
      <DropdownMenuItem onClick={() => setLanguage("es")}>Español</DropdownMenuItem>
    </DropdownMenuSubContent>
  </DropdownMenuSub>
</DropdownMenu>
```

**`DropdownMenuSubTrigger` props:** `children`, `icon`, `hint` (text before the chevron), `disabled`, `className`

**`DropdownMenuSubContent` props:** `children`, `width` (default `"w-48"`), `backLabel` (default `"Back"`), `aria-label`, `className`

#### `MoreButton`

Pre-styled `···` icon button for use as a dropdown trigger.

```tsx
<DropdownMenu trigger={<MoreButton />}>...</DropdownMenu>
```

---

#### `Avatar`

User avatar with image and initials fallback.

```tsx
<Avatar name="John Doe" src={user.avatarUrl} size="default" />
<Avatar name="Bot Alpha" size="sm" variant="rounded" />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `name` | `string` | — | Yes |
| `src` | `string` | — | No |
| `size` | `"sm" \| "default" \| "lg"` | `"default"` | No |
| `variant` | `"circle" \| "rounded"` | `"circle"` | No |

---

#### `Progress`

Linear progress bar.

```tsx
<Progress value={75} variant="gradient" showLabel />
<Progress value={progress} size="sm" />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `value` | `number` (0–100) | — | Yes |
| `variant` | `"default" \| "gradient"` | `"default"` | No |
| `size` | `"sm" \| "default"` | `"default"` | No |
| `showLabel` | `boolean` | `false` | No |

---

#### `ThemeToggle`

Icon button cycling light → dark → system. Controlled or standalone.

```tsx
{/* Standalone — manages own state */}
<ThemeToggle />

{/* Controlled — pair with next-themes */}
<ThemeToggle theme={resolvedTheme as "light" | "dark" | "system"} onChange={setTheme} />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `theme` | `"light" \| "dark" \| "system"` | — | No |
| `onChange` | `(theme: "light" \| "dark" \| "system") => void` | — | No |

---

#### `ThemeSelector`

Segmented 3-option theme control (light / dark / system).

```tsx
<ThemeSelector theme={theme} onChange={setTheme} />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `theme` | `"light" \| "dark" \| "system"` | — | No |
| `onChange` | `(theme: "light" \| "dark" \| "system") => void` | — | No |

---

## Media Components

These live in their own entry, `@speakai/ui/media`. They are not exported from the root `@speakai/ui` barrel.

### MediaPlayer

HTML5 audio/video player with playback controls, seek bar, volume, captions, keyboard shortcuts. No Video.js dependency — uses native `<audio>` and `<video>` elements.

```tsx
import { MediaPlayer, useMediaSync } from "@speakai/ui/media";

function PlayerExample() {
  const { currentTime, setCurrentTime, seekTarget, seekTo, clearSeekTarget } = useMediaSync();

  return (
    <MediaPlayer
      src="https://example.com/audio.mp3"
      mediaType="audio"
      title="Interview Recording"
      seekTarget={seekTarget}
      onSeekComplete={clearSeekTarget}
      onTimeUpdate={setCurrentTime}
      captions={[
        { src: "/captions/en.vtt", label: "English", language: "en" }
      ]}
    />
  );
}
```

**Video mode:**
```tsx
<MediaPlayer
  src="https://example.com/video.mp4"
  mediaType="video"
  poster="/thumbnail.jpg"
  mode="default"
/>
```

**Docked mode** (compact bottom bar for mobile):
```tsx
<MediaPlayer src={url} mediaType="audio" title="Recording" mode="dock" />
```

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `src` | `string` | — | Yes |
| `mediaType` | `"audio" \| "video"` | — | Yes |
| `title` | `string` | — | No |
| `poster` | `string` | — | No |
| `seekTarget` | `number \| null` | `null` | No |
| `onSeekComplete` | `() => void` | — | No |
| `onTimeUpdate` | `(time: number) => void` | — | No |
| `onPlayStateChange` | `(playing: boolean) => void` | — | No |
| `onDurationChange` | `(duration: number) => void` | — | No |
| `captions` | `Array<{ src, label, language }>` | `[]` | No |
| `mode` | `"default" \| "dock"` | `"default"` | No |
| `playbackRates` | `number[]` | `[0.5, 0.75, 1, 1.25, 1.5, 2]` | No |
| `className` | `string` | — | No |

**Keyboard shortcuts:** Space (play/pause), Left Arrow (seek -10s), Right Arrow (seek +30s)

### useMediaSync

Hook for syncing MediaPlayer with transcript components. Returns shared state that both player and transcript can read/write.

```tsx
const {
  currentTime,     // Current playback position (seconds)
  setCurrentTime,  // Update from player's timeupdate
  duration,        // Total media duration
  setDuration,     // Update from player's durationchange
  isPlaying,       // Whether media is currently playing
  setIsPlaying,    // Update from player's play/pause
  seekTarget,      // Time to seek to (set by transcript click)
  seekTo,          // Trigger a seek (call from transcript)
  clearSeekTarget, // Clear after seek completes
} = useMediaSync();
```

**Usage pattern — connect player and transcript:**
```tsx
import { MediaPlayer, TranscriptView, useMediaSync } from "@speakai/ui/media";
import type { TranscriptSegment } from "@speakai/ui/media";

function MediaView({ mediaUrl, segments }: { mediaUrl: string; segments: TranscriptSegment[] }) {
  const sync = useMediaSync();

  return (
    <>
      <MediaPlayer
        src={mediaUrl}
        mediaType="audio"
        seekTarget={sync.seekTarget}
        onSeekComplete={sync.clearSeekTarget}
        onTimeUpdate={sync.setCurrentTime}
        onDurationChange={sync.setDuration}
        onPlayStateChange={sync.setIsPlaying}
      />
      <TranscriptView
        segments={segments}
        currentTime={sync.currentTime}
        onWordClick={sync.seekTo}
      />
    </>
  );
}
```

### TranscriptView

Read-only transcript with speaker labels, timestamps and a highlight on the word being played. Clicking a word calls `onWordClick` with its start time.

| Prop | Type | Default | Required |
|------|------|---------|----------|
| `segments` | `TranscriptSegment[]` (`id`, `speakerId`, `speakerName`, `speakerColor?`, `startTime`, `endTime`, `words`) | — | Yes |
| `currentTime` | `number` | — | No |
| `onWordClick` | `(time: number) => void` | — | No |
| `showTimestamps` | `boolean` | `true` | No |
| `highlightCurrent` | `boolean` | `true` | No |
| `className` | `string` | — | No |

### Transcript editor

`@speakai/ui/transcript-editor` exports the `useTranscriptProseMirror` hook for an editable transcript. `@speakai/ui/transcript` has the document builder (`buildDocFromSegments`, and `extractSegmentsFromDoc` to save), the ProseMirror schema and each plugin on its own. The hook needs all six `prosemirror-*` peer dependencies and its stylesheet:

```css
@import "@speakai/ui/styles.css";
@import "@speakai/ui/transcript.css";
```

Speaker colors read `--speaker-lightness`, `--speaker-lightness-light` and `--speaker-chroma`. Set them from `SPEAKER_PALETTE` in `@speakai/shared`.

```tsx
import { useRef } from "react";
import { extractSegmentsFromDoc } from "@speakai/ui/transcript";
import { useTranscriptProseMirror } from "@speakai/ui/transcript-editor";

function TranscriptEditor({ segments, currentTime, onSeek, onSkipBack, onSkipForward, onSave }) {
  const editorRef = useRef<HTMLDivElement>(null);
  const { viewRef, isDirty, editorError } = useTranscriptProseMirror({
    segments,
    currentTime,
    onSeek, // keep this and `segments` stable between renders: a new identity rebuilds the editor
    editable: true,
    editorRef,
    onSkipBack,
    onSkipForward,
  });

  if (editorError) return <p role="alert">{editorError}</p>;
  return (
    <>
      <div ref={editorRef} className="transcript-container transcript-container--editing" />
      <button disabled={!isDirty} onClick={() => viewRef.current && onSave(extractSegmentsFromDoc(viewRef.current.state.doc))}>
        Save
      </button>
    </>
  );
}
```

| Option | Type | Default | What it does |
|------|------|---------|----------|
| `confidenceBands` | `{ low: boolean; veryLow: boolean }` | both `false` | Marks sentences the transcription was unsure of, while reading or editing |
| `mediaKeymapOptions.jumpSeconds` | `number` | `5` | Length passed to `onSkipBack(seconds)` and `onSkipForward(seconds)` |
| `mediaKeymapOptions.altArrowKeys` | `boolean` | `false` | Alt+Left/Right jump, Alt+Down/Up change speed |
| `mediaKeymapOptions.jumpBackOnModJ` | `boolean` | `true` | Set `false` so Ctrl/Cmd+J only joins paragraphs |
| `savedParagraphs` | `{ sentences: { id: number }[] }[]` | none | Rebuilds these paragraphs instead of grouping by speaker, pause and length. Keep its identity stable. `buildDocFromSegments(segments, { paragraphs })` takes the same list |
| `editCommandOptions.joinKeepsSpeaker` | `boolean` | `false` | A paragraph joined to another speaker's takes that speaker, on its sentences and words too |
| `editCommandOptions.joinAddsSpace` | `boolean` | `false` | Backspace puts a space between the two joined sentences |
| `editCommandOptions.joinWithinParagraph` | `boolean` | `false` | Backspace before a later sentence of a paragraph joins the sentence before it. Without it the paragraph above is joined and the sentences between are removed |
| `editCommandOptions.joinWithCapsLock` | `boolean` | `false` | Ctrl/Cmd+J also joins while caps lock is on |
| `timesMoveWholeParagraph` | `boolean` | `false` | A new paragraph time moves every sentence and word in proportion, and leaving a time field unchanged changes nothing. Without it the first sentence takes the whole time |
| `shiftTabLeavesTimeFields` | `boolean` | `false` | Shift+Tab in a start time field goes back to the control before it. Without it the keyboard cannot leave the two time fields backwards |
| `storeTimesOnBlur` | `boolean` | `false` | Stores a typed paragraph time as soon as the focus leaves both time fields. Without it that happens 100 ms later, and the time is lost when the paragraph is drawn again in between |
| `seekOnTextClick` | `boolean` | `true` | Set `false` so a click on the text only places the cursor. A play button then shows in the paragraph header while editing |

The hook also returns `wholeWord` and `setWholeWord` (off at first) for search; `setSearchQuery` takes it as its last argument. A blank replacement deletes the match.

Two classes beside `transcript-container` change the look, and are off until you add them:

| Class | What it does |
|------|---------|
| `transcript-container--clear-times` | Gives the time fields a full-strength focus ring (at least 3:1) and the refused-time message the danger text color (at least 4.5:1), in both themes |
| `transcript-container--no-active-bar` | Leaves out the 2 px bar at the start of the sentence being played, which looks like a second text cursor. The tint and the marked word stay |

A time field stores its time 100 ms after it loses focus, unless `storeTimesOnBlur` is on. Call `applyPendingTimes(view)` before you read the document to save it, or a quick click on Save stores the old time. It returns `false` when a field holds a time that cannot be stored.

`extractSegmentsFromDoc(doc, options)` has three options, all off by default:

| Option | What it does |
|------|---------|
| `includeFeedback` | Also returns each sentence's `feedback` remark |
| `keepEmptySpeaker` | Returns an unnamed speaker as `""` instead of `"0"` |
| `keepEmptyParagraphs` | Returns a paragraph whose text was all removed as one empty sentence instead of leaving it out |

Pages that show a transcript without the editor can import the plain helpers from `@speakai/ui/transcript-utils`, which does not load ProseMirror.

---

## Charts and Dashboard Widgets

Recharts-based charts and the dashboard widget set. Each chart has its own entry, and the widgets share one grouped entry. Install the optional `recharts` peer to use them, and `@isoterik/react-word-cloud` for the word cloud. Chart colors come from the `--color-chart-1` … `--color-chart-5` and `--color-chart-sentiment-*` tokens, so they follow your theme and dark mode.

| Entry | Exports |
|---|---|
| `@speakai/ui/analytics-bar-chart` | `AnalyticsBarChart`, type `ChartInsight` |
| `@speakai/ui/analytics-line-chart` | `AnalyticsLineChart` |
| `@speakai/ui/analytics-word-cloud` | `AnalyticsWordCloud`, `hasWordCloudExport`, type `ChartInsight` |
| `@speakai/ui/sentiment-pie-chart` | `SentimentPieChart`, types `SentimentValue`, `SentimentOverallEntry` |
| `@speakai/ui/sentiment-comparison-bar-chart` | `SentimentComparisonBarChart`, types `SentimentValue`, `SentimentOverallEntry` |
| `@speakai/ui/dashboard-widgets` | `DashboardWidgetView` (renders a widget by type), the widget bodies (`StatCardsWidget`, `SentimentTrendWidget`, `FieldDistributionWidget`, `ThemesWidget`, `ComparisonWidget`, `MetricChartWidget`, `TableWidget`, `NarrativeWidget`, `InsightBarWidget`, `NotesWidget`, `PublicUnavailableWidget`), `AnalyticsDonutChart`, metric registries, threshold helpers and format and brand-color helpers |

The prop types are exported next to each component; the source for each is in `src/components/charts/` and `src/components/dashboards/`.

---

## Z-Index Layering

Components use a consistent z-index scale. Do not override these without understanding the stack:

| Layer | z-index | Components |
|-------|---------|------------|
| Desktop sidebar | `z-30` | `Sidebar` rail |
| Backdrops | `z-40` | Sidebar mobile backdrop, `SidePanel` backdrop |
| Dropdowns / Tooltips | `z-50` | `DropdownMenu`, `Popover`, `Tooltip`, `Chips` suggestions |
| Drawers / Panels | `z-[60]` | `Sidebar` mobile drawer, `SidePanel` panel |
| Modals | `z-[70]` | `Dialog` overlay + panel, `BottomSheet` overlay + panel |
| Toasts | `z-[9999]` | `Toast` container |

---

## Accessibility

WCAG 2.1 AA compliant:

- `focus-visible` ring on all interactive elements
- `aria-busy`, `aria-invalid`, `aria-live`, `role="alert"`, `role="menu"`, `role="listbox"`
- `Dialog` focus trap on open, restores focus on close
- `Tabs` / `DropdownMenu` arrow-key navigation
- `RadioGroup` keyboard cycling
- 40px minimum touch targets on all interactive elements
- 16px minimum input font size (prevents iOS zoom)
- Decorative SVGs use `aria-hidden="true"`

---

## Development

Requirements: Node 22 (what CI uses) and npm.

```bash
npm ci                          # install dependencies
npm run build                   # tsup build into dist/, then regenerate the class safelist
cd demo && npm install && cd .. # the demo is its own package and installs this one from ../
npm run dev                     # demo dev server at http://localhost:5555/ui
```

The demo reads the built library from `dist/`, so rebuild after a change, or keep `npm run dev:lib` (tsup in watch mode) running in a second terminal.

| Script | What it does |
|---|---|
| `npm run build` | tsup build into `dist/` (CJS, ESM and `.d.ts` for every entry point). `postbuild` runs `scripts/generate-safelist.mjs`, which rewrites the `@source inline(...)` block in `src/styles/globals.css` and `dist/styles.css`. Commit the updated `globals.css`. |
| `npm run dev:lib` | tsup in watch mode. |
| `npm run dev` | Demo site (Next.js) in dev mode on port 5555, under `/ui`. |
| `npm run demo:build` | Static export of the demo into `demo/out/`. |
| `npm run typecheck` | `tsc --noEmit -p tsconfig.build.json` over `src/`. |
| `npm test` | Vitest with jsdom, single run. Suites live in `tests/`. |
| `npm run test:watch` | Vitest in watch mode. |
| `npm run test:coverage` | Vitest with a coverage report. |
| `npm run test:e2e` | Playwright on desktop and mobile Chromium against the demo. |
| `npm run clean` | Delete `dist/`. |

### Testing

- Unit and component tests: `npm test`. `tests/safelist.test.ts` checks the generated safelist and skips itself until `dist/` exists, so run `npm run build` first to include it.
- End-to-end tests: run `npx playwright install chromium` once, then `npm run test:e2e`. Locally it builds the library and the demo, serves the static demo on `http://localhost:5555/ui` and runs the specs in `e2e/`. If a server is already running on that port, Playwright reuses it.
- CI (`.github/workflows/ci.yml`) runs the type check, Vitest and the Playwright suite on every pull request to `main`.

### Demo site

The demo in `demo/` is a Next.js app exported as static files with the base path `/ui`. `.github/workflows/deploy-demo.yml` builds the library and the demo and deploys `demo/out/` to GitHub Pages at [speakai.github.io/ui](https://speakai.github.io/ui) on every push to `main`. It can also be run by hand from the Actions tab.

## Releases

Every merge to `main` runs `.github/workflows/publish.yml`. After the type check, unit tests and end-to-end tests pass, the release job reads the commit subjects since the last `v*` tag and picks a version bump:

- `fix:` gives a patch release, `feat:` a minor one, and `BREAKING CHANGE` or a removed or renamed export a major one.
- A merge made only of `chore:`, `docs:`, `ci:`, `refactor:` or `test:` commits normally makes no release.
- The bump is chosen by a model call. If that call is unavailable, a fallback reads the prefixes directly: `BREAKING CHANGE` or `!:` gives a major release, `feat` a minor one, and anything else a patch, including docs-only merges.

The job then updates `package.json` and `CHANGELOG.md`, commits `chore: release vX.Y.Z [skip ci]`, tags `vX.Y.Z` and publishes the package to npm and to GitHub Packages. Do not bump the version or edit `CHANGELOG.md` by hand.

## Contributing

- Use conventional commit subjects (`fix:`, `feat:`, `chore:`, `docs:`), because they decide the release.
- Open pull requests as drafts (`gh pr create --draft`) and mark them Ready for review when they are ready to preview.
- Before asking for review, run `npm run typecheck && npm test`, and check visual changes in the demo in light and dark mode and at mobile width.

## License

MIT
