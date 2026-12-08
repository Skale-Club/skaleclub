import { useContext, useMemo, useState, type ReactNode } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Activity, Eye, MousePointer2, RefreshCw, Timer, Users } from 'lucide-react';
import { LanguageContext } from '@/context/LanguageContext';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { formatReadingTime } from '@/lib/estimate-analytics';
import type { EstimateWithStats } from '@shared/schema';
import type { AnalyticsLanguage, EstimateAnalyticsSummaryResponse, EstimateAnalyticsSessionsResponse, EstimateAnalyticsHeatmapResponse, EstimateAnalyticsRevisionResponse } from '@shared/estimate-analytics';
import { isSupportedEstimateAnalyticsRenderer } from '@shared/estimate-analytics';
import { analyticsCopy } from './analytics-copy';
import { EstimateAnalyticsMap } from './EstimateAnalyticsMap';

async function read<T>(url: string): Promise<T> {
  const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) throw new Error(`Analytics request failed (${response.status})`);
  return response.json();
}

function Filter({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">{label}
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} className="h-9 max-w-full rounded-md border bg-background px-2 text-sm text-foreground">{children}</select>
  </label>;
}

export default function EstimateAnalyticsSheet({ estimate, onClose }: { estimate: EstimateWithStats; onClose: () => void }) {
  const locale = useContext(LanguageContext)?.language ?? 'en';
  const t = analyticsCopy[locale];
  const [days, setDays] = useState('90');
  const [device, setDevice] = useState('');
  const [language, setLanguage] = useState('');
  const [revisionId, setRevisionId] = useState('');
  const [tab, setTab] = useState<'overview' | 'visits' | 'maps'>('overview');
  const [generation, setGeneration] = useState(0);
  const [slideKey, setSlideKey] = useState('cover');
  const [mapMode, setMapMode] = useState<'clicks' | 'attention'>('clicks');
  const [viewport, setViewport] = useState('');
  const base = `/api/estimates/${estimate.id}/analytics`;
  const dates = useMemo(() => {
    const end = new Date(); const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - Number(days) + 1);
    return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
  }, [days, generation, estimate.id]);
  const params = new URLSearchParams({ ...dates, ...(device ? { device } : {}), ...(language ? { language } : {}), ...(revisionId ? { revisionId } : {}) }).toString();
  const summary = useQuery({ queryKey: ['estimate-analytics', estimate.id, params, generation], queryFn: () => read<EstimateAnalyticsSummaryResponse>(`${base}?${params}`), staleTime: 30_000 });
  const available = summary.data?.available === true;
  const revisions = summary.data?.revisions ?? [];
  const mapRevisionId = revisionId || revisions[0]?.revisionId;
  const mapSupported = isSupportedEstimateAnalyticsRenderer(revisions.find(revision => revision.revisionId === mapRevisionId)?.rendererVersion ?? '');
  const mapLanguage: AnalyticsLanguage = language === 'pt-BR' || (!language && locale === 'pt') ? 'pt-BR' : 'en';
  const mapParams = new URLSearchParams({ ...dates, ...(device ? { device } : {}), language: mapLanguage, revisionId: mapRevisionId ?? '', slideKey }).toString();
  const inventory = useQuery({ queryKey: ['estimate-analytics-map-layouts', estimate.id, mapParams, generation], queryFn: () => read<EstimateAnalyticsHeatmapResponse>(`${base}/heatmap?${mapParams}`), enabled: available && tab === 'maps' && !!mapRevisionId && mapSupported });
  const snapshot = useQuery({ queryKey: ['estimate-analytics-revision', estimate.id, mapRevisionId], queryFn: () => read<EstimateAnalyticsRevisionResponse>(`${base}/revisions/${mapRevisionId}`), enabled: available && tab === 'maps' && !!mapRevisionId && mapSupported, staleTime: Infinity });
  const visits = useInfiniteQuery({ queryKey: ['estimate-analytics-visits', estimate.id, params, generation], initialPageParam: '',
    queryFn: ({ pageParam }) => read<EstimateAnalyticsSessionsResponse>(`${base}/sessions?${params}${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`),
    getNextPageParam: page => page.nextCursor ?? undefined, enabled: available && tab === 'visits' });
  const reading = summary.data?.perSlide ?? [];
  const numbers = new Intl.NumberFormat(locale === 'pt' ? 'pt-BR' : 'en-US');
  const number = (value: number) => numbers.format(value);
  const time = (value: number) => formatReadingTime(value, locale);
  const date = (value: string | null) => value ? new Date(value).toLocaleString(locale === 'pt' ? 'pt-BR' : 'en-US') : '—';
  const title = (version: string, key: string) => {
    const item = revisions.find(rev => rev.revisionId === version)?.slides.find(slide => slide.key === key);
    return item ? (locale === 'pt' ? item.titlePt : item.title) : key;
  };
  const layouts = useMemo(() => (inventory.data?.viewports ?? []).map(viewport => `${viewport.width}×${viewport.height}`), [inventory.data]);
  const selectedLayout = layouts.includes(viewport) ? viewport : layouts[0] ?? (device === 'mobile' ? '390×844' : device === 'tablet' ? '768×1024' : '1440×900');
  const [width, height] = selectedLayout.split('×').map(Number);
  const contextParams = `${mapParams}&viewportWidth=${width}&viewportHeight=${height}`;
  const heatmap = useQuery({ queryKey: ['estimate-analytics-map', estimate.id, contextParams, generation], queryFn: () => read<EstimateAnalyticsHeatmapResponse>(`${base}/heatmap?${contextParams}`), enabled: available && tab === 'maps' && !!mapRevisionId && !!inventory.data });
  const points = (heatmap.data?.points ?? []).filter(point => point.viewportWidth === width && point.viewportHeight === height);
  const attention = heatmap.data?.attention.find(row => row.revisionId === mapRevisionId && row.slideKey === slideKey);
  const data = summary.data?.summary;
  const maxReading = Math.max(1, ...reading.map(row => row.activeSeconds));

  return <Sheet open onOpenChange={open => !open && onClose()}><SheetContent className="w-full overflow-y-auto sm:max-w-5xl" data-testid="estimate-analytics-sheet">
    <SheetHeader className="pr-8"><SheetTitle>{t.title}</SheetTitle><SheetDescription>{estimate.companyName || estimate.clientName} · {t.description}</SheetDescription></SheetHeader>
    <div className="mt-6 space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Filter label={t.days} value={days} onChange={setDays}>{['7', '30', '90'].map(value => <option key={value} value={value}>{value} {t.days}</option>)}</Filter>
        <Filter label={t.device} value={device} onChange={setDevice}><option value="">{t.all}</option>{(['mobile', 'tablet', 'desktop'] as const).map(value => <option key={value} value={value}>{t[value]}</option>)}</Filter>
        <Filter label={t.language} value={language} onChange={setLanguage}><option value="">{t.all}</option><option value="en">English</option><option value="pt-BR">Português</option></Filter>
        <Filter label={t.revision} value={revisionId} onChange={value => { setRevisionId(value); setSlideKey('cover'); }}><option value="">{t.all}</option>{revisions.map(revision => <option key={revision.revisionId} value={revision.revisionId}>{revision.revisionId.slice(0, 8)} · {new Date(revision.createdAt).toLocaleDateString()}</option>)}</Filter>
        <Button variant="outline" className="self-end gap-2" onClick={() => { setGeneration(value => value + 1); if (snapshot.isError) void snapshot.refetch(); }}><RefreshCw className="h-4 w-4" />{t.refresh}</Button>
      </div>
      <div className="flex gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label={t.title}>{(['overview', 'visits', 'maps'] as const).map(value => <Button key={value} role="tab" aria-selected={tab === value} variant={tab === value ? 'secondary' : 'ghost'} onClick={() => setTab(value)} className="flex-1">{t[value]}</Button>)}</div>
      {summary.isPending ? <p role="status">{t.loading}</p> : summary.isError ? <div role="alert" className="space-y-3 rounded-lg border p-4"><p>{t.error}</p><Button onClick={() => summary.refetch()}>{t.retry}</Button></div> : data && <>
        {!available && <p className="rounded-lg border bg-muted/30 p-4 text-sm">{t.disabled}</p>}
        {tab === 'overview' && <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[
            { label: data.countBasis === 'event_participation' ? t.contextVisits : t.opens, value: number(data.qualifiedOpens), icon: Eye },
            { label: t.browsers, value: number(data.uniqueVisitors), icon: Users },
            { label: t.reading, value: time(data.totalActiveSeconds), icon: Timer },
            { label: t.references, value: number(data.referenceClicks), icon: MousePointer2 },
          ].map(item => <div key={item.label} className="rounded-xl border p-4"><item.icon className="mb-3 h-4 w-4 text-muted-foreground" /><p className="text-2xl font-semibold tabular-nums">{available ? item.value : '—'}</p><p className="mt-1 text-xs text-muted-foreground">{item.label}</p></div>)}</div>
          <p className="text-xs text-muted-foreground">{t.qualification}</p>
          {data.countBasis === 'event_participation' && <p className="text-xs text-muted-foreground">{t.contextNote}</p>}
          <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-lg border p-3 text-sm"><p className="text-muted-foreground">{t.last}</p><p className="mt-1">{date(data.lastViewedAt)}</p></div><div className="rounded-lg border p-3 text-sm"><p className="text-muted-foreground">{t.lifetime}</p><p className="mt-1">{available ? number(data.lifetimeQualifiedOpens) : '—'}</p></div><div className="rounded-lg border p-3 text-sm"><p className="text-muted-foreground">{t.legacy}</p><p className="mt-1">{number(data.legacyOpens)}</p><p className="mt-1 text-xs text-muted-foreground">{date(data.legacyLastViewedAt)}</p></div></div>
          <p className="text-xs text-muted-foreground">{t.legacyNote}</p>
          {available && <><div className="rounded-xl border p-4"><h3 className="flex items-center gap-2 font-medium"><Activity className="h-4 w-4" />{t.interest}: {t[data.interest.level]}</h3><ul className="mt-2 flex flex-wrap gap-2">{data.interest.reasons.map(reason => <li key={reason} className="rounded-full bg-muted px-2 py-1 text-xs">{t[reason]}</li>)}</ul></div>
            <div className="flex flex-wrap gap-4 text-sm">{(['mobile', 'tablet', 'desktop'] as const).map(value => <p key={value}>{t[value]}: <strong>{number(data.deviceSplit[value])}</strong></p>)}</div>
            <section className="space-y-3"><h3 className="font-medium">{t.slides}</h3>{!reading.length && <p className="text-sm text-muted-foreground">{t.empty}</p>}{reading.map(row => <div key={`${row.revisionId}:${row.slideKey}`} className="rounded-lg border p-3"><div className="flex justify-between gap-3 text-sm"><span>{title(row.revisionId, row.slideKey)} <span className="text-xs text-muted-foreground">· {row.revisionId.slice(0, 8)}</span></span><strong>{time(row.activeSeconds)}</strong></div><div className="my-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-sky-500" style={{ width: `${row.activeSeconds / maxReading * 100}%` }} /></div><div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>{t.slideVisits}: {row.visitedSessions}</span><span>{t.price}: {time(row.priceDwellSeconds)}</span><span>{t.reference}: {time(row.referenceDwellSeconds)}</span><span>{t.references}: {row.referenceClicks}</span></div></div>)}</section></>}
        </>}
        {available && tab === 'visits' && <section className="space-y-3">{visits.isPending ? <p role="status">{t.loading}</p> : visits.isError ? <p role="alert">{t.error}</p> : <>
          {!visits.data?.pages.some(page => page.sessions.length) && <p className="rounded-lg border p-4 text-sm text-muted-foreground">{t.empty}</p>}
          {visits.data?.pages.flatMap(page => page.sessions).map(visit => <article key={visit.sessionId} className="rounded-xl border p-4"><div className="flex flex-wrap justify-between gap-2 text-sm"><strong>{t.visitor} {visit.visitorLabel.replace(/^Browser\s+/i, '')}</strong><span>{date(visit.openedAt)}</span></div><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>{t[visit.device]} · {visit.language === 'pt-BR' ? 'Português' : 'English'}</span><span>{t.active}: {time(visit.activeSeconds)}</span><span>{t.slides}: {visit.visitedSlides}</span><span>{t.references}: {visit.referenceClicks}</span><span>{t.revision}: {visit.revisionId.slice(0, 8)}</span></div></article>)}
          {visits.hasNextPage && <Button variant="outline" disabled={visits.isFetchingNextPage} onClick={() => visits.fetchNextPage()}>{visits.isFetchingNextPage ? t.loading : t.more}</Button>}
        </>}</section>}
        {available && tab === 'maps' && <section className="space-y-4">
          <p className="text-xs text-muted-foreground">{t.mapsVersion} {t.mapNote}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Filter label={t.revision} value={mapRevisionId ?? ''} onChange={value => { setRevisionId(value); setSlideKey('cover'); }}>{revisions.map(revision => <option key={revision.revisionId} value={revision.revisionId}>{revision.revisionId.slice(0, 8)}</option>)}</Filter>
            <Filter label={t.slide} value={slideKey} onChange={setSlideKey}>{revisions.find(rev => rev.revisionId === mapRevisionId)?.slides.map(slide => <option key={slide.key} value={slide.key}>{locale === 'pt' ? slide.titlePt : slide.title}</option>)}</Filter>
            <Filter label={t.language} value={mapLanguage} onChange={setLanguage}><option value="en">English</option><option value="pt-BR">Português</option></Filter>
            <Filter label={t.viewport} value={selectedLayout} onChange={setViewport}>{(layouts.length ? layouts : [selectedLayout]).map(layout => <option key={layout} value={layout}>{layout}</option>)}</Filter>
          </div>
          <div className="flex gap-2"><Button size="sm" variant={mapMode === 'clicks' ? 'default' : 'outline'} onClick={() => setMapMode('clicks')}>{t.clicks}</Button><Button size="sm" variant={mapMode === 'attention' ? 'default' : 'outline'} onClick={() => setMapMode('attention')}>{t.attention}</Button></div>
          {!mapRevisionId ? <p>{t.noMap}</p> : !mapSupported ? <p>{t.unsupported}</p> : snapshot.isError || heatmap.isError || inventory.isError ? <p role="alert">{t.snapshotError}</p> : snapshot.isPending || heatmap.isPending || inventory.isPending ? <p role="status">{t.loading}</p> : snapshot.data && heatmap.data && <>
            <p className="text-xs text-muted-foreground">{t.sampled}: {number(points.length)} / {number(heatmap.data.totalClicks)}{mapMode === 'attention' && ` · ${t.attentionNote}`}</p>
            {mapMode === 'clicks' && !points.length && <p className="text-sm text-muted-foreground">{t.noClicks}</p>}
            <EstimateAnalyticsMap key={`${mapRevisionId}:${width}:${height}`} revision={snapshot.data} slideKey={slideKey} language={mapLanguage} width={width} height={height} points={points} attention={attention} mode={mapMode} copy={t} />
            {mapMode === 'attention' && attention && <p className="text-sm">{t.body}: {time(attention.bodyDwellSeconds)} · {t.price}: {time(attention.priceDwellSeconds)} · {t.reference}: {time(attention.referenceDwellSeconds)}</p>}
          </>}
        </section>}
        <p className="border-t pt-4 text-xs text-muted-foreground">{t.retention}</p>
      </>}
    </div>
  </SheetContent></Sheet>;
}
