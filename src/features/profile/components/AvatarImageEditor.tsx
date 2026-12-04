import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { actionPrimary, actionTonal } from '../../../components/ui/actionStyles';
import { cx } from '../../../components/ui/cx';
import { Icon } from '../../../components/ui/Icon';
import { Spinner } from '../../../components/ui/Spinner';
import { AVATAR_TYPES } from '../../../config';

const EXPORT_SIZE = 512;
const ASPECT_RATIO = 1;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.05;
const ZOOM_BUTTON_STEP = 0.2;

interface ImageDims {
  width: number;
  height: number;
}

interface AvatarImageEditorProps {
  sourceUrl: string;
  fileType?: string;
  busy?: boolean;
  error?: string | null;
  onSave: (croppedFile: File) => void | Promise<void>;
  onCancel: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function resolveOutputFormat(fileType?: string): { mimeType: (typeof AVATAR_TYPES)[number]; fileName: string } {
  if (fileType === 'image/png') {
    return { mimeType: 'image/png', fileName: 'avatar.png' };
  }
  return { mimeType: 'image/jpeg', fileName: 'avatar.jpg' };
}

/**
 * Interactive 1:1 profile photo cropper (pan, zoom, reset) with a circular preview guide.
 * Exports a 512x512 PNG or JPEG File ready for the avatar upload endpoint.
 */
export function AvatarImageEditor({
  sourceUrl,
  fileType,
  busy = false,
  error = null,
  onSave,
  onCancel,
}: AvatarImageEditorProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);

  const [dims, setDims] = useState<ImageDims | null>(null);
  const [frameSize, setFrameSize] = useState<ImageDims>({ width: 320, height: 320 });
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const update = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setFrameSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const getMaxOffset = useCallback(
    (nextZoom: number, imageDims: ImageDims | null): { x: number; y: number } => {
      if (!imageDims) return { x: 0, y: 0 };
      const imageRatio = imageDims.width / imageDims.height;
      let baseWidth: number;
      let baseHeight: number;
      if (imageRatio > ASPECT_RATIO) {
        baseHeight = frameSize.height;
        baseWidth = baseHeight * imageRatio;
      } else {
        baseWidth = frameSize.width;
        baseHeight = baseWidth / imageRatio;
      }
      const scaledWidth = baseWidth * nextZoom;
      const scaledHeight = baseHeight * nextZoom;
      return {
        x: Math.max(0, (scaledWidth - frameSize.width) / 2),
        y: Math.max(0, (scaledHeight - frameSize.height) / 2),
      };
    },
    [frameSize.height, frameSize.width],
  );

  const clampOffset = useCallback(
    (next: { x: number; y: number }, nextZoom: number, imageDims: ImageDims | null) => {
      const max = getMaxOffset(nextZoom, imageDims);
      return {
        x: clamp(next.x, -max.x, max.x),
        y: clamp(next.y, -max.y, max.y),
      };
    },
    [getMaxOffset],
  );

