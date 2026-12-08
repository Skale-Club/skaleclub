import { useEffect, useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { uploadFileToServer } from '../shared/utils';
import { makeText, parseMediaUrl, parseSlideLink, type LocalizedText } from '@shared/slides/schema';

function sameText(a: LocalizedText | undefined, b: LocalizedText | undefined): boolean {
  return (a?.en ?? '') === (b?.en ?? '') && (a?.pt ?? '') === (b?.pt ?? '');
}

interface LocalizedFieldProps {
  label: string;
  value: LocalizedText | undefined;
  /** Called with a valid value, or undefined when an optional field is cleared. */
  onChange: (value: LocalizedText | undefined) => void;
  required?: boolean;
  multiline?: boolean;
  testId: string;
}

/** English and Portuguese inputs side by side. Keeps its own draft so invalid states never reach the deck. */
export function LocalizedField({ label, value, onChange, required, multiline, testId }: LocalizedFieldProps) {
  const [en, setEn] = useState(value?.en ?? '');
  const [pt, setPt] = useState(value?.pt ?? '');
  const [error, setError] = useState<string | null>(null);
  const committed = useRef(value);

  useEffect(() => {
    if (!sameText(value, committed.current)) {
      committed.current = value;
      setEn(value?.en ?? '');
      setPt(value?.pt ?? '');
      setError(null);
    }
  }, [value]);

  function edit(nextEn: string, nextPt: string) {
    setEn(nextEn);
    setPt(nextPt);
    if (!nextEn.trim()) {
      if (nextPt.trim()) {
        setError('English text is required when Portuguese is set');
        return;
      }
      if (required) {
        setError('Required');
        return;
      }
      setError(null);
      committed.current = undefined;
      onChange(undefined);
      return;
    }
    setError(null);
    const next = makeText(nextEn, nextPt);
    committed.current = next;
    onChange(next);
  }

  const renderControl = (
    current: string,
    onText: (text: string) => void,
    suffix: 'en' | 'pt',
    placeholder?: string,
  ) => multiline ? (
    <Textarea
      value={current}
      onChange={(e) => onText(e.target.value)}
      placeholder={placeholder}
      className="min-h-[64px] text-sm"
      data-testid={`${testId}-${suffix}`}
      aria-invalid={suffix === 'en' && error ? true : undefined}
    />
  ) : (
    <Input
      value={current}
      onChange={(e) => onText(e.target.value)}
      placeholder={placeholder}
      className="h-8 text-sm"
      data-testid={`${testId}-${suffix}`}
      aria-invalid={suffix === 'en' && error ? true : undefined}
    />
  );
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">EN</span>
          {renderControl(en, (text) => edit(text, pt), 'en')}
        </div>
        <div className="space-y-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">PT</span>
          {renderControl(pt, (text) => edit(en, text), 'pt', en ? 'Falls back to EN' : '')}
        </div>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

interface UrlFieldProps {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  required?: boolean;
  /** 'media' accepts http(s) only; 'link' also accepts mailto and tel. */
  kind: 'media' | 'link';
  uploadable?: boolean;
  testId: string;
}

export function UrlField({ label, value, onChange, required, kind, uploadable, testId }: UrlFieldProps) {
  const { toast } = useToast();
  const [text, setText] = useState(value ?? '');
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const committed = useRef(value);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (value !== committed.current) {
      committed.current = value;
      setText(value ?? '');
      setError(null);
    }
  }, [value]);

  function edit(next: string) {
    setText(next);
    const trimmed = next.trim();
    if (!trimmed) {
      if (required) {
        setError('Required');
        return;
      }
      setError(null);
      committed.current = undefined;
      onChange(undefined);
      return;
    }
    const parsed = kind === 'media' ? parseMediaUrl(trimmed) : parseSlideLink(trimmed);
    if (!parsed) {
      setError(kind === 'media' ? 'Use an absolute http(s) URL' : 'Use an absolute http(s), mailto: or tel: link');
      return;
    }
    setError(null);
    committed.current = parsed;
    onChange(parsed);
  }

  async function upload(file: File) {
    setUploading(true);
    try {
      const path = await uploadFileToServer(file);
      const absolute = /^https?:/i.test(path) ? path : `${window.location.origin}${path.startsWith('/') ? '' : '/'}${path}`;
      edit(absolute);
    } catch (err) {
      toast({
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Could not upload the image',
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(e) => edit(e.target.value)}
          placeholder="https://"
          className="h-8 text-sm"
          data-testid={testId}
          aria-invalid={error ? true : undefined}
        />
        {uploadable && (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              data-testid={`${testId}-file`}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(file);
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 shrink-0 gap-1"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              data-testid={`${testId}-upload`}
            >
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              Upload
            </Button>
          </>
        )}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

const HEX = /^#[0-9a-f]{3,8}$/i;

export function ColorField({
  label,
  value,
  onChange,
  testId,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  testId: string;
}) {
  const [text, setText] = useState(value ?? '');
  const committed = useRef(value);

  useEffect(() => {
    if (value !== committed.current) {
      committed.current = value;
      setText(value ?? '');
    }
  }, [value]);

  function edit(next: string) {
    setText(next);
    const trimmed = next.trim();
    if (!trimmed) {
      committed.current = undefined;
      onChange(undefined);
    } else if (HEX.test(trimmed)) {
      committed.current = trimmed;
      onChange(trimmed);
    }
  }

  const invalid = text.trim() !== '' && !HEX.test(text.trim());
  const swatch = value && /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000';
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={swatch}
          onChange={(e) => edit(e.target.value)}
          className="h-8 w-8 shrink-0 cursor-pointer rounded border bg-transparent p-0.5"
          aria-label={`${label} picker`}
          data-testid={`${testId}-picker`}
        />
        <Input
          value={text}
          onChange={(e) => edit(e.target.value)}
          placeholder="#0b0b0f"
          className="h-8 font-mono text-sm"
          aria-invalid={invalid ? true : undefined}
          data-testid={testId}
        />
      </div>
      {invalid && <p className="text-xs text-destructive">Use a hex colour such as #0b0b0f</p>}
    </div>
  );
}
