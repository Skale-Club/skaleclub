import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ESTIMATE_COMPARISON_MAX_ROWS, type EstimateComparison, type EstimateReference } from '@shared/schema/estimates';

export function emptyEstimateComparison(): EstimateComparison {
  return { columns: [{ label: '', price: '' }, { label: '', price: '' }], rows: [{ label: '', values: ['', ''] }] };
}

function replaceOption<T>(pair: [T, T], option: 0 | 1, value: T): [T, T] {
  return option === 0 ? [value, pair[1]] : [pair[0], value];
}

const options = [0, 1] as const;

export function EstimateReferenceFields({ value, onChange }: {
  value?: EstimateReference;
  onChange: (value: EstimateReference | undefined) => void;
}) {
  if (!value) {
    return <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => onChange({ title: '', url: '' })}>Add website reference</Button>;
  }
  return (
    <fieldset className="min-w-0 space-y-3 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">Website reference</legend>
      <label className="block space-y-1 text-xs font-medium">
        <span>Website URL</span>
        <Input value={value.url} maxLength={2048} inputMode="url" placeholder="https://example.com" onChange={(e) => onChange({ ...value, url: e.target.value })} />
      </label>
      <label className="block space-y-1 text-xs font-medium">
        <span>Reference title</span>
        <Input value={value.title} maxLength={140} onChange={(e) => onChange({ ...value, title: e.target.value })} />
      </label>
      <label className="block space-y-1 text-xs font-medium">
        <span>Thumbnail URL (optional)</span>
        <Input value={value.thumbnailUrl ?? ''} maxLength={2048} inputMode="url" onChange={(e) => onChange({ ...value, thumbnailUrl: e.target.value || undefined })} />
      </label>
      <label className="block space-y-1 text-xs font-medium">
        <span>Reference caption (optional)</span>
        <Textarea rows={2} value={value.caption ?? ''} maxLength={320} onChange={(e) => onChange({ ...value, caption: e.target.value || undefined })} />
      </label>
      <details className="space-y-2 text-xs">
        <summary className="cursor-pointer font-medium">Portuguese copy</summary>
        <label className="block space-y-1">
          <span>Reference title (PT)</span>
          <Input value={value.titlePt ?? ''} maxLength={140} onChange={(e) => onChange({ ...value, titlePt: e.target.value || undefined })} />
        </label>
        <label className="block space-y-1">
          <span>Reference caption (PT)</span>
          <Textarea rows={2} value={value.captionPt ?? ''} maxLength={320} onChange={(e) => onChange({ ...value, captionPt: e.target.value || undefined })} />
        </label>
      </details>
      <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => onChange(undefined)}>Remove website reference</Button>
    </fieldset>
  );
}

export function EstimateComparisonFields({ value, onChange }: {
  value?: EstimateComparison;
  onChange: (value: EstimateComparison | undefined) => void;
}) {
  if (!value) {
    return <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => onChange(emptyEstimateComparison())}>Add comparison</Button>;
  }

  const updateColumn = (option: 0 | 1, patch: Partial<EstimateComparison['columns'][number]>) => {
    onChange({ ...value, columns: replaceOption(value.columns, option, { ...value.columns[option], ...patch }) });
  };
  const updateRow = (index: number, patch: Partial<EstimateComparison['rows'][number]>) => {
    onChange({ ...value, rows: value.rows.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row) });
  };

  return (
    <fieldset className="min-w-0 space-y-3 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">Comparison</legend>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {options.map((option) => (
          <div key={option} className="min-w-0 space-y-2">
            <label className="block space-y-1 text-xs font-medium">
              <span>Option {option + 1} name</span>
              <Input value={value.columns[option].label} maxLength={100} onChange={(e) => updateColumn(option, { label: e.target.value })} />
            </label>
            <label className="block space-y-1 text-xs font-medium">
              <span>Option {option + 1} price</span>
              <Input value={value.columns[option].price} maxLength={100} onChange={(e) => updateColumn(option, { price: e.target.value })} />
            </label>
            <details className="space-y-2 text-xs">
              <summary className="cursor-pointer font-medium">Option {option + 1} Portuguese copy</summary>
              <label className="block space-y-1"><span>Option {option + 1} name (PT)</span><Input value={value.columns[option].labelPt ?? ''} maxLength={100} onChange={(e) => updateColumn(option, { labelPt: e.target.value || undefined })} /></label>
              <label className="block space-y-1"><span>Option {option + 1} price (PT)</span><Input value={value.columns[option].pricePt ?? ''} maxLength={100} onChange={(e) => updateColumn(option, { pricePt: e.target.value || undefined })} /></label>
            </details>
          </div>
        ))}
      </div>
      {value.rows.map((row, index) => (
        <div key={index} className="space-y-2 border-t pt-3">
          <div className="flex items-end gap-2">
            <label className="min-w-0 flex-1 space-y-1 text-xs font-medium">
              <span>Row {index + 1} scope</span>
              <Input value={row.label} maxLength={100} onChange={(e) => updateRow(index, { label: e.target.value })} />
            </label>
            <Button type="button" variant="ghost" size="sm" aria-label={`Remove comparison row ${index + 1}`} disabled={value.rows.length === 1}
              onClick={() => onChange({ ...value, rows: value.rows.filter((_, rowIndex) => rowIndex !== index) })}>Remove</Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {options.map((option) => (
              <label key={option} className="min-w-0 space-y-1 text-xs font-medium">
                <span>Row {index + 1} option {option + 1} details</span>
                <Textarea aria-label={`Row ${index + 1} option ${option + 1} details`} rows={2} value={row.values[option]} maxLength={220} onChange={(e) => updateRow(index, { values: replaceOption(row.values, option, e.target.value) })} />
              </label>
            ))}
          </div>
          <details className="space-y-2 text-xs">
            <summary className="cursor-pointer font-medium">Row {index + 1} Portuguese copy</summary>
            <label className="block space-y-1"><span>Row {index + 1} scope (PT)</span><Input value={row.labelPt ?? ''} maxLength={100} onChange={(e) => updateRow(index, { labelPt: e.target.value || undefined })} /></label>
            <div className="grid gap-2 sm:grid-cols-2">
              {options.map((option) => (
                <label key={option} className="min-w-0 space-y-1">
                  <span>Row {index + 1} option {option + 1} details (PT)</span>
                  <Textarea aria-label={`Row ${index + 1} option ${option + 1} details (PT)`} rows={2} value={row.valuesPt?.[option] ?? ''} maxLength={220} onChange={(e) => {
                    const values = replaceOption(row.valuesPt ?? ['', ''], option, e.target.value);
                    updateRow(index, { valuesPt: values.some(Boolean) ? values : undefined });
                  }} />
                </label>
              ))}
            </div>
          </details>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={value.rows.length >= ESTIMATE_COMPARISON_MAX_ROWS}
          onClick={() => onChange({ ...value, rows: [...value.rows, { label: '', values: ['', ''] }] })}>Add comparison row</Button>
        <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => onChange(undefined)}>Remove comparison</Button>
      </div>
    </fieldset>
  );
}
