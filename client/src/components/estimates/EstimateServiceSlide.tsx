import { useState, type ReactNode } from 'react';
import { ArrowUpRight, Globe2 } from 'lucide-react';
import type { EstimateComparison, EstimateReference } from '@shared/schema';
import { parseEstimateWebUrl } from '@shared/estimate-web-url';

type EstimateLanguage = 'en' | 'pt-BR';

export function estimateText(en: string, pt: string | undefined, lang: EstimateLanguage): string {
  return lang === 'pt-BR' && pt ? pt : en;
}

/** Legacy descriptions were plain text. Keep their wording and only link absolute web URLs. */
export function EstimateLinkText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(/\bhttps?:\/\/[^\s<>"']+/gi)) {
    const start = match.index;
    const candidate = match[0].replace(/[.,!?;:]+$/, '');
    // Retain a balanced close parenthesis within a real path such as Wikipedia's.
    const urlText = candidate.endsWith(')') && candidate.split(')').length > candidate.split('(').length
      ? candidate.slice(0, -1)
      : candidate;
    const url = parseEstimateWebUrl(urlText);
    if (!url) continue;
    parts.push(text.slice(cursor, start));
    parts.push(
      <a key={start} href={url.href} target="_blank" rel="noopener noreferrer"
        className="text-sky-300 underline decoration-sky-400/60 underline-offset-4 hover:text-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">
        {urlText}
      </a>,
    );
    cursor = start + urlText.length;
  }
  parts.push(text.slice(cursor));
  return <>{parts}</>;
}

export function EstimateReferenceCard({ reference, lang }: { reference: EstimateReference; lang: EstimateLanguage }) {
  const [failedUrl, setFailedUrl] = useState<string | undefined>();
  const site = parseEstimateWebUrl(reference.url);
  if (!site) return null;

  const title = estimateText(reference.title, reference.titlePt, lang);
  const caption = estimateText(reference.caption ?? '', reference.captionPt, lang);
  const imageUrl = reference.thumbnailUrl ? parseEstimateWebUrl(reference.thumbnailUrl)?.href : undefined;
  const domain = site.hostname.replace(/^www\./i, '');
  const pt = lang === 'pt-BR';
  const action = pt ? 'Ver site' : 'View website';

  return (
    <a
      href={site.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${action}: ${title}`}
      data-testid="estimate-reference-card"
      className="group block min-w-0 overflow-hidden rounded-2xl border border-sky-200/20 bg-zinc-900 text-white shadow-[0_20px_70px_-32px_rgba(56,189,248,.45)] transition-colors hover:border-sky-300/65 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300"
    >
      <div className="relative aspect-video overflow-hidden border-b border-white/10 bg-zinc-800">
        {imageUrl && failedUrl !== imageUrl ? (
          <img
            src={imageUrl}
            alt={pt ? `Prévia do site ${title}` : `${title} website preview`}
            referrerPolicy="no-referrer"
            decoding="async"
            onError={() => setFailedUrl(imageUrl)}
            className="h-full w-full object-cover object-top transition-transform duration-300 motion-safe:group-hover:scale-[1.025]"
          />
        ) : (
          <div data-testid="estimate-reference-fallback" className="flex h-full items-center justify-center bg-gradient-to-br from-sky-950 via-zinc-900 to-zinc-950 p-5 text-sky-200">
            <div className="flex min-w-0 flex-col items-center gap-3 text-center">
              <Globe2 className="h-7 w-7" aria-hidden="true" />
              <span className="text-sm font-medium [overflow-wrap:anywhere]">{domain}</span>
            </div>
          </div>
        )}
      </div>
      <div className="min-w-0 space-y-2.5 p-4 sm:p-5 [overflow-wrap:anywhere]">
        <p className="text-xs font-semibold tracking-wide text-sky-200">{domain}</p>
        <p className="text-lg font-semibold leading-snug">{title}</p>
        {caption && <p className="text-sm leading-relaxed text-zinc-300">{caption}</p>}
        <span className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-sky-200 px-3.5 py-2 text-sm font-semibold text-zinc-950 transition-colors group-hover:bg-white">
          {action}<ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </span>
      </div>
    </a>
  );
}

export function EstimateComparisonTable({ comparison, lang, title }: { comparison: EstimateComparison; lang: EstimateLanguage; title: string }) {
  return (
    <div data-testid="estimate-comparison" className="overflow-hidden rounded-2xl border border-white/15 bg-zinc-900/90 shadow-xl shadow-black/25">
      <table aria-label={title} className="w-full table-fixed border-collapse text-left [overflow-wrap:anywhere]">
        <colgroup><col className="w-[28%] sm:w-[30%]" /><col /><col /></colgroup>
        <thead className="bg-sky-300/[.09]">
          <tr>
            <th scope="col" className="p-2 align-top text-xs font-semibold text-zinc-300 sm:p-5 sm:text-sm">
              {lang === 'pt-BR' ? 'Escopo' : 'Scope'}
            </th>
            {comparison.columns.map((column, index) => (
              <th key={index} scope="col" className="border-l border-white/10 p-2 align-top sm:p-5">
                <span className="block text-sm font-semibold leading-snug text-white sm:text-lg">{estimateText(column.label, column.labelPt, lang)}</span>
                <span className="mt-2 block text-base font-semibold leading-tight text-sky-200 sm:text-2xl">{estimateText(column.price, column.pricePt, lang)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {comparison.rows.map((row, index) => {
            const values = lang === 'pt-BR' && row.valuesPt ? row.valuesPt : row.values;
            return (
              <tr key={index} className="border-t border-white/10 align-top even:bg-white/[.025]">
                <th scope="row" className="p-2 text-xs font-semibold leading-relaxed text-white sm:p-4 sm:text-sm">{estimateText(row.label, row.labelPt, lang)}</th>
                {values.map((value, valueIndex) => (
                  <td key={valueIndex} className="border-l border-white/10 p-2 text-xs leading-relaxed text-zinc-300 sm:p-4 sm:text-sm">
                    <EstimateLinkText text={value} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
