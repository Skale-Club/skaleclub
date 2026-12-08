import { useEffect, useRef, type RefObject } from 'react';
import { ensureVisitorId } from '@/lib/attribution';
import { AnalyticsQueue, ReadingClock, ANALYTICS_IDLE_MS, includeCanonicalOpen, isAnalyticsSession } from '@/lib/estimate-analytics';
import {
  ESTIMATE_ANALYTICS_OPEN_MS, isSupportedEstimateAnalyticsRenderer,
  ESTIMATE_ANALYTICS_SCHEMA_VERSION, ESTIMATE_ANALYTICS_SESSION_MS,
  type AnalyticsLanguage, type EstimateAnalyticsDescriptor, type EstimateAnalyticsEvent,
} from '@shared/estimate-analytics';

interface TrackingOptions {
  slug: string;
  descriptor?: EstimateAnalyticsDescriptor;
  enabled: boolean;
  language: AnalyticsLanguage;
  activeIndex: number;
  screenRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
}

type DwellTarget = 'body' | 'price' | 'reference';
type EventPayload<T = EstimateAnalyticsEvent> = T extends EstimateAnalyticsEvent
  ? Omit<T, 'id' | 'offsetMs' | 'slideKey' | 'language' | 'viewportWidth' | 'viewportHeight'> : never;
const uuid = () => crypto.randomUUID();
const now = () => performance.now();

