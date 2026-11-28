'use client';

import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { DASHBOARD_TEMPLATES } from '@/lib/domain/templates';
import type { TemplateId } from '@/lib/storage/repository';

export interface TemplatePickerModalProps {
  open: boolean;
  onClose: () => void;
  onApplyTemplate: (templateId: TemplateId) => Promise<void> | void;
}

const TEMPLATE_WIDGET_LABELS: Record<TemplateId, string[]> = {
  'student-study': [
    'Thời tiết',
    'Đếm ngược lịch thi',
    'Chỉ số cá nhân',
    'Tính tiền điện EVN 5 bậc',
  ],
  'it-life': [
    'Thời tiết',
    'Giá xăng Petrolimex',
    'Tính tiền điện EVN 5 bậc',
    'Theo dõi giá linh kiện PC',
    'Chỉ số cá nhân',
  ],
};

function TemplateModalBody({
  onClose,
  onApplyTemplate,
}: Omit<TemplatePickerModalProps, 'open'>) {
  const [entered, setEntered] = useState(false);
  const [selectedId, setSelectedId] = useState<TemplateId>('it-life');
  const [isApplying, setIsApplying] = useState(false);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setEntered(true);
    });
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const handleConfirm = async () => {
    setIsApplying(true);
    try {
      await onApplyTemplate(selectedId);
      onClose();
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="template-modal-title"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 bg-black/50 transition-opacity duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
          entered ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        className={`relative z-10 flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overscroll-contain transition-[opacity,transform] duration-[170ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
          entered ? 'scale-100 opacity-100' : 'scale-[0.98] opacity-0'
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <div>
            <h2
              id="template-modal-title"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              Chọn mẫu bảng điều khiển
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Áp dụng bố cục mẫu ngay lập tức. Bạn có thể hoàn tác ngay sau đó.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại chọn mẫu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-subtle)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto overscroll-contain">
          {DASHBOARD_TEMPLATES.map((template) => {
            const isSelected = selectedId === template.id;
            const labels = TEMPLATE_WIDGET_LABELS[template.id] ?? [];
            return (
              <button
                key={template.id}
                type="button"
                onClick={() => setSelectedId(template.id)}
                aria-pressed={isSelected}
                className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                  isSelected
                    ? 'bg-[var(--bg-subtle)]'
                    : '[@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-subtle)]/60'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                    isSelected
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  {isSelected ? <Check className="h-2.5 w-2.5" strokeWidth={2.5} /> : null}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {template.name}
                    </span>
                    <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                      {labels.length} widget
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {template.description}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {labels.map((label) => (
                      <span
                        key={label}
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-4 py-3">
          <p className="text-xs text-[var(--text-secondary)]">
            Thay thế bố cục và widget hiện tại.
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-transform active:scale-[0.97]"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={isApplying}
              onClick={() => void handleConfirm()}
              className="inline-flex h-8 items-center rounded-md bg-[var(--accent-primary)] px-3 text-xs font-medium text-white transition-transform active:scale-[0.97] disabled:opacity-60"
            >
              {isApplying ? 'Đang áp dụng...' : 'Áp dụng mẫu'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TemplatePickerModal({
  open,
  onClose,
  onApplyTemplate,
}: TemplatePickerModalProps) {
  if (!open) return null;
  return (
    <TemplateModalBody onClose={onClose} onApplyTemplate={onApplyTemplate} />
  );
}
