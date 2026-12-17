import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeTextAndHtml } from "../../src/transcript/utils/clipboard";

class FakeClipboardItem {
  constructor(public readonly data: Record<string, Blob>) {}
}

describe("writeTextAndHtml", () => {
  const write = vi.fn();
  const writeText = vi.fn();
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

  beforeEach(() => {
    write.mockReset().mockResolvedValue(undefined);
    writeText.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal("ClipboardItem", FakeClipboardItem);
    Object.defineProperty(navigator, "clipboard", { value: { write, writeText }, configurable: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
    else Reflect.deleteProperty(navigator, "clipboard");
  });

  it("writes one item holding both the plain text and the HTML", async () => {
    await writeTextAndHtml("Alice: Hi", "<p><strong>Alice</strong>: Hi</p>");

    expect(writeText).not.toHaveBeenCalled();
    const [[items]] = write.mock.calls as [[FakeClipboardItem[]]];
    expect(items).toHaveLength(1);
    expect(await items[0].data["text/plain"].text()).toBe("Alice: Hi");
    expect(await items[0].data["text/html"].text()).toBe("<p><strong>Alice</strong>: Hi</p>");
  });

  it("falls back to plain text when the rich write is refused", async () => {
    write.mockRejectedValue(new DOMException("denied", "NotAllowedError"));

    await writeTextAndHtml("Alice: Hi", "<p>x</p>");

    expect(writeText).toHaveBeenCalledWith("Alice: Hi");
  });

  it("falls back to plain text when ClipboardItem is missing", async () => {
    vi.stubGlobal("ClipboardItem", undefined);

    await writeTextAndHtml("Alice: Hi", "<p>x</p>");

    expect(write).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenCalledWith("Alice: Hi");
  });

  it("falls back to plain text when clipboard.write is missing", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    await writeTextAndHtml("Alice: Hi", "<p>x</p>");

    expect(writeText).toHaveBeenCalledWith("Alice: Hi");
  });

  it("rejects when the plain-text fallback also fails, so the caller's error handling runs", async () => {
    vi.stubGlobal("ClipboardItem", undefined);
    writeText.mockRejectedValue(new Error("insecure context"));

    await expect(writeTextAndHtml("Alice: Hi", "<p>x</p>")).rejects.toThrow("insecure context");
  });
});
