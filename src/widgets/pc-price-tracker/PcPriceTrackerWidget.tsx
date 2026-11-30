'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useWidgetShell } from '@/components/grid/WidgetShell';
import type { WidgetComponentProps } from '@/lib/registry/types';
import type { ApiErrorResponse, ApiSuccessResponse, PcPricePayload } from '@/lib/schemas/api';
import {
  PcPartItemSchema,
  type PcPartItem,
  type PcPriceTrackerConfig,
} from '@/lib/schemas/widgets';
import { isHttpsUrl } from '@/lib/security/validators';

const PC_PART_QUICK_PRESETS: ReadonlyArray<{
  label: string;
  name: string;
  suggestedTargetPrice: number;
}> = [
  {
    label: 'RAM DDR5 16GB 5600MHz',
    name: 'RAM DDR5 16GB 5600MHz',
    suggestedTargetPrice: 1_450_000,
  },
  {
    label: 'RAM DDR5 32GB Kit',
    name: 'RAM DDR5 32GB Kit (2x16GB)',
    suggestedTargetPrice: 2_790_000,
  },
  {
    label: 'SSD NVMe Gen4 1TB',
    name: 'SSD NVMe Gen4 1TB',
    suggestedTargetPrice: 1_890_000,
  },
  {
    label: 'RTX 4060 / 5060',
    name: 'VGA RTX 4060 / 5060',
    suggestedTargetPrice: 8_990_000,
  },
];

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
}

function toVnIsoTimestamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}:${map.second}+07:00`;
}

function createPartId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `part-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `part-${Date.now().toString(36)}`;
}

