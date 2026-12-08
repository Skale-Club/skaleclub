import { useParams } from 'wouter';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { Loader2 } from '@/components/ui/loader';
import { LanguageSwitch, type LanguageSwitchValue } from '@/components/ui/LanguageSwitch';
import { useThemeColor } from '@/hooks/use-theme-color';
import { LazyDottedSurface as DottedSurface } from '@/components/ui/LazyDottedSurface';
import { usePageSeo } from '@/hooks/use-seo';
import { GradientBackground } from '@/components/ui/gradient-background-4';
import { NotFoundState } from '@/components/NotFoundState';
import { EstimateComparisonTable, EstimateLinkText, EstimateReferenceCard } from '@/components/estimates/EstimateServiceSlide';
import { DeckSlide } from '@/components/slides/DeckSlide';
import type { CompanySettings, EstimateServiceItem } from '@shared/schema';
import type { Deck, Slide } from '@shared/slides/schema';
import { brandPageTitle } from '@shared/seoTitle';
import { parseEstimateWebUrl } from '@shared/estimate-web-url';
import { ESTIMATE_ANALYTICS_COPY, ESTIMATE_ANALYTICS_DECK_RENDERER_VERSION, ESTIMATE_ANALYTICS_RENDERER_VERSION, type EstimateAnalyticsDescriptor } from '@shared/estimate-analytics';
import { useEstimateAnalytics } from '@/hooks/use-estimate-analytics';
import { selectAnalyticsCountingMode } from '@/lib/estimate-analytics';

export interface PublicEstimate {
  id: number;
  clientName: string;
  companyName: string | null;
  contactName: string | null;
  slug: string;
  note: string | null;
  services: EstimateServiceItem[];
  createdAt: string | null;
  hasAccessCode: boolean;
  analytics?: EstimateAnalyticsDescriptor;
  /** Present when the estimate uses the slide-deck renderer (or `?slides=1` preview). */
  deck?: Deck;
  renderer?: 'slides';
}

// Returned by GET /api/estimates/slug/:slug when the estimate has an access
// code set. The server withholds services/pricing/notes until the code is
// verified (SEC-01) — only enough to render the gate is included here.
interface GatedEstimateMeta {
  id: number;
  slug: string;
  clientName: string;
  companyName: string | null;
  contactName: string | null;
  hasAccessCode: true;
}

type EstimateSlugResponse = PublicEstimate | GatedEstimateMeta;

// Full response body shares no reliable discriminant on `hasAccessCode` (both
// shapes can have it `true`) — `services` is only ever present on the full
// public estimate, so it's used as the runtime type guard below.
function hasFullEstimateData(d: EstimateSlugResponse): d is PublicEstimate {
  return "services" in d;
}

// `?slides=1` asks the server for the deck model so it can be previewed before
// an estimate is switched to the new viewer.
function slidesPreviewQuery(): string {
  const current = new URLSearchParams(window.location.search);
  const query = new URLSearchParams();
  if (current.get('slides') === '1') query.set('slides', '1');
  if (current.has('preview')) query.set('preview', '1');
  return query.size ? `?${query}` : '';
}

/** Deck slides the viewer shows (hidden ones are skipped). */
function visibleDeckSlides(content: PublicEstimate | undefined): Slide[] | null {
  if (!content || content.renderer !== 'slides' || !content.deck) return null;
  return content.deck.slides.filter((slide) => !slide.hidden);
}

function LoadingScreen() {
  return (
    <div className="min-h-[100dvh] bg-zinc-950 flex items-center justify-center">
      <Loader2 className="w-8 h-8 animate-spin text-zinc-400" />
    </div>
  );
}

function NotFoundScreen({ siteSettings }: { siteSettings?: CompanySettings | null }) {
  const logoUrl = siteSettings?.logoAvatarFull || siteSettings?.logoDark || siteSettings?.logoMain || null;
  const companyName = siteSettings?.companyName || 'Skale Club';
  return (
    <NotFoundState
      layout="screen"
      logoUrl={logoUrl}
      logoAlt={companyName}
      title="This link may have expired or been removed."
      description={`Contact ${companyName} for a new proposal link.`}
      actionLabel="Visit website"
      actionHref="/"
    />
  );
}

const accessGateCopy = {
  en: {
    title: 'Enter access code',
    unlock: 'Unlock Proposal',
    incorrectCode: 'Incorrect code',
    verificationFailed: 'Verification failed',
  },
  pt: {
    title: 'Digite o código de acesso',
    unlock: 'Desbloquear proposta',
    incorrectCode: 'Código incorreto',
    verificationFailed: 'Falha na verificação',
  },
};

