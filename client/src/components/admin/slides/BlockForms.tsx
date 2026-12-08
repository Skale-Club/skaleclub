import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  COMPARISON_MAX_COLUMNS,
  COMPARISON_MAX_ROWS,
  COMPARISON_MIN_COLUMNS,
  IMAGE_FITS,
  IMAGE_POSITIONS,
  PRICE_PLACEMENTS,
  type LocalizedText,
  type SlideBlock,
} from '@shared/slides/schema';
import { LocalizedField, UrlField } from './fields';

export type BlockPatch = (patch: Record<string, unknown>) => void;

type BlockOf<T extends SlideBlock['type']> = Extract<SlideBlock, { type: T }>;

interface FormProps<T extends SlideBlock['type']> {
  block: BlockOf<T>;
  patch: BlockPatch;
}

export const BLOCK_TYPES: { type: SlideBlock['type']; label: string }[] = [
  { type: 'text', label: 'Text' },
  { type: 'bullets', label: 'Bullets' },
  { type: 'price', label: 'Price' },
  { type: 'image', label: 'Image' },
  { type: 'video', label: 'Video' },
  { type: 'reference', label: 'Reference' },
  { type: 'comparison', label: 'Comparison' },
  { type: 'stats', label: 'Stats' },
  { type: 'quote', label: 'Quote' },
  { type: 'button', label: 'Button' },
];

/** Starting content for each block type, valid against the schema. */
export function newBlockDraft(type: SlideBlock['type']): Record<string, unknown> {
  switch (type) {
    case 'text':
      return { type, text: { en: 'New text' } };
    case 'bullets':
      return { type, items: [{ en: 'First point' }] };
    case 'price':
      return { type, amount: { en: '$0' }, placement: 'headline' };
    case 'image':
      return {
        type,
        src: 'https://placehold.co/1200x800?text=Image',
        alt: { en: 'Image' },
        position: 'right',
        fit: 'cover',
      };
    case 'video':
      return { type, src: 'https://example.com/video.mp4', position: 'background' };
    case 'reference':
      return { type, url: 'https://example.com', title: { en: 'Reference' } };
    case 'comparison':
      return {
        type,
        columns: [{ label: { en: 'Option A' } }, { label: { en: 'Option B' } }],
        rows: [{ label: { en: 'Feature' }, values: [{ en: '-' }, { en: '-' }] }],
        priceRow: 'bottom',
      };
    case 'stats':
      return { type, items: [{ value: { en: '100%' }, label: { en: 'Label' } }] };
    case 'quote':
      return { type, text: { en: 'Quote' } };
    case 'button':
      return { type, label: { en: 'Open' }, href: 'https://example.com' };
  }
}

function SelectField({
  label,
  value,
  options,
  onChange,
  testId,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  testId: string;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-8 text-sm" data-testid={testId}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function RowButtons({
  index,
  length,
  onMove,
  onRemove,
  removeDisabled,
  testId,
}: {
  index: number;
  length: number;
  onMove: (to: number) => void;
  onRemove: () => void;
  removeDisabled?: boolean;
  testId: string;
}) {
  return (
    <div className="flex shrink-0 items-center">
      <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={index === 0} aria-label="Move up" onClick={() => onMove(index - 1)} data-testid={`${testId}-up`}>
        <ArrowUp className="h-3.5 w-3.5" />
      </Button>
      <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={index >= length - 1} aria-label="Move down" onClick={() => onMove(index + 1)} data-testid={`${testId}-down`}>
        <ArrowDown className="h-3.5 w-3.5" />
      </Button>
      <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-destructive" disabled={removeDisabled} aria-label="Remove" onClick={onRemove} data-testid={`${testId}-remove`}>
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

function moveItem<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(Math.min(Math.max(to, 0), next.length), 0, item);
  return next;
}

function replaceAt<T>(items: T[], index: number, value: T): T[] {
  return items.map((item, i) => (i === index ? value : item));
}

// ─── Per-type forms ─────────────────────────────────────────────────────────

function TextForm({ block, patch }: FormProps<'text'>) {
  return (
    <LocalizedField
      label="Text (supports **bold**, *italic*, [label](https://...))"
      value={block.text}
      required
      multiline
      testId={`block-${block.id}-text`}
      onChange={(text) => text && patch({ text })}
    />
  );
}

function BulletsForm({ block, patch }: FormProps<'bullets'>) {
  const items = block.items;
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={index} className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <LocalizedField
              label={`Bullet ${index + 1}`}
              value={item}
              required
              testId={`block-${block.id}-bullet-${index}`}
              onChange={(value) => value && patch({ items: replaceAt(items, index, value) })}
            />
          </div>
          <div className="pt-5">
            <RowButtons
              index={index}
              length={items.length}
              testId={`block-${block.id}-bullet-${index}`}
              removeDisabled={items.length <= 1}
              onMove={(to) => patch({ items: moveItem(items, index, to) })}
              onRemove={() => patch({ items: items.filter((_, i) => i !== index) })}
            />
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-7 gap-1"
        disabled={items.length >= 12}
        onClick={() => patch({ items: [...items, { en: 'New point' }] })}
        data-testid={`block-${block.id}-bullet-add`}
      >
        <Plus className="h-3.5 w-3.5" /> Add bullet
      </Button>
    </div>
  );
}

