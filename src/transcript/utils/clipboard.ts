/**
 * Write plain text and HTML to the clipboard in one item, so rich editors paste the HTML and plain
 * editors paste the text. Falls back to plain text where `ClipboardItem` or `clipboard.write` is
 * missing (older browsers, some webviews) or the rich write is refused.
 */
export async function writeTextAndHtml(text: string, html: string): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && typeof navigator.clipboard.write === "function") {
    try {
      // Built before any await: Safari refuses a write whose data is created after the click ends.
      const item = new ClipboardItem({
        "text/plain": new Blob([text], { type: "text/plain" }),
        "text/html": new Blob([html], { type: "text/html" }),
      });
      await navigator.clipboard.write([item]);
      return;
    } catch {
      // fall through to the plain-text write
    }
  }
  await navigator.clipboard.writeText(text);
}