function AccessCodeGate({
  slug,
  lang,
  onLanguageChange,
  onUnlock,
  companyName,
  clientName,
  siteSettings,
}: {
  slug: string;
  lang: 'en' | 'pt-BR';
  onLanguageChange: (value: LanguageSwitchValue) => void;
  onUnlock: (estimate: PublicEstimate) => void;
  companyName?: string | null;
  clientName?: string | null;
  siteSettings?: CompanySettings | null;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const t = lang === 'pt-BR' ? accessGateCopy.pt : accessGateCopy.en;

  const { mutate: verify, isPending } = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/estimates/slug/${encodeURIComponent(slug)}/verify-code${slidesPreviewQuery()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      if (res.status === 401) throw new Error('Incorrect code');
      if (!res.ok) throw new Error('Verification failed');
      // Correct code — server returns the full estimate (minus accessCode/thumbnail)
      // so the viewer can render it now that it's unlocked.
      return (await res.json()) as { success: true } & PublicEstimate;
    },
    onSuccess: (unlocked) => onUnlock(unlocked),
    onError: (err: Error) => {
      setError(err.message === 'Incorrect code' ? t.incorrectCode : t.verificationFailed);
    },
  });

  return (
    <div className="min-h-[100dvh] bg-zinc-950 flex items-center justify-center relative overflow-hidden">
      {/* Animated dotted-surface background — bottom band, kept clear of the button */}
      <DottedSurface heightVh={30} />
      <div className="fixed top-4 right-4 z-50">
        <LanguageSwitch
          value={lang === 'pt-BR' ? 'pt' : 'en'}
          onValueChange={onLanguageChange}
        />
      </div>
      <div className="relative z-10 flex flex-col items-center gap-4 w-full max-w-sm px-6">
        {(() => {
          const gateLogo = siteSettings?.logoAvatarFull || siteSettings?.logoDark || siteSettings?.logoMain;
          return gateLogo ? (
            <img
              src={gateLogo}
              alt={siteSettings?.companyName || 'Skale Club'}
              className="h-20 md:h-24 w-auto object-contain mb-2"
            />
          ) : (
            <p className="text-zinc-400 text-sm uppercase tracking-widest">{siteSettings?.companyName || 'Skale Club'}</p>
          );
        })()}
        {(companyName || clientName) && (
          <div className="text-center -mt-1 mb-2">
            {companyName && <p className="text-white text-lg font-semibold leading-tight">{companyName}</p>}
            {clientName && <p className="text-zinc-400 text-sm mt-0.5">{clientName}</p>}
          </div>
        )}
        <h1 className="text-white text-2xl md:text-3xl font-semibold text-center">{t.title}</h1>
        <Input
          id="estimate-access-code"
          type="text"
          value={code}
          onChange={(e) => { setCode(e.target.value); setError(''); }}
          className="bg-zinc-900 border-zinc-700 text-white text-center w-full"
          onKeyDown={(e) => e.key === 'Enter' && code && !isPending && verify()}
          aria-label={t.title}
          aria-invalid={error ? true : undefined}
          autoComplete="one-time-code"
        />
        {error && <p className="text-destructive text-sm">{error}</p>}
        <Button
          onClick={() => verify()}
          disabled={isPending || !code}
          className="w-full disabled:opacity-100 disabled:saturate-50 transition-[filter] duration-300"
        >
          {isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          {t.unlock}
        </Button>
      </div>
    </div>
  );
}

const slideVariants = {
  enter: (dir: number) => ({ y: dir > 0 ? '100%' : '-100%', opacity: 0, filter: 'blur(12px)' }),
  center: { y: 0, opacity: 1, filter: 'blur(0px)' },
  exit: (dir: number) => ({ y: dir > 0 ? '-100%' : '100%', opacity: 0, filter: 'blur(12px)' }),
};

