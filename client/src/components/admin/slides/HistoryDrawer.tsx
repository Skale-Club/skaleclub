import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { DeckSiteSettings } from '@/components/slides/DeckSlide';
import type { Deck } from '@shared/slides/schema';
import {
  fetchDeckRevision, listDeckRevisions, parseApiFailure,
  type DeckDocumentType, type DeckRevisionSummary,
} from './deckApi';
import { SlidePreview } from './SlidePreview';

interface HistoryDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentType: DeckDocumentType;
  documentId: string | number;
  currentRevision: number;
  hasUnsavedChanges: boolean;
  siteSettings: DeckSiteSettings | null | undefined;
  /** Resolves true when the restore succeeded. */
  onRestore: (revision: number) => Promise<boolean>;
}

function formatWhen(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function HistoryDrawer({
  open, onOpenChange, documentType, documentId, currentRevision, hasUnsavedChanges, siteSettings, onRestore,
}: HistoryDrawerProps) {
  const [revisions, setRevisions] = useState<DeckRevisionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [pickedDeck, setPickedDeck] = useState<Deck | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [loadingDeck, setLoadingDeck] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRevisions(null);
    setError(null);
    setPicked(null);
    setPickedDeck(null);
    listDeckRevisions(documentType, documentId)
      .then((list) => { if (!cancelled) setRevisions(list); })
      .catch((err) => { if (!cancelled) setError(parseApiFailure(err).message); });
    return () => { cancelled = true; };
  }, [open, documentType, documentId, currentRevision]);

  async function pick(revision: number) {
    setPicked(revision);
    setPickedDeck(null);
    setSlideIndex(0);
    setLoadingDeck(true);
    setError(null);
    try {
      const result = await fetchDeckRevision(documentType, documentId, revision);
      setPickedDeck(result.deck);
    } catch (err) {
      setError(parseApiFailure(err).message);
    } finally {
      setLoadingDeck(false);
    }
  }

  async function restore() {
    if (picked === null) return;
    setRestoring(true);
    try {
      if (await onRestore(picked)) onOpenChange(false);
    } finally {
      setRestoring(false);
    }
  }

  const slide = pickedDeck?.slides[slideIndex];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-3 sm:max-w-2xl" data-testid="history-drawer">
        <SheetHeader>
          <SheetTitle>Revision history</SheetTitle>
          <SheetDescription>Pick a revision to preview it. Restoring creates a new revision.</SheetDescription>
        </SheetHeader>
        {error && <p className="text-sm text-destructive" data-testid="history-error">{error}</p>}
        <div className="grid min-h-0 flex-1 grid-cols-[200px_1fr] gap-3">
          <div className="space-y-1 overflow-y-auto pr-1" data-testid="history-list">
            {revisions === null && !error && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            {revisions?.length === 0 && <p className="text-sm text-muted-foreground">No saved revisions yet.</p>}
            {revisions?.map((entry) => (
              <button
                key={entry.revision}
                type="button"
                onClick={() => void pick(entry.revision)}
                data-testid={`history-revision-${entry.revision}`}
                className={cn(
                  'w-full rounded-md border p-2 text-left text-xs transition-colors',
                  picked === entry.revision ? 'border-primary bg-primary/10' : 'hover:bg-muted',
                )}
              >
                <span className="font-semibold">
                  r{entry.revision}{entry.revision === currentRevision ? ' (current)' : ''}
                </span>
                <span className="block text-muted-foreground">{formatWhen(entry.createdAt)}</span>
                <span className="block truncate text-muted-foreground">
                  {entry.source}{entry.actor ? ` / ${entry.actor}` : ''}
                </span>
                {entry.summary && <span className="block truncate">{entry.summary}</span>}
              </button>
            ))}
          </div>
          <div className="flex min-h-0 flex-col gap-2">
            <div className="min-h-[260px] flex-1 rounded-lg border bg-muted/30">
              {loadingDeck && <div className="flex h-full items-center justify-center"><Loader2 className="h-5 w-5 animate-spin" /></div>}
              {!loadingDeck && slide && pickedDeck && (
                <SlidePreview slide={slide} slides={pickedDeck.slides} lang="en" device="laptop" siteSettings={siteSettings} />
              )}
              {!loadingDeck && !pickedDeck && (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Select a revision</div>
              )}
            </div>
            {pickedDeck && (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={slideIndex === 0} onClick={() => setSlideIndex((i) => i - 1)} aria-label="Previous slide" data-testid="history-prev">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  {pickedDeck.slides.length === 0 ? 'Empty deck' : `${slideIndex + 1} / ${pickedDeck.slides.length}`}
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={slideIndex >= pickedDeck.slides.length - 1} onClick={() => setSlideIndex((i) => i + 1)} aria-label="Next slide" data-testid="history-next">
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="gap-1"
                  disabled={restoring || picked === currentRevision}
                  onClick={() => void restore()}
                  data-testid="history-restore"
                >
                  {restoring ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                  Restore r{picked}
                </Button>
              </div>
            )}
            {hasUnsavedChanges && pickedDeck && (
              <p className="text-xs text-amber-600">Restoring discards your unsaved edits.</p>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
