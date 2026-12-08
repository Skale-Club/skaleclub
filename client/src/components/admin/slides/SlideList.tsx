import { useState } from 'react';
import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Copy, Eye, EyeOff, GripVertical, Plus, Trash2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { SLIDE_KINDS, localize, type Slide, type SlideKind } from '@shared/slides/schema';

export interface SlideIssueCount {
  errors: number;
  warnings: number;
}

interface SlideListProps {
  slides: Slide[];
  selectedId: string | null;
  issues: Record<string, SlideIssueCount>;
  onSelect: (id: string) => void;
  onAdd: (kind: SlideKind) => void;
  onDuplicate: (id: string) => void;
  onToggleHidden: (id: string) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, toIndex: number) => void;
}

function slideName(slide: Slide): string {
  return localize(slide.title, 'en') || localize(slide.kicker, 'en') || `Untitled ${slide.kind}`;
}

function SortableSlideRow({
  slide, index, selected, issue, onSelect, onDuplicate, onToggleHidden, onRequestDelete,
}: {
  slide: Slide;
  index: number;
  selected: boolean;
  issue: SlideIssueCount | undefined;
  onSelect: () => void;
  onDuplicate: () => void;
  onToggleHidden: () => void;
  onRequestDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: slide.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 50 : undefined,
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid={`slide-row-${slide.id}`}
      className={cn(
        'group rounded-lg border bg-card transition-colors',
        selected ? 'border-primary ring-1 ring-primary' : 'hover:border-primary/40',
        slide.hidden && 'opacity-60',
      )}
    >
      <div className="flex items-stretch">
        <button
          {...attributes}
          {...listeners}
          type="button"
          aria-label="Drag to reorder"
          data-testid={`slide-drag-${slide.id}`}
          className="flex w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-l-lg hover:bg-muted"
        >
          <GripVertical className="h-4 w-4 text-muted-foreground" />
        </button>
        <button
          type="button"
          onClick={onSelect}
          data-testid={`slide-select-${slide.id}`}
          className="min-w-0 flex-1 space-y-1 p-2 text-left"
        >
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono text-muted-foreground">{index + 1}</span>
            <Badge variant="secondary" className="px-1.5 py-0 text-[10px] capitalize">{slide.kind}</Badge>
            {slide.hidden && <EyeOff className="h-3 w-3 text-muted-foreground" aria-label="Hidden" />}
            {issue && issue.errors > 0 && (
              <Badge variant="destructive" className="px-1.5 py-0 text-[10px]" data-testid={`slide-errors-${slide.id}`}>{issue.errors}</Badge>
            )}
            {issue && issue.warnings > 0 && (
              <Badge variant="outline" className="border-amber-500 px-1.5 py-0 text-[10px] text-amber-600" data-testid={`slide-warnings-${slide.id}`}>{issue.warnings}</Badge>
            )}
          </div>
          <p className="truncate text-sm font-medium">{slideName(slide)}</p>
        </button>
      </div>
      <div className="flex justify-end gap-0.5 border-t px-1 py-0.5">
        <Button type="button" variant="ghost" size="icon" className="h-6 w-6" aria-label="Duplicate slide" title="Duplicate" onClick={onDuplicate} data-testid={`slide-duplicate-${slide.id}`}>
          <Copy className="h-3 w-3" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="h-6 w-6" aria-label={slide.hidden ? 'Show slide' : 'Hide slide'} title={slide.hidden ? 'Show' : 'Hide'} onClick={onToggleHidden} data-testid={`slide-hide-${slide.id}`}>
          {slide.hidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
        </Button>
        <Button type="button" variant="ghost" size="icon" className="h-6 w-6 text-destructive" aria-label="Delete slide" title="Delete" onClick={onRequestDelete} data-testid={`slide-delete-${slide.id}`}>
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}

export function SlideList({
  slides, selectedId, issues, onSelect, onAdd, onDuplicate, onToggleHidden, onDelete, onMove,
}: SlideListProps) {
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const toIndex = slides.findIndex((slide) => slide.id === over.id);
    if (toIndex >= 0) onMove(String(active.id), toIndex);
  }

  const deleting = slides.find((slide) => slide.id === deleteId);

  return (
    <div className="flex h-full flex-col" data-testid="slide-list">
      <div className="flex items-center justify-between border-b p-3">
        <span className="text-sm font-semibold">Slides ({slides.length})</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" className="h-7 gap-1" disabled={slides.length >= 60} data-testid="slide-add">
              <Plus className="h-3.5 w-3.5" /> Add
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {SLIDE_KINDS.map((kind) => (
              <DropdownMenuItem key={kind} onSelect={() => onAdd(kind)} className="capitalize" data-testid={`slide-add-${kind}`}>
                {kind}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-2">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={slides.map((slide) => slide.id)} strategy={verticalListSortingStrategy}>
            {slides.map((slide, index) => (
              <SortableSlideRow
                key={slide.id}
                slide={slide}
                index={index}
                selected={slide.id === selectedId}
                issue={issues[slide.id]}
                onSelect={() => onSelect(slide.id)}
                onDuplicate={() => onDuplicate(slide.id)}
                onToggleHidden={() => onToggleHidden(slide.id)}
                onRequestDelete={() => setDeleteId(slide.id)}
              />
            ))}
          </SortableContext>
        </DndContext>
        {slides.length === 0 && <p className="p-2 text-sm text-muted-foreground">No slides yet. Use Add to create one.</p>}
      </div>

      <AlertDialog open={deleting !== undefined} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this slide?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? `"${slideName(deleting)}" and its blocks will be removed. You can undo until you save.` : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="slide-delete-cancel">Cancel</AlertDialogCancel>
            <AlertDialogAction
              data-testid="slide-delete-confirm"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteId) onDelete(deleteId);
                setDeleteId(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
