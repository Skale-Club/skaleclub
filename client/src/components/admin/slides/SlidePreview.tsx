import { useEffect, useRef, useState } from 'react';
import { DeckSlide, type DeckSiteSettings } from '@/components/slides/DeckSlide';
import type { Slide } from '@shared/slides/schema';

export type PreviewDevice = 'phone' | 'laptop';
export type PreviewLang = 'en' | 'pt';

export const PREVIEW_SIZES: Record<PreviewDevice, { width: number; height: number }> = {
  phone: { width: 390, height: 844 },
  laptop: { width: 1366, height: 768 },
};

/** "Option 1 of 2" style label, matching the public viewer. */
export function previewLabel(slides: Slide[], slide: Slide, lang: PreviewLang): string | null {
  if (slide.hidden) return null;
  if (slide.kind === 'comparison') return lang === 'pt' ? 'Comparação' : 'Comparison';
  if (slide.kind !== 'option' && slide.kind !== 'service') return null;
  const same = slides.filter((candidate) => candidate.kind === slide.kind && !candidate.hidden);
  const n = same.findIndex((candidate) => candidate.id === slide.id) + 1;
  if (n < 1) return null;
  if (lang === 'pt') return slide.kind === 'option' ? `Opção ${n} de ${same.length}` : `Serviço ${n} de ${same.length}`;
  return slide.kind === 'option' ? `Option ${n} of ${same.length}` : `Service ${n} of ${same.length}`;
}

/** Renders one slide at a fixed device size, scaled down to fit the available area. */
export function SlidePreview({
  slide, slides, lang, device, siteSettings,
}: {
  slide: Slide;
  slides: Slide[];
  lang: PreviewLang;
  device: PreviewDevice;
  siteSettings: DeckSiteSettings | null | undefined;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const { width, height } = PREVIEW_SIZES[device];

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => {
      const rect = host.getBoundingClientRect();
      const next = Math.min((rect.width - 16) / width, (rect.height - 16) / height, 1);
      setScale(Number.isFinite(next) && next > 0.05 ? next : 0.05);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [width, height]);

  return (
    <div ref={hostRef} className="flex h-full w-full items-center justify-center overflow-hidden" data-testid="slide-preview-host">
      <div
        className="relative shrink-0 overflow-hidden rounded-xl border bg-zinc-950 shadow-lg"
        style={{ width: width * scale, height: height * scale }}
        data-testid={`slide-preview-${device}`}
      >
        <div
          className="absolute left-0 top-0 origin-top-left text-white"
          style={{ width, height, transform: `scale(${scale})` }}
        >
          <div className="h-full w-full overflow-y-auto overscroll-contain">
            <div className="flex min-h-full items-center justify-center px-12 pb-32 pt-16 md:px-28 md:pb-20">
              <DeckSlide
                slide={slide}
                lang={lang === 'pt' ? 'pt-BR' : 'en'}
                label={previewLabel(slides, slide, lang)}
                siteSettings={siteSettings}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