  function handleZoomChange(nextZoom: number) {
    if (busy) return;
    const clampedZoom = clamp(Number(nextZoom.toFixed(2)), MIN_ZOOM, MAX_ZOOM);
    setZoom(clampedZoom);
    setOffset((current) => clampOffset(current, clampedZoom, dims));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!dims || busy) return;
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
    };
    setDragging(true);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || busy) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setOffset(clampOffset({ x: drag.originX + dx, y: drag.originY + dy }, zoom, dims));
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  }

  function resetFraming() {
    if (busy) return;
    setZoom(MIN_ZOOM);
    setOffset({ x: 0, y: 0 });
    setExportError(null);
  }

  const exportCrop = useCallback(async (): Promise<File | null> => {
    const img = imgRef.current;
    if (!img || !dims) return null;
    setExportError(null);

    const canvas = document.createElement('canvas');
    canvas.width = EXPORT_SIZE;
    canvas.height = EXPORT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setExportError('Your browser could not process this photo. Try another file.');
      return null;
    }

    const imageRatio = dims.width / dims.height;
    let baseWidth: number;
    let baseHeight: number;
    if (imageRatio > ASPECT_RATIO) {
      baseHeight = frameSize.height;
      baseWidth = baseHeight * imageRatio;
    } else {
      baseWidth = frameSize.width;
      baseHeight = baseWidth / imageRatio;
    }

    const scaledWidth = baseWidth * zoom;
    const scaledHeight = baseHeight * zoom;
    const scaleToExportX = EXPORT_SIZE / frameSize.width;
    const scaleToExportY = EXPORT_SIZE / frameSize.height;

    const drawWidth = scaledWidth * scaleToExportX;
    const drawHeight = scaledHeight * scaleToExportY;
    const drawX = (EXPORT_SIZE - drawWidth) / 2 + offset.x * scaleToExportX;
    const drawY = (EXPORT_SIZE - drawHeight) / 2 + offset.y * scaleToExportY;

    const { mimeType, fileName } = resolveOutputFormat(fileType);

    if (mimeType === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    try {
      ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(
          (result) => resolve(result),
          mimeType,
          mimeType === 'image/jpeg' ? 0.9 : undefined,
        );
      });
      if (!blob) {
        setExportError('Your browser could not export this photo. Try another file.');
        return null;
      }
      return new File([blob], fileName, { type: mimeType });
    } catch {
      setExportError('This photo could not be cropped. Choose another local image file.');
      return null;
    }
  }, [dims, fileType, frameSize.height, frameSize.width, offset.x, offset.y, zoom]);

  async function handleSave() {
    if (!dims || busy) return;
    const file = await exportCrop();
    if (file) await onSave(file);
  }

  const imageRatio = dims ? dims.width / dims.height : ASPECT_RATIO;
  const displayWidth = dims
    ? (imageRatio > ASPECT_RATIO ? frameSize.height * imageRatio : frameSize.width) * zoom
    : frameSize.width;
  const displayHeight = dims
    ? (imageRatio > ASPECT_RATIO ? frameSize.height : frameSize.width / imageRatio) * zoom
    : frameSize.height;

  const activeError = error ?? exportError;

  return (
    <div className="mt-space-md flex flex-col gap-space-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-caption text-caption text-text-secondary">
          Drag to reposition and zoom to frame your profile photo.
        </p>
        <button
          type="button"
          onClick={resetFraming}
          disabled={busy}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 font-body-sm-medium text-body-sm-medium text-primary transition-colors hover:bg-surface-container disabled:opacity-50"
        >
          <Icon name="refresh" size={16} />
          <span>Reset</span>
        </button>
      </div>

      <div
        ref={frameRef}
        role="application"
        aria-label="Profile photo crop frame. Drag to reposition."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        className={cx(
          'relative mx-auto aspect-square w-full max-w-80 touch-none select-none overflow-hidden rounded-xl border border-outline-variant bg-inverse-surface',
          busy ? 'cursor-wait' : dragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
      >
        <img
          ref={imgRef}
          src={sourceUrl}
          crossOrigin={sourceUrl.startsWith('blob:') || sourceUrl.startsWith('data:') ? undefined : 'anonymous'}
          alt="Profile photo framing preview"
          draggable={false}
          onLoad={(event) => {
            const target = event.currentTarget;
            const nextDims = {
              width: target.naturalWidth || 512,
              height: target.naturalHeight || 512,
            };
            setDims(nextDims);
            setOffset((current) => clampOffset(current, zoom, nextDims));
          }}
          style={{
            width: `${displayWidth}px`,
            height: `${displayHeight}px`,
            transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`,
          }}
          className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
        />

        {/* Circular preview mask darkening the four outer corners */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full border-2 border-on-primary/85 shadow-[0_0_0_9999px_oklch(0%_0_0/0.55)]"
        />
      </div>

      <div className="flex items-center gap-space-xs">
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => handleZoomChange(zoom - ZOOM_BUTTON_STEP)}
          disabled={busy || zoom <= MIN_ZOOM}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-outline-variant/80 bg-surface-container font-title-md text-title-md text-on-surface transition-colors hover:border-outline hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-50"
        >
          -
        </button>

        <label className="flex flex-1 items-center gap-2 font-caption text-caption text-text-secondary">
          <span className="sr-only">Zoom</span>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={ZOOM_STEP}
            value={zoom}
            disabled={busy}
            aria-label="Photo zoom"
            onChange={(event) => handleZoomChange(Number(event.target.value))}
            className="h-2 flex-1 cursor-pointer accent-primary-container disabled:cursor-not-allowed"
          />
          <span className="w-11 text-right font-body-sm-medium text-body-sm-medium tabular-nums text-on-surface">
            {Math.round(zoom * 100)}%
          </span>
        </label>

        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => handleZoomChange(zoom + ZOOM_BUTTON_STEP)}
          disabled={busy || zoom >= MAX_ZOOM}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-outline-variant/80 bg-surface-container font-title-md text-title-md text-on-surface transition-colors hover:border-outline hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-50"
        >
          +
        </button>
      </div>

      {activeError && (
        <p role="alert" className="font-body-sm-medium text-body-sm-medium text-error">
          {activeError}
        </p>
      )}

      <div className="flex flex-col-reverse gap-space-sm pt-space-xs sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className={cx(actionTonal, 'disabled:cursor-not-allowed disabled:opacity-50')}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={!dims || busy}
          aria-busy={busy || undefined}
          className={cx(actionPrimary, (busy || !dims) && 'disabled:cursor-not-allowed disabled:opacity-60')}
        >
          {busy ? <Spinner /> : <Icon name="check" size={18} />}
          <span>{busy ? 'Saving photo' : 'Save photo'}</span>
        </button>
      </div>
    </div>
  );
}