function PriceForm({ block, patch }: FormProps<'price'>) {
  return (
    <div className="space-y-2">
      <LocalizedField label="Amount" value={block.amount} required testId={`block-${block.id}-amount`} onChange={(amount) => amount && patch({ amount })} />
      <LocalizedField label="Note" value={block.note} testId={`block-${block.id}-note`} onChange={(note) => patch({ note: note ?? null })} />
      <SelectField
        label="Placement"
        value={block.placement}
        options={PRICE_PLACEMENTS.map((value) => ({ value, label: value }))}
        onChange={(placement) => patch({ placement })}
        testId={`block-${block.id}-placement`}
      />
    </div>
  );
}

function PositionIcon({ position }: { position: (typeof IMAGE_POSITIONS)[number] }) {
  const area: Record<typeof position, string> = {
    left: 'left-0 top-0 h-full w-1/2',
    right: 'right-0 top-0 h-full w-1/2',
    top: 'left-0 top-0 h-1/2 w-full',
    bottom: 'bottom-0 left-0 h-1/2 w-full',
    background: 'inset-0 opacity-40',
    full: 'inset-0',
  };
  return (
    <span className="relative block h-5 w-8 overflow-hidden rounded-sm border border-current">
      <span className={cn('absolute bg-current', area[position])} />
    </span>
  );
}

function ImageForm({ block, patch }: FormProps<'image'>) {
  const focus = block.focus ?? { x: 50, y: 50 };
  return (
    <div className="space-y-2">
      <UrlField label="Image" kind="media" uploadable required value={block.src} testId={`block-${block.id}-src`} onChange={(src) => src && patch({ src })} />
      <LocalizedField label="Alt text" value={block.alt} required testId={`block-${block.id}-alt`} onChange={(alt) => alt && patch({ alt })} />
      <LocalizedField label="Caption" value={block.caption} testId={`block-${block.id}-caption`} onChange={(caption) => patch({ caption: caption ?? null })} />
      <UrlField label="Link (optional)" kind="link" value={block.href} testId={`block-${block.id}-href`} onChange={(href) => patch({ href: href ?? null })} />
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">Position</Label>
        <div className="grid grid-cols-3 gap-1.5">
          {IMAGE_POSITIONS.map((position) => (
            <button
              key={position}
              type="button"
              onClick={() => patch({ position })}
              aria-pressed={block.position === position}
              data-testid={`block-${block.id}-position-${position}`}
              className={cn(
                'flex flex-col items-center gap-1 rounded-md border p-1.5 text-[11px] capitalize transition-colors',
                block.position === position ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted',
              )}
            >
              <PositionIcon position={position} />
              {position}
            </button>
          ))}
        </div>
      </div>
      <SelectField
        label="Fit"
        value={block.fit}
        options={IMAGE_FITS.map((value) => ({ value, label: value }))}
        onChange={(fit) => patch({ fit })}
        testId={`block-${block.id}-fit`}
      />
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">Focus X ({Math.round(focus.x)}%)</Label>
        <Slider min={0} max={100} step={1} value={[focus.x]} onValueChange={([x]) => patch({ focus: { x, y: focus.y } })} data-testid={`block-${block.id}-focus-x`} />
        <Label className="text-xs text-muted-foreground">Focus Y ({Math.round(focus.y)}%)</Label>
        <Slider min={0} max={100} step={1} value={[focus.y]} onValueChange={([y]) => patch({ focus: { x: focus.x, y } })} data-testid={`block-${block.id}-focus-y`} />
        {block.focus && (
          <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => patch({ focus: null })} data-testid={`block-${block.id}-focus-reset`}>
            Reset focus
          </Button>
        )}
      </div>
    </div>
  );
}

