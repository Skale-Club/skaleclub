import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { ZodError } from 'zod';
import {
  AlertTriangle, ExternalLink, History, Loader2, Redo2, Save, Smartphone, Laptop, Undo2, X, XCircle,
} from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { CompanySettings } from '@shared/schema';
import {
  addBlock, addSlide, DeckOpError, duplicateSlide, freshId, moveBlock, moveSlide, removeBlock, removeSlide,
  updateBlock, updateSlide,
} from '@shared/slides/ops';
import type { Deck, SlideKind } from '@shared/slides/schema';
import { validateDeck, type DeckIssue } from '@shared/slides/validate';
import { newBlockDraft } from './BlockForms';
import {
  fetchDeckDocument, parseApiFailure, restoreDeckRevision, saveDeck, setDeckRenderer,
  type DeckDocument, type DeckDocumentType, type DeckRenderer,
} from './deckApi';
import { HistoryDrawer } from './HistoryDrawer';
import { SlideForm } from './SlideForm';
import { SlideList, type SlideIssueCount } from './SlideList';
import { SlidePreview, type PreviewDevice, type PreviewLang } from './SlidePreview';

export interface DeckEditorProps {
  documentType: DeckDocumentType;
  documentId: string | number;
  onClose: () => void;
}

const HISTORY_LIMIT = 100;
const COALESCE_MS = 1000;

type SlidePatch = Parameters<typeof updateSlide>[2];

function describeError(err: unknown): string {
  if (err instanceof DeckOpError) return err.message;
  if (err instanceof ZodError) {
    return err.issues
      .slice(0, 3)
      .map((issue) => (issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message))
      .join('; ');
  }
  return err instanceof Error ? err.message : 'The change could not be applied';
}

function issuesFrom(value: unknown): DeckIssue[] | null {
  return Array.isArray(value) ? (value as DeckIssue[]) : null;
}

