'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export interface WidgetErrorBoundaryProps {
  widgetTitle?: string;
  onResetConfig?: () => void;
  children: ReactNode;
}

interface WidgetErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class WidgetErrorBoundary extends Component<
  WidgetErrorBoundaryProps,
  WidgetErrorBoundaryState
> {
  constructor(props: WidgetErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: null,
    };
  }

  static getDerivedStateFromError(error: Error): WidgetErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Lỗi hiển thị không xác định',
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    if (process.env.NODE_ENV !== 'test') {
      console.error(
        `[WidgetErrorBoundary]${this.props.widgetTitle ? ` (${this.props.widgetTitle})` : ''}`,
        error,
        info.componentStack,
      );
    }
  }

  private handleRetry = () => {
    this.setState({
      hasError: false,
      errorMessage: null,
    });
  };

  private handleResetConfig = () => {
    this.props.onResetConfig?.();
    this.setState({
      hasError: false,
      errorMessage: null,
    });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center"
        >
          <AlertTriangle
            className="h-5 w-5 text-red-600 dark:text-red-400"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Không thể hiển thị widget
              {this.props.widgetTitle ? ` "${this.props.widgetTitle}"` : ''}
            </p>
            <p className="max-w-xs break-words text-xs text-[var(--text-secondary)]">
              {this.state.errorMessage ?? 'Đã xảy ra lỗi cục bộ trong widget này.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-transform active:scale-[0.97]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              Thử lại
            </button>
            {this.props.onResetConfig ? (
              <button
                type="button"
                onClick={this.handleResetConfig}
                className="inline-flex items-center rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white transition-transform active:scale-[0.97]"
              >
                Đặt lại cấu hình
              </button>
            ) : null}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
