import type { CSSProperties, ReactNode } from 'react';
import type { CompanySettings, EstimateReference } from '@shared/schema';
import { localize, type DeckLanguage, type LocalizedText, type Slide, type SlideBlock } from '@shared/slides/schema';
import { EstimateReferenceCard } from '@/components/estimates/EstimateServiceSlide';
import { cn } from '@/lib/utils';
import { InlineText } from './InlineText';

type ImageBlock = Extract<SlideBlock, { type: 'image' }>;
type VideoBlock = Extract<SlideBlock, { type: 'video' }>;
type ComparisonBlock = Extract<SlideBlock, { type: 'comparison' }>;

export type DeckSiteSettings = Pick<
  CompanySettings,
  'companyName' | 'logoAvatarFull' | 'logoDark' | 'logoMain' | 'logoAvatarMark' | 'logoIcon'
>;

interface DeckSlideProps {
  slide: Slide;
  lang: 'en' | 'pt-BR';
  /** Small top label such as "Option 1 of 2". */
  label?: string | null;
  siteSettings?: DeckSiteSettings | null;
}

const copy = {
  en: { proposalFor: 'Proposal for', scope: 'Scope', price: 'Price' },
  pt: { proposalFor: 'Proposta para', scope: 'Escopo', price: 'Valor' },
};

const CENTERED_BY_DEFAULT = new Set<Slide['kind']>(['cover', 'closing', 'section', 'quote', 'stats']);

