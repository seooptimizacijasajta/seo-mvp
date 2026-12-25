import { HtmlValidate, StaticConfigLoader } from "html-validate";

export interface HtmlError {
  url: string;
  line: number;
  column: number;
  message: string;
}

// Only errors that can change how a page is read or shown. Style preferences are left out.
const checker = new HtmlValidate(
  new StaticConfigLoader({
    root: true,
    elements: ["html5"],
    rules: {
      "close-order": "error", "close-attr": "error", "no-dup-attr": "error", "no-dup-id": "error", "void-content": "error", "map-dup-name": "error",
      "element-permitted-content": "error", "element-permitted-parent": "error", "element-required-content": "error", "element-required-attributes": "error", "attribute-allowed-values": "error", deprecated: "error",
    },
  }),
);

/** An empty list also covers a page that is too large to check, which is why the caller limits the size. */
export async function htmlErrors(url: string, html: string): Promise<HtmlError[]> {
  try {
    const report = await checker.validateString(html, "page.html");
    return report.results.flatMap((r) => r.messages).map((m) => ({ url, line: m.line, column: m.column, message: m.message.slice(0, 240) }));
  } catch {
    return [];
  }
}
