/** The same boundary protects stored website references and links from legacy text. */
export function parseEstimateWebUrl(value: string): URL | null {
  if (typeof value !== "string" || !/^https?:\/\/[^/?#]/i.test(value) || /[\\\s\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const url = new URL(value);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}
