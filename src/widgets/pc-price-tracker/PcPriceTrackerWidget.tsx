'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useWidgetShell } from '@/components/grid/WidgetShell';
import type { WidgetComponentProps } from '@/lib/registry/types';
import {
  PcSearchHealthResponseSchema,
  PcSearchQueryModelSchema,
  PcSearchResponseSchema,
  type ApiErrorResponse,
  type ApiSuccessResponse,
  type PcPricePayload,
  type PcSearchHealthResponse,
  type PcSearchProbeItem,
} from '@/lib/schemas/api';
import {
  PcPartItemSchema,
  type PcPartItem,
  type PcPartQuoteSnapshot,
  type PcPriceTrackerConfig,
} from '@/lib/schemas/widgets';
import { isHttpsUrl } from '@/lib/security/validators';

const MAX_TRACKED_ITEMS = 5;
const MODEL_STALE_MS = 6 * 60 * 60 * 1000;
const DEFAULT_PROBE_MODEL = 'Kingston Fury Beast 16GB DDR5';

function getProbeDotClass(status: PcSearchProbeItem['status']): string {
  if (status === 'ok') return 'bg-emerald-500';
  if (status === 'no_match') return 'bg-amber-500';
  return 'bg-red-500';
}

const PC_PART_QUICK_PRESETS: ReadonlyArray<{
  label: string;
  modelQuery: string;
  suggestedTargetPrice: number;
}> = [
  {
    label: 'Kingston Fury Beast 16GB DDR5',
    modelQuery: 'Kingston Fury Beast 16GB DDR5',
    suggestedTargetPrice: 1_450_000,
  },
  {
    label: 'Samsung 990 EVO 1TB',
    modelQuery: 'Samsung 990 EVO 1TB',
    suggestedTargetPrice: 1_990_000,
  },
  {
    label: 'RTX 4060 8GB',
    modelQuery: 'RTX 4060 8GB',
    suggestedTargetPrice: 7_990_000,
  },
  {
    label: 'Ryzen 5 7500F',
    modelQuery: 'Ryzen 5 7500F',
    suggestedTargetPrice: 3_890_000,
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

function normalizeIsoTimestamp(raw: string | undefined): string {
  if (raw && PcPartItemSchema.shape.lastCheckedAt.safeParse(raw).success) {
    return raw;
  }
  return toVnIsoTimestamp();
}

function formatRelativeUpdatedAt(
  isoString: string | undefined,
  nowMs: number,
): string | null {
  if (!isoString) return null;
  const parsedMs = Date.parse(isoString);
  if (!Number.isFinite(parsedMs)) return null;

  const diffMs = Math.max(0, nowMs - parsedMs);
  if (diffMs < 60_000) {
    return 'Vừa cập nhật';
  }
  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 60) {
    return `Cập nhật ${diffMinutes} phút trước`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `Cập nhật ${diffHours} giờ trước`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return `Cập nhật ${diffDays} ngày trước`;
}

function createPartId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `part-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `part-${Date.now().toString(36)}`;
}

function isModelTrackedItem(item: PcPartItem): boolean {
  return item.mode === 'model' || (!item.url && Boolean(item.modelQuery));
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
  const [addMode, setAddMode] = useState<'model' | 'url'>('model');
  const [modelInput, setModelInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [manualEditingId, setManualEditingId] = useState<string | null>(null);
  const [manualPriceInput, setManualPriceInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const [targetEditingId, setTargetEditingId] = useState<string | null>(null);
  const [targetPriceInput, setTargetPriceInput] = useState('');
  const [targetEditError, setTargetEditError] = useState<string | null>(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showProbePanel, setShowProbePanel] = useState(false);
  const [probeModelInput, setProbeModelInput] = useState('');
  const [probeLoading, setProbeLoading] = useState(false);
  const [probeResult, setProbeResult] = useState<PcSearchHealthResponse | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);

  const modelInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const configRef = useRef(config);
  const mountedRef = useRef(true);
  const initialStaleCheckedRef = useRef(false);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    mountedRef.current = true;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const commitItems = useCallback(
    (nextItems: PcPartItem[]) => {
      const nextConfig: PcPriceTrackerConfig = { items: nextItems };
      configRef.current = nextConfig;
      onConfigChange(nextConfig);
    },
    [onConfigChange],
  );

  const fetchModelItem = useCallback(
    async (itemId: string, modelQuery: string, forceRefresh = false) => {
      const normalizedModel = modelQuery.trim();
      if (normalizedModel.length < 2) return;

      setLoadingMap((prev) => ({ ...prev, [itemId]: true }));

      try {
        const searchParams = new URLSearchParams({ model: normalizedModel });
        if (forceRefresh) {
          searchParams.set('refresh', '1');
        }
        const response = await fetch(
          `/api/pc-price/search?${searchParams.toString()}`,
          {
            method: 'GET',
            cache: 'no-store',
          },
        );

        const rawJson: unknown = await response.json();
        if (!mountedRef.current) return;

        const latestItems = configRef.current.items;
        if (!latestItems.some((item) => item.id === itemId)) return;

        if (
          !response.ok ||
          (typeof rawJson === 'object' && rawJson !== null && 'error' in rawJson)
        ) {
          const errBody = rawJson as Partial<ApiErrorResponse>;
          const errMsg =
            errBody.error?.message ??
            `Không thể tìm giá model (HTTP ${response.status}).`;

          commitItems(
            latestItems.map((item) =>
              item.id === itemId
                ? {
                    ...item,
                    lastCheckedAt: toVnIsoTimestamp(),
                    lastStatus: 'error' as const,
                    lastStatusNote: errMsg.slice(0, 200),
                  }
                : item,
            ),
          );
          setNowMs(Date.now());
          return;
        }

        const parsedResponse = PcSearchResponseSchema.safeParse(rawJson);
        if (!parsedResponse.success) {
          commitItems(
            latestItems.map((item) =>
              item.id === itemId
                ? {
                    ...item,
                    lastCheckedAt: toVnIsoTimestamp(),
                    lastStatus: 'error' as const,
                    lastStatusNote: 'Phản hồi dữ liệu tìm giá không hợp lệ.',
                  }
                : item,
            ),
          );
          setNowMs(Date.now());
          return;
        }

        const payload = parsedResponse.data;
        const sanitizedQuotes: PcPartQuoteSnapshot[] = payload.quotes
          .slice(0, 3)
          .map((quote) => ({
            sourceId: quote.sourceId,
            sourceName: quote.sourceName.slice(0, 60),
            matchedTitle: quote.matchedTitle
              ? quote.matchedTitle.slice(0, 240)
              : null,
            priceVnd: quote.priceVnd,
            url: quote.url && isHttpsUrl(quote.url) ? quote.url : null,
            status: quote.status,
          }));

        const sanitizedSummary = {
          minPriceVnd: payload.summary.minPriceVnd,
          maxPriceVnd: payload.summary.maxPriceVnd,
          spreadVnd: payload.summary.spreadVnd,
          bestSourceName: payload.summary.bestSourceName
            ? payload.summary.bestSourceName.slice(0, 60)
            : null,
          matchedCount: payload.summary.matchedCount,
        };

        const hasMatch = sanitizedSummary.matchedCount > 0;
        const checkedIso = normalizeIsoTimestamp(payload.updatedAt);

        commitItems(
          latestItems.map((item) => {
            if (item.id !== itemId) return item;
            const nextStatus: PcPartItem['lastStatus'] = hasMatch
              ? 'ok'
              : 'error';
            const nextNote = payload.stale
              ? 'Đang hiển thị dữ liệu cache cũ'
              : hasMatch
                ? undefined
                : 'Chưa tìm thấy sản phẩm khớp model tại 3 shop.';

            return {
              ...item,
              mode: 'model',
              modelQuery: payload.model,
              quotes: sanitizedQuotes,
              searchSummary: sanitizedSummary,
              shop: sanitizedSummary.bestSourceName ?? item.shop,
              lastKnownPrice:
                sanitizedSummary.minPriceVnd ?? item.lastKnownPrice,
              lastCheckedAt: checkedIso,
              lastStatus: nextStatus,
              lastStatusNote: nextNote,
            };
          }),
        );
        setNowMs(Date.now());
      } catch (err) {
        if (!mountedRef.current) return;
        const latestItems = configRef.current.items;
        if (!latestItems.some((item) => item.id === itemId)) return;

        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Lỗi kết nối khi tìm giá model.';
        commitItems(
          latestItems.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  lastCheckedAt: toVnIsoTimestamp(),
                  lastStatus: 'error' as const,
                  lastStatusNote: msg.slice(0, 200),
                }
              : item,
          ),
        );
        setNowMs(Date.now());
      } finally {
        if (mountedRef.current) {
          setLoadingMap((prev) => {
            const next = { ...prev };
            delete next[itemId];
            return next;
          });
        }
      }
    },
    [commitItems],
  );

  const refreshUrlItem = useCallback(
    async (itemId: string) => {
      const target = configRef.current.items.find((item) => item.id === itemId);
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

        if (!mountedRef.current) return;
        const latestItems = configRef.current.items;
        if (!latestItems.some((item) => item.id === itemId)) return;

        if (!response.ok || 'error' in body) {
          const errCode = 'error' in body ? body.error.code : 'UPSTREAM_ERROR';
          const errMsg =
            'error' in body
              ? body.error.message
              : `Không thể lấy giá (HTTP ${response.status}).`;

          const isBlocked =
            response.status === 422 || errCode === 'BLOCKED_OR_DYNAMIC';

          commitItems(
            latestItems.map((item) =>
              item.id === itemId
                ? {
                    ...item,
                    lastCheckedAt: toVnIsoTimestamp(),
                    lastStatus: isBlocked
                      ? ('blocked' as const)
                      : ('error' as const),
                    lastStatusNote: errMsg.slice(0, 200),
                  }
                : item,
            ),
          );

          if (isBlocked) {
            setManualEditingId(itemId);
            const fallbackVal = target.manualPrice ?? target.lastKnownPrice ?? '';
            setManualPriceInput(fallbackVal ? String(fallbackVal) : '');
            setManualError(null);
          }
          setNowMs(Date.now());
          return;
        }

        commitItems(
          latestItems.map((item) =>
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
          ),
        );
        setNowMs(Date.now());
      } catch (err) {
        if (!mountedRef.current) return;
        const latestItems = configRef.current.items;
        if (!latestItems.some((item) => item.id === itemId)) return;

        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Lỗi kết nối khi kiểm tra giá.';
        commitItems(
          latestItems.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  lastCheckedAt: toVnIsoTimestamp(),
                  lastStatus: 'error' as const,
                  lastStatusNote: msg.slice(0, 200),
                }
              : item,
          ),
        );
        setNowMs(Date.now());
      } finally {
        if (mountedRef.current) {
          setLoadingMap((prev) => {
            const next = { ...prev };
            delete next[itemId];
            return next;
          });
        }
      }
    },
    [commitItems],
  );

  const refreshItem = useCallback(
    async (itemId: string, forceRefresh = false) => {
      const target = configRef.current.items.find((item) => item.id === itemId);
      if (!target) return;

      if (isModelTrackedItem(target)) {
        const query = (target.modelQuery ?? target.name).trim();
        await fetchModelItem(itemId, query, forceRefresh);
        return;
      }

      if (target.url) {
        await refreshUrlItem(itemId);
      }
    },
    [fetchModelItem, refreshUrlItem],
  );

  const refreshAll = useCallback(async () => {
    const refreshable = configRef.current.items.filter(
      (item) => isModelTrackedItem(item) || Boolean(item.url),
    );
    for (const item of refreshable) {
      await refreshItem(item.id, true);
    }
  }, [refreshItem]);

  useEffect(() => {
    if (!registerRefresh) return;
    registerRefresh(refreshAll);
    return () => registerRefresh(null);
  }, [registerRefresh, refreshAll]);

  // One-shot refresh on mount ONLY when persisted model data is older than 6 hours (no setInterval)
  useEffect(() => {
    if (initialStaleCheckedRef.current) return;
    initialStaleCheckedRef.current = true;

    const currentItems = configRef.current.items;
    const now = Date.now();
    const staleIds: string[] = [];

    for (const item of currentItems) {
      if (!isModelTrackedItem(item) || !item.lastCheckedAt) continue;
      const checkedMs = Date.parse(item.lastCheckedAt);
      if (Number.isFinite(checkedMs) && now - checkedMs >= MODEL_STALE_MS) {
        staleIds.push(item.id);
      }
    }

    if (staleIds.length === 0) return;

    const timer = window.setTimeout(() => {
      if (!mountedRef.current) return;
      for (const id of staleIds) {
        void refreshItem(id, false);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [refreshItem]);

  const isAddingOpen = showAddForm || settingsOpen;

  const closeAddForm = () => {
    setFormError(null);
    setShowAddForm(false);
    shell?.setSettingsOpen(false);
  };

  const handleQuickAddPreset = (preset: (typeof PC_PART_QUICK_PRESETS)[number]) => {
    setFormError(null);
    if (configRef.current.items.length >= MAX_TRACKED_ITEMS) {
      setFormError(`Tối đa ${MAX_TRACKED_ITEMS} linh kiện trong một widget.`);
      return;
    }

    const candidate: PcPartItem = {
      id: createPartId(),
      name: preset.label,
      mode: 'model',
      modelQuery: preset.modelQuery,
      targetPrice: preset.suggestedTargetPrice,
    };
    const validated = PcPartItemSchema.safeParse(candidate);
    if (!validated.success) return;

    commitItems([...configRef.current.items, validated.data]);
    void fetchModelItem(validated.data.id, preset.modelQuery, false);
  };

  const handleFillPresetInForm = (preset: (typeof PC_PART_QUICK_PRESETS)[number]) => {
    setFormError(null);
    if (addMode === 'model') {
      setModelInput(preset.modelQuery);
      setTargetInput(String(preset.suggestedTargetPrice));
      modelInputRef.current?.focus();
    } else {
      setNameInput(preset.label);
      setTargetInput(String(preset.suggestedTargetPrice));
      urlInputRef.current?.focus();
    }
  };

  const handleAddSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (configRef.current.items.length >= MAX_TRACKED_ITEMS) {
      setFormError(`Tối đa ${MAX_TRACKED_ITEMS} linh kiện trong một widget.`);
      return;
    }

    const trimmedTarget = targetInput.trim();
    let parsedTarget: number | undefined;
    if (trimmedTarget) {
      const numeric = Number(trimmedTarget.replace(/[.,\s]/g, ''));
      if (!Number.isInteger(numeric) || numeric <= 0) {
        setFormError('Giá mục tiêu phải là số nguyên dương (VNĐ).');
        return;
      }
      parsedTarget = numeric;
    }

    if (addMode === 'model') {
      const parsedModel = PcSearchQueryModelSchema.safeParse(modelInput);
      if (!parsedModel.success) {
        setFormError('Tên model phải có từ 2 đến 100 ký tự.');
        modelInputRef.current?.focus();
        return;
      }

      const candidate: PcPartItem = {
        id: createPartId(),
        name: parsedModel.data,
        mode: 'model',
        modelQuery: parsedModel.data,
        ...(parsedTarget !== undefined ? { targetPrice: parsedTarget } : {}),
      };

      const validated = PcPartItemSchema.safeParse(candidate);
      if (!validated.success) {
        setFormError('Thông tin model chưa hợp lệ, vui lòng kiểm tra lại.');
        return;
      }

      commitItems([...configRef.current.items, validated.data]);
      setModelInput('');
      setTargetInput('');
      closeAddForm();
      void fetchModelItem(validated.data.id, parsedModel.data, false);
      return;
    }

    const trimmedName = nameInput.trim();
    const trimmedUrl = urlInput.trim();

    if (!trimmedName) {
      setFormError('Vui lòng nhập tên linh kiện.');
      nameInputRef.current?.focus();
      return;
    }

    if (trimmedUrl && !isHttpsUrl(trimmedUrl)) {
      setFormError('URL sản phẩm phải bắt đầu bằng https://');
      urlInputRef.current?.focus();
      return;
    }

    const candidate: PcPartItem = {
      id: createPartId(),
      name: trimmedName,
      mode: 'url',
      ...(trimmedUrl ? { url: trimmedUrl } : {}),
      ...(parsedTarget !== undefined ? { targetPrice: parsedTarget } : {}),
    };

    const validated = PcPartItemSchema.safeParse(candidate);
    if (!validated.success) {
      setFormError('Thông tin linh kiện chưa hợp lệ, vui lòng kiểm tra lại.');
      return;
    }

    commitItems([...configRef.current.items, validated.data]);
    setNameInput('');
    setUrlInput('');
    setTargetInput('');
    closeAddForm();
  };

  const handleSaveManualPrice = (itemId: string) => {
    setManualError(null);
    const cleaned = manualPriceInput.replace(/[.,\s]/g, '');
    const numeric = Number(cleaned);
    if (!Number.isInteger(numeric) || numeric <= 0) {
      setManualError('Nhập giá VNĐ hợp lệ (số nguyên dương).');
      return;
    }

    commitItems(
      configRef.current.items.map((item) =>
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
      ),
    );
    setManualEditingId(null);
    setManualPriceInput('');
    setNowMs(Date.now());
  };

  const handleSaveTargetPrice = (itemId: string) => {
    setTargetEditError(null);
    const cleaned = targetPriceInput.replace(/[.,\s]/g, '').trim();

    let nextTarget: number | undefined;
    if (cleaned.length > 0) {
      const numeric = Number(cleaned);
      if (!Number.isInteger(numeric) || numeric <= 0) {
        setTargetEditError('Mục tiêu phải là số nguyên dương hoặc để trống.');
        return;
      }
      nextTarget = numeric;
    }

    commitItems(
      configRef.current.items.map((item) => {
        if (item.id !== itemId) return item;
        if (nextTarget === undefined) {
          const rest = { ...item };
          delete rest.targetPrice;
          return rest;
        }
        return { ...item, targetPrice: nextTarget };
      }),
    );
    setTargetEditingId(null);
    setTargetPriceInput('');
  };

  const handleDeleteItem = (itemId: string) => {
    commitItems(configRef.current.items.filter((item) => item.id !== itemId));
    if (manualEditingId === itemId) {
      setManualEditingId(null);
    }
    if (targetEditingId === itemId) {
      setTargetEditingId(null);
    }
  };

  const toggleItemCollapsed = (itemId: string) => {
    setCollapsedIds((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  };

  const handleToggleProbe = () => {
    setShowProbePanel((prev) => {
      const next = !prev;
      if (next && probeModelInput.trim() === '') {
        const activeModelItem = configRef.current.items.find(isModelTrackedItem);
        setProbeModelInput(
          activeModelItem?.modelQuery ?? activeModelItem?.name ?? DEFAULT_PROBE_MODEL,
        );
      }
      if (next) {
        setProbeError(null);
      }
      return next;
    });
  };

  const handleRunProbe = async (event?: FormEvent) => {
    event?.preventDefault();
    setProbeError(null);

    const candidate = probeModelInput.trim() || DEFAULT_PROBE_MODEL;
    const parsedModel = PcSearchQueryModelSchema.safeParse(candidate);
    if (!parsedModel.success) {
      setProbeError(
        parsedModel.error.issues[0]?.message ??
          'Tên model kiểm tra phải từ 2 đến 100 ký tự.',
      );
      return;
    }

    setProbeLoading(true);
    try {
      const params = new URLSearchParams({ model: parsedModel.data });
      const response = await fetch(`/api/pc-price/health?${params.toString()}`, {
        method: 'GET',
        cache: 'no-store',
      });
      const rawJson: unknown = await response.json();
      if (!mountedRef.current) return;

      if (
        !response.ok ||
        (typeof rawJson === 'object' && rawJson !== null && 'error' in rawJson)
      ) {
        const errBody = rawJson as Partial<ApiErrorResponse>;
        setProbeError(
          errBody.error?.message ??
            `Không thể kiểm tra nguồn (HTTP ${response.status}).`,
        );
        return;
      }

      const parsed = PcSearchHealthResponseSchema.safeParse(rawJson);
      if (!parsed.success) {
        setProbeError('Phản hồi dữ liệu kiểm tra nguồn không hợp lệ.');
        return;
      }

      setProbeResult(parsed.data);
    } catch (err) {
      if (!mountedRef.current) return;
      setProbeError(
        err instanceof Error && err.message
          ? err.message
          : 'Lỗi kết nối khi chạy kiểm tra nguồn.',
      );
    } finally {
      if (mountedRef.current) {
        setProbeLoading(false);
      }
    }
  };

  const hasRefreshableItems = config.items.some(
    (item) => isModelTrackedItem(item) || Boolean(item.url),
  );
  const reachedMaxItems = config.items.length >= MAX_TRACKED_ITEMS;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {isAddingOpen ? (
        <form
          onSubmit={handleAddSubmit}
          className="space-y-2.5 border-b border-[var(--border-subtle)] pb-3"
        >
          <div className="grid grid-cols-2 gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
            <button
              type="button"
              aria-pressed={addMode === 'model'}
              onClick={() => {
                setAddMode('model');
                setFormError(null);
              }}
              className={`inline-flex h-7 items-center justify-center gap-1 rounded text-[11px] font-medium transition-colors ${
                addMode === 'model'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Search className="h-3 w-3" strokeWidth={1.75} />
              <span>Tìm theo tên Model</span>
            </button>
            <button
              type="button"
              aria-pressed={addMode === 'url'}
              onClick={() => {
                setAddMode('url');
                setFormError(null);
              }}
              className={`inline-flex h-7 items-center justify-center gap-1 rounded text-[11px] font-medium transition-colors ${
                addMode === 'url'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Link2 className="h-3 w-3" strokeWidth={1.75} />
              <span>Dán link cụ thể</span>
            </button>
          </div>

          <div className="space-y-1">
            <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
              Gợi ý nhanh (bấm để điền sẵn model &amp; mục tiêu)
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

          {addMode === 'model' ? (
            <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`pc-model-${instanceId}`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Tên model linh kiện
                </label>
                <input
                  ref={modelInputRef}
                  id={`pc-model-${instanceId}`}
                  type="text"
                  value={modelInput}
                  onChange={(event) => setModelInput(event.target.value)}
                  placeholder="VD: Kingston Fury Beast 16GB DDR5"
                  className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label
                  htmlFor={`pc-target-${instanceId}`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Giá mục tiêu (tùy chọn, VNĐ)
                </label>
                <input
                  id={`pc-target-${instanceId}`}
                  type="number"
                  min={1}
                  step={1}
                  value={targetInput}
                  onChange={(event) => setTargetInput(event.target.value)}
                  placeholder="VD: 1450000"
                  className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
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
                    htmlFor={`pc-target-url-${instanceId}`}
                    className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Giá mục tiêu (tùy chọn, VNĐ)
                  </label>
                  <input
                    id={`pc-target-url-${instanceId}`}
                    type="number"
                    min={1}
                    step={1}
                    value={targetInput}
                    onChange={(event) => setTargetInput(event.target.value)}
                    placeholder="VD: 8990000"
                    className="tabular-nums h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor={`pc-url-${instanceId}`}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  URL sản phẩm (https://...)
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
            </div>
          )}

          {addMode === 'model' ? (
            <p className="text-[11px] text-[var(--text-secondary)]">
              Đối chiếu tự động từ pool 9 shop uy tín — chọn 3 giá tốt nhất (cache 6 giờ).
            </p>
          ) : null}

          {formError ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {formError}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeAddForm}
              className="inline-flex h-8 items-center rounded-md border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-secondary)]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={reachedMaxItems}
              className="inline-flex h-8 items-center gap-1 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
            >
              {addMode === 'model' ? (
                <>
                  <Search className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Tìm giá</span>
                </>
              ) : (
                <span>Lưu linh kiện</span>
              )}
            </button>
          </div>
        </form>
      ) : null}

      {showProbePanel ? (
        <div
          data-testid="pc-source-probe-panel"
          className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Kiểm tra 9 nguồn shop
              </span>
              {probeResult ? (
                <span className="tabular-nums rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-primary)]">
                  {probeResult.summary.okCount}/{probeResult.summary.totalSources} nguồn hoạt động
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setShowProbePanel(false)}
              aria-label="Đóng kiểm tra nguồn"
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3 w-3" strokeWidth={2} />
            </button>
          </div>

          <form onSubmit={(event) => void handleRunProbe(event)} className="flex items-center gap-1.5">
            <input
              type="text"
              aria-label="Tên model kiểm tra nguồn"
              value={probeModelInput}
              onChange={(event) => setProbeModelInput(event.target.value)}
              placeholder={DEFAULT_PROBE_MODEL}
              className="h-7 min-w-0 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={probeLoading}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3 w-3 ${probeLoading ? 'animate-spin' : ''}`}
                strokeWidth={2}
              />
              <span>{probeLoading ? 'Đang test...' : 'Chạy kiểm tra'}</span>
            </button>
          </form>

          {probeError ? (
            <p role="alert" className="text-[11px] text-red-600 dark:text-red-400">
              {probeError}
            </p>
          ) : null}

          {probeResult ? (
            <div
              role="list"
              aria-label="Kết quả kiểm tra 9 nguồn shop"
              className="max-h-[260px] divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70"
            >
              {probeResult.sources.map((src) => {
                const safeSearchUrl = isHttpsUrl(src.searchUrl) ? src.searchUrl : null;
                return (
                  <div
                    key={src.sourceId}
                    role="listitem"
                    className="flex items-center justify-between gap-2 px-2 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${getProbeDotClass(src.status)}`}
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {src.sourceName}
                        </span>
                        <span className="shrink-0 text-[10px] text-[var(--text-secondary)]">
                          {src.tier === 'primary' ? 'Ưu tiên' : 'Dự phòng'}
                        </span>
                      </div>
                      <p className="truncate pl-3.5 text-[10px] text-[var(--text-secondary)]">
                        {src.status === 'ok' && src.priceVnd !== null
                          ? `${formatVnd(src.priceVnd)} · ${src.latencyMs}ms${src.matchedTitle ? ` · ${src.matchedTitle}` : ''}`
                          : `${src.errorDetail ?? src.status} · ${src.latencyMs}ms`}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {src.status === 'ok' && src.priceVnd !== null ? (
                        <span className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatVnd(src.priceVnd)}
                        </span>
                      ) : src.status === 'no_match' ? (
                        <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                          Không khớp
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium text-red-600 dark:text-red-400">
                          {src.status === 'blocked'
                            ? 'Chặn/CF'
                            : src.status === 'timeout'
                              ? 'Timeout'
                              : src.status === 'parse_empty'
                                ? 'Parse rỗng'
                                : src.httpStatus
                                  ? `HTTP ${src.httpStatus}`
                                  : 'Lỗi'}
                        </span>
                      )}
                      {safeSearchUrl ? (
                        <a
                          href={safeSearchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Mở trang tìm kiếm ${src.sourceName}`}
                          title={`Kiểm tra trực tiếp ${src.sourceName}`}
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)]"
                        >
                          <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {config.items.length === 0 ? (
        <div
          data-testid="pc-price-empty-state"
          className="flex flex-col items-center justify-center gap-2.5 py-2 text-center"
        >
          <p className="text-xs text-[var(--text-secondary)]">
            Chọn nhanh model phổ biến để đối chiếu giá từ 9 shop uy tín ngay, hoặc nhập tên model:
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
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {!isAddingOpen ? (
              <button
                type="button"
                onClick={() => {
                  setAddMode('model');
                  setShowAddForm(true);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] active:scale-[0.97]"
              >
                <Search className="h-3.5 w-3.5" strokeWidth={2} />
                Tìm model linh kiện
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleToggleProbe}
              aria-expanded={showProbePanel}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
            >
              <Activity className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} />
              <span>Test nguồn</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="tabular-nums text-xs text-[var(--text-secondary)]">
              {config.items.length}/{MAX_TRACKED_ITEMS} linh kiện
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleProbe}
                aria-expanded={showProbePanel}
                title="Kiểm tra trạng thái 9 shop"
                className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
              >
                <Activity className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.75} />
                <span>Test nguồn</span>
              </button>
              {hasRefreshableItems ? (
                <button
                  type="button"
                  onClick={() => void refreshAll()}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97]"
                >
                  <RefreshCw className="h-3 w-3" strokeWidth={1.5} />
                  <span>Làm mới tất cả</span>
                </button>
              ) : null}
              {!isAddingOpen ? (
                <button
                  type="button"
                  disabled={reachedMaxItems}
                  onClick={() => {
                    setFormError(null);
                    setShowAddForm(true);
                  }}
                  title={
                    reachedMaxItems
                      ? `Đã đạt tối đa ${MAX_TRACKED_ITEMS} linh kiện`
                      : 'Thêm linh kiện'
                  }
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-primary)] active:scale-[0.97] disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" strokeWidth={2} />
                  <span>Thêm</span>
                </button>
              ) : null}
            </div>
          </div>

          {formError && !isAddingOpen ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {formError}
            </p>
          ) : null}

          <div className="divide-y divide-[var(--border-subtle)]">
            {config.items.map((item) => {
              const isModel = isModelTrackedItem(item);
              const quotes = item.quotes ?? [];
              const okQuotes = quotes.filter(
                (q) => q.status === 'ok' && q.priceVnd !== null,
              );
              const minQuotePrice =
                item.searchSummary?.minPriceVnd ??
                (okQuotes.length > 0
                  ? Math.min(...okQuotes.map((q) => q.priceVnd as number))
                  : undefined);

              const displayPrice =
                item.lastStatus === 'manual'
                  ? (item.manualPrice ?? item.lastKnownPrice ?? minQuotePrice)
                  : (minQuotePrice ?? item.lastKnownPrice ?? item.manualPrice);

              const hitTarget =
                displayPrice !== undefined &&
                item.targetPrice !== undefined &&
                displayPrice <= item.targetPrice;

              const matchedCount =
                item.searchSummary?.matchedCount ?? okQuotes.length;
              const isItemLoading = Boolean(loadingMap[item.id]);
              const isCollapsed = Boolean(collapsedIds[item.id]);
              const isManualOpen = manualEditingId === item.id;
              const isTargetOpen = targetEditingId === item.id;
              const safeItemUrl =
                item.url && isHttpsUrl(item.url) ? item.url : null;
              const relativeTime = formatRelativeUpdatedAt(
                item.lastCheckedAt,
                nowMs,
              );
              const isStaleCache = Boolean(
                item.lastStatusNote?.toLowerCase().includes('cache cũ'),
              );

              return (
                <div
                  key={item.id}
                  className="space-y-2 py-2.5 first:pt-1 last:pb-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => toggleItemCollapsed(item.id)}
                        aria-expanded={!isCollapsed}
                        className="group flex w-full items-center gap-1 text-left"
                      >
                        {isCollapsed ? (
                          <ChevronRight
                            className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]"
                            strokeWidth={1.75}
                          />
                        ) : (
                          <ChevronDown
                            className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]"
                            strokeWidth={1.75}
                          />
                        )}
                        <span className="truncate text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                          {item.name}
                        </span>
                      </button>

                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 pl-4 text-[11px] text-[var(--text-secondary)]">
                        {isModel ? (
                          <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                            {isItemLoading && quotes.length === 0
                              ? 'Đang tìm...'
                              : `${matchedCount} nguồn`}
                          </span>
                        ) : item.shop ? (
                          <span>{item.shop}</span>
                        ) : null}

                        {safeItemUrl ? (
                          <a
                            href={safeItemUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Mở trang sản phẩm ${item.name}`}
                            className="inline-flex items-center gap-0.5 text-[var(--text-secondary)] hover:text-[var(--accent)]"
                          >
                            <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                            <span>Link</span>
                          </a>
                        ) : null}

                        {item.lastStatus === 'manual' ? (
                          <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px]">
                            Thủ công
                          </span>
                        ) : null}

                        {hitTarget ? (
                          <span className="inline-flex items-center gap-0.5 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                            <Check className="h-3 w-3" strokeWidth={2} />
                            Đạt mục tiêu
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                        {isItemLoading && displayPrice === undefined
                          ? 'Đang tìm...'
                          : displayPrice !== undefined
                            ? `${isModel && item.lastStatus !== 'manual' && matchedCount > 0 ? 'Từ ' : ''}${formatVnd(displayPrice)}`
                            : 'Chưa có giá'}
                      </span>
                      {relativeTime && isCollapsed ? (
                        <span className="text-[10px] text-[var(--text-secondary)]">
                          {relativeTime}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {!isCollapsed ? (
                    <div className="space-y-2 pl-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                          {relativeTime ? (
                            <span>
                              {relativeTime}
                              {isStaleCache ? ' · Cache cũ' : ''}
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => {
                              if (isTargetOpen) {
                                setTargetEditingId(null);
                                setTargetEditError(null);
                              } else {
                                setTargetEditingId(item.id);
                                setTargetPriceInput(
                                  item.targetPrice ? String(item.targetPrice) : '',
                                );
                                setTargetEditError(null);
                              }
                            }}
                            className="tabular-nums underline decoration-dotted underline-offset-2 hover:text-[var(--text-primary)]"
                          >
                            {item.targetPrice
                              ? `Mục tiêu: ${formatVnd(item.targetPrice)}`
                              : '+ Đặt mục tiêu'}
                          </button>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {isModel || item.url ? (
                            <button
                              type="button"
                              disabled={isItemLoading}
                              onClick={() => void refreshItem(item.id, true)}
                              aria-label={`Làm mới giá ${item.name}`}
                              title="Làm mới giá"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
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
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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

                      {isTargetOpen ? (
                        <div className="space-y-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
                          <label
                            htmlFor={`target-price-${item.id}`}
                            className="block text-[11px] font-medium text-[var(--text-secondary)]"
                          >
                            Giá mục tiêu (VNĐ, để trống để xóa)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              id={`target-price-${item.id}`}
                              type="number"
                              min={0}
                              step={1}
                              value={targetPriceInput}
                              onChange={(event) =>
                                setTargetPriceInput(event.target.value)
                              }
                              placeholder="VD: 1450000"
                              className="tabular-nums h-7 min-w-0 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)]"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveTargetPrice(item.id)}
                              className="inline-flex h-7 shrink-0 items-center rounded bg-[var(--accent)] px-2.5 text-xs font-semibold text-[var(--accent-fg)]"
                            >
                              Lưu
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTargetEditingId(null);
                                setTargetEditError(null);
                              }}
                              className="inline-flex h-7 shrink-0 items-center rounded border border-[var(--border-subtle)] px-2 text-xs text-[var(--text-secondary)]"
                            >
                              Hủy
                            </button>
                          </div>
                          {targetEditError ? (
                            <p
                              role="alert"
                              className="text-[11px] text-red-600 dark:text-red-400"
                            >
                              {targetEditError}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      {isModel && isItemLoading && quotes.length === 0 ? (
                        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-2.5 py-2 text-[11px] text-[var(--text-secondary)]">
                          Đang dò giá từ các shop linh kiện uy tín...
                        </div>
                      ) : null}

                      {quotes.length > 0 ? (
                        <div className="space-y-1.5">
                          <div
                            role="list"
                            aria-label={`Bảng giá đối chiếu ${item.name}`}
                            className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70"
                          >
                            {quotes.slice(0, 3).map((quote) => {
                              const isBest =
                                quote.status === 'ok' &&
                                quote.priceVnd !== null &&
                                minQuotePrice !== undefined &&
                                quote.priceVnd === minQuotePrice;
                              const safeQuoteUrl =
                                quote.url && isHttpsUrl(quote.url)
                                  ? quote.url
                                  : null;

                              return (
                                <div
                                  key={quote.sourceId}
                                  role="listitem"
                                  className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                                        {quote.sourceName}
                                      </span>
                                      {isBest ? (
                                        <span className="shrink-0 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                                          Giá tốt nhất
                                        </span>
                                      ) : null}
                                    </div>
                                    {quote.matchedTitle ? (
                                      <p
                                        title={quote.matchedTitle}
                                        className="truncate text-[10px] text-[var(--text-secondary)]"
                                      >
                                        {quote.matchedTitle}
                                      </p>
                                    ) : null}
                                  </div>

                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {quote.status === 'ok' &&
                                    quote.priceVnd !== null ? (
                                      <>
                                        <span className="tabular-nums text-xs font-semibold text-[var(--text-primary)]">
                                          {formatVnd(quote.priceVnd)}
                                        </span>
                                        {safeQuoteUrl ? (
                                          <a
                                            href={safeQuoteUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            aria-label={`Mở ${quote.matchedTitle ?? item.name} tại ${quote.sourceName}`}
                                            title={`Mở trang ${quote.sourceName}`}
                                            className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)]"
                                          >
                                            <ExternalLink
                                              className="h-3 w-3"
                                              strokeWidth={1.5}
                                            />
                                          </a>
                                        ) : null}
                                      </>
                                    ) : quote.status === 'not_found' ? (
                                      <span className="text-[11px] text-[var(--text-secondary)]">
                                        Không có sẵn
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-amber-600 dark:text-amber-400">
                                        Lỗi tải
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {item.searchSummary?.spreadVnd != null &&
                          item.searchSummary.spreadVnd > 0 &&
                          matchedCount >= 2 ? (
                            <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                              Chênh lệch: {formatVnd(item.searchSummary.spreadVnd)}{' '}
                              giữa shop rẻ nhất &amp; đắt nhất
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      {item.lastStatus === 'blocked' ||
                      item.lastStatus === 'error' ? (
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
                                  displayPrice !== undefined
                                    ? String(displayPrice)
                                    : '',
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
                              step={1}
                              value={manualPriceInput}
                              onChange={(event) =>
                                setManualPriceInput(event.target.value)
                              }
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
                            <p
                              role="alert"
                              className="text-[11px] text-red-600 dark:text-red-400"
                            >
                              {manualError}
                            </p>
                          ) : null}
                        </div>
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
