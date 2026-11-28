import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WidgetErrorBoundary } from '@/components/grid/WidgetErrorBoundary';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Bomb({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Crash có chủ đích để kiểm thử');
  }
  return <div>Nội dung widget bình thường</div>;
}

describe('WidgetErrorBoundary', () => {
  it('cô lập lỗi widget bị crash trong khi các widget anh em vẫn hiển thị bình thường', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <div>
        <WidgetErrorBoundary widgetTitle="Widget Lỗi">
          <Bomb shouldThrow={true} />
        </WidgetErrorBoundary>
        <WidgetErrorBoundary widgetTitle="Widget An Toàn">
          <Bomb shouldThrow={false} />
        </WidgetErrorBoundary>
      </div>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/Không thể hiển thị widget "Widget Lỗi"/i)).toBeInTheDocument();
    expect(screen.getByText('Crash có chủ đích để kiểm thử')).toBeInTheDocument();
    expect(screen.getByText('Nội dung widget bình thường')).toBeInTheDocument();
  });

  it('khôi phục lại widget khi nhấn nút Thử lại và gọi onResetConfig khi nhấn Đặt lại cấu hình', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldCrash = true;

    function ToggleableWidget() {
      if (shouldCrash) {
        throw new Error('Lỗi tạm thời');
      }
      return <div>Đã phục hồi thành công</div>;
    }

    const onResetConfig = vi.fn();

    render(
      <WidgetErrorBoundary widgetTitle="Test Widget" onResetConfig={onResetConfig}>
        <ToggleableWidget />
      </WidgetErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();

    shouldCrash = false;
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
    expect(screen.getByText('Đã phục hồi thành công')).toBeInTheDocument();

    shouldCrash = true;
    // Render a fresh crashing boundary to verify Đặt lại cấu hình callback
    cleanup();
    render(
      <WidgetErrorBoundary widgetTitle="Reset Widget" onResetConfig={onResetConfig}>
        <Bomb shouldThrow={true} />
      </WidgetErrorBoundary>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Đặt lại cấu hình/i }));
    expect(onResetConfig).toHaveBeenCalledTimes(1);
  });
});
