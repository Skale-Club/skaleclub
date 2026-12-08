import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LanguageSwitch } from '@/components/ui/LanguageSwitch';
import type { Deck } from '@shared/slides/schema';
import { DeckSlide, type DeckSiteSettings } from './DeckSlide';

/**
 * Full-screen viewer for a shared deck (presentations on the new renderer).
 * Navigation matches the estimate viewer: arrows, dots, keys, wheel and swipe,
 * and a tall slide never turns the page from the scroll that reached its end.
 */

const SCROLL_PAUSE_MS = 700;

interface DeckPlayerProps {
  deck: Deck;
  lang: 'en' | 'pt-BR';
  onLangChange: (lang: 'en' | 'pt-BR') => void;
  siteSettings?: DeckSiteSettings | null;
  /** Static first slide, for thumbnails. */
  still?: boolean;
}

export function DeckPlayer({ deck, lang, onLangChange, siteSettings, still }: DeckPlayerProps) {
  const slides = useMemo(() => deck.slides.filter((slide) => !slide.hidden), [deck]);
  const total = slides.length;
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const current = Math.min(index, Math.max(total - 1, 0));

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastScrollAt = useRef(0);
  const cleanupScroll = useRef<(() => void) | null>(null);
  const setScrollContainer = useCallback((el: HTMLDivElement | null) => {
    cleanupScroll.current?.();
    cleanupScroll.current = null;
    scrollRef.current = el;
    lastScrollAt.current = 0;
    if (el) {
      const onScroll = () => { lastScrollAt.current = Date.now(); };
      el.addEventListener('scroll', onScroll, { passive: true });
      cleanupScroll.current = () => el.removeEventListener('scroll', onScroll);
    }
  }, []);

  const goTo = useCallback((target: number) => {
    if (total === 0) return;
    const clamped = Math.max(0, Math.min(target, total - 1));
    setDirection(clamped >= current ? 1 : -1);
    setIndex(clamped);
  }, [current, total]);
  const next = useCallback(() => goTo(current + 1), [current, goTo]);
  const prev = useCallback(() => goTo(current - 1), [current, goTo]);

  useEffect(() => {
    if (still) return;
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable="true"]')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') next();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') prev();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, still]);

  const wheelLocked = useRef(false);
  useEffect(() => {
    if (still) return;
    function onWheel(e: WheelEvent) {
      const el = scrollRef.current;
      if (el && el.scrollHeight > el.clientHeight + 1) {
        const canUp = el.scrollTop > 1;
        const canDown = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
        if ((e.deltaY < 0 && canUp) || (e.deltaY > 0 && canDown)) return;
      }
      e.preventDefault();
      if (Date.now() - lastScrollAt.current < SCROLL_PAUSE_MS) {
        lastScrollAt.current = Date.now();
        return;
      }
      if (wheelLocked.current) return;
      wheelLocked.current = true;
      if (e.deltaY > 0) next();
      else prev();
      setTimeout(() => { wheelLocked.current = false; }, 750);
    }
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, [next, prev, still]);

  const touchStart = useRef<{ x: number; y: number; t: number; atTop: boolean; atBottom: boolean } | null>(null);
  useEffect(() => {
    if (still) return;
    const edges = () => {
      const el = scrollRef.current;
      return {
        atTop: !el || el.scrollTop <= 1,
        atBottom: !el || el.scrollTop + el.clientHeight >= el.scrollHeight - 1,
      };
    };
    function onStart(e: TouchEvent) {
      if (e.target instanceof Element && e.target.closest('a[href], button, video')) return;
      const t = e.touches[0];
      if (!t) return;
      touchStart.current = { x: t.clientX, y: t.clientY, t: Date.now(), ...edges() };
    }
    function onEnd(e: TouchEvent) {
      const start = touchStart.current;
      touchStart.current = null;
      const t = e.changedTouches[0];
      if (!start || !t || Date.now() - start.t > 800) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) < 40 && Math.abs(dy) < 40) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0) prev(); else next();
        return;
      }
      const now = edges();
      const settled = Date.now() - lastScrollAt.current >= SCROLL_PAUSE_MS;
      if (dy > 0 && now.atTop && start.atTop && settled) prev();
      else if (dy < 0 && now.atBottom && start.atBottom && settled) next();
    }
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchend', onEnd);
    };
  }, [next, prev, still]);

  if (total === 0) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-950 text-sm uppercase tracking-widest text-zinc-500">
        No slides
      </div>
    );
  }

  const slide = slides[current];

  if (still) {
    return (
      <div className="flex h-screen items-center justify-center overflow-hidden bg-zinc-950 px-8 text-white">
        <DeckSlide slide={slides[0]} lang={lang} siteSettings={siteSettings} />
      </div>
    );
  }

  return (
    <div className="relative h-[100dvh] overflow-hidden bg-zinc-950 text-white" data-testid="deck-player">
      <div className="fixed right-4 top-4 z-50">
        <LanguageSwitch value={lang === 'pt-BR' ? 'pt' : 'en'} onValueChange={(value) => onLangChange(value === 'pt' ? 'pt-BR' : 'en')} />
      </div>

      <div className="fixed right-1 top-1/2 z-50 flex -translate-y-1/2 flex-col gap-1 md:right-4 md:gap-2">
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            onClick={() => goTo(i)}
            aria-label={`Go to slide ${i + 1}`}
            aria-current={i === current ? 'step' : undefined}
            data-testid={`deck-dot-${i}`}
            className="flex min-h-[32px] min-w-[32px] items-center justify-center md:min-h-[44px] md:min-w-[44px]"
          >
            <span className={cn(
              'rounded-full transition-all duration-200',
              i === current ? 'h-2 w-2 scale-110 bg-white/80 md:h-3 md:w-3 md:scale-125 md:bg-white' : 'h-1.5 w-1.5 bg-white/20 hover:bg-white/60 md:h-2 md:w-2 md:bg-white/30',
            )} />
          </button>
        ))}
      </div>

      {current > 0 && (
        <button type="button" onClick={prev} aria-label="Previous slide" data-testid="deck-prev"
          className="fixed left-4 top-1/2 z-50 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 transition-all hover:bg-white/10 hover:text-white md:flex">
          <ChevronLeft className="h-6 w-6" />
        </button>
      )}
      {current < total - 1 && (
        <button type="button" onClick={next} aria-label="Next slide" data-testid="deck-next"
          className="fixed right-16 top-1/2 z-50 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 transition-all hover:bg-white/10 hover:text-white md:flex">
          <ChevronRight className="h-6 w-6" />
        </button>
      )}
      <div className="fixed bottom-6 left-1/2 z-50 hidden -translate-x-1/2 text-xs tabular-nums text-zinc-500 md:block">
        {current + 1} / {total}
      </div>
      <div className="fixed bottom-4 left-0 right-0 z-50 flex items-center justify-center gap-4 md:hidden">
        <button type="button" onClick={prev} disabled={current === 0} aria-label="Previous slide"
          className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition-all hover:bg-white/10 hover:text-white disabled:opacity-30">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="min-w-[48px] text-center text-xs tabular-nums text-zinc-500">{current + 1} / {total}</span>
        <button type="button" onClick={next} disabled={current === total - 1} aria-label="Next slide"
          className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition-all hover:bg-white/10 hover:text-white disabled:opacity-30">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <AnimatePresence mode="wait" custom={direction}>
        <motion.div
          key={slide.id}
          custom={direction}
          initial={{ opacity: 0, y: direction * 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: direction * -24 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="absolute inset-0"
        >
          <div ref={setScrollContainer} className="h-full w-full overflow-y-auto overscroll-contain">
            <div className="flex min-h-full items-center justify-center px-12 pb-32 pt-16 md:px-28 md:pb-20">
              <DeckSlide slide={slide} lang={lang} siteSettings={siteSettings} />
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
