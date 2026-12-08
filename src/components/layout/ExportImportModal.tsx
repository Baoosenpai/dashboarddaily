'use client';

import type { ImportSaveResult } from '@/lib/domain/contracts';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Check, Copy, Download, Upload, X } from 'lucide-react';
import {
  MAX_DASHBOARD_IMPORT_BYTES,
  MAX_DASHBOARD_IMPORT_KIB,
  parseDashboardImport,
  serializeDashboardExport,
} from '@/lib/domain/export-import';
import { validateWidgetConfig } from '@/lib/registry/widget-registry';
import type { DashboardDocument } from '@/lib/schemas/dashboard';

export interface ExportImportModalProps {
  open: boolean;
  document: DashboardDocument | null;
  onClose: () => void;
  onImportDocument: (doc: DashboardDocument) => Promise<ImportSaveResult>;
}

function ExportImportModalBody({
  document,
  onClose,
  onImportDocument,
}: Omit<ExportImportModalProps, 'open'>) {
  const [entered, setEntered] = useState(false);
  const [activeTab, setActiveTab] = useState<'export' | 'import'>('export');
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const downloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
      if (downloadTimerRef.current !== null) {
        clearTimeout(downloadTimerRef.current);
      }
    };
  }, [onClose]);

  const exportJson = useMemo(
    () => (document ? serializeDashboardExport(document) : ''),
    [document],
  );

  const handleCopy = async () => {
    if (!exportJson) return;
    try {
      await navigator.clipboard.writeText(exportJson);
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
      setCopied(true);
      copyTimerRef.current = setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1500);
    } catch {
      // Fallback: focus/select text if clipboard API unavailable
    }
  };

  const handleDownload = () => {
    if (!exportJson || typeof window === 'undefined') return;
    const blob = new Blob([exportJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `vn-dashboard-${dateStamp}.json`;
    window.document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    if (downloadTimerRef.current !== null) {
      clearTimeout(downloadTimerRef.current);
    }
    setDownloaded(true);
    downloadTimerRef.current = setTimeout(() => {
      setDownloaded(false);
      downloadTimerRef.current = null;
    }, 1200);
  };

  const loadFile = async (file: File) => {
    setImportError(null);
    setImportWarnings([]);

    if (file.size > MAX_DASHBOARD_IMPORT_BYTES) {
      setImportError(
        `Dung lượng tệp (${Math.ceil(file.size / 1024)} KiB) vượt quá giới hạn tối đa ${MAX_DASHBOARD_IMPORT_KIB} KiB.`,
      );
      return;
    }

    try {
      const content = await file.text();
      setImportText(content);
    } catch {
      setImportError('Không thể đọc nội dung tệp JSON.');
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void loadFile(file);
    }
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingFile(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void loadFile(file);
    }
  };

  const handleImportSubmit = async () => {
    if (importing) return;
    setImportError(null);
    setImportWarnings([]);

    const trimmed = importText.trim();
    if (!trimmed) {
      setImportError('Vui lòng chọn tệp JSON hoặc dán dữ liệu cấu hình cần nhập.');
      textareaRef.current?.focus();
      return;
    }

    const byteSize = new TextEncoder().encode(trimmed).length;
    if (byteSize > MAX_DASHBOARD_IMPORT_BYTES) {
      setImportError(
        `Dữ liệu JSON (${Math.ceil(byteSize / 1024)} KiB) vượt quá giới hạn ${MAX_DASHBOARD_IMPORT_KIB} KiB.`,
      );
      textareaRef.current?.focus();
      return;
    }

    const result = parseDashboardImport(trimmed, validateWidgetConfig);
    if (!result.ok) {
      setImportError(result.error);
      textareaRef.current?.focus();
      return;
    }

    if (result.warnings.length > 0) {
      setImportWarnings(result.warnings);
    }
    setImporting(true);
    try {
      const saved = await onImportDocument(result.document);
      if (!saved.ok) {
        setImportError(saved.error);
        return;
      }
      onClose();
    } catch {
      setImportError('Không thể lưu cấu hình dashboard vào bộ nhớ trình duyệt.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-import-modal-title"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 bg-black/50 transition-opacity duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
          entered ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        className={`glass-surface relative z-10 flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl overscroll-contain transition-[opacity,transform] duration-[170ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
          entered ? 'scale-100 opacity-100' : 'scale-[0.98] opacity-0'
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <div>
            <h2
              id="export-import-modal-title"
              className="text-base font-semibold text-[var(--text-primary)]"
            >
              Sao lưu &amp; Khôi phục JSON
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Xuất hoặc nhập cấu hình dashboard (tối đa {MAX_DASHBOARD_IMPORT_KIB} KB, schemaVersion 1).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại xuất nhập JSON"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors active:scale-[0.97] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--bg-subtle)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex border-b border-[var(--border-subtle)] px-4">
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className={`border-b-2 px-3 py-2.5 text-xs font-semibold ${
              activeTab === 'export'
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-secondary)]'
            }`}
          >
            Xuất cấu hình (.json)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`border-b-2 px-3 py-2.5 text-xs font-semibold ${
              activeTab === 'import'
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-secondary)]'
            }`}
          >
            Nhập cấu hình (.json)
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4">
          {activeTab === 'export' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--text-secondary)]">
                  Bao gồm vị trí lưới, kích thước và cấu hình riêng của từng widget.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!exportJson}
                    onClick={() => void handleCopy()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-transform active:scale-[0.97] disabled:opacity-50"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={2} />
                        <span>Đã sao chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={!exportJson}
                    onClick={handleDownload}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-[transform,background-color,color,opacity] duration-[150ms] active:scale-[0.97] disabled:opacity-50 ${
                      downloaded
                        ? 'bg-emerald-500 text-zinc-950'
                        : 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    }`}
                  >
                    {downloaded ? (
                      <>
                        <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
                        <span>Đã lưu</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Tải xuống .json</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <label htmlFor="export-json-preview" className="sr-only">
                Nội dung JSON xuất ra
              </label>
              <textarea
                id="export-json-preview"
                readOnly
                value={exportJson}
                rows={12}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
          ) : (
            <div className="space-y-3">
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center rounded-md border border-dashed p-4 text-center transition-colors ${
                  isDraggingFile
                    ? 'border-[var(--accent-primary)] bg-[var(--bg-subtle)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                }`}
              >
                <Upload
                  className="h-5 w-5 text-[var(--text-secondary)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                  Kéo thả tệp <span className="font-mono">.json</span> vào đây hoặc{' '}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="font-medium text-[var(--accent-primary)] underline underline-offset-2"
                  >
                    chọn từ máy tính
                  </button>
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="sr-only"
                  aria-label="Chọn tệp JSON cấu hình dashboard"
                />
              </div>

              <div>
                <label
                  htmlFor="import-json-input"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-primary)]"
                >
                  Hoặc dán trực tiếp nội dung JSON
                </label>
                <textarea
                  ref={textareaRef}
                  id="import-json-input"
                  value={importText}
                  onChange={(event) => {
                    setImportText(event.target.value);
                    if (importError) setImportError(null);
                  }}
                  placeholder='{"schemaVersion": 1, "app": "vn-life-dashboard", ...}'
                  rows={8}
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
                />
              </div>

              {importError ? (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                >
                  {importError}
                </div>
              ) : null}

              {importWarnings.length > 0 ? (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                  {importWarnings.join(' ')}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-8 items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-transform active:scale-[0.97]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void handleImportSubmit()}
                  disabled={importing}
                  className="inline-flex h-8 items-center rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] transition-transform active:scale-[0.97]"
                >
                  {importing ? 'Đang lưu…' : 'Kiểm tra & Nhập'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ExportImportModal({
  open,
  document,
  onClose,
  onImportDocument,
}: ExportImportModalProps) {
  if (!open) return null;
  return (
    <ExportImportModalBody
      document={document}
      onClose={onClose}
      onImportDocument={onImportDocument}
    />
  );
}
