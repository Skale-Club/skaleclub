import { apiRequest, HttpError } from '@/lib/queryClient';
import type { Deck } from '@shared/slides/schema';
import type { DeckValidation } from '@shared/slides/validate';

export type DeckDocumentType = 'estimate' | 'presentation';
export type DeckRenderer = 'legacy' | 'slides';

export interface DeckDocument {
  documentType: DeckDocumentType;
  documentId: string | number;
  title: string;
  slug: string;
  previewPath: string;
  deck: Deck;
  /** 0 means the legacy content was converted and nothing is saved yet. */
  revision: number;
  renderer: DeckRenderer;
  stored: boolean;
  validation: DeckValidation;
}

export interface DeckSaveResult {
  revision: number;
  renderer: DeckRenderer;
  deck: Deck;
  validation: DeckValidation;
}

export interface DeckRevisionSummary {
  revision: number;
  source: string;
  actor: string | null;
  summary: string | null;
  createdAt: string;
}

export interface ApiFailure {
  status: number;
  message: string;
  body: Record<string, unknown>;
}

/** apiRequest throws HttpError("<status>: <body text>"); recover status and JSON body. */
export function parseApiFailure(err: unknown): ApiFailure {
  if (err instanceof HttpError) {
    const text = err.message.replace(/^\d+:\s*/, '');
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        const body = parsed as Record<string, unknown>;
        return { status: err.status, message: typeof body.message === 'string' ? body.message : text, body };
      }
    } catch {
      // body was not JSON
    }
    return { status: err.status, message: text, body: {} };
  }
  return { status: 0, message: err instanceof Error ? err.message : 'Request failed', body: {} };
}

function base(type: DeckDocumentType, id: string | number): string {
  return `/api/decks/${type}/${encodeURIComponent(String(id))}`;
}

async function json<T>(promise: Promise<Response>): Promise<T> {
  return (await promise).json() as Promise<T>;
}

export function fetchDeckDocument(type: DeckDocumentType, id: string | number): Promise<DeckDocument> {
  return json<DeckDocument>(apiRequest('GET', base(type, id)));
}

export function saveDeck(
  type: DeckDocumentType,
  id: string | number,
  deck: Deck,
  baseRevision: number,
  summary?: string,
): Promise<DeckSaveResult> {
  return json<DeckSaveResult>(apiRequest('PUT', base(type, id), { deck, baseRevision, summary }));
}

export function listDeckRevisions(type: DeckDocumentType, id: string | number): Promise<DeckRevisionSummary[]> {
  return json<DeckRevisionSummary[]>(apiRequest('GET', `${base(type, id)}/revisions`));
}

export function fetchDeckRevision(
  type: DeckDocumentType,
  id: string | number,
  revision: number,
): Promise<{ revision: number; deck: Deck }> {
  return json<{ revision: number; deck: Deck }>(apiRequest('GET', `${base(type, id)}/revisions/${revision}`));
}

export function restoreDeckRevision(
  type: DeckDocumentType,
  id: string | number,
  revision: number,
  baseRevision: number,
): Promise<DeckSaveResult> {
  return json<DeckSaveResult>(apiRequest('POST', `${base(type, id)}/restore`, { revision, baseRevision }));
}

export function setDeckRenderer(
  type: DeckDocumentType,
  id: string | number,
  renderer: DeckRenderer,
): Promise<{ renderer: DeckRenderer }> {
  return json<{ renderer: DeckRenderer }>(apiRequest('PUT', `${base(type, id)}/renderer`, { renderer }));
}
