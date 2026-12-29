import { useEffect, useRef, useState, useCallback } from 'react';
import { Paintbrush, Eraser, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MaskBrushCanvasProps {
  imageUrl: string;
  onMaskChange: (maskedDataUrl: string | null) => void;
}

export default function MaskBrushCanvas({ imageUrl, onMaskChange }: MaskBrushCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [brushSize, setBrushSize] = useState(24);
  const [drawing, setDrawing] = useState(false);
  const [hasMask, setHasMask] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const resetCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasMask(false);
    onMaskChange(null);
  }, [onMaskChange]);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = img.naturalWidth || 768;
      canvas.height = img.naturalHeight || 768;
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      setHasMask(false);
    };
    img.src = imageUrl;
  }, [imageUrl]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const paintAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    const rect = canvas.getBoundingClientRect();
    const scaledBrush = brushSize * (canvas.width / Math.max(1, rect.width));

    ctx.fillStyle = 'rgba(234, 179, 8, 0.55)';
    ctx.beginPath();
    ctx.arc(x, y, scaledBrush / 2, 0, Math.PI * 2);
    ctx.fill();
    if (!hasMask) setHasMask(true);
  };

  const emitComposite = () => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !hasMask) return;
    try {
      const out = document.createElement('canvas');
      out.width = canvas.width;
      out.height = canvas.height;
      const ctx = out.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, out.width, out.height);
      ctx.drawImage(canvas, 0, 0);
      onMaskChange(out.toDataURL('image/png'));
    } catch {
      // If cross-origin taints canvas, fall back to original imageUrl
      onMaskChange(null);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-border/50 bg-secondary/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <Paintbrush className="w-3.5 h-3.5 text-amber-400" />
          <span>Inpaint Mask Brush</span>
          {hasMask && (
            <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400">
              <Check className="w-2.5 h-2.5" />Mask Active
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-muted-foreground">Size {brushSize}px</span>
          <input
            type="range"
            min={8}
            max={64}
            value={brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
            className="w-20 accent-amber-400 h-1"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={resetCanvas}
            disabled={!hasMask}
            className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <Eraser className="w-3 h-3 mr-1" />Clear
          </Button>
        </div>
      </div>

      <div ref={containerRef} className="relative rounded-lg overflow-hidden border border-border/40 bg-black/40">
        <img src={imageUrl} alt="Mask Target" className="w-full max-h-60 object-contain block select-none pointer-events-none" />
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrawing(true);
            paintAt(e);
          }}
          onPointerMove={(e) => {
            if (!drawing) return;
            paintAt(e);
          }}
          onPointerUp={() => {
            setDrawing(false);
            emitComposite();
          }}
          onPointerCancel={() => setDrawing(false)}
          className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
        />
      </div>
      <p className="text-[10px] text-muted-foreground">
        Paint over the area you want to edit or replace. Leave blank to edit the entire image.
      </p>
    </div>
  );
}