function VideoForm({ block, patch }: FormProps<'video'>) {
  return (
    <div className="space-y-2">
      <UrlField label="Video URL" kind="media" required value={block.src} testId={`block-${block.id}-src`} onChange={(src) => src && patch({ src })} />
      <SelectField
        label="Position"
        value={block.position}
        options={[{ value: 'background', label: 'background' }, { value: 'full', label: 'full' }]}
        onChange={(position) => patch({ position })}
        testId={`block-${block.id}-position`}
      />
    </div>
  );
}

function ReferenceForm({ block, patch }: FormProps<'reference'>) {
  return (
    <div className="space-y-2">
      <UrlField label="URL" kind="link" required value={block.url} testId={`block-${block.id}-url`} onChange={(url) => url && patch({ url })} />
      <LocalizedField label="Title" value={block.title} required testId={`block-${block.id}-title`} onChange={(title) => title && patch({ title })} />
      <LocalizedField label="Caption" value={block.caption} testId={`block-${block.id}-caption`} onChange={(caption) => patch({ caption: caption ?? null })} />
      <UrlField label="Thumbnail (optional)" kind="media" uploadable value={block.thumbnailUrl} testId={`block-${block.id}-thumb`} onChange={(thumbnailUrl) => patch({ thumbnailUrl: thumbnailUrl ?? null })} />
    </div>
  );
}

