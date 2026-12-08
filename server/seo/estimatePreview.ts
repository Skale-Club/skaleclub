import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Resvg } from "@resvg/resvg-js";
import { storage } from "../storage.js";

// The link preview of a proposal link (/e/<slug>): what iMessage, WhatsApp,
// Slack and e-mail clients show under the pasted URL. Those clients read only
// the server's first HTML response, never the React page, so the estimate's
// name has to be in the <head> the server sends and in a real image URL (a
// `data:` thumbnail is not accepted as og:image).
//
// A proposal behind an access code never shows its name: the crawler has no
// code, and the preview would otherwise reveal who the proposal is for.

export interface EstimatePreviewRow {
  slug: string;
  /** What the proposal page itself calls the estimate. */
  name: string;
  /** True when an access code guards the proposal. */
  gated: boolean;
  /** Changes whenever the name changes, so a preview image URL never goes stale. */
  version: string;
}

export const PREVIEW_WIDTH = 1200;
export const PREVIEW_HEIGHT = 630;

type NamedEstimate = { companyName?: string | null; contactName?: string | null; clientName?: string | null };

/** The same order the proposal page uses for its heading and tab title. */
export function estimateDisplayName(estimate: NamedEstimate): string {
  return estimate.companyName?.trim() || estimate.contactName?.trim() || estimate.clientName?.trim() || "";
}

export async function getEstimatePreviewRow(slug: string): Promise<EstimatePreviewRow | null> {
  const estimate = await storage.getEstimateBySlug(slug);
  if (!estimate) return null;
  const gated = Boolean(estimate.accessCode);
  const name = gated ? "" : estimateDisplayName(estimate);
  const version = crypto.createHash("sha1").update(`v1|${gated ? "gated" : name}`).digest("hex").slice(0, 10);
  return { slug: estimate.slug, name, gated, version };
}

export function estimatePreviewImagePath(row: EstimatePreviewRow): string {
  return `/api/estimates/slug/${encodeURIComponent(row.slug)}/preview.png?v=${row.version}`;
}

export function estimatePreviewText(row: EstimatePreviewRow, brand: string): { title: string; description: string } {
  if (row.gated || !row.name) return { title: `Proposal from ${brand}`, description: `Open the proposal from ${brand}.` };
  return { title: `Proposal for ${row.name}`, description: `Proposal from ${brand}` };
}

// ---- image ---------------------------------------------------------------------

// Production serves dist/public (the Vite build copies client/public there); the
// dev server runs from the repository with client/public.
function publicFile(...parts: string[]): string | null {
  for (const root of ["dist/public", "client/public"]) {
    const file = path.resolve(process.cwd(), root, ...parts);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

let logoDataUri: string | null | undefined;
function brandLogo(): string | null {
  if (logoDataUri !== undefined) return logoDataUri;
  const file = publicFile("pwa-512.png");
  logoDataUri = file ? `data:image/png;base64,${fs.readFileSync(file).toString("base64")}` : null;
  return logoDataUri;
}

function fontFiles(): string[] {
  return ["Inter-Bold.ttf", "Inter-Regular.ttf"]
    .map((name) => publicFile("fonts", "inter", name))
    .filter((file): file is string => Boolean(file));
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[ch]!);
}

// Inter Bold averages a little under 0.6em per character in mixed case; the
// estimate keeps every line inside the text box without measuring glyphs.
const CHAR_EM = 0.6;
const TEXT_WIDTH = 1040;
const MAX_LINES = 3;

/** Wraps on spaces at the largest size that fits in three lines; the last line ends in … if it still does not. */
export function layoutTitle(text: string): { size: number; lines: string[] } {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  let fallback: { size: number; lines: string[] } = { size: 48, lines: [] };
  for (const size of [96, 84, 72, 60, 52, 48]) {
    const perLine = Math.floor(TEXT_WIDTH / (size * CHAR_EM));
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const piece = word.length > perLine ? `${word.slice(0, perLine - 1)}…` : word;
      const next = current ? `${current} ${piece}` : piece;
      if (next.length <= perLine) {
        current = next;
      } else {
        lines.push(current);
        current = piece;
      }
    }
    if (current) lines.push(current);
    if (lines.length <= MAX_LINES) return { size, lines };
    fallback = { size, lines };
  }
  const kept = fallback.lines.slice(0, MAX_LINES);
  const perLine = Math.floor(TEXT_WIDTH / (fallback.size * CHAR_EM));
  const last = kept[MAX_LINES - 1] ?? "";
  kept[MAX_LINES - 1] = `${last.slice(0, Math.max(0, perLine - 1)).trimEnd()}…`;
  return { size: fallback.size, lines: kept };
}

export function estimatePreviewSvg(row: EstimatePreviewRow | null, brand: string): string {
  const showName = Boolean(row && !row.gated && row.name);
  const label = showName ? "PROPOSAL FOR" : "PROPOSAL";
  const { size, lines } = layoutTitle(showName ? row!.name : brand);
  const lineHeight = Math.round(size * 1.12);
  const bottom = 560;
  const firstBaseline = bottom - lineHeight * (lines.length - 1);
  const labelBaseline = firstBaseline - size - 24;
  const logo = brandLogo();

  const title = lines
    .map((line, i) => `<text x="80" y="${firstBaseline + i * lineHeight}" font-size="${size}" font-weight="700" fill="#ffffff">${escapeXml(line)}</text>`)
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PREVIEW_WIDTH}" height="${PREVIEW_HEIGHT}" viewBox="0 0 ${PREVIEW_WIDTH} ${PREVIEW_HEIGHT}">
  <rect width="100%" height="100%" fill="#0a0a0a"/>
  <rect width="100%" height="12" fill="#3b82f6"/>
  ${logo ? `<image href="${logo}" x="80" y="64" width="120" height="120"/>` : ""}
  <text x="${logo ? 224 : 80}" y="138" font-family="Inter" font-size="36" font-weight="700" fill="#e4e4e7">${escapeXml(brand)}</text>
  <text x="80" y="${labelBaseline}" font-family="Inter" font-size="28" font-weight="700" letter-spacing="4" fill="#60a5fa">${label}</text>
  <g font-family="Inter">${title}</g>
</svg>`;
}

export function renderEstimatePreviewPng(row: EstimatePreviewRow | null, brand: string): Buffer {
  const resvg = new Resvg(estimatePreviewSvg(row, brand), {
    fitTo: { mode: "width", value: PREVIEW_WIDTH },
    font: { fontFiles: fontFiles(), loadSystemFonts: false, defaultFontFamily: "Inter" },
  });
  return resvg.render().asPng();
}
