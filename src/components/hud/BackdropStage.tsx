'use client';

/**
 * Outer minimal desktop canvas (wallpaper/bg presets now render directly inside the 432px HUD panel
 * so the workspace seamlessly mirrors Chrome Side Panel mode).
 */
export function BackdropStage() {
  return (
    <>
      <div
        aria-hidden="true"
        data-testid="outer-canvas-backdrop"
        className="pointer-events-none fixed inset-0 z-0 select-none bg-[#09090b]"
      />

      <div
        aria-label="Phím tắt"
        className="pointer-events-none fixed bottom-4 left-4 z-30 hidden items-center gap-1.5 text-xs text-white/65 sm:flex"
      >
        <kbd className="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white/85">
          Alt + D
        </kbd>
        <span>đóng/mở nhanh</span>
      </div>
    </>
  );
}
