import { useEffect, useMemo, useRef } from 'react';
import { SlideContent, buildSlideStyle } from '@/components/SlideRenderer';
import { SectionContent } from '@/pages/EstimateViewer';
import { DeckSlide } from '@/components/slides/DeckSlide';
import type { LiveSnapshot, LiveState } from '@shared/liveSharing';
import type { Slide } from '@shared/slides/schema';

const LABELS = {
  en: { option: (n: number, t: number) => `Option ${n} of ${t}`, service: (n: number, t: number) => `Service ${n} of ${t}`, comparison: 'Compare options' },
  'pt-BR': { option: (n: number, t: number) => `Opção ${n} de ${t}`, service: (n: number, t: number) => `Serviço ${n} de ${t}`, comparison: 'Compare as opções' },
};

function deckLabel(slides: Slide[], index: number, lang: 'en' | 'pt-BR'): string | null {
  const slide = slides[index];
  if (!slide) return null;
  const t = LABELS[lang];
  if (slide.kind === 'comparison') return t.comparison;
  if (slide.kind === 'option' || slide.kind === 'service') {
    const same = slides.filter((candidate) => candidate.kind === slide.kind);
    const n = same.indexOf(slide) + 1;
    return slide.kind === 'option' ? t.option(n, same.length) : t.service(n, same.length);
  }
  return null;
}

export function LiveSlide({ snapshot, state }: { snapshot: LiveSnapshot; state: LiveState }) {
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => { scroll.current?.scrollTo({ top: 0, left: 0 }); }, [state.slideIndex]);
  const deckSlides = useMemo(() => snapshot.deck?.slides.filter((s) => !s.hidden) ?? null, [snapshot.deck]);

  if (deckSlides) {
    const slide = deckSlides[state.slideIndex];
    return <main ref={scroll} data-testid="live-slide" className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain bg-zinc-950 text-white">
      <div className="relative flex min-h-full items-center justify-center px-12 pb-32 pt-12 md:px-28 md:pb-16 md:pt-16">
        {slide && <DeckSlide
          slide={slide}
          lang={state.language}
          label={snapshot.kind === 'estimate' ? deckLabel(deckSlides, state.slideIndex, state.language) : null}
          siteSettings={snapshot.branding}
        />}
      </div>
    </main>;
  }

  const slide = snapshot.kind === 'presentation' ? snapshot.slides[state.slideIndex] : null;
  return <main ref={scroll} data-testid="live-slide" className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain bg-zinc-950 text-white"
    style={slide ? buildSlideStyle(slide.style, slide.layout) : undefined}>
    {slide?.style?.bgVideoUrl && <video key={slide.style.bgVideoUrl} autoPlay muted loop playsInline poster={slide.style.bgImageUrl || undefined}
      className="pointer-events-none absolute inset-0 h-full w-full object-cover" src={slide.style.bgVideoUrl} />}
    <div className="relative flex min-h-full items-center justify-center py-12 md:py-16">
      {snapshot.kind === 'estimate'
        ? <SectionContent index={state.slideIndex} data={snapshot.estimate} lang={state.language} siteSettings={snapshot.branding} />
        : slide && <div className="w-full max-w-5xl px-6 sm:px-8 md:px-12 lg:px-16"><SlideContent slide={slide} lang={state.language} brandName={snapshot.branding.companyName || undefined} /></div>}
    </div>
  </main>;
}
