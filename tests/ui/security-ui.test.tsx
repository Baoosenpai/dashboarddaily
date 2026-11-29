import '@testing-library/jest-dom/vitest';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BackdropStage } from '@/components/hud/BackdropStage';
import { useDashboard } from '@/hooks/useDashboard';
import { MAX_WALLPAPER_FILE_BYTES } from '@/lib/security/validators';
import { PcPriceTrackerWidget } from '@/widgets/pc-price-tracker/PcPriceTrackerWidget';

describe('Security UI boundary checks', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });
  it('does not render javascript: or non-HTTPS item URLs in PcPriceTrackerWidget', () => {
    render(
      <PcPriceTrackerWidget
        instanceId="pc-sec-1"
        config={{
          items: [
            {
              id: 'evil-item',
              name: 'SSD Test Malicious',
              url: 'javascript:alert(1)',
            },
            {
              id: 'safe-item',
              name: 'SSD Safe',
              url: 'https://gearvn.com/products/ssd',
            },
          ],
        }}
        onConfigChange={vi.fn()}
      />,
    );

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://gearvn.com/products/ssd');
    expect(
      screen.queryByRole('link', { name: /Mở trang sản phẩm SSD Test Malicious/i }),
    ).toBeNull();
  });

  it('rejects untrusted external URLs or SVG data URLs in BackdropStage wallpaperUrl', () => {
    const { rerender } = render(
      <BackdropStage
        bgMode="wallpaper"
        wallpaperUrl="https://attacker.example/tracking-pixel.png"
      />,
    );
    expect(screen.getByTestId('backdrop-wallpaper-image')).toHaveAttribute(
      'src',
      '/wallpaper-sunset.svg',
    );

    rerender(
      <BackdropStage
        bgMode="wallpaper"
        wallpaperUrl="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="
      />,
    );
    expect(screen.getByTestId('backdrop-wallpaper-image')).toHaveAttribute(
      'src',
      '/wallpaper-sunset.svg',
    );

    rerender(
      <BackdropStage
        bgMode="wallpaper"
        wallpaperUrl="data:image/png;base64,iVBORw0KGgo="
      />,
    );
    expect(screen.getByTestId('backdrop-wallpaper-image')).toHaveAttribute(
      'src',
      'data:image/png;base64,iVBORw0KGgo=',
    );
  });

  it('rejects wallpaper files larger than 5 MB before invoking FileReader', async () => {
    const readSpy = vi.fn();
    const OriginalFileReader = globalThis.FileReader;
    class SpyFileReader {
      readAsDataURL = readSpy;
    }
    vi.stubGlobal('FileReader', SpyFileReader as unknown as typeof FileReader);

    try {
      const { result } = renderHook(() => useDashboard());
      const oversizedFile = new File(['x'], 'huge.png', { type: 'image/png' });
      Object.defineProperty(oversizedFile, 'size', {
        value: MAX_WALLPAPER_FILE_BYTES + 1,
      });

      await act(async () => {
        await result.current.setCustomWallpaperFile(oversizedFile);
      });

      expect(readSpy).not.toHaveBeenCalled();
      expect(result.current.notice?.tone).toBe('error');

      const spoofedSvgAsPng = new File(
        ['<svg xmlns="http://www.w3.org/2000/svg"></svg>'],
        'spoofed.png',
        { type: 'image/png' },
      );

      await act(async () => {
        await result.current.setCustomWallpaperFile(spoofedSvgAsPng);
      });

      expect(readSpy).not.toHaveBeenCalled();
      expect(result.current.notice?.tone).toBe('error');
    } finally {
      vi.stubGlobal('FileReader', OriginalFileReader);
    }
  });
});
