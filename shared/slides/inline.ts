import { parseSlideLink } from "./schema.js";

/**
 * Inline markdown subset used inside slide text: **bold**, *italic* and
 * [label](url). Anything else is plain text. Bare http(s) URLs become links
 * too, so legacy descriptions keep their clickable addresses.
 */
export type InlineToken =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string }
  | { type: "link"; text: string; href: string }
  /** A [label](url) whose URL is not allowed; renders as plain label. */
  | { type: "invalid-link"; text: string; href: string };

const INLINE = /\[([^\]\n]{1,200})\]\(([^)\s]{1,2048})\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\bhttps?:\/\/[^\s<>"')\]]+/g;

export function parseInline(source: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let cursor = 0;
  const pushText = (text: string) => {
    if (!text) return;
    const last = tokens[tokens.length - 1];
    if (last?.type === "text") last.text += text;
    else tokens.push({ type: "text", text });
  };

  for (const match of source.matchAll(INLINE)) {
    const start = match.index ?? 0;
    let raw = match[0];
    pushText(source.slice(cursor, start));
    if (match[1] !== undefined && match[2] !== undefined) {
      const href = parseSlideLink(match[2]);
      tokens.push(href ? { type: "link", text: match[1], href } : { type: "invalid-link", text: match[1], href: match[2] });
    } else if (match[3] !== undefined) {
      tokens.push({ type: "bold", text: match[3] });
    } else if (match[4] !== undefined) {
      tokens.push({ type: "italic", text: match[4] });
    } else {
      // Bare URL: leave trailing sentence punctuation outside the link.
      const trimmed = raw.replace(/[.,!?;:]+$/, "");
      const href = parseSlideLink(trimmed);
      if (href) {
        tokens.push({ type: "link", text: trimmed, href });
        raw = trimmed;
      } else {
        pushText(raw);
      }
    }
    cursor = start + raw.length;
  }
  pushText(source.slice(cursor));
  return tokens;
}

/** Visible text without markdown markers (for length budgets and search). */
export function plainInline(source: string): string {
  return parseInline(source).map((token) => token.text).join("");
}