/** First-party, best-effort telemetry only; never controls proposal rendering. */
export function useEstimateAnalytics(options: TrackingOptions) {
  const current = useRef(options);
  current.current = options;
  const mount = useRef<{ slug: string; revision: string; invalidated: boolean; clientSessionId: string } | undefined>(undefined);
  const checkpoint = useRef<() => void>(() => {});

  useEffect(() => { checkpoint.current(); }, [options.activeIndex, options.language]);

  useEffect(() => {
    const { descriptor, slug, enabled } = options;
    if (!enabled || !descriptor || !isSupportedEstimateAnalyticsRenderer(descriptor.rendererVersion)
      || typeof globalThis.crypto?.randomUUID !== 'function') return;
    if (mount.current?.slug === slug && mount.current.revision !== descriptor.revisionId) {
      // React Query may refresh the document in-place. Do not mix it into an old visit.
      mount.current.invalidated = true;
      return;
    }
    if (mount.current?.invalidated && mount.current.slug === slug) return;
    if (mount.current?.slug !== slug) mount.current = { slug, revision: descriptor.revisionId, invalidated: false, clientSessionId: uuid() };

    let disposed = false;
    let session: { sessionId: string; expiresAt: string } | undefined;
    let sessionStarting = false;
    let sessionAttempts = 0;
    let origin = now();
    let lastActivity = origin;
    let printing = false;
    let tickTimer: ReturnType<typeof setInterval> | undefined;
    let flushTimer: ReturnType<typeof setInterval> | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let sending = false;
    let retryAt = 0;
    let open = false;
    let canonicalOpen: EstimateAnalyticsEvent | undefined;
    let qualifiedMs = 0;
    let totalReported = 0;
    let segment: { slideKey: string; language: AnalyticsLanguage; viewportWidth: number; viewportHeight: number } | undefined;
    let segmentMs = 0;
    let dwell = new Map<DwellTarget, number>();
    let previousTargets: DwellTarget[] = [];
    let previousEligible = false;
    let lastDrain = now();
    const clock = new ReadingClock();
    const queue = new AnalyticsQueue();
    const milestones = new Set<string>();
    const controller = new AbortController();
    const endpoint = `/api/estimates/slug/${encodeURIComponent(slug)}/analytics`;

    function dimensions() {
      const rect = current.current.screenRef.current?.getBoundingClientRect();
      // The 100dvh proposal can differ from innerHeight when mobile toolbars move.
      return {
        // CSS breakpoints use the layout viewport; click.contentWidth records
        // the narrower surface when a browser reserves a scrollbar gutter.
        viewportWidth: Math.min(8192, Math.max(1, innerWidth)),
        viewportHeight: Math.min(8192, Math.max(1, Math.ceil(rect?.height || innerHeight))),
      };
    }

    function base() {
      const props = current.current;
      const slide = descriptor!.slides[props.activeIndex];
      if (!slide) return undefined;
      return { id: uuid(), offsetMs: Math.min(ESTIMATE_ANALYTICS_SESSION_MS, Math.max(0, Math.floor(now() - origin))), slideKey: slide.key, language: props.language, ...dimensions() };
    }
    function event(value: EventPayload, at = segment) {
      if (disposed) return;
      const common = base();
      if (!common) return;
      const row = { ...common, ...at, ...value } as EstimateAnalyticsEvent;
      if (row.type === 'open') canonicalOpen = row;
      queue.push(row);
      if (queue.size >= 24) void flush();
    }
    function frame() {
      const props = current.current;
      const root = props.screenRef.current;
      const motion = root?.querySelector<HTMLElement>(':scope > [data-analytics-slide-index]');
      if (!motion || Number(motion.dataset.analyticsSlideIndex) !== props.activeIndex) return null;
      const style = getComputedStyle(motion);
      if (Number(style.opacity) < 0.999) return null;
      try { if (Math.abs(new DOMMatrixReadOnly(style.transform).m42) > 0.5) return null; } catch { return null; }
      return motion.querySelector<HTMLElement>('[data-analytics-surface]');
    }
    function visibleTargets(surface: HTMLElement): DwellTarget[] {
      const clip = current.current.scrollRef.current?.getBoundingClientRect();
      if (!clip) return ['body'];
      const result: DwellTarget[] = ['body'];
      for (const target of ['price', 'reference'] as const) {
        for (const el of surface.querySelectorAll<HTMLElement>(`[data-analytics-target="${target}"]`)) {
          const rect = el.getBoundingClientRect();
          const height = Math.max(0, Math.min(rect.bottom, clip.bottom, innerHeight) - Math.max(rect.top, clip.top, 0));
          if (rect.height > 0 && (height / rect.height >= 0.5 || height >= clip.height * 0.5)) { result.push(target); break; }
        }
      }
      return result;
    }
    function drain() {
      if (!open || !segment) return;
      const seconds = Math.min(60, Math.floor(segmentMs / 1000), 3600 - totalReported);
      if (seconds > 0) {
        event({ type: 'heartbeat', seconds }, segment);
        segmentMs -= seconds * 1000;
        totalReported += seconds;
      }
      for (const [target, milliseconds] of dwell) {
        const amount = Math.min(60, Math.floor(milliseconds / 1000));
        if (amount > 0) {
          event({ type: 'dwell', target, seconds: amount }, segment);
          dwell.set(target, milliseconds - amount * 1000);
        }
      }
    }
    function sample() {
      if (!session || disposed) return;
      const time = now();
      const props = current.current;
      const sameRevision = props.descriptor?.revisionId === descriptor!.revisionId && !mount.current?.invalidated;
      const surface = sameRevision ? frame() : null;
      const eligible = !!surface && document.visibilityState === 'visible' && !printing;
      const delta = clock.sample(time, eligible, lastActivity + ANALYTICS_IDLE_MS);
      if (previousEligible && segment) {
        segmentMs += delta;
        qualifiedMs += delta;
        for (const target of previousTargets) dwell.set(target, (dwell.get(target) ?? 0) + delta);
      }
      const next = descriptor!.slides[props.activeIndex];
      const size = dimensions();
      const changed = segment && (segment.slideKey !== next?.key || segment.language !== props.language
        || segment.viewportWidth !== size.viewportWidth || segment.viewportHeight !== size.viewportHeight);
      if (changed) {
        drain();
        if (open) event({ type: 'slide_leave' }, segment);
        segmentMs = 0;
        dwell.clear();
        segment = undefined;
      }
      if (eligible && next && !segment) {
        segment = { slideKey: next.key, language: props.language, ...size };
        if (open) event({ type: 'slide_enter' }, segment);
      }
      if (!open && eligible && qualifiedMs >= ESTIMATE_ANALYTICS_OPEN_MS) {
        open = true;
        event({ type: 'open' }, segment);
        event({ type: 'slide_enter' }, segment);
      }
      previousEligible = eligible && time < lastActivity + ANALYTICS_IDLE_MS;
      previousTargets = eligible && surface ? visibleTargets(surface) : [];
      if (time - lastDrain >= 20_000) { drain(); lastDrain = time; }
      if (time - origin >= ESTIMATE_ANALYTICS_SESSION_MS || Date.now() >= Date.parse(session.expiresAt)) {
        drain();
        void flush();
        disposed = true;
        clearInterval(tickTimer); clearInterval(flushTimer);
      }
    }
    async function flush() {
      if (sending || !session || queue.stopped || now() < retryAt) return;
      const batch = queue.begin();
      if (!batch) return;
      sending = true;
      try {
        const response = await fetch(`${endpoint}/events`, {
          method: 'POST', credentials: 'same-origin', signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ schemaVersion: ESTIMATE_ANALYTICS_SCHEMA_VERSION, sessionId: session.sessionId, revisionId: descriptor!.revisionId, events: includeCanonicalOpen(batch.events, canonicalOpen) }),
        });
        if (response.status === 204 || (!response.ok && response.status !== 429 && response.status < 500)) {
          // The server deliberately excludes this grant/cohort. Stop locally too.
          queue.stop(); disposed = true;
          clearInterval(tickTimer); clearInterval(flushTimer); clearTimeout(retryTimer);
        } else if (response.ok) { queue.acknowledge(batch); retryAt = 0; }
        else throw new Error('Transient collection failure');
      } catch {
        batch.attempts++;
        if (batch.attempts >= 3) { queue.acknowledge(batch); retryAt = 0; }
        else if (!disposed) {
          const wait = Math.min(30_000, 1000 * 2 ** batch.attempts);
          retryAt = now() + wait;
          retryTimer = setTimeout(() => { retryAt = 0; void flush(); }, wait);
        }
      } finally { sending = false; }
    }
    function finalFlush() {
      sample();
      drain();
      if (!session || !open || queue.stopped) return;
      // One small oldest batch only: avoid parallel unload requests reordering
      // reading intervals. The regular serial fetch path carries the full queue.
      for (const events of queue.beaconEvents().slice(0, 1)) {
        const body = JSON.stringify({ schemaVersion: ESTIMATE_ANALYTICS_SCHEMA_VERSION, sessionId: session.sessionId, revisionId: descriptor!.revisionId, events: includeCanonicalOpen(events, canonicalOpen) });
        // Same-origin cookies accompany sendBeacon; retries keep the same IDs.
        try {
          const sent = typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(`${endpoint}/events`, new Blob([body], { type: 'application/json' }));
          if (!sent) void fetch(`${endpoint}/events`, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body }).catch(() => {});
        } catch { /* Final delivery is best-effort and must not interrupt navigation. */ }
      }
    }
    function activity() {
      if (disposed) return;
      const time = now();
      // Close an idle interval once; pointer movement otherwise updates a cheap timestamp.
      if (time >= lastActivity + ANALYTICS_IDLE_MS) sample();
      lastActivity = time;
    }
    function visibility() { sample(); if (document.visibilityState === 'hidden') finalFlush(); else lastActivity = now(); }
    function beforePrint() { sample(); if (open) { event({ type: 'print' }); finalFlush(); } printing = true; sample(); }
    function afterPrint() { sample(); printing = false; lastActivity = now(); sample(); }
    function scroll() {
      if (disposed || printing || document.visibilityState !== 'visible') return;
      activity();
      if (!open || !frame()) return;
      const el = current.current.scrollRef.current;
      const slide = descriptor!.slides[current.current.activeIndex];
      if (!el || !slide || el.scrollHeight <= el.clientHeight + 1) return;
      const percent = el.scrollTop / (el.scrollHeight - el.clientHeight) * 100;
      for (const pct of [25, 50, 75, 100] as const) {
        const key = `${slide.key}:${current.current.language}:${pct}`;
        if (percent >= pct - 0.5 && !milestones.has(key)) { milestones.add(key); event({ type: 'scroll_milestone', scrollPct: pct }); }
      }
    }
    function click(e: MouseEvent) {
      if (disposed || printing || document.visibilityState !== 'visible') return;
      activity();
      if (!open || !session) return;
      const surface = frame();
      if (!surface || !(e.target instanceof Element) || !surface.contains(e.target)) return;
      const rect = surface.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || rect.width > 8192 || rect.height > 200_000) return;
      const marked = e.target.closest<HTMLElement>('[data-analytics-target]')?.dataset.analyticsTarget;
      const anchor = e.target.closest('a[href]');
      const target = marked === 'reference' ? 'reference' : marked === 'price' ? 'price'
        : anchor?.getAttribute('href')?.match(/^(?:tel:|mailto:)/i) ? 'contact' : 'body';
      // Keyboard activation has no pointer coordinates; use the activated target's centre.
      const activated = e.target.closest<HTMLElement>('a,button,[data-analytics-target]') ?? e.target;
      const targetRect = activated.getBoundingClientRect();
      const x = e.detail === 0 ? targetRect.left + targetRect.width / 2 : e.clientX;
      const y = e.detail === 0 ? targetRect.top + targetRect.height / 2 : e.clientY;
      event({ type: 'click', target, xPct: Math.min(100, Math.max(0, (x - rect.left) / rect.width * 100)),
        yPx: Math.min(rect.height, Math.max(0, y - rect.top)), contentWidth: Math.ceil(rect.width), contentHeight: Math.ceil(rect.height) });
      void flush();
    }
    const activityEvents = ['pointermove', 'pointerdown', 'touchstart', 'keydown'] as const;
    for (const name of activityEvents) window.addEventListener(name, activity, { passive: true });
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', finalFlush);
    window.addEventListener('beforeprint', beforePrint);
    window.addEventListener('afterprint', afterPrint);
    const screen = options.screenRef.current;
    screen?.addEventListener('click', click, { capture: true });
    screen?.addEventListener('scroll', scroll, { capture: true, passive: true });
    checkpoint.current = sample;

    const clientSessionId = mount.current!.clientSessionId;
    let browserId: string;
    try { browserId = ensureVisitorId(); } catch { browserId = uuid(); }
    if (!/^[0-9a-f-]{36}$/i.test(browserId)) browserId = uuid();
    async function start() {
      if (disposed || sessionStarting) return;
      sessionStarting = true;
      try {
        const response = await fetch(`${endpoint}/session`, {
          method: 'POST', credentials: 'same-origin', signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ schemaVersion: ESTIMATE_ANALYTICS_SCHEMA_VERSION, clientSessionId, browserId,
            revisionId: descriptor!.revisionId, language: current.current.language, ...dimensions() }),
        });
        if (response.status === 204) return;
        if (!response.ok) { if (response.status === 429 || response.status >= 500) throw new Error('Transient session failure'); return; }
        const result: unknown = await response.json();
        if (!isAnalyticsSession(result) || disposed) return;
        session = result;
        origin = now(); lastActivity = origin; lastDrain = origin;
        sample();
        tickTimer = setInterval(sample, 1000);
        flushTimer = setInterval(() => { sample(); void flush(); }, 5000);
      } catch {
        if (++sessionAttempts < 3 && !disposed) retryTimer = setTimeout(() => { sessionStarting = false; void start(); }, 1000 * 2 ** sessionAttempts);
      } finally { sessionStarting = false; }
    }
    void start();
    return () => {
      finalFlush();
      disposed = true;
      controller.abort();
      clearInterval(tickTimer); clearInterval(flushTimer); clearTimeout(retryTimer);
      checkpoint.current = () => {};
      for (const name of activityEvents) window.removeEventListener(name, activity);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', finalFlush);
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
      screen?.removeEventListener('click', click, { capture: true });
      screen?.removeEventListener('scroll', scroll, { capture: true });
    };
  }, [options.slug, options.descriptor?.revisionId, options.enabled]);
}
