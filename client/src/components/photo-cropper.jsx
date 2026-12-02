import { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { Button } from './ui/button.jsx';
import { Dialog } from './ui/dialog.jsx';

const MAX_ZOOM = 4;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function exportCrop(img, scale, pos, frameW, frameH, outW, outH, maxBytes) {
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(img, -pos.x / scale, -pos.y / scale, frameW / scale, frameH / scale, 0, 0, outW, outH);
  let quality = 0.85;
  let url = canvas.toDataURL('image/jpeg', quality);
  while (url.length > maxBytes && quality > 0.4) {
    quality -= 0.1;
    url = canvas.toDataURL('image/jpeg', quality);
  }
  return url;
}

/**
 * Lets the user move and zoom a chosen picture inside a fixed frame, then returns the
 * cropped area as a small JPEG data URL. Pass the chosen File; clear it to close.
 *
 *   aspect      frame width / height (1 = square avatar, 0.7 = portrait book cover)
 *   frameWidth  frame width on screen, in px
 *   outputWidth width of the saved image, in px (height follows the aspect)
 *   maxBytes    saved data URL is re-compressed until it fits
 */
export function PhotoCropper({
  file,
  onCancel,
  onConfirm,
  title = 'Crop photo',
  aspect = 1,
  frameWidth = 280,
  outputWidth = 160,
  maxBytes = 50000,
}) {
  const FW = frameWidth;
  const FH = Math.round(frameWidth / aspect);
  const outH = Math.round(outputWidth / aspect);

  const [img, setImg] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const drag = useRef(null);

  useEffect(() => {
    if (!file) return undefined;
    let live = true;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (!live) return;
      const fit = Math.max(FW / image.width, FH / image.height);
      setImg(image);
      setLoadError(false);
      setZoom(1);
      setPos({
        x: (FW - image.width * fit) / 2,
        y: (FH - image.height * fit) / 2,
      });
    };
    image.onerror = () => {
      if (live) setLoadError(true);
    };
    image.src = url;
    return () => {
      live = false;
      URL.revokeObjectURL(url);
    };
  }, [file, FW, FH]);

  const fit = img ? Math.max(FW / img.width, FH / img.height) : 1;
  const scale = fit * zoom;

  const limit = useCallback(
    (p, s) => ({
      x: clamp(p.x, FW - img.width * s, 0),
      y: clamp(p.y, FH - img.height * s, 0),
    }),
    [img, FW, FH]
  );

  const changeZoom = (next) => {
    if (!img) return;
    const z = clamp(next, 1, MAX_ZOOM);
    const newScale = fit * z;
    // Zoom around the middle of the frame.
    const cx = (FW / 2 - pos.x) / scale;
    const cy = (FH / 2 - pos.y) / scale;
    setZoom(z);
    setPos(limit({ x: FW / 2 - cx * newScale, y: FH / 2 - cy * newScale }, newScale));
  };

  const reset = () => {
    if (!img) return;
    setZoom(1);
    setPos({ x: (FW - img.width * fit) / 2, y: (FH - img.height * fit) / 2 });
  };

  const onPointerDown = (e) => {
    if (!img) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, start: pos };
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    setPos(
      limit(
        {
          x: drag.current.start.x + (e.clientX - drag.current.x),
          y: drag.current.start.y + (e.clientY - drag.current.y),
        },
        scale
      )
    );
  };
  const onPointerUp = () => {
    drag.current = null;
  };
  const onKeyDown = (e) => {
    const step = 12;
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = moves[e.key];
    if (!m || !img) return;
    e.preventDefault();
    setPos((p) => limit({ x: p.x + m[0], y: p.y + m[1] }, scale));
  };

  const apply = () => {
    if (!img) return;
    onConfirm(exportCrop(img, scale, pos, FW, FH, outputWidth, outH, maxBytes));
  };

  return (
    <Dialog open={Boolean(file)} onClose={onCancel} className="max-w-sm">
      <div className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Drag to move the picture and use the slider to resize it. The framed area is what gets saved.
          </p>
        </div>

        {loadError ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/[0.12] p-3 text-xs text-destructive-ink">
            Could not read that image.
          </p>
        ) : (
          <div
            role="application"
            aria-label="Photo crop area. Drag or use the arrow keys to move the picture."
            tabIndex={0}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
            style={{ width: FW, height: FH, touchAction: 'none' }}
            className="relative mx-auto cursor-grab select-none overflow-hidden rounded-xl border border-line bg-surface-subtle outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 active:cursor-grabbing"
          >
            {img && (
              <img
                src={img.src}
                alt=""
                draggable={false}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: img.width * scale,
                  height: img.height * scale,
                  maxWidth: 'none',
                  transform: `translate(${pos.x}px, ${pos.y}px)`,
                }}
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
            >
              {Array.from({ length: 9 }).map((_, i) => (
                <span key={i} className="border border-white/30" />
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={() => changeZoom(zoom - 0.25)}
            disabled={!img || zoom <= 1}
            aria-label="Zoom out"
          >
            <Minus className="size-4" aria-hidden="true" />
          </Button>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            disabled={!img}
            onChange={(e) => changeZoom(Number(e.target.value))}
            aria-label="Zoom"
            className="h-2 flex-1 cursor-pointer accent-[hsl(var(--accent))]"
          />
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={() => changeZoom(zoom + 0.25)}
            disabled={!img || zoom >= MAX_ZOOM}
            aria-label="Zoom in"
          >
            <Plus className="size-4" aria-hidden="true" />
          </Button>
          <Button type="button" size="icon" variant="ghost" onClick={reset} disabled={!img} aria-label="Reset crop" title="Reset">
            <RotateCcw className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" onClick={apply} disabled={!img}>
            Use photo
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
