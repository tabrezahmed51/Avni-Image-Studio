import { useState, useCallback } from 'react';
import { Sliders, Undo2, Redo2, RotateCcw, Download, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useImageStore, buildCSSFilter, type FilterLayer } from '@/stores/useImageStore';
import { toast } from 'sonner';

interface SliderSpec {
  type: FilterLayer['type'];
  label: string;
  min: number;
  max: number;
  defaultValue: number;
  unit: string;
}

const SLIDER_SPECS: SliderSpec[] = [
  { type: 'brightness', label: 'Brightness', min: 20, max: 200, defaultValue: 100, unit: '%' },
  { type: 'contrast', label: 'Contrast', min: 20, max: 200, defaultValue: 100, unit: '%' },
  { type: 'saturate', label: 'Saturation', min: 0, max: 200, defaultValue: 100, unit: '%' },
  { type: 'grayscale', label: 'Grayscale', min: 0, max: 100, defaultValue: 0, unit: '%' },
  { type: 'sepia', label: 'Sepia', min: 0, max: 100, defaultValue: 0, unit: '%' },
  { type: 'hue-rotate', label: 'Hue Rotate', min: 0, max: 360, defaultValue: 0, unit: '°' },
  { type: 'blur', label: 'Blur', min: 0, max: 10, defaultValue: 0, unit: 'px' },
  { type: 'invert', label: 'Invert', min: 0, max: 100, defaultValue: 0, unit: '%' },
];

export type ExportFormat = 'image/png' | 'image/webp' | 'image/jpeg';

interface CanvasFilterStudioProps {
  imageUrl: string;
  onExported?: (dataUrl: string) => void;
}

export default function CanvasFilterStudio({ imageUrl, onExported }: CanvasFilterStudioProps) {
  const {
    filters,
    applyFilter,
    updateFilterValue,
    clearFilters,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useImageStore();

  const [format, setFormat] = useState<ExportFormat>('image/png');
  const [quality, setQuality] = useState(0.92);
  const [watermark, setWatermark] = useState(false);
  const [exporting, setExporting] = useState(false);

  const cssFilter = buildCSSFilter(filters);

  const getValue = (spec: SliderSpec): number => {
    const found = filters.find((f) => f.type === spec.type);
    return found ? found.value : spec.defaultValue;
  };

  const handleSliderChange = (spec: SliderSpec, value: number) => {
    const existing = filters.find((f) => f.type === spec.type);
    if (existing) {
      updateFilterValue(existing.id, value);
    } else {
      applyFilter({
        id: spec.type,
        type: spec.type,
        value,
        label: spec.label,
      });
    }
  };

  const handleSliderCommit = (spec: SliderSpec, value: number) => {
    applyFilter({
      id: spec.type,
      type: spec.type,
      value,
      label: spec.label,
    });
  };

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not load image for export (CORS blocked)'));
        img.src = imageUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1024;
      canvas.height = img.naturalHeight || 1024;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      if (cssFilter) {
        ctx.filter = cssFilter;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.filter = 'none';

      if (watermark) {
        const fontSize = Math.max(14, Math.round(canvas.width * 0.022));
        ctx.font = `700 ${fontSize}px Inter, sans-serif`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.lineWidth = 3;
        const label = 'AVNI IMAGE STUDIO';
        const pad = Math.round(canvas.width * 0.025);
        const metrics = ctx.measureText(label);
        const x = canvas.width - metrics.width - pad;
        const y = canvas.height - pad;
        ctx.strokeText(label, x, y);
        ctx.fillText(label, x, y);
      }

      const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
      const dataUrl = canvas.toDataURL(format, format === 'image/png' ? undefined : quality);
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `avni-studio-${Date.now()}.${ext}`;
      a.click();
      onExported?.(dataUrl);
      toast.success(`Exported as ${ext.toUpperCase()}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  }, [imageUrl, cssFilter, format, quality, watermark, onExported]);

  return (
    <div className="rounded-xl border border-border/60 bg-secondary/20 p-3.5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-semibold text-foreground">Live Filter & Export Studio</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={undo}
            disabled={!canUndo()}
            className="h-7 px-2 text-[11px]"
            title="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={redo}
            disabled={!canRedo()}
            className="h-7 px-2 text-[11px]"
            title="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            disabled={filters.length === 0}
            className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
            title="Reset Filters"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Filtered live preview */}
      <div className="overflow-hidden rounded-lg border border-border/40 bg-black/30">
        <img
          src={imageUrl}
          alt="Filter Preview"
          style={{ filter: cssFilter || undefined }}
          className="w-full max-h-64 object-contain mx-auto transition-[filter] duration-75"
        />
      </div>

      {/* Sliders grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
        {SLIDER_SPECS.map((spec) => {
          const val = getValue(spec);
          return (
            <div key={spec.type} className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground">{spec.label}</span>
                <span className="font-mono text-foreground">{val}{spec.unit}</span>
              </div>
              <input
                type="range"
                min={spec.min}
                max={spec.max}
                value={val}
                onChange={(e) => handleSliderChange(spec, Number(e.target.value))}
                onMouseUp={(e) => handleSliderCommit(spec, Number((e.target as HTMLInputElement).value))}
                onTouchEnd={(e) => handleSliderCommit(spec, Number((e.target as HTMLInputElement).value))}
                className="w-full accent-primary h-1.5 bg-secondary rounded-lg cursor-pointer"
              />
            </div>
          );
        })}
      </div>

      {/* Export presets */}
      <div className="pt-2 border-t border-border/40 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {([
            { label: 'PNG', value: 'image/png' },
            { label: 'WebP', value: 'image/webp' },
            { label: 'JPEG', value: 'image/jpeg' },
          ] as const).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setFormat(opt.value)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-all ${
                format === opt.value
                  ? 'studio-gradient text-white'
                  : 'bg-secondary text-muted-foreground hover:text-foreground'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {format !== 'image/png' && (
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>Quality {Math.round(quality * 100)}%</span>
            <input
              type="range"
              min={50}
              max={100}
              value={Math.round(quality * 100)}
              onChange={(e) => setQuality(Number(e.target.value) / 100)}
              className="w-20 accent-primary h-1"
            />
          </div>
        )}

        <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none">
          <input
            type="checkbox"
            checked={watermark}
            onChange={(e) => setWatermark(e.target.checked)}
            className="accent-primary rounded"
          />
          <Sparkles className="w-3 h-3 text-amber-400" />
          Watermark
        </label>

        <Button
          type="button"
          size="sm"
          onClick={handleExport}
          disabled={exporting}
          className="studio-gradient text-white border-0 text-xs h-8 px-3"
        >
          <Download className="w-3.5 h-3.5 mr-1.5" />
          {exporting ? 'Exporting…' : 'Export'}
        </Button>
      </div>
    </div>
  );
}
