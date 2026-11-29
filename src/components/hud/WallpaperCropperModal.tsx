'use client';

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Move, RotateCcw, X, ZoomIn } from 'lucide-react';
import {
  clampUnitPan,
  renderCroppedWallpaperDataUrl,
} from '@/lib/hud/image-processor';

export interface WallpaperCropperModalProps {
  open: boolean;
  sourceUrl: string | null;
  initialScrim: number;
  onClose: () => void;
  onApply: (croppedDataUrl: string, scrim: number) => void;
}

function WallpaperCropperBody({
  sourceUrl,
  initialScrim,
  onClose,
  onApply,
}: {
  sourceUrl: string;
  initialScrim: number;
  onClose: () => void;
  onApply: (croppedDataUrl: string, scrim: number) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [scrim, setScrim] = useState(initialScrim);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
  } | null>(null);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      panX,
      panY,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    setPanX(clampUnitPan(start.panX + dx / 90));
    setPanY(clampUnitPan(start.panY + dy / 140));
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragStartRef.current = null;
    setIsDragging(false);
  };

  const handleApply = async () => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const compressed = await renderCroppedWallpaperDataUrl(sourceUrl, {
        zoom,
        panX,
        panY,
      });
      if (!compressed) {
        setErrorMsg('Không thể xử lý ảnh nền. Vui lòng thử lại với ảnh khác.');
        return;
      }
      onApply(compressed, scrim);
    } finally {
      setIsProcessing(false);
    }
  };

  const previewTranslateX = `${panX * ((zoom - 1) * 42)}%`;
  const previewTranslateY = `${panY * ((zoom - 1) * 42)}%`;

  return (
    <div className="glass-surface flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-xl text-[#fafafa]">
      <div className="flex items-center justify-between border-b border-white/12 px-4 py-3">
        <div>
          <h1
            id="wallpaper-cropper-title"
            className="text-sm font-semibold text-white"
          >
            Cắt &amp; Căn ảnh nền (tỷ lệ 432px)
          </h1>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Kéo ảnh để căn khung dọc, tự nén WebP/JPEG &lt; 150 KB.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng trình cắt ảnh nền"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      <div className="thin-scroll flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
        <div className="flex justify-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            aria-label="Khung xem trước cắt ảnh nền"
            className={`relative h-[320px] w-[178px] overflow-hidden rounded-2xl border border-white/20 bg-[#09090b] touch-none select-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={sourceUrl}
              alt="Xem trước ảnh nền"
              draggable={false}
              className="pointer-events-none h-full w-full object-cover object-center transition-transform duration-75"
              style={{
                transform: `translate3d(${previewTranslateX}, ${previewTranslateY}, 0) scale(${zoom})`,
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: `rgba(9, 9, 11, ${scrim})` }}
            />
            {/* Contrast preview sample overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2 flex flex-col justify-between rounded-xl border border-white/15 p-2 text-[10px]"
            >
              <div className="flex items-center justify-between text-white">
                <span className="font-bold tabular-nums">16:45</span>
                <span className="text-zinc-300">26°C</span>
              </div>
              <div className="flex items-center justify-center gap-1 rounded bg-black/35 px-1.5 py-0.5 text-[9px] text-zinc-300">
                <Move className="h-2.5 w-2.5" strokeWidth={1.5} />
                <span>Kéo để căn vị trí</span>
              </div>
              <div className="text-right text-[9px] text-zinc-400">
                Focus 25:00
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="crop-zoom" className="inline-flex items-center gap-1 text-zinc-400">
                <ZoomIn className="h-3 w-3" strokeWidth={1.5} />
                <span>Zoom</span>
              </label>
              <span className="tabular-nums font-medium text-white">
                {zoom.toFixed(2)}x
              </span>
            </div>
            <input
              id="crop-zoom"
              type="range"
              min={1}
              max={2.5}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="crop-scrim" className="text-zinc-400">
                Độ tối Scrim
              </label>
              <span className="tabular-nums font-medium text-white">
                {Math.round(scrim * 100)}%
              </span>
            </div>
            <input
              id="crop-scrim"
              type="range"
              min={20}
              max={80}
              step={1}
              value={Math.round(scrim * 100)}
              onChange={(e) => setScrim(Number(e.target.value) / 100)}
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="crop-pan-x" className="text-zinc-400">
                Căn ngang X
              </label>
              <span className="tabular-nums text-[11px] text-zinc-300">
                {Math.round(panX * 100)}%
              </span>
            </div>
            <input
              id="crop-pan-x"
              type="range"
              min={-100}
              max={100}
              step={5}
              value={Math.round(panX * 100)}
              onChange={(e) => setPanX(Number(e.target.value) / 100)}
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="crop-pan-y" className="text-zinc-400">
                Căn dọc Y
              </label>
              <span className="tabular-nums text-[11px] text-zinc-300">
                {Math.round(panY * 100)}%
              </span>
            </div>
            <input
              id="crop-pan-y"
              type="range"
              min={-100}
              max={100}
              step={5}
              value={Math.round(panY * 100)}
              onChange={(e) => setPanY(Number(e.target.value) / 100)}
            />
          </div>
        </div>

        {errorMsg ? (
          <p role="alert" className="text-xs text-red-400">
            {errorMsg}
          </p>
        ) : null}
      </div>

      <div className="flex items-center justify-between border-t border-white/12 px-4 py-3">
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPanX(0);
            setPanY(0);
          }}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 px-2.5 text-xs text-zinc-300 hover:bg-white/10"
        >
          <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
          <span>Căn giữa</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-7 items-center rounded-md border border-white/15 px-3 text-xs font-medium text-zinc-300 hover:bg-white/10"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => void handleApply()}
            className="inline-flex h-7 items-center rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97] disabled:opacity-50"
          >
            {isProcessing ? 'Đang nén...' : 'Áp dụng'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function WallpaperCropperModal({
  open,
  sourceUrl,
  initialScrim,
  onClose,
  onApply,
}: WallpaperCropperModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && sourceUrl) {
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) {
          dialog.showModal();
        }
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open, sourceUrl]);

  if (!open || !sourceUrl) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      data-testid="wallpaper-cropper-dialog"
      aria-labelledby="wallpaper-cropper-title"
      {...({ closedby: 'any' } as Record<string, unknown>)}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        const dialog = dialogRef.current;
        if (dialog) {
          dialog.returnValue = '';
        }
        onClose();
      }}
      onClick={(event) => {
        // Progressive fallback light dismiss when clicking ::backdrop outside card
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="m-auto w-[calc(100vw-24px)] max-w-md bg-transparent p-0"
    >
      <WallpaperCropperBody
        key={sourceUrl}
        sourceUrl={sourceUrl}
        initialScrim={initialScrim}
        onClose={onClose}
        onApply={onApply}
      />
    </dialog>
  );
}