const i18n = {
  en: {
    ...ESTIMATE_ANALYTICS_COPY.en,
    orientation: 'Proposed work',
    orientationBody: 'Review the scope, price, and website references for the proposed work.',
    options: 'Project options',
    optionsBody: (references: boolean) => `Review each option's scope and price${references ? ', along with the website references' : ''}. Choose the approach that fits your project so we can confirm the details before work starts.`,
    serviceOf: (n: number, total: number) => `Service ${n} of ${total}`,
    optionOf: (n: number, total: number) => `Option ${n} of ${total}`,
    comparison: 'Compare options',
  },
  pt: {
    ...ESTIMATE_ANALYTICS_COPY.pt,
    orientation: 'Trabalho proposto',
    orientationBody: 'Confira o escopo, os valores e os sites de referência do trabalho proposto.',
    options: 'Opções para o projeto',
    optionsBody: (references: boolean) => `Confira o escopo e o valor de cada opção${references ? ', além dos sites de referência' : ''}. Escolha a que melhor atende ao seu projeto para confirmarmos os detalhes antes de começar.`,
    serviceOf: (n: number, total: number) => `Serviço ${n} de ${total}`,
    optionOf: (n: number, total: number) => `Opção ${n} de ${total}`,
    comparison: 'Compare as opções',
  },
};

/** Top label for a deck slide: "Option n of N", "Service n of N" or the comparison label. */
function deckSlideLabel(slides: Slide[], index: number, t: Pick<typeof i18n.en, 'comparison' | 'serviceOf' | 'optionOf'>): string | null {
  const slide = slides[index];
  if (!slide) return null;
  if (slide.kind === 'comparison') return t.comparison;
  if (slide.kind === 'option' || slide.kind === 'service') {
    const same = slides.filter((candidate) => candidate.kind === slide.kind);
    const n = same.indexOf(slide) + 1;
    return slide.kind === 'option' ? t.optionOf(n, same.length) : t.serviceOf(n, same.length);
  }
  return null;
}

// A wheel or swipe that reaches the end of a tall slide must not change the
// slide while the reader is still scrolling (momentum): wait for a pause.
const SCROLL_PAUSE_MS = 700;