function ComparisonForm({ block, patch }: FormProps<'comparison'>) {
  const { columns, rows } = block;
  const testId = `block-${block.id}`;
  return (
    <div className="space-y-3">
      <SelectField
        label="Price row"
        value={block.priceRow}
        options={[{ value: 'bottom', label: 'bottom' }, { value: 'top', label: 'top' }, { value: 'none', label: 'none' }]}
        onChange={(priceRow) => patch({ priceRow })}
        testId={`${testId}-pricerow`}
      />
      <div className="space-y-2">
        <Label className="text-xs font-semibold">Columns ({columns.length})</Label>
        {columns.map((column, index) => (
          <div key={index} className="space-y-1 rounded-md border p-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Column {index + 1}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-destructive"
                disabled={columns.length <= COMPARISON_MIN_COLUMNS}
                aria-label="Remove column"
                data-testid={`${testId}-col-${index}-remove`}
                onClick={() => patch({
                  columns: columns.filter((_, i) => i !== index),
                  rows: rows.map((row) => ({ ...row, values: row.values.filter((_, i) => i !== index) })),
                })}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
            <LocalizedField label="Label" value={column.label} required testId={`${testId}-col-${index}-label`} onChange={(label) => label && patch({ columns: replaceAt(columns, index, { ...column, label }) })} />
            <LocalizedField label="Price" value={column.price} testId={`${testId}-col-${index}-price`} onChange={(price) => {
              const nextColumn = { ...column };
              if (price) nextColumn.price = price;
              else delete nextColumn.price;
              patch({ columns: replaceAt(columns, index, nextColumn) });
            }} />
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1"
          disabled={columns.length >= COMPARISON_MAX_COLUMNS}
          data-testid={`${testId}-col-add`}
          onClick={() => patch({
            columns: [...columns, { label: { en: `Option ${columns.length + 1}` } }],
            rows: rows.map((row) => ({ ...row, values: [...row.values, { en: '-' }] })),
          })}
        >
          <Plus className="h-3.5 w-3.5" /> Add column
        </Button>
      </div>
      <div className="space-y-2">
        <Label className="text-xs font-semibold">Rows ({rows.length})</Label>
        {rows.map((row, rowIndex) => (
          <div key={rowIndex} className="space-y-1 rounded-md border p-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Row {rowIndex + 1}</span>
              <RowButtons
                index={rowIndex}
                length={rows.length}
                testId={`${testId}-row-${rowIndex}`}
                removeDisabled={rows.length <= 1}
                onMove={(to) => patch({ rows: moveItem(rows, rowIndex, to) })}
                onRemove={() => patch({ rows: rows.filter((_, i) => i !== rowIndex) })}
              />
            </div>
            <LocalizedField label="Row label" value={row.label} required testId={`${testId}-row-${rowIndex}-label`} onChange={(label) => label && patch({ rows: replaceAt(rows, rowIndex, { ...row, label }) })} />
            {row.values.map((value, colIndex) => (
              <LocalizedField
                key={colIndex}
                label={`Value: ${columns[colIndex]?.label.en ?? `column ${colIndex + 1}`}`}
                value={value}
                required
                testId={`${testId}-row-${rowIndex}-value-${colIndex}`}
                onChange={(next) => next && patch({ rows: replaceAt(rows, rowIndex, { ...row, values: replaceAt<LocalizedText>(row.values, colIndex, next) }) })}
              />
            ))}
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1"
          disabled={rows.length >= COMPARISON_MAX_ROWS}
          data-testid={`${testId}-row-add`}
          onClick={() => patch({ rows: [...rows, { label: { en: 'New row' }, values: columns.map(() => ({ en: '-' })) }] })}
        >
          <Plus className="h-3.5 w-3.5" /> Add row
        </Button>
      </div>
    </div>
  );
}

function StatsForm({ block, patch }: FormProps<'stats'>) {
  const items = block.items;
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={index} className="space-y-1 rounded-md border p-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Stat {index + 1}</span>
            <RowButtons
              index={index}
              length={items.length}
              testId={`block-${block.id}-stat-${index}`}
              removeDisabled={items.length <= 1}
              onMove={(to) => patch({ items: moveItem(items, index, to) })}
              onRemove={() => patch({ items: items.filter((_, i) => i !== index) })}
            />
          </div>
          <LocalizedField label="Value" value={item.value} required testId={`block-${block.id}-stat-${index}-value`} onChange={(value) => value && patch({ items: replaceAt(items, index, { ...item, value }) })} />
          <LocalizedField label="Label" value={item.label} required testId={`block-${block.id}-stat-${index}-label`} onChange={(label) => label && patch({ items: replaceAt(items, index, { ...item, label }) })} />
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-7 gap-1"
        disabled={items.length >= 6}
        data-testid={`block-${block.id}-stat-add`}
        onClick={() => patch({ items: [...items, { value: { en: '0' }, label: { en: 'Label' } }] })}
      >
        <Plus className="h-3.5 w-3.5" /> Add stat
      </Button>
    </div>
  );
}

function QuoteForm({ block, patch }: FormProps<'quote'>) {
  return (
    <div className="space-y-2">
      <LocalizedField label="Quote" value={block.text} required multiline testId={`block-${block.id}-text`} onChange={(text) => text && patch({ text })} />
      <LocalizedField label="Attribution" value={block.attribution} testId={`block-${block.id}-attribution`} onChange={(attribution) => patch({ attribution: attribution ?? null })} />
    </div>
  );
}

function ButtonForm({ block, patch }: FormProps<'button'>) {
  return (
    <div className="space-y-2">
      <LocalizedField label="Label" value={block.label} required testId={`block-${block.id}-label`} onChange={(label) => label && patch({ label })} />
      <UrlField label="Link" kind="link" required value={block.href} testId={`block-${block.id}-href`} onChange={(href) => href && patch({ href })} />
    </div>
  );
}

export function BlockForm({ block, patch }: { block: SlideBlock; patch: BlockPatch }) {
  switch (block.type) {
    case 'text': return <TextForm block={block} patch={patch} />;
    case 'bullets': return <BulletsForm block={block} patch={patch} />;
    case 'price': return <PriceForm block={block} patch={patch} />;
    case 'image': return <ImageForm block={block} patch={patch} />;
    case 'video': return <VideoForm block={block} patch={patch} />;
    case 'reference': return <ReferenceForm block={block} patch={patch} />;
    case 'comparison': return <ComparisonForm block={block} patch={patch} />;
    case 'stats': return <StatsForm block={block} patch={patch} />;
    case 'quote': return <QuoteForm block={block} patch={patch} />;
    case 'button': return <ButtonForm block={block} patch={patch} />;
  }
}
