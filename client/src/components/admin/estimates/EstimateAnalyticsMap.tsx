import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SectionContent, type PublicEstimate } from '@/pages/EstimateViewer';
import { isSupportedEstimateAnalyticsRenderer, type AnalyticsClickPoint, type AnalyticsSlideReading, type EstimateAnalyticsRevisionResponse, type AnalyticsLanguage } from '@shared/estimate-analytics';
import { projectAnalyticsPoint } from '@/lib/estimate-analytics';
import type { AnalyticsCopy } from './analytics-copy';

interface MapProps {
  revision: EstimateAnalyticsRevisionResponse;
  slideKey: string;
  language: AnalyticsLanguage;
  width: number;
  height: number;
  points: AnalyticsClickPoint[];
  attention?: AnalyticsSlideReading;
  mode: 'clicks' | 'attention';
  copy: AnalyticsCopy;
}

/** A script-free viewport isolates historical media queries from the admin screen. */
export function EstimateAnalyticsMap(props: MapProps) {
  const { revision, slideKey, language, width, height, points, attention, mode, copy } = props;
  const frame = useRef<HTMLIFrameElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState({ available: 600, content: height });
  const [drawn, setDrawn] = useState(0);
  const [layoutEpoch, setLayoutEpoch] = useState(0);
  const slide = revision.slides.find(item => item.key === slideKey);
  const supported = isSupportedEstimateAnalyticsRenderer(revision.rendererVersion);
  const scale = Math.min(1, size.available / width);
  // Keep CSS media queries at the recorded viewport, and text wrapping at the
  // recorded content width. Native/overlay scrollbars differ between browsers.
  const replayWidth = Math.min(width, Math.max(1, points[0]?.contentWidth ?? width));

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setSize(old => ({ ...old, available: Math.max(1, entry.contentRect.width) })));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = surface.current;
    if (!el || !body) return;
    const measure = () => {
      setSize(old => ({ ...old, content: Math.max(height, Math.ceil(el.getBoundingClientRect().height)) }));
      // A stylesheet/font can settle without changing the viewport's min-height.
      // Repaint even when the clamped outer height therefore stays identical.
      setLayoutEpoch(epoch => epoch + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const node of el.querySelectorAll('[data-analytics-target],h1,h2,p,table,ul,img,video')) observer.observe(node);
    body.ownerDocument.fonts.addEventListener('loadingdone', measure);
    body.addEventListener('load', measure, true);
    return () => {
      observer.disconnect();
      body.ownerDocument.fonts.removeEventListener('loadingdone', measure);
      body.removeEventListener('load', measure, true);
    };
  }, [body, slideKey, language, height, revision.revisionId, replayWidth]);

  useEffect(() => {
    const el = canvas.current;
    const root = surface.current;
    if (!el || !root || !body || !supported) return;
    // Bound the bitmap independently of a very tall archived slide.
    const contentWidth = Math.max(1, root.clientWidth);
    const w = Math.min(contentWidth, 1200);
    const h = Math.min(size.content, 4096);
    el.width = w; el.height = h;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    if (mode === 'clicks') {
      const box = root.getBoundingClientRect();
      const compatible = points.filter(point => Math.abs(point.contentWidth - Math.ceil(box.width)) <= 1 && Math.abs(point.contentHeight - Math.ceil(box.height)) <= 2);
      setDrawn(compatible.length);
      for (const point of compatible) {
        const { x, y } = projectAnalyticsPoint(point, w, h);
        const radius = Math.max(8, 22 * w / contentWidth);
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, 'rgba(255,65,40,.7)');
        gradient.addColorStop(.4, 'rgba(255,190,30,.35)');
        gradient.addColorStop(1, 'rgba(255,190,30,0)');
        ctx.fillStyle = gradient; ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
    } else if (attention) {
      const areas = [
        { el: root, seconds: attention.bodyDwellSeconds },
        ...(['price', 'reference'] as const).flatMap(target => {
          const matches = Array.from(root.querySelectorAll<HTMLElement>(`[data-analytics-target="${target}"]`));
          // Category dwell does not identify which of several blocks was visible.
          return matches.length === 1 ? [{ el: matches[0], seconds: target === 'price' ? attention.priceDwellSeconds : attention.referenceDwellSeconds }] : [];
        }),
      ];
      const rect = root.getBoundingClientRect();
      const max = Math.max(1, ...areas.map(area => area.seconds));
      for (const area of areas) {
        if (!area.seconds) continue;
        const box = area.el.getBoundingClientRect();
        ctx.fillStyle = `rgba(245,158,11,${.12 + .35 * area.seconds / max})`;
        ctx.strokeStyle = 'rgba(251,191,36,.9)'; ctx.lineWidth = 2;
        const x = (box.left - rect.left) / contentWidth * w;
        const y = (box.top - rect.top) / size.content * h;
        const bw = box.width / contentWidth * w;
        const bh = box.height / size.content * h;
        ctx.fillRect(x, y, bw, bh); ctx.strokeRect(x + 1, y + 1, Math.max(0, bw - 2), Math.max(0, bh - 2));
      }
    }
  }, [body, points, attention, mode, width, size.content, supported, slideKey, language, layoutEpoch]);

  function initialize() {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    // Copy CSS only. The iframe cannot execute proposal scripts or telemetry.
    doc.head.replaceChildren();
    for (const node of document.querySelectorAll('style,link[rel="stylesheet"]')) doc.head.appendChild(node.cloneNode(true));
    const style = doc.createElement('style');
    style.textContent = 'html,body{margin:0;background:#09090b;color:white;overflow:hidden}*{box-sizing:border-box}a{pointer-events:none}.analytics-map-scroll{scrollbar-width:none}.analytics-map-scroll::-webkit-scrollbar{display:none}';
    doc.head.appendChild(style);
    doc.documentElement.classList.add('dark');
    doc.documentElement.lang = language;
    setBody(doc.body);
  }

  if (!supported) return <p className="rounded-lg border p-4 text-sm text-muted-foreground">{copy.unsupported}</p>;
  if (!slide) return <p>{copy.noMap}</p>;
  const data: PublicEstimate = { ...revision.snapshot.estimate, note: null, createdAt: null, hasAccessCode: false };
  const branding = { ...revision.snapshot.branding, companyName: revision.snapshot.branding.companyName ?? 'Skale Club' };
  return (
    <div ref={container} className="w-full min-w-0" data-testid="estimate-analytics-map">
      {mode === 'clicks' && <p className="mb-2 text-xs text-muted-foreground">{copy.compatibleClicks}: {drawn} / {points.length}{drawn < points.length ? ` · ${copy.geometryMismatch}` : ''}</p>}
      <div className="relative overflow-hidden rounded-lg border bg-zinc-950" style={{ height: height * scale, maxWidth: width * scale }}>
        <iframe ref={frame} title={`${copy.slide}: ${language === 'pt-BR' ? slide.titlePt : slide.title}`} sandbox="allow-same-origin" srcDoc="<!doctype html><html><head></head><body></body></html>" onLoad={initialize} tabIndex={-1}
          className="absolute left-0 top-0 border-0" style={{ width, height, transform: `scale(${scale})`, transformOrigin: '0 0' }} />
        {body && createPortal(
          <div style={{ width: replayWidth, height }}><div className="analytics-map-scroll h-full w-full overflow-y-auto overscroll-contain estimate-slide" tabIndex={0} aria-label={copy.archivedSlide}>
            <div ref={surface} data-analytics-surface className="relative min-h-full flex items-center justify-center px-12 md:px-28 pt-16 pb-32 md:pb-20">
              <div className="contents" inert><SectionContent index={slide.index} data={data} lang={language} siteSettings={branding} copyOverride={revision.snapshot.copy[language === 'pt-BR' ? 'pt' : 'en']} /></div>
              <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 z-30 h-full w-full" />
            </div>
          </div></div>, body)}
      </div>
    </div>
  );
}