export function PcPriceTrackerWidget({
  instanceId,
  config,
  onConfigChange,
}: WidgetComponentProps<PcPriceTrackerConfig>) {
  const shell = useWidgetShell();
  const settingsOpen = shell?.settingsOpen ?? false;
  const registerRefresh = shell?.registerRefresh;

  const [showAddForm, setShowAddForm] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [manualEditingId, setManualEditingId] = useState<string | null>(null);
  const [manualPriceInput, setManualPriceInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const configRef = useRef(config);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const refreshItem = useCallback(
    async (itemId: string) => {
      const currentConfig = configRef.current;
      const target = currentConfig.items.find((item) => item.id === itemId);
      if (!target?.url) return;

      setLoadingMap((prev) => ({ ...prev, [itemId]: true }));

      try {
        const response = await fetch('/api/pc-price', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: target.url }),
        });

        const body = (await response.json()) as
          | ApiSuccessResponse<PcPricePayload>
          | ApiErrorResponse;

        const latestItems = configRef.current.items;

        if (!response.ok || 'error' in body) {
          const errCode = 'error' in body ? body.error.code : 'UPSTREAM_ERROR';
          const errMsg =
            'error' in body
              ? body.error.message
              : `Không thể lấy giá (HTTP ${response.status}).`;

          const isBlocked =
            response.status === 422 || errCode === 'BLOCKED_OR_DYNAMIC';

          const nextItems = latestItems.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  lastCheckedAt: toVnIsoTimestamp(),
                  lastStatus: isBlocked ? ('blocked' as const) : ('error' as const),
                  lastStatusNote: errMsg.slice(0, 200),
                }
              : item,
          );

          onConfigChange({ items: nextItems });

          if (isBlocked) {
            setManualEditingId(itemId);
            const fallbackVal = target.manualPrice ?? target.lastKnownPrice ?? '';
            setManualPriceInput(fallbackVal ? String(fallbackVal) : '');
            setManualError(null);
          }
          return;
        }

        const nextItems = latestItems.map((item) =>
          item.id === itemId
            ? {
                ...item,
                shop: body.data.shop,
                lastKnownPrice: body.data.price,
                lastCheckedAt: toVnIsoTimestamp(),
                lastStatus: 'ok' as const,
                lastStatusNote: body.stale
                  ? (body.warning ?? 'Dữ liệu cache cũ').slice(0, 200)
                  : undefined,
              }
            : item,
        );
        onConfigChange({ items: nextItems });
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Lỗi kết nối khi kiểm tra giá.';
        const nextItems = configRef.current.items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                lastCheckedAt: toVnIsoTimestamp(),
                lastStatus: 'error' as const,
                lastStatusNote: msg.slice(0, 200),
              }
            : item,
        );
        onConfigChange({ items: nextItems });
      } finally {
        setLoadingMap((prev) => {
          const next = { ...prev };
          delete next[itemId];
          return next;
        });
      }
    },
    [onConfigChange],
  );

  const refreshAll = useCallback(async () => {
    const withUrls = configRef.current.items.filter((item) => Boolean(item.url));
    for (const item of withUrls) {
      await refreshItem(item.id);
    }
  }, [refreshItem]);

  useEffect(() => {
    if (!registerRefresh) return;
    registerRefresh(refreshAll);
    return () => registerRefresh(null);
  }, [registerRefresh, refreshAll]);

  const isAddingOpen = showAddForm || settingsOpen;

  const handleQuickAddPreset = (preset: (typeof PC_PART_QUICK_PRESETS)[number]) => {
    setFormError(null);
    if (config.items.length >= 10) {
      setFormError('Tối đa 10 linh kiện trong một widget.');
      return;
    }

    const candidate: PcPartItem = {
      id: createPartId(),
      name: preset.name,
      targetPrice: preset.suggestedTargetPrice,
    };
    const validated = PcPartItemSchema.safeParse(candidate);
    if (!validated.success) return;

    onConfigChange({ items: [...config.items, validated.data] });
  };

  const handleFillPresetInForm = (preset: (typeof PC_PART_QUICK_PRESETS)[number]) => {
    setNameInput(preset.name);
    setTargetInput(String(preset.suggestedTargetPrice));
    setFormError(null);
    urlInputRef.current?.focus();
  };

  const handleAddSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (config.items.length >= 10) {
      setFormError('Tối đa 10 linh kiện trong một widget.');
      return;
    }

    const trimmedName = nameInput.trim();
    const trimmedUrl = urlInput.trim();
    const trimmedTarget = targetInput.trim();

    if (!trimmedName) {
      setFormError('Vui lòng nhập tên linh kiện.');
      nameInputRef.current?.focus();
      return;
    }

    if (trimmedUrl && !trimmedUrl.startsWith('https://')) {
      setFormError('URL sản phẩm phải bắt đầu bằng https://');
      urlInputRef.current?.focus();
      return;
    }

    let parsedTarget: number | undefined;
    if (trimmedTarget) {
      const numeric = Number(trimmedTarget.replace(/[.,\s]/g, ''));
      if (!Number.isInteger(numeric) || numeric <= 0) {
        setFormError('Giá mục tiêu phải là số nguyên dương (VNĐ).');
        return;
      }
      parsedTarget = numeric;
    }

    const candidate: PcPartItem = {
      id: createPartId(),
      name: trimmedName,
      ...(trimmedUrl ? { url: trimmedUrl } : {}),
      ...(parsedTarget !== undefined ? { targetPrice: parsedTarget } : {}),
    };

    const validated = PcPartItemSchema.safeParse(candidate);
    if (!validated.success) {
      setFormError('Thông tin linh kiện chưa hợp lệ, vui lòng kiểm tra lại.');
      return;
    }

    onConfigChange({ items: [...config.items, validated.data] });
    setNameInput('');
    setUrlInput('');
    setTargetInput('');
    setShowAddForm(false);
    shell?.setSettingsOpen(false);
  };

  const handleSaveManualPrice = (itemId: string) => {
    setManualError(null);
    const cleaned = manualPriceInput.replace(/[.,\s]/g, '');
    const numeric = Number(cleaned);
    if (!Number.isInteger(numeric) || numeric <= 0) {
      setManualError('Nhập giá VNĐ hợp lệ (số nguyên dương).');
      return;
    }

    const nextItems = config.items.map((item) =>
      item.id === itemId
        ? {
            ...item,
            manualPrice: numeric,
            lastKnownPrice: numeric,
            lastCheckedAt: toVnIsoTimestamp(),
            lastStatus: 'manual' as const,
            lastStatusNote: 'Cập nhật thủ công',
          }
        : item,
    );
    onConfigChange({ items: nextItems });
    setManualEditingId(null);
    setManualPriceInput('');
  };

  const handleDeleteItem = (itemId: string) => {
    onConfigChange({
      items: config.items.filter((item) => item.id !== itemId),
    });
    if (manualEditingId === itemId) {
      setManualEditingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {isAddingOpen ? (
        <form
          onSubmit={handleAddSubmit}
          className="space-y-2 border-b border-[var(--border-subtle)] pb-3"
        >
          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
              Gợi ý nhanh (bấm để điền sẵn tên &amp; mục tiêu)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PC_PART_QUICK_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleFillPresetInForm(preset)}
                  className="inline-flex min-h-[28px] items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)] transition-colors [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
            <div>
              <label
                htmlFor={`pc-name-${instanceId}`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Tên linh kiện
              </label>
              <input
                ref={nameInputRef}
                id={`pc-name-${instanceId}`}
                type="text"
                value={nameInput}
                onChange={(event) => setNameInput(event.target.value)}
                placeholder="VD: RTX 4060 Ti 8GB"
                className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label
                htmlFor={`pc-target-${instanceId}`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Giá mục tiêu (VNĐ)
              </label>
              <input
                id={`pc-target-${instanceId}`}
                type="number"
                min={1}
                step={1000}
                value={targetInput}
                onChange={(event) => setTargetInput(event.target.value)}
                placeholder="VD: 9500000"
                className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`pc-url-${instanceId}`}
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              URL shop VN (GearVN, Phong Vũ, MemoryZone, An Phát, HACOM...)
            </label>
            <input
              ref={urlInputRef}
              id={`pc-url-${instanceId}`}
              type="url"
              value={urlInput}
              onChange={(event) => setUrlInput(event.target.value)}
              placeholder="https://gearvn.com/products/..."
              className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
            />
          </div>

          {formError ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {formError}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                shell?.setSettingsOpen(false);
                setFormError(null);
              }}
              className="inline-flex h-7 items-center rounded-md border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
            >
              Đóng
            </button>
            <button
              type="submit"
              className="inline-flex h-7 items-center rounded-md bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
            >
              Lưu linh kiện
            </button>
          </div>
        </form>
      ) : null}

      {config.items.length === 0 ? (
        <div
          data-testid="pc-price-empty-state"
          className="flex flex-col items-center justify-center gap-2.5 py-2 text-center"
        >
          <p className="text-xs text-[var(--text-secondary)]">
            Chọn nhanh linh kiện phổ biến để theo dõi ngay, hoặc dán link shop VN:
          </p>
          <div
            role="group"
            aria-label="Gợi ý nhanh linh kiện PC"
            className="flex flex-wrap justify-center gap-1.5"
          >
            {PC_PART_QUICK_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleQuickAddPreset(preset)}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-[transform,border-color] duration-[150ms] active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:border-[var(--accent-border)]"
              >
                <Plus className="h-3 w-3 text-[var(--accent)]" strokeWidth={2} />
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
          {!isAddingOpen ? (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              Thêm linh kiện
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="tabular-nums text-xs text-[var(--text-secondary)]">
              {config.items.length}/10 linh kiện
            </span>
            <div className="flex items-center gap-1.5">
              {config.items.some((item) => Boolean(item.url)) ? (
                <button
                  type="button"
                  onClick={() => void refreshAll()}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
                >
                  <RefreshCw className="h-3 w-3" strokeWidth={1.5} />
                  <span>Cập nhật tất cả</span>
                </button>
              ) : null}
              {!isAddingOpen ? (
                <button
                  type="button"
                  onClick={() => setShowAddForm(true)}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
                >
                  <Plus className="h-3 w-3" strokeWidth={2} />
                  <span>Thêm</span>
                </button>
              ) : null}
            </div>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {config.items.map((item) => {
              const displayPrice =
                item.lastStatus === 'manual'
                  ? (item.manualPrice ?? item.lastKnownPrice)
                  : (item.lastKnownPrice ?? item.manualPrice);

              const hitTarget =
                displayPrice !== undefined &&
                item.targetPrice !== undefined &&
                displayPrice <= item.targetPrice;

              const isItemLoading = Boolean(loadingMap[item.id]);
              const isManualOpen = manualEditingId === item.id;
              const safeItemUrl =
                item.url && isHttpsUrl(item.url) ? item.url : null;

              return (
                <div key={item.id} className="space-y-2 py-2.5 first:pt-1 last:pb-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {item.name}
                        </span>
                        {safeItemUrl ? (
                          <a
                            href={safeItemUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Mở trang sản phẩm ${item.name}`}
                            className="shrink-0 text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
                          >
                            <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                          </a>
                        ) : null}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                        {item.shop ? <span>{item.shop}</span> : null}
                        {item.targetPrice ? (
                          <span className="tabular-nums">
                            Mục tiêu: {formatVnd(item.targetPrice)}
                          </span>
                        ) : null}
                        {hitTarget ? (
                          <span className="inline-flex items-center gap-0.5 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                            <Check className="h-3 w-3" strokeWidth={2} />
                            Đạt mục tiêu
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                        {displayPrice !== undefined ? formatVnd(displayPrice) : 'Chưa có giá'}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {item.url ? (
                          <button
                            type="button"
                            disabled={isItemLoading}
                            onClick={() => void refreshItem(item.id)}
                            aria-label={`Làm mới giá ${item.name}`}
                            title="Làm mới giá"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${isItemLoading ? 'animate-spin' : ''}`}
                              strokeWidth={1.5}
                            />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            if (isManualOpen) {
                              setManualEditingId(null);
                              setManualError(null);
                            } else {
                              setManualEditingId(item.id);
                              setManualPriceInput(
                                displayPrice !== undefined ? String(displayPrice) : '',
                              );
                              setManualError(null);
                            }
                          }}
                          aria-label={`Nhập giá thủ công cho ${item.name}`}
                          title="Nhập giá thủ công"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id)}
                          aria-label={`Xóa ${item.name}`}
                          title="Xóa linh kiện"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {item.lastStatus === 'blocked' || item.lastStatus === 'error' ? (
                    <div className="flex items-center justify-between gap-2 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                      <span className="min-w-0 truncate">
                        {item.lastStatus === 'blocked'
                          ? 'Trang web chặn/tải động — vui lòng nhập giá thủ công.'
                          : (item.lastStatusNote ?? 'Lỗi khi lấy giá.')}
                      </span>
                      {!isManualOpen ? (
                        <button
                          type="button"
                          onClick={() => {
                            setManualEditingId(item.id);
                            setManualPriceInput(
                              displayPrice !== undefined ? String(displayPrice) : '',
                            );
                          }}
                          className="shrink-0 font-medium underline"
                        >
                          Nhập giá
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {isManualOpen ? (
                    <div className="space-y-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
                      <label
                        htmlFor={`manual-price-${item.id}`}
                        className="block text-[11px] font-medium text-[var(--text-secondary)]"
                      >
                        Nhập giá thủ công (VNĐ)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          id={`manual-price-${item.id}`}
                          type="number"
                          min={1}
                          step={1000}
                          value={manualPriceInput}
                          onChange={(event) => setManualPriceInput(event.target.value)}
                          placeholder="VD: 8990000"
                          className="tabular-nums h-7 min-w-0 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveManualPrice(item.id)}
                          className="inline-flex h-7 shrink-0 items-center rounded bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)]"
                        >
                          Lưu
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setManualEditingId(null);
                            setManualError(null);
                          }}
                          className="inline-flex h-7 shrink-0 items-center rounded border border-[var(--border-subtle)] px-2 text-xs text-[var(--text-secondary)]"
                        >
                          Hủy
                        </button>
                      </div>
                      {manualError ? (
                        <p role="alert" className="text-[11px] text-red-600 dark:text-red-400">
                          {manualError}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
