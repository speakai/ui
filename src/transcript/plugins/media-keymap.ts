/**
 * ProseMirror plugin for media-playback keyboard shortcuts (Mod-K/J/L, F4–F10, optional Alt+arrows).
 *
 * Uses handleKeyDown instead of prosemirror-keymap because F-keys are not
 * supported by ProseMirror's built-in keymap normalization.
 */

import { Plugin } from "prosemirror-state";

export interface MediaKeymapCallbacks {
  onPlayPause(): void;
  onSpeedDown(): void;
  onSpeedUp(): void;
  /** `seconds` is the configured jump length; ignore it to keep a length of your own. */
  onBack(seconds: number): void;
  onForward(seconds: number): void;
  onPause(): void;
  onResetSpeed(): void;
}

export interface MediaKeymapOptions {
  /** Seconds passed to `onBack` and `onForward`. Default 5. */
  jumpSeconds?: number;
  /** Alt+Left/Right jump, Alt+Down/Up change speed. Default false. */
  altArrowKeys?: boolean;
  /** Mod-J jumps back when the edit commands did not use it. Set false where Mod-J must only join paragraphs. Default true. */
  jumpBackOnModJ?: boolean;
}

const DEFAULT_JUMP_SECONDS = 5;

/** @param getOptions - Read on every key press, so options can change without rebuilding the editor. */
export function createMediaKeymapPlugin(
  callbacks: MediaKeymapCallbacks,
  getOptions: () => MediaKeymapOptions | undefined = () => undefined
) {
  return new Plugin({
    props: {
      handleKeyDown(_view, event: KeyboardEvent) {
        const mod = event.metaKey || event.ctrlKey;
        const { jumpSeconds = DEFAULT_JUMP_SECONDS, altArrowKeys = false, jumpBackOnModJ = true } = getOptions() ?? {};

        // Cmd/Ctrl shortcuts (primary shortcuts matching Angular)
        if (mod) {
          switch (event.key.toLowerCase()) {
            case "k":
              event.preventDefault();
              callbacks.onPlayPause();
              return true;
            case "j":
              // Only handle when not in edit mode (edit-commands plugin has priority in editable views)
              if (!jumpBackOnModJ) return false;
              event.preventDefault();
              callbacks.onBack(jumpSeconds);
              return true;
            case "l":
              event.preventDefault();
              callbacks.onForward(jumpSeconds);
              return true;
          }
        }

        if (altArrowKeys && event.altKey && !mod && !event.shiftKey) {
          switch (event.key) {
            case "ArrowLeft":
              event.preventDefault();
              callbacks.onBack(jumpSeconds);
              return true;
            case "ArrowRight":
              event.preventDefault();
              callbacks.onForward(jumpSeconds);
              return true;
            case "ArrowDown":
              event.preventDefault();
              callbacks.onSpeedDown();
              return true;
            case "ArrowUp":
              event.preventDefault();
              callbacks.onSpeedUp();
              return true;
          }
        }

        // F-key shortcuts (kept for backward compatibility)
        switch (event.key) {
          case "F4":
            event.preventDefault();
            callbacks.onPlayPause();
            return true;
          case "F5":
            event.preventDefault();
            callbacks.onSpeedDown();
            return true;
          case "F6":
            event.preventDefault();
            callbacks.onSpeedUp();
            return true;
          case "F7":
            event.preventDefault();
            callbacks.onBack(jumpSeconds);
            return true;
          case "F8":
            event.preventDefault();
            callbacks.onForward(jumpSeconds);
            return true;
          case "F9":
            event.preventDefault();
            callbacks.onPause();
            return true;
          case "F10":
            event.preventDefault();
            callbacks.onResetSpeed();
            return true;
          default:
            return false;
        }
      },
    },
  });
}