function ImageFigure({
  block, dl, className, imgClassName,
}: { block: ImageBlock; dl: DeckLanguage; className?: string; imgClassName: string }) {
  const caption = block.caption ? localize(block.caption, dl) : '';
  const img = (
    <img
      src={block.src}
      alt={localize(block.alt, dl)}
      loading="lazy"
      decoding="async"
      className={cn('w-full', block.fit === 'contain' ? 'object-contain bg-zinc-900/60' : 'object-cover', imgClassName)}
      style={block.focus ? { objectPosition: `${block.focus.x}% ${block.focus.y}%` } : undefined}
    />
  );
  return (
    <figure className={cn('min-w-0', className)}>
      <div className="overflow-hidden rounded-2xl border border-white/10">
        {block.href ? (
          <a
            href={block.href}
            {...(/^https?:/i.test(block.href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
          >
            {img}
          </a>
        ) : img}
      </div>
      {caption && <figcaption className="mt-2 text-xs text-zinc-400 md:text-sm">{caption}</figcaption>}
    </figure>
  );
}

function DeckComparison({ block, dl, title }: { block: ComparisonBlock; dl: DeckLanguage; title: string }) {
  const t = copy[dl];
  const hasPrices = block.priceRow !== 'none' && block.columns.some((c) => c.price);
  const priceRow = (
    <tr data-analytics-target="price" className="align-top">
      <th scope="row" className="p-2 text-xs font-semibold leading-relaxed text-zinc-300 sm:p-4 sm:text-sm">{t.price}</th>
      {block.columns.map((column, index) => (
        <td key={index} className="border-l border-white/10 p-2 text-sm font-semibold leading-snug text-sky-200 sm:p-4 sm:text-xl">
          {column.price ? localize(column.price, dl) : ''}
        </td>
      ))}
    </tr>
  );
  return (
    <div data-testid="estimate-comparison" className="overflow-hidden rounded-2xl border border-white/15 bg-zinc-900/90 shadow-xl shadow-black/25">
      <table aria-label={title} className="w-full table-fixed border-collapse text-left [overflow-wrap:anywhere]">
        <colgroup>
          <col className="w-[28%] sm:w-[30%]" />
          {block.columns.map((_, i) => <col key={i} />)}
        </colgroup>
        <thead className="bg-sky-300/[.09]">
          <tr>
            <th scope="col" className="p-2 align-top text-xs font-semibold text-zinc-300 sm:p-5 sm:text-sm">{t.scope}</th>
            {block.columns.map((column, index) => (
              <th key={index} scope="col" className="border-l border-white/10 p-2 align-top sm:p-5">
                <span className="block text-sm font-semibold leading-snug text-white sm:text-lg">{localize(column.label, dl)}</span>
              </th>
            ))}
          </tr>
          {hasPrices && block.priceRow === 'top' && priceRow}
        </thead>
        <tbody>
          {block.rows.map((row, index) => (
            <tr key={index} className="border-t border-white/10 align-top even:bg-white/[.025]">
              <th scope="row" className="p-2 text-xs font-semibold leading-relaxed text-white sm:p-4 sm:text-sm">{localize(row.label, dl)}</th>
              {block.columns.map((_, valueIndex) => (
                <td key={valueIndex} className="border-l border-white/10 p-2 text-xs leading-relaxed text-zinc-300 sm:p-4 sm:text-sm">
                  <InlineText text={row.values[valueIndex] ? localize(row.values[valueIndex], dl) : ''} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {hasPrices && block.priceRow === 'bottom' && (
          <tfoot className="border-t border-white/15 bg-sky-300/[.09]">{priceRow}</tfoot>
        )}
      </table>
    </div>
  );
}

export function DeckSlide({ slide, lang, label, siteSettings }: DeckSlideProps) {
  const dl: DeckLanguage = lang === 'pt-BR' ? 'pt' : 'en';
  const t = copy[dl];
  const tx = (text?: LocalizedText) => localize(text, dl);
  const style = slide.style ?? {};
  const center = style.align ? style.align === 'center' : CENTERED_BY_DEFAULT.has(slide.kind);
  const bodyStyle: CSSProperties | undefined = style.textColor ? { color: style.textColor } : undefined;
  const headStyle: CSSProperties | undefined = style.headingColor ? { color: style.headingColor } : undefined;

  const blocks = slide.blocks;
  const comparison = blocks.find((b): b is ComparisonBlock => b.type === 'comparison');
  const hasReference = blocks.some((b) => b.type === 'reference');
  const wide = Boolean(comparison) || hasReference;

  // Pick the block that drives the layout: the first image, plus the first video as a backdrop.
  const firstImage = blocks.find((b): b is ImageBlock => b.type === 'image');
  const firstVideo = blocks.find((b): b is VideoBlock => b.type === 'video');
  const imageIsBackdrop = firstImage && (firstImage.position === 'background' || firstImage.position === 'full');
  const backdropImage = imageIsBackdrop ? firstImage : undefined;
  const sideImage = firstImage && !imageIsBackdrop ? firstImage : undefined;
  const backdropVideo = !backdropImage ? firstVideo : undefined;
  const backdropMode: 'background' | 'full' | null = backdropImage
    ? (backdropImage.position as 'background' | 'full')
    : backdropVideo ? backdropVideo.position : null;
  const flowBlocks = blocks.filter((b) => b !== sideImage && b !== backdropImage && b !== backdropVideo);

  const headingClass = (() => {
    if (slide.kind === 'cover') return 'font-display text-5xl md:text-6xl lg:text-7xl font-semibold text-white leading-tight';
    if (slide.kind === 'section') return 'font-display text-5xl md:text-6xl lg:text-7xl font-semibold text-white leading-tight';
    if (slide.kind === 'closing') return 'text-4xl md:text-5xl lg:text-6xl font-semibold text-white leading-tight';
    return cn('text-4xl font-semibold text-white leading-tight', wide ? 'lg:text-5xl' : 'md:text-5xl lg:text-6xl');
  })();

  const kickerText = tx(slide.kicker) || (slide.kind === 'cover' ? t.proposalFor : '');
  const titleText = tx(slide.title);
  const subtitleText = tx(slide.subtitle);
  const isHero = slide.kind === 'cover' || slide.kind === 'closing';

  const header = (
    <>
      {label && (
        <p className={cn('text-zinc-400 text-sm uppercase tracking-widest mb-4', !wide && 'md:text-base lg:text-lg')} style={bodyStyle}>
          {label}
        </p>
      )}
      {kickerText && (slide.kind === 'cover' ? (
        <p className="text-zinc-400 text-sm md:text-base lg:text-lg uppercase tracking-widest mb-6 lg:mb-8" style={bodyStyle}>{kickerText}</p>
      ) : (
        <p className="text-primary text-xs md:text-sm uppercase tracking-widest font-semibold mb-3">{kickerText}</p>
      ))}
      {slide.kind === 'closing' && (() => {
        const mark = siteSettings?.logoAvatarMark || siteSettings?.logoIcon;
        return mark ? (
          <img src={mark} alt={siteSettings?.companyName || 'Skale Club'} className="mx-auto mb-6 lg:mb-8 h-12 md:h-14 lg:h-16 w-auto object-contain" />
        ) : (
          <p className="text-zinc-400 text-sm md:text-base lg:text-lg uppercase tracking-widest mb-6 lg:mb-8">
            {siteSettings?.companyName || 'Skale Club'}
          </p>
        );
      })()}
      {titleText && (
        slide.kind === 'cover'
          ? <h1 className={headingClass} style={headStyle}>{titleText}</h1>
          : <h2 className={cn(headingClass, slide.kind === 'closing' ? 'mb-6' : subtitleText ? 'mb-2' : 'mb-6')} style={headStyle}>{titleText}</h2>
      )}
      {subtitleText && (isHero ? (
        <p className={cn('text-zinc-300 text-xl md:text-2xl lg:text-3xl', slide.kind === 'cover' ? 'mt-6' : 'text-base md:text-lg lg:text-xl text-zinc-400')} style={bodyStyle}>{subtitleText}</p>
      ) : (
        <p className={cn('text-zinc-400 text-sm uppercase tracking-widest mb-4', !wide && 'md:text-base lg:text-lg')} style={bodyStyle}>{subtitleText}</p>
      ))}
    </>
  );

  function renderBlock(block: SlideBlock): ReactNode {
    switch (block.type) {
      case 'text':
        return (
          <p key={block.id} className={cn('leading-relaxed whitespace-pre-line mb-6', wide ? 'text-base md:text-lg text-zinc-300' : 'text-lg text-zinc-400 md:text-xl lg:text-2xl lg:mb-8')} style={bodyStyle}>
            <InlineText text={tx(block.text)} />
          </p>
        );
      case 'bullets':
        return (
          <ul key={block.id} className={cn('mb-6', hasReference ? 'space-y-2.5' : 'space-y-3 lg:space-y-4')}>
            {block.items.map((item, i) => (
              <li key={i} className={cn('flex items-start gap-3 text-base text-zinc-300', !hasReference && 'md:gap-4 md:text-lg lg:text-xl', center && 'justify-center text-left')} style={bodyStyle}>
                <span className="text-zinc-500 shrink-0 mt-1 md:mt-0" aria-hidden="true">–</span>
                <span className="min-w-0"><InlineText text={tx(item)} /></span>
              </li>
            ))}
          </ul>
        );
      case 'price': {
        const note = block.note ? tx(block.note) : '';
        return (
          <div key={block.id} data-analytics-target="price" className={block.placement === 'headline' ? 'mb-8 lg:mb-10' : 'mb-4'}>
            <p
              className={block.placement === 'headline'
                ? cn('text-4xl font-semibold text-white', wide ? 'text-sky-100 lg:text-5xl' : 'md:text-5xl lg:text-6xl')
                : 'text-xl md:text-2xl font-semibold text-sky-100'}
              style={headStyle}
            >
              {tx(block.amount)}
            </p>
            {note && <p className="mt-2 text-sm text-zinc-400" style={bodyStyle}>{note}</p>}
          </div>
        );
      }
      case 'reference': {
        const reference = {
          url: block.url,
          title: tx(block.title),
          caption: block.caption ? tx(block.caption) : undefined,
          thumbnailUrl: block.thumbnailUrl,
        } as EstimateReference;
        return (
          <div key={block.id} className={cn('mt-6 mb-6 w-full min-w-0 max-w-sm', center && 'mx-auto')}>
            <EstimateReferenceCard reference={reference} lang={lang} />
          </div>
        );
      }
      case 'comparison':
        return (
          <div key={block.id} className="mb-6 text-left">
            <DeckComparison block={block} dl={dl} title={titleText} />
          </div>
        );
      case 'stats':
        return (
          <div key={block.id} className="mb-6 grid grid-cols-2 gap-6 md:grid-cols-3 md:gap-10">
            {block.items.map((item, i) => (
              <div key={i}>
                <p className="font-display text-4xl md:text-5xl font-semibold text-white" style={headStyle}>{tx(item.value)}</p>
                <p className="mt-1 text-sm md:text-base text-zinc-400" style={bodyStyle}>{tx(item.label)}</p>
              </div>
            ))}
          </div>
        );
      case 'quote':
        return (
          <blockquote key={block.id} className="mb-6">
            <p className="font-display text-2xl md:text-4xl lg:text-5xl font-medium leading-snug text-white" style={headStyle}>
              {'“'}<InlineText text={tx(block.text)} />{'”'}
            </p>
            {block.attribution && (
              <footer className="mt-6 text-sm uppercase tracking-widest text-zinc-400" style={bodyStyle}>{tx(block.attribution)}</footer>
            )}
          </blockquote>
        );
      case 'button':
        return (
          <div key={block.id} className="mb-6">
            <a
              href={block.href}
              {...(/^https?:/i.test(block.href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              className="inline-flex items-center justify-center rounded-full bg-sky-300 px-6 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-sky-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300 md:text-base"
            >
              {tx(block.label)}
            </a>
          </div>
        );
      case 'image':
        return <ImageFigure key={block.id} block={block} dl={dl} className="mb-6" imgClassName="h-48 md:h-64" />;
      case 'video':
        return (
          <video key={block.id} src={block.src} controls muted playsInline preload="metadata" className="mb-6 w-full rounded-2xl border border-white/10" />
        );
      default:
        return null;
    }
  }

  const coverLogo = siteSettings?.logoAvatarFull || siteSettings?.logoDark || siteSettings?.logoMain;
  const body = (
    <>
      {header}
      {flowBlocks.map(renderBlock)}
      {slide.kind === 'cover' && (
        <a
          href="https://skale.club"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block mt-12 transition-opacity hover:opacity-80"
          aria-label={`Visit ${siteSettings?.companyName || 'Skale Club'} website`}
        >
          {coverLogo ? (
            <img src={coverLogo} alt={siteSettings?.companyName || 'Skale Club'} className="mx-auto h-16 md:h-20 lg:h-24 w-auto object-contain" />
          ) : (
            <p className="text-zinc-500 text-xs md:text-sm lg:text-base uppercase tracking-widest">{siteSettings?.companyName || 'Skale Club'}</p>
          )}
        </a>
      )}
    </>
  );

  let content: ReactNode;
  if (sideImage && (sideImage.position === 'left' || sideImage.position === 'right')) {
    content = (
      <div className="grid items-center gap-8 md:grid-cols-2 md:gap-12">
        <ImageFigure
          block={sideImage}
          dl={dl}
          className={sideImage.position === 'right' ? 'md:order-2' : undefined}
          imgClassName="h-56 sm:h-72 md:h-[26rem]"
        />
        <div className="min-w-0">{body}</div>
      </div>
    );
  } else if (sideImage) {
    const figure = <ImageFigure block={sideImage} dl={dl} imgClassName="h-48 sm:h-60 md:h-72" />;
    content = (
      <div className="flex flex-col gap-8">
        {sideImage.position === 'top' && figure}
        <div className="min-w-0">{body}</div>
        {sideImage.position === 'bottom' && figure}
      </div>
    );
  } else {
    content = <div className="min-w-0">{body}</div>;
  }

  const maxWidth = comparison
    ? 'max-w-7xl'
    : sideImage && (sideImage.position === 'left' || sideImage.position === 'right')
      ? 'max-w-6xl'
      : hasReference
        ? 'max-w-4xl'
        : 'max-w-2xl md:max-w-3xl lg:max-w-4xl';

  const hasBackdrop = Boolean(backdropMode) || Boolean(style.background);

  return (
    <div className={cn('relative flex w-full self-stretch justify-center', backdropMode === 'full' ? 'items-end' : 'items-center')}>
      {hasBackdrop ? (
        <div
          aria-hidden="true"
          data-testid="deck-slide-backdrop"
          className="pointer-events-none absolute -inset-x-12 -top-16 -bottom-32 overflow-hidden md:-inset-x-28 md:-bottom-20 print:!-inset-x-12 print:!-bottom-4 print:!-top-4"
          style={style.background ? { backgroundColor: style.background } : undefined}
        >
          {backdropImage && (
            <img
              src={backdropImage.src}
              alt=""
              className={cn('absolute inset-0 h-full w-full', backdropImage.fit === 'contain' ? 'object-contain' : 'object-cover')}
              style={backdropImage.focus ? { objectPosition: `${backdropImage.focus.x}% ${backdropImage.focus.y}%` } : undefined}
            />
          )}
          {backdropVideo && (
            <video src={backdropVideo.src} autoPlay muted loop playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" />
          )}
          {backdropMode === 'background' && <div className="absolute inset-0 bg-zinc-950/70" />}
          {backdropMode === 'full' && <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/30 to-transparent" />}
        </div>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-zinc-800/20 to-transparent pointer-events-none" />
      )}
      <div className={cn('relative z-10 mx-auto w-full min-w-0 [overflow-wrap:anywhere]', maxWidth, center ? 'text-center' : 'text-left', backdropMode === 'full' && 'pb-4')}>
        {content}
      </div>
    </div>
  );
}