export type EstimateStaticCopy = Record<keyof typeof ESTIMATE_ANALYTICS_COPY.en, string>;
export function SectionContent({ index, data, lang, siteSettings, copyOverride }: { index: number; data: PublicEstimate; lang: 'en' | 'pt-BR'; siteSettings?: Pick<CompanySettings, 'companyName' | 'logoAvatarFull' | 'logoDark' | 'logoMain' | 'logoAvatarMark' | 'logoIcon'> | null; copyOverride?: Partial<EstimateStaticCopy> }) {
  const t = { ...(lang === 'pt-BR' ? i18n.pt : i18n.en), ...copyOverride };
  const slides = visibleDeckSlides(data);
  if (slides) return slides[index] ? <DeckSlide slide={slides[index]} lang={lang} label={deckSlideLabel(slides, index, lang === 'pt-BR' ? i18n.pt : i18n.en)} siteSettings={siteSettings} /> : null;

  const gradientOverlay = (
    <div className="absolute inset-0 bg-gradient-to-b from-zinc-800/20 to-transparent pointer-events-none" />
  );

  // Cover
  if (index === 0) {
    const company = data.companyName?.trim();
    const contact = data.contactName?.trim();
    const headline = company || contact || data.clientName;
    const subtitle = company && contact ? contact : null;
    return (
      <>
        {gradientOverlay}
        <div className="text-center max-w-2xl md:max-w-3xl lg:max-w-4xl mx-auto w-full">
          <p className="text-zinc-400 text-sm md:text-base lg:text-lg uppercase tracking-widest mb-6 lg:mb-8">{t.proposalFor}</p>
          <h1 className="font-display text-5xl md:text-6xl lg:text-7xl font-semibold text-white leading-tight">
            {headline}
          </h1>
          {subtitle && (
            <p className="text-zinc-300 text-xl md:text-2xl lg:text-3xl mt-6">{subtitle}</p>
          )}
          <a
            href="https://skale.club"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block mt-12 transition-opacity hover:opacity-80"
            aria-label={`Visit ${siteSettings?.companyName || 'Skale Club'} website`}
          >
            {(() => {
              const coverLogo = siteSettings?.logoAvatarFull || siteSettings?.logoDark || siteSettings?.logoMain;
              return coverLogo ? (
                <img
                  src={coverLogo}
                  alt={siteSettings?.companyName || 'Skale Club'}
                  className="mx-auto h-16 md:h-20 lg:h-24 w-auto object-contain"
                />
              ) : (
                <p className="text-zinc-500 text-xs md:text-sm lg:text-base uppercase tracking-widest">
                  {siteSettings?.companyName || 'Skale Club'}
                </p>
              );
            })()}
          </a>
        </div>
      </>
    );
  }

  // Intro
  if (index === 1) {
    return (
      <>
        {gradientOverlay}
        <div className="max-w-2xl md:max-w-3xl lg:max-w-4xl mx-auto w-full">
          <p className="text-zinc-400 text-sm md:text-base lg:text-lg uppercase tracking-widest mb-4 lg:mb-6">{t.about}</p>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-semibold text-white mb-6 lg:mb-8 leading-tight">{t.tagline}</h2>
          <p className="text-lg md:text-xl lg:text-2xl text-zinc-400 leading-relaxed">{t.aboutBody}</p>
        </div>
      </>
    );
  }

  // Services
  const serviceIndex = index - 2;
  if (serviceIndex >= 0 && serviceIndex < data.services.length) {
    const service = data.services[serviceIndex];
    // Bilingual resolver — falls back to EN field when PT is missing.
    const pick = (en: string, pt?: string) => (lang === 'pt-BR' && pt ? pt : en);
    const pickArr = (en: string[], pt?: string[]) =>
      lang === 'pt-BR' && pt && pt.length === en.length ? pt : en;
    const sectionLabel = service.section ? pick(service.section, service.sectionPt) : null;
    const titleLabel = pick(service.title, service.titlePt);
    const subtitleLabel = service.subtitle ? pick(service.subtitle, service.subtitlePt) : null;
    const descriptionLabel = pick(service.description, service.descriptionPt);
    const priceLabel = pick(service.price, service.pricePt);
    const featuresLabel = pickArr(service.features, service.featuresPt);
    const comparison = service.type === 'custom' ? service.comparison : undefined;
    const reference = service.reference && parseEstimateWebUrl(service.reference.url) ? service.reference : undefined;
    const isComparison = (item: EstimateServiceItem) => item.type === 'custom' && Boolean(item.comparison);
    // In a deck with a comparison, the options are the first N non-comparison
    // slides (N = comparison columns). Later slides (explainers, terms) are not
    // options and get no "Option x of y" label.
    const comparisonItem = data.services.find(isComparison);
    const optionCount = comparisonItem?.type === 'custom' ? comparisonItem.comparison?.columns.length ?? 0 : 0;
    const optionIndex = data.services.slice(0, serviceIndex).filter((item) => !isComparison(item)).length + 1;
    const serviceLabel = !comparisonItem
      ? t.serviceOf(serviceIndex + 1, data.services.length)
      : optionIndex <= optionCount
        ? t.optionOf(optionIndex, optionCount)
        : null;
    const kicker = comparison ? t.comparison : serviceLabel;
    const wide = comparison || reference;
    const overview = (
      <>
        {kicker && (
          <p className={cn('text-zinc-400 text-sm uppercase tracking-widest mb-4', !wide && 'md:text-base lg:text-lg')}>
            {kicker}
          </p>
        )}
        {sectionLabel && (
          <p className="text-primary text-xs md:text-sm uppercase tracking-widest font-semibold mb-3">
            {sectionLabel}
          </p>
        )}
        <h2 className={cn('text-4xl font-semibold text-white mb-2 leading-tight', wide ? 'lg:text-5xl' : 'md:text-5xl lg:text-6xl')}>{titleLabel}</h2>
        {subtitleLabel && (
          <p className={cn('text-zinc-400 text-sm uppercase tracking-widest mb-4', !wide && 'md:text-base lg:text-lg')}>
            {subtitleLabel}
          </p>
        )}
        <p className={cn('text-zinc-300 leading-relaxed whitespace-pre-line mb-6', wide ? 'text-base md:text-lg' : 'text-lg text-zinc-400 md:text-xl lg:text-2xl lg:mb-8')}>
          <EstimateLinkText text={descriptionLabel} />
        </p>
      </>
    );
    return (
      <>
        {gradientOverlay}
        <div className={cn('relative mx-auto w-full min-w-0 [overflow-wrap:anywhere]', comparison
          ? 'max-w-7xl'
          : reference
            ? 'max-w-4xl'
            : 'max-w-2xl md:max-w-3xl lg:max-w-4xl')}>
          {comparison ? (
            <>
              {overview}
              <EstimateComparisonTable comparison={comparison} lang={lang} title={titleLabel} />
              {reference && <div className="mt-6 w-full min-w-0 max-w-sm"><EstimateReferenceCard reference={reference} lang={lang} /></div>}
            </>
          ) : (
            <div>
              <div className="min-w-0">
                {overview}
                {/* Explainer and terms slides after the options carry no price headline. */}
                {serviceLabel !== null && (
                  <p data-analytics-target="price" className={cn('text-4xl font-semibold text-white', reference ? 'mb-5 text-sky-100 lg:text-5xl' : 'mb-8 md:text-5xl lg:mb-10 lg:text-6xl')}>{priceLabel}</p>
                )}
                {featuresLabel.length > 0 && (
                  <ul className={cn(reference ? 'space-y-2.5' : 'space-y-3 lg:space-y-4')}>
                    {featuresLabel.map((feature, fi) => (
                      <li key={fi} className={cn('flex items-start gap-3 text-base text-zinc-300', !reference && 'md:gap-4 md:text-lg lg:text-xl')}>
                        <span className="text-zinc-500 shrink-0 mt-1 md:mt-0 lg:mt-0" aria-hidden="true">–</span>
                        <span className="min-w-0"><EstimateLinkText text={feature} /></span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {reference && <div className="mt-6"><EstimateReferenceCard reference={reference} lang={lang} /></div>}
            </div>
          )}
        </div>
      </>
    );
  }

  // Closing
  return (
    <>
      {gradientOverlay}
      <div className="text-center max-w-2xl md:max-w-3xl lg:max-w-4xl mx-auto w-full">
        {(() => {
          const closingLogo = siteSettings?.logoAvatarMark || siteSettings?.logoIcon;
          return closingLogo ? (
            <img
              src={closingLogo}
              alt={siteSettings?.companyName || 'Skale Club'}
              className="mx-auto mb-6 lg:mb-8 h-12 md:h-14 lg:h-16 w-auto object-contain"
            />
          ) : (
            <p className="text-zinc-400 text-sm md:text-base lg:text-lg uppercase tracking-widest mb-6 lg:mb-8">
              {siteSettings?.companyName || 'Skale Club'}
            </p>
          );
        })()}
        <h2 className="text-4xl md:text-5xl lg:text-6xl font-semibold text-white mb-6 leading-tight">{t.closing}</h2>
        <p className="text-base md:text-lg lg:text-xl text-zinc-400">{t.closingBody}</p>
      </div>
    </>
  );
}

export default function EstimateViewer() {
  // Private proposal: keep it out of search indexes (title is set below).
  usePageSeo({ title: '', noindex: true });
  // Tint iOS Safari URL bar + status bar to match the slide background (#09090B = zinc-950).
  // Prevents the white Safari chrome from clashing with the dark full-bleed slides on mobile.
  useThemeColor('#09090B');

  const { slug } = useParams<{ slug: string }>();
  const hasTrackedView = useRef(false);
  const countingMode = useRef<{ slug: string; mode: 'legacy' | 'detailed' } | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lastScrollAtRef = useRef(0);
  const scrollCleanupRef = useRef<(() => void) | null>(null);
  // The scroll container element changes with every slide, so the scroll
  // listener is attached through the ref callback.
  const setScrollContainer = useCallback((el: HTMLDivElement | null) => {
    scrollCleanupRef.current?.();
    scrollCleanupRef.current = null;
    scrollContainerRef.current = el;
    lastScrollAtRef.current = 0;
    if (el) {
      const onScroll = () => { lastScrollAtRef.current = Date.now(); };
      el.addEventListener('scroll', onScroll, { passive: true });
      scrollCleanupRef.current = () => el.removeEventListener('scroll', onScroll);
    }
  }, []);

  const { data, isLoading } = useQuery<EstimateSlugResponse>({
    queryKey: [`/api/estimates/slug/${slug}${slidesPreviewQuery()}`],
    enabled: !!slug,
    retry: false,
  });

  const { data: siteSettings } = useQuery<CompanySettings>({
    queryKey: ['/api/company-settings'],
  });

  const [isUnlocked, setIsUnlocked] = useState(false);
  // Populated from the verify-code response once a gated estimate is unlocked
  // (the initial slug fetch withholds services/pricing for gated estimates).
  const [unlockedEstimate, setUnlockedEstimate] = useState<PublicEstimate | null>(null);
  // The estimate content to render: the slug fetch directly if it already carries
  // full data (no gate), otherwise whatever verify-code returned after unlock.
  const content: PublicEstimate | undefined = !data
    ? undefined
    : hasFullEstimateData(data)
      ? data
      : unlockedEstimate ?? undefined;
  if (content) {
    const selected = selectAnalyticsCountingMode(countingMode.current, slug ?? '', Boolean(content.analytics));
    if (selected !== countingMode.current) {
      countingMode.current = selected;
      hasTrackedView.current = false;
    }
  }
  // Initial slide is read from the URL hash (1-based, e.g. #3 = slide 3).
  // Falls back to 0 (cover) when hash is missing or invalid. Refresh and
  // browser back/forward both restore the slide via the hashchange handler below.
  const [activeIndex, setActiveIndex] = useState(() => {
    const n = parseInt(window.location.hash.slice(1), 10);
    return Number.isFinite(n) && n > 0 ? n - 1 : 0;
  });
  const [direction, setDirection] = useState(1);
  const [lang, setLang] = useState<'en' | 'pt-BR'>(() => {
    const p = new URLSearchParams(window.location.search);
    return p.get('lang') === 'pt-BR' ? 'pt-BR' : 'en';
  });

  function switchLang(newLang: 'en' | 'pt-BR') {
    setLang(newLang);
    const params = new URLSearchParams(window.location.search);
    if (newLang === 'en') params.delete('lang');
    else params.set('lang', 'pt-BR');
    const newSearch = params.toString();
    window.history.replaceState(
      null,
      '',
      window.location.pathname + (newSearch ? `?${newSearch}` : '') + window.location.hash,
    );
  }

  function switchViewerLang(newLang: LanguageSwitchValue) {
    switchLang(newLang === 'pt' ? 'pt-BR' : 'en');
  }

  const { mutate: trackView } = useMutation({
    mutationFn: async () => {
      await fetch(`/api/estimates/slug/${encodeURIComponent(data!.slug)}/view${slidesPreviewQuery()}`, { method: 'POST' });
    },
  });

  const previewQuery = new URLSearchParams(window.location.search);
  const isPreview = previewQuery.has('preview') || previewQuery.get('slides') === '1';
  const deckSlides = visibleDeckSlides(content);
  const total = content ? (deckSlides ? deckSlides.length : 2 + content.services.length + 1) : 0;
  const expectedRenderer = deckSlides ? ESTIMATE_ANALYTICS_DECK_RENDERER_VERSION : ESTIMATE_ANALYTICS_RENDERER_VERSION;

  useEffect(() => {
    if (isPreview) return;
    if (countingMode.current?.mode !== 'legacy') return;
    if (data && (!data.hasAccessCode || isUnlocked) && !hasTrackedView.current) {
      hasTrackedView.current = true;
      trackView();
    }
  }, [data, isUnlocked, content?.analytics]);

  useEstimateAnalytics({ slug: slug ?? '', descriptor: content?.analytics,
    enabled: Boolean(content && !isPreview && countingMode.current?.mode === 'detailed' && content.analytics?.rendererVersion === expectedRenderer && content.analytics?.slides.length === total),
    language: lang, activeIndex, screenRef, scrollRef: scrollContainerRef });
  const viewerBranding = content?.analytics?.branding
    ? { ...content.analytics.branding, companyName: content.analytics.branding.companyName ?? 'Skale Club' }
    : siteSettings;
  const viewerCopy = content?.analytics?.copy?.[lang === 'pt-BR' ? 'pt' : 'en'];

  useEffect(() => {
    if (!data) return;
    const estimateName = data.companyName?.trim() || data.contactName?.trim() || data.clientName?.trim();
    if (!estimateName) return;
    const companyName = siteSettings?.companyName?.trim() || 'Skale Club';
    document.title = brandPageTitle(estimateName, companyName);
  }, [data, siteSettings?.companyName]);

  const goTo = useCallback((idx: number) => {
    if (!content) return;
    const clamped = Math.max(0, Math.min(idx, total - 1));
    setDirection(clamped > activeIndex ? 1 : -1);
    setActiveIndex(clamped);
    // Persist slide to URL hash (1-based) so refresh + back/forward + sharing
    // all land the viewer on the same slide.
    const newHash = `#${clamped + 1}`;
    if (window.location.hash !== newHash) {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search + newHash,
      );
    }
  }, [activeIndex, total, content]);

  const prev = useCallback(() => goTo(activeIndex - 1), [activeIndex, goTo]);
  const next = useCallback(() => goTo(activeIndex + 1), [activeIndex, goTo]);

  // Browser back/forward updates the hash — sync activeIndex from it.
  useEffect(() => {
    function onHashChange() {
      const n = parseInt(window.location.hash.slice(1), 10);
      if (!Number.isFinite(n) || n <= 0) return;
      const newIdx = n - 1;
      setActiveIndex((current) => {
        if (newIdx === current) return current;
        setDirection(newIdx > current ? 1 : -1);
        return newIdx;
      });
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Clamp activeIndex once data loads (handles e.g. #99 with only 8 slides).
  useEffect(() => {
    if (!content) return;
    if (activeIndex > total - 1) {
      goTo(total - 1);
    }
  }, [content, total, activeIndex, goTo]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target instanceof Element && e.target.closest('a[href], input, select, textarea, [contenteditable="true"]')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') prev();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev]);

  const wheelLocked = useRef(false);
  useEffect(() => {
    function onWheel(e: WheelEvent) {
      // If the pointer is over the slide's own scroll container and that
      // container can still scroll in the wheel direction, let the browser
      // scroll it natively instead of swallowing the event and navigating.
      const el = scrollContainerRef.current;
      if (el && e.target instanceof Node && el.contains(e.target)) {
        const canScrollUp = el.scrollTop > 1;
        const canScrollDown = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
        if ((e.deltaY < 0 && canScrollUp) || (e.deltaY > 0 && canScrollDown)) return;
      }
      // At the boundary: the scroll that got here (and its momentum) must not
      // turn the page. Only change slide after the container has been still.
      if (Date.now() - lastScrollAtRef.current < SCROLL_PAUSE_MS) {
        e.preventDefault();
        // Trackpad momentum keeps sending wheel events after the content stops
        // moving; treat them as scrolling so only a fresh gesture turns the page.
        lastScrollAtRef.current = Date.now();
        return;
      }
      e.preventDefault();
      if (wheelLocked.current) return;
      wheelLocked.current = true;
      if (e.deltaY > 0) next();
      else prev();
      setTimeout(() => { wheelLocked.current = false; }, 750);
    }
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, [next, prev]);

  // Touch swipe — both axes navigate. Horizontal: left=next, right=prev.
  // Vertical: up=next, down=prev. Matches the wheel scroll direction.
  const touchStartRef = useRef<{ x: number; y: number; t: number; atTop: boolean; atBottom: boolean } | null>(null);
  useEffect(() => {
    function onTouchStart(e: TouchEvent) {
      if (e.target instanceof Element && e.target.closest('a[href]')) return;
      const t = e.touches[0];
      if (!t) return;
      const el = scrollContainerRef.current;
      touchStartRef.current = {
        x: t.clientX,
        y: t.clientY,
        t: Date.now(),
        atTop: !el || el.scrollTop <= 1,
        atBottom: !el || el.scrollTop + el.clientHeight >= el.scrollHeight - 1,
      };
    }
    function onTouchEnd(e: TouchEvent) {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      const dt = Date.now() - start.t;
      if (dt > 800) return; // too slow to be a swipe — probably a long press
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      const THRESHOLD = 40; // px — generous so small drags don't count
      if (absX < THRESHOLD && absY < THRESHOLD) return;
      if (absX > absY) {
        // Horizontal: always navigates (no horizontal scroll inside slides)
        if (dx > 0) prev(); else next();
      } else {
        // Vertical: only navigate if the current slide isn't mid-scroll.
        // If content fits in viewport (no overflow), the boundary checks are
        // trivially true and behave like before.
        const el = scrollContainerRef.current;
        const atTop = !el || el.scrollTop <= 1;
        const atBottom = !el || el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
        // Only navigate when the slide was already at that edge when the touch
        // began and nothing scrolled in the last 700 ms (no momentum in flight).
        const still = Date.now() - lastScrollAtRef.current >= SCROLL_PAUSE_MS;
        if (dy > 0 && atTop && start.atTop && still) prev();          // swipe down at top → prev
        else if (dy < 0 && atBottom && start.atBottom && still) next();  // swipe up at bottom → next
        // else: native scroll already moved the content; do not nav
      }
    }
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [next, prev]);

  if (isLoading) return <LoadingScreen />;
  if (!data) return <NotFoundScreen siteSettings={siteSettings} />;
  if (data.hasAccessCode && !isUnlocked) {
    return (
      <AccessCodeGate
        slug={data.slug}
        lang={lang}
        onLanguageChange={switchViewerLang}
        onUnlock={(estimate) => {
          setUnlockedEstimate(estimate);
          setIsUnlocked(true);
        }}
        companyName={data.companyName}
        clientName={data.contactName ?? data.clientName}
        siteSettings={siteSettings}
      />
    );
  }
  // Defensive: should be populated by the time we get here (either the slug
  // fetch already had full data, or verify-code just supplied it on unlock).
  if (!content) return <LoadingScreen />;

  return (
    <div className="h-[100dvh] bg-zinc-950 text-white overflow-hidden relative flex items-center justify-center estimate-viewer-root">
      <style>{`
        @media screen {
          .estimate-print-deck { display: none; }
        }
        @media print {
          .estimate-viewer-root {
            height: auto !important;
            overflow: visible !important;
            display: block !important;
            background: #09090b;
            /* slides are light-on-dark: keep their colours or the text prints invisible */
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .estimate-viewer-root .fixed, .estimate-slide-area { display: none !important; }
          .estimate-print-page { position: relative; padding: 1rem 3rem; break-before: page; }
          .estimate-print-page:first-child { break-before: auto; }
          .estimate-print-page tr, .estimate-print-page a[data-testid="estimate-reference-card"] {
            break-inside: avoid;
          }
        }
      `}</style>
      {/* Cover slide: animated dotted surface. Internal slides: subtle indigo gradient. */}
      <div className="print:hidden">
        {activeIndex === 0 ? <DottedSurface heightVh={40} /> : <GradientBackground />}
      </div>

      {/* Language switcher */}
      <div className="fixed top-4 right-4 z-50">
        <LanguageSwitch
          value={lang === 'pt-BR' ? 'pt' : 'en'}
          onValueChange={switchViewerLang}
        />
      </div>

      {/* Navigation dots — subtle on mobile, hugs the right edge; same as before on desktop */}
      <div className="fixed right-1 md:right-4 top-1/2 -translate-y-1/2 flex flex-col gap-1 md:gap-2 z-50">
        {Array.from({ length: total }).map((_, i) => (
          <button
            key={i}
            onClick={() => goTo(i)}
            aria-label={`Go to section ${i + 1}`}
            aria-current={activeIndex === i ? 'step' : undefined}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <span className={cn(
              'rounded-full transition-all duration-200',
              activeIndex === i
                ? 'w-2 h-2 md:w-3 md:h-3 bg-white/80 md:bg-white scale-110 md:scale-125'
                : 'w-1.5 h-1.5 md:w-2 md:h-2 bg-white/20 md:bg-white/30 hover:bg-white/60'
            )} />
          </button>
        ))}
      </div>

      {/* Desktop: counter centered at bottom, arrows on the sides at middle */}
      <div className="hidden md:block fixed bottom-6 left-1/2 -translate-x-1/2 z-50 text-zinc-500 text-xs tabular-nums">
        {activeIndex + 1} / {total}
      </div>

      {activeIndex > 0 && (
        <button
          onClick={prev}
          aria-label="Previous section"
          className="hidden md:flex fixed left-4 top-1/2 -translate-y-1/2 z-50 w-10 h-10 rounded-full items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-all duration-200"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      {activeIndex < total - 1 && (
        <button
          onClick={next}
          aria-label="Next section"
          className="hidden md:flex fixed right-16 top-1/2 -translate-y-1/2 z-50 w-10 h-10 rounded-full items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-all duration-200"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}

      {/* Mobile: prev + counter + next all together at bottom (left | center | right) */}
      <div className="md:hidden fixed bottom-4 left-0 right-0 z-50 flex items-center justify-center gap-4">
        <button
          onClick={prev}
          disabled={activeIndex === 0}
          aria-label="Previous section"
          className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-all disabled:opacity-30"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-zinc-500 text-xs tabular-nums min-w-[48px] text-center">
          {activeIndex + 1} / {total}
        </span>
        <button
          onClick={next}
          disabled={activeIndex === total - 1}
          aria-label="Next section"
          className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-all disabled:opacity-30"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Slide area — outer keeps overflow-hidden so motion.div animations stay clipped;
          the inner scroll container handles overflow per slide when content is too tall. */}
      <div ref={screenRef} data-testid="estimate-screen-slide" className="absolute inset-0 flex items-center justify-center overflow-hidden estimate-slide-area">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={activeIndex}
            data-analytics-slide-index={activeIndex}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.4, ease: [0.32, 0.72, 0, 1] }}
            className="relative z-10 w-full h-full estimate-slide"
          >
            <div
              ref={setScrollContainer}
              className="h-full w-full overflow-y-auto overscroll-contain estimate-slide"
            >
              <div data-analytics-surface className="min-h-full flex items-center justify-center px-12 md:px-28 pt-16 pb-32 md:pb-20">
                <SectionContent index={activeIndex} data={content} lang={lang} siteSettings={viewerBranding} copyOverride={viewerCopy} />
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="estimate-print-deck" data-testid="estimate-print-deck">
        {Array.from({ length: total }, (_, index) => (
          <section key={index} className="estimate-print-page">
            <SectionContent index={index} data={content} lang={lang} siteSettings={viewerBranding} copyOverride={viewerCopy} />
          </section>
        ))}
      </div>
    </div>
  );
}