export function DeckEditor({ documentType, documentId, onClose }: DeckEditorProps) {
  const { toast } = useToast();
  const { data: siteSettings } = useQuery<CompanySettings>({ queryKey: ['/api/company-settings'] });

  const [doc, setDoc] = useState<DeckDocument | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deck, setDeck] = useState<Deck>({ version: 1, slides: [] });
  const deckRef = useRef(deck);
  const [savedJson, setSavedJson] = useState('');
  const [past, setPast] = useState<Deck[]>([]);
  const [future, setFuture] = useState<Deck[]>([]);
  const lastEdit = useRef<{ key: string; at: number } | null>(null);

  const [revision, setRevision] = useState(0);
  const [renderer, setRenderer] = useState<DeckRenderer>('legacy');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [opError, setOpError] = useState<string | null>(null);

  const [lang, setLang] = useState<PreviewLang>('en');
  const [device, setDevice] = useState<PreviewDevice>('laptop');

  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [conflict, setConflict] = useState<number | null>(null);
  const [serverIssues, setServerIssues] = useState<{ title: string; issues: DeckIssue[] } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmReload, setConfirmReload] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const loaded = await fetchDeckDocument(documentType, documentId);
      setDoc(loaded);
      deckRef.current = loaded.deck;
      setDeck(loaded.deck);
      setSavedJson(JSON.stringify(loaded.deck));
      setRevision(loaded.revision);
      setRenderer(loaded.renderer);
      setPast([]);
      setFuture([]);
      lastEdit.current = null;
      setSelectedId(loaded.deck.slides[0]?.id ?? null);
      setOpError(null);
      setConflict(null);
      setServerIssues(null);
    } catch (err) {
      setLoadError(parseApiFailure(err).message);
    }
  }, [documentType, documentId]);

  useEffect(() => {
    void load();
  }, [load]);

  const deckJson = useMemo(() => JSON.stringify(deck), [deck]);
  const dirty = doc !== null && deckJson !== savedJson;
  const validation = useMemo(() => validateDeck(deck), [deck]);

  const issuesBySlide = useMemo(() => {
    const map: Record<string, SlideIssueCount> = {};
    for (const issue of validation.issues) {
      const id = issue.slideId ?? (issue.slideIndex !== undefined ? deck.slides[issue.slideIndex]?.id : undefined);
      if (!id) continue;
      const entry = map[id] ?? { errors: 0, warnings: 0 };
      if (issue.severity === 'error') entry.errors += 1;
      else entry.warnings += 1;
      map[id] = entry;
    }
    return map;
  }, [validation, deck.slides]);

  const selectedIndex = deck.slides.findIndex((slide) => slide.id === selectedId);
  const selected = selectedIndex >= 0 ? deck.slides[selectedIndex] : deck.slides[0];

  // ─── Editing ──────────────────────────────────────────────────────────────

  const commit = useCallback((next: Deck, key?: string) => {
    const now = Date.now();
    const last = lastEdit.current;
    const coalesce = Boolean(key && last && last.key === key && now - last.at < COALESCE_MS);
    if (!coalesce) {
      const previous = deckRef.current;
      setPast((items) => [...items.slice(-(HISTORY_LIMIT - 1)), previous]);
    }
    lastEdit.current = key ? { key, at: now } : null;
    setFuture([]);
    deckRef.current = next;
    setDeck(next);
  }, []);

  /** Runs an ops function against the current deck; shows the error instead of throwing. */
  const apply = useCallback((fn: (current: Deck) => Deck, key?: string): boolean => {
    try {
      commit(fn(deckRef.current), key);
      setOpError(null);
      return true;
    } catch (err) {
      setOpError(describeError(err));
      return false;
    }
  }, [commit]);

  function undo() {
    const previous = past[past.length - 1];
    if (!previous) return;
    setPast(past.slice(0, -1));
    setFuture((items) => [deckRef.current, ...items].slice(0, HISTORY_LIMIT));
    deckRef.current = previous;
    setDeck(previous);
    lastEdit.current = null;
    setOpError(null);
  }

  function redo() {
    const next = future[0];
    if (!next) return;
    setFuture(future.slice(1));
    setPast((items) => [...items.slice(-(HISTORY_LIMIT - 1)), deckRef.current]);
    deckRef.current = next;
    setDeck(next);
    lastEdit.current = null;
    setOpError(null);
  }

  function handleAddSlide(kind: SlideKind) {
    const id = freshId(deckRef.current, kind);
    const at = selectedIndex >= 0 ? selectedIndex + 1 : undefined;
    if (apply((current) => addSlide(current, { id, kind, title: { en: 'New slide' }, blocks: [] }, at))) {
      setSelectedId(id);
    }
  }

  function handleDuplicate(slideId: string) {
    const id = freshId(deckRef.current, `${slideId}-copy`);
    if (apply((current) => duplicateSlide(current, slideId))) setSelectedId(id);
  }

  function handleToggleHidden(slideId: string) {
    const slide = deckRef.current.slides.find((candidate) => candidate.id === slideId);
    if (!slide) return;
    apply((current) => updateSlide(current, slideId, { hidden: slide.hidden ? null : true }));
  }

  function handleDelete(slideId: string) {
    const slides = deckRef.current.slides;
    const index = slides.findIndex((slide) => slide.id === slideId);
    const fallback = slides[index + 1]?.id ?? slides[index - 1]?.id ?? null;
    if (apply((current) => removeSlide(current, slideId)) && slideId === selected?.id) setSelectedId(fallback);
  }

  function handleSlidePatch(patch: Record<string, unknown>) {
    if (!selected) return;
    const slideId = selected.id;
    apply((current) => updateSlide(current, slideId, patch as SlidePatch), `slide:${slideId}:${Object.keys(patch).join(',')}`);
  }

  function handleBlockPatch(blockId: string, patch: Record<string, unknown>) {
    if (!selected) return;
    const slideId = selected.id;
    apply((current) => updateBlock(current, slideId, blockId, patch), `block:${slideId}:${blockId}:${Object.keys(patch).join(',')}`);
  }

  function handleAddBlock(type: Parameters<typeof newBlockDraft>[0]) {
    if (!selected) return;
    const slideId = selected.id;
    const id = freshId(deckRef.current, `${slideId}-${type}`);
    apply((current) => addBlock(current, slideId, { ...newBlockDraft(type), id }));
  }

  // ─── Saving ───────────────────────────────────────────────────────────────

  const save = useCallback(async () => {
    if (!doc || saving) return;
    // First save: from now on this document's slides are edited only here or
    // with the decks_* MCP tools (the old service/slide editors are locked).
    if (revision === 0 && !window.confirm(
      'Save the first version of these slides?\n\nAfter this, the slides of this document are edited only here (or with the decks_* MCP tools). The old services/slides editor will refuse content changes. The public page keeps the current look until you switch the renderer to "slides".',
    )) return;
    const sent = deckRef.current;
    setSaving(true);
    setConflict(null);
    setServerIssues(null);
    try {
      const result = await saveDeck(documentType, documentId, sent, revision);
      setRevision(result.revision);
      setRenderer(result.renderer);
      setSavedJson(JSON.stringify(sent));
      toast({ title: 'Slides saved', description: `Revision ${result.revision}` });
    } catch (err) {
      const failure = parseApiFailure(err);
      if (failure.status === 409) {
        const current = failure.body.currentRevision;
        setConflict(typeof current === 'number' ? current : -1);
      } else if (failure.status === 422) {
        const issues = issuesFrom(failure.body.issues)
          ?? issuesFrom((failure.body.validation as { issues?: unknown } | undefined)?.issues)
          ?? [];
        setServerIssues({ title: 'The save was rejected because of validation errors', issues });
      } else {
        toast({ title: 'Save failed', description: failure.message, variant: 'destructive' });
      }
    } finally {
      setSaving(false);
    }
  }, [doc, saving, documentType, documentId, revision, toast]);

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveRef.current();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  async function changeRenderer(next: DeckRenderer) {
    setSwitching(true);
    setServerIssues(null);
    try {
      await setDeckRenderer(documentType, documentId, next);
      setRenderer(next);
      toast({ title: next === 'slides' ? 'Slides renderer is live' : 'Back to the legacy renderer' });
    } catch (err) {
      const failure = parseApiFailure(err);
      if (failure.status === 422) {
        const issues = issuesFrom((failure.body.validation as { issues?: unknown } | undefined)?.issues)
          ?? issuesFrom(failure.body.issues)
          ?? [];
        setServerIssues({ title: 'Fix these errors before switching to the slides renderer', issues });
      } else {
        toast({ title: 'Could not switch renderer', description: failure.message, variant: 'destructive' });
      }
    } finally {
      setSwitching(false);
    }
  }

  async function restore(target: number): Promise<boolean> {
    try {
      const result = await restoreDeckRevision(documentType, documentId, target, revision);
      deckRef.current = result.deck;
      setDeck(result.deck);
      setSavedJson(JSON.stringify(result.deck));
      setRevision(result.revision);
      setRenderer(result.renderer);
      setPast([]);
      setFuture([]);
      lastEdit.current = null;
      setSelectedId(result.deck.slides[0]?.id ?? null);
      setOpError(null);
      toast({ title: `Restored revision ${target}`, description: `Saved as revision ${result.revision}` });
      return true;
    } catch (err) {
      const failure = parseApiFailure(err);
      if (failure.status === 409) {
        const current = failure.body.currentRevision;
        setConflict(typeof current === 'number' ? current : -1);
      } else {
        toast({ title: 'Restore failed', description: failure.message, variant: 'destructive' });
      }
      return false;
    }
  }

  function requestClose() {
    if (dirty) setConfirmClose(true);
    else onClose();
  }

  function selectIssue(issue: DeckIssue) {
    const id = issue.slideId ?? (issue.slideIndex !== undefined ? deck.slides[issue.slideIndex]?.id : undefined);
    if (id) setSelectedId(id);
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  const issueList = (issues: DeckIssue[]) => (
    <ul className="max-h-72 space-y-1 overflow-y-auto">
      {issues.map((issue, index) => (
        <li key={index}>
          <button
            type="button"
            onClick={() => selectIssue(issue)}
            data-testid={`deck-issue-${index}`}
            className="flex w-full items-start gap-2 rounded-md p-1.5 text-left text-xs hover:bg-muted"
          >
            {issue.severity === 'error'
              ? <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
              : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />}
            <span>
              {issue.slideIndex !== undefined && <span className="font-semibold">Slide {issue.slideIndex + 1}: </span>}
              {issue.message}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );

  const body = (
    <div className="fixed inset-0 z-50 flex flex-col bg-background text-foreground" data-testid="deck-editor">
      {/* Top bar */}
      <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <Button type="button" variant="ghost" size="icon" onClick={requestClose} aria-label="Close editor" data-testid="deck-close">
          <X className="h-4 w-4" />
        </Button>
        <div className="min-w-0 flex-1 basis-40">
          <p className="truncate text-sm font-semibold" data-testid="deck-title">{doc?.title ?? 'Slides'}</p>
          <p className="truncate text-xs text-muted-foreground">
            {documentType === 'estimate' ? 'Estimate' : 'Presentation'}{doc?.slug ? ` / ${doc.slug}` : ''}
          </p>
        </div>
        {doc && (
          <>
            <Badge variant="secondary" data-testid="deck-revision">
              {revision === 0 ? 'Not saved yet' : `r${revision}`}
            </Badge>
            {dirty && <Badge variant="outline" className="border-amber-500 text-amber-600" data-testid="deck-dirty">Unsaved changes</Badge>}
            <Badge variant={renderer === 'slides' ? 'default' : 'outline'} data-testid="deck-renderer-status">
              {renderer === 'slides' ? 'Slides renderer' : 'Legacy renderer'}
            </Badge>

            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5" data-testid="deck-validation">
                  {validation.errors > 0 ? <XCircle className="h-3.5 w-3.5 text-destructive" /> : <AlertTriangle className={cn('h-3.5 w-3.5', validation.warnings > 0 ? 'text-amber-500' : 'text-green-600')} />}
                  {validation.errors} errors, {validation.warnings} warnings
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-96">
                {validation.issues.length === 0
                  ? <p className="text-sm text-muted-foreground">No issues found.</p>
                  : issueList(validation.issues)}
              </PopoverContent>
            </Popover>

            <div className="flex items-center">
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={past.length === 0} onClick={undo} aria-label="Undo" data-testid="deck-undo">
                <Undo2 className="h-4 w-4" />
              </Button>
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={future.length === 0} onClick={redo} aria-label="Redo" data-testid="deck-redo">
                <Redo2 className="h-4 w-4" />
              </Button>
            </div>

            <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5" disabled={revision === 0} onClick={() => setHistoryOpen(true)} data-testid="deck-history">
              <History className="h-3.5 w-3.5" /> History
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5" asChild>
              <a href={doc.previewPath} target="_blank" rel="noopener noreferrer" data-testid="deck-open-preview">
                <ExternalLink className="h-3.5 w-3.5" /> Open preview
              </a>
            </Button>

            <div
              className="flex items-center gap-2 rounded-md border px-2 py-1"
              title={dirty || revision === 0 ? 'Save the deck before switching renderer' : undefined}
            >
              <Label htmlFor="deck-renderer-switch" className="text-xs">Use slides</Label>
              <Switch
                id="deck-renderer-switch"
                checked={renderer === 'slides'}
                disabled={switching || dirty || revision === 0}
                onCheckedChange={(checked) => void changeRenderer(checked ? 'slides' : 'legacy')}
                data-testid="deck-renderer-switch"
              />
            </div>

            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5"
              disabled={saving || (!dirty && revision !== 0)}
              onClick={() => void save()}
              data-testid="deck-save"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save
            </Button>
          </>
        )}
      </header>

      {conflict !== null && (
        <div className="flex flex-wrap items-center gap-2 border-b border-destructive/40 bg-destructive/10 px-3 py-2 text-sm" data-testid="deck-conflict">
          <span>
            Someone else saved this deck{conflict > 0 ? ` (now at revision ${conflict})` : ''}. Your changes were not saved.
          </span>
          <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => setConfirmReload(true)} data-testid="deck-reload">
            Reload latest
          </Button>
          <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => setConflict(null)}>Dismiss</Button>
        </div>
      )}

      {serverIssues && (
        <div className="space-y-1 border-b border-destructive/40 bg-destructive/10 px-3 py-2 text-sm" data-testid="deck-server-issues">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">{serverIssues.title}</span>
            <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => setServerIssues(null)}>Dismiss</Button>
          </div>
          {serverIssues.issues.length > 0 && issueList(serverIssues.issues.filter((issue) => issue.severity === 'error'))}
        </div>
      )}

      {loadError && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3" data-testid="deck-load-error">
          <p className="text-sm text-destructive">{loadError}</p>
          <Button type="button" variant="outline" onClick={() => void load()}>Try again</Button>
        </div>
      )}
      {!loadError && !doc && (
        <div className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      )}

      {doc && (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <aside className="max-h-48 shrink-0 border-b lg:max-h-none lg:w-64 lg:border-b-0 lg:border-r">
            <SlideList
              slides={deck.slides}
              selectedId={selected?.id ?? null}
              issues={issuesBySlide}
              onSelect={setSelectedId}
              onAdd={handleAddSlide}
              onDuplicate={handleDuplicate}
              onToggleHidden={handleToggleHidden}
              onDelete={handleDelete}
              onMove={(id, to) => apply((current) => moveSlide(current, id, to))}
            />
          </aside>

          <main className="flex min-h-[320px] min-w-0 flex-1 flex-col bg-muted/20">
            <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
              <div className="flex gap-1">
                <Button type="button" size="sm" className="h-7 gap-1" variant={device === 'phone' ? 'default' : 'outline'} onClick={() => setDevice('phone')} data-testid="preview-phone">
                  <Smartphone className="h-3.5 w-3.5" /> Phone
                </Button>
                <Button type="button" size="sm" className="h-7 gap-1" variant={device === 'laptop' ? 'default' : 'outline'} onClick={() => setDevice('laptop')} data-testid="preview-laptop">
                  <Laptop className="h-3.5 w-3.5" /> Laptop
                </Button>
              </div>
              <div className="flex gap-1">
                <Button type="button" size="sm" className="h-7" variant={lang === 'en' ? 'default' : 'outline'} onClick={() => setLang('en')} data-testid="preview-lang-en">EN</Button>
                <Button type="button" size="sm" className="h-7" variant={lang === 'pt' ? 'default' : 'outline'} onClick={() => setLang('pt')} data-testid="preview-lang-pt">PT</Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 p-2">
              {selected ? (
                <SlidePreview slide={selected} slides={deck.slides} lang={lang} device={device} siteSettings={siteSettings} />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                  This deck has no slides. Add one to start.
                </div>
              )}
            </div>
          </main>

          <aside className="flex min-h-0 shrink-0 flex-col overflow-hidden border-t lg:w-[26rem] lg:border-l lg:border-t-0" data-testid="deck-form-panel">
            {opError && (
              <div className="flex items-start gap-2 border-b border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive" data-testid="deck-op-error">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="flex-1">Not applied: {opError}</span>
                <button type="button" onClick={() => setOpError(null)} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {selected ? (
                <SlideForm
                  key={selected.id}
                  slide={selected}
                  onSlidePatch={handleSlidePatch}
                  onBlockPatch={handleBlockPatch}
                  onAddBlock={handleAddBlock}
                  onMoveBlock={(blockId, to) => {
                    const slideId = selected.id;
                    apply((current) => moveBlock(current, slideId, blockId, to));
                  }}
                  onRemoveBlock={(blockId) => {
                    const slideId = selected.id;
                    apply((current) => removeBlock(current, slideId, blockId));
                  }}
                />
              ) : (
                <p className="p-4 text-sm text-muted-foreground">Select or add a slide to edit it.</p>
              )}
            </div>
          </aside>
        </div>
      )}

      {doc && (
        <HistoryDrawer
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          documentType={documentType}
          documentId={documentId}
          currentRevision={revision}
          hasUnsavedChanges={dirty}
          siteSettings={siteSettings}
          onRestore={restore}
        />
      )}

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>Your edits to this deck have not been saved and will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="deck-close-cancel">Keep editing</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={onClose}
              data-testid="deck-close-discard"
            >
              Discard and close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmReload} onOpenChange={setConfirmReload}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reload the latest version?</AlertDialogTitle>
            <AlertDialogDescription>Your unsaved edits will be replaced by the saved deck.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void load()} data-testid="deck-reload-confirm">Reload</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );

  return createPortal(body, document.body);
}
