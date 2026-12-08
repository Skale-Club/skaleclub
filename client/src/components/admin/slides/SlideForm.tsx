import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SLIDE_KINDS, type Slide, type SlideKind } from '@shared/slides/schema';
import { BLOCK_TYPES, BlockForm } from './BlockForms';
import { ColorField, LocalizedField } from './fields';

interface SlideFormProps {
  slide: Slide;
  onSlidePatch: (patch: Record<string, unknown>) => void;
  onBlockPatch: (blockId: string, patch: Record<string, unknown>) => void;
  onAddBlock: (type: (typeof BLOCK_TYPES)[number]['type']) => void;
  onMoveBlock: (blockId: string, toIndex: number) => void;
  onRemoveBlock: (blockId: string) => void;
}

export function SlideForm({ slide, onSlidePatch, onBlockPatch, onAddBlock, onMoveBlock, onRemoveBlock }: SlideFormProps) {
  const style = slide.style ?? {};

  function patchStyle(key: 'align' | 'background' | 'textColor' | 'headingColor', value: string | undefined) {
    const next: Record<string, string> = { ...style };
    if (value) next[key] = value;
    else delete next[key];
    onSlidePatch({ style: Object.keys(next).length ? next : null });
  }

  return (
    <div className="space-y-5 p-4" data-testid="slide-form">
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Slide</h3>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Kind</Label>
          <Select value={slide.kind} onValueChange={(kind) => onSlidePatch({ kind: kind as SlideKind })}>
            <SelectTrigger className="h-8 text-sm" data-testid="slide-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SLIDE_KINDS.map((kind) => (
                <SelectItem key={kind} value={kind} className="capitalize">{kind}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <LocalizedField label="Kicker" value={slide.kicker} testId="slide-kicker" onChange={(kicker) => onSlidePatch({ kicker: kicker ?? null })} />
        <LocalizedField label="Title" value={slide.title} testId="slide-title" onChange={(title) => onSlidePatch({ title: title ?? null })} />
        <LocalizedField label="Subtitle" value={slide.subtitle} testId="slide-subtitle" onChange={(subtitle) => onSlidePatch({ subtitle: subtitle ?? null })} />
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Style</h3>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Alignment</Label>
          <Select value={style.align ?? 'default'} onValueChange={(value) => patchStyle('align', value === 'default' ? undefined : value)}>
            <SelectTrigger className="h-8 text-sm" data-testid="slide-align">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Default for this kind</SelectItem>
              <SelectItem value="left">Left</SelectItem>
              <SelectItem value="center">Center</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <ColorField label="Background" value={style.background} testId="slide-bg" onChange={(value) => patchStyle('background', value)} />
          <ColorField label="Text" value={style.textColor} testId="slide-text-color" onChange={(value) => patchStyle('textColor', value)} />
          <ColorField label="Heading" value={style.headingColor} testId="slide-heading-color" onChange={(value) => patchStyle('headingColor', value)} />
        </div>
      </section>

      <section className="space-y-1">
        <Label className="text-xs text-muted-foreground">Private note (never shown to clients)</Label>
        <Textarea
          value={slide.note ?? ''}
          onChange={(e) => onSlidePatch({ note: e.target.value || null })}
          className="min-h-[56px] text-sm"
          data-testid="slide-note"
        />
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Blocks ({slide.blocks.length})
          </h3>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-7 gap-1" disabled={slide.blocks.length >= 12} data-testid="block-add">
                <Plus className="h-3.5 w-3.5" /> Add block
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {BLOCK_TYPES.map((entry) => (
                <DropdownMenuItem key={entry.type} onSelect={() => onAddBlock(entry.type)} data-testid={`block-add-${entry.type}`}>
                  {entry.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {slide.blocks.length === 0 && (
          <p className="text-sm text-muted-foreground">No blocks yet. Add one to fill the slide body.</p>
        )}
        {slide.blocks.map((block, index) => (
          <div key={block.id} className="space-y-3 rounded-lg border bg-card p-3" data-testid={`block-card-${block.id}`}>
            <div className="flex items-center justify-between gap-2">
              <Badge variant="secondary" className="capitalize">{block.type}</Badge>
              <div className="flex items-center">
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={index === 0} aria-label="Move block up" onClick={() => onMoveBlock(block.id, index - 1)} data-testid={`block-${block.id}-move-up`}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={index >= slide.blocks.length - 1} aria-label="Move block down" onClick={() => onMoveBlock(block.id, index + 1)} data-testid={`block-${block.id}-move-down`}>
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-destructive" aria-label="Delete block" onClick={() => onRemoveBlock(block.id)} data-testid={`block-${block.id}-delete`}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <BlockForm block={block} patch={(patch) => onBlockPatch(block.id, patch)} />
          </div>
        ))}
      </section>
    </div>
  );
}
