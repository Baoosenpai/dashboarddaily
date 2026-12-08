import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExportImportModal } from '@/components/layout/ExportImportModal';
import { useDashboard } from '@/hooks/useDashboard';
import { DashboardSizeError } from '@/lib/domain/dashboard-size';
import { serializeDashboardExport } from '@/lib/domain/export-import';
import { createDashboardFromTemplate } from '@/lib/domain/templates';

const storage = vi.hoisted(() => ({ loadDocument: vi.fn(), saveDocument: vi.fn() }));
vi.mock('@/lib/storage/extension-storage-adapter', () => ({
  extensionDashboardRepository: storage,
}));

const current = { ...createDashboardFromTemplate('it-life'), name: 'Bảng hiện tại' };
const incoming = { ...current, name: 'Bản sao lưu mới' };

function Harness({ onClose }: { onClose: () => void }) {
  const { document, notice, importDocument } = useDashboard({ mode: 'embed' });
  return (
    <>
      <p data-testid="active-dashboard">{document?.name}</p>
      <p data-testid="dashboard-notice">{notice?.message}</p>
      <ExportImportModal open document={document} onClose={onClose} onImportDocument={importDocument} />
    </>
  );
}

async function startImport() {
  storage.loadDocument.mockResolvedValue({ document: current });
  const onClose = vi.fn();
  render(<Harness onClose={onClose} />);
  await waitFor(() => expect(screen.getByTestId('active-dashboard')).toHaveTextContent(current.name));
  fireEvent.click(screen.getByRole('button', { name: 'Nhập cấu hình (.json)' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: serializeDashboardExport(incoming) } });
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra & Nhập' }));
  return onClose;
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('Dashboard import save feedback', () => {
  it('waits for acknowledgement and keeps the dialog and current dashboard when the bridge refuses storage', async () => {
    const message = 'Cấu hình vượt giới hạn 2 MiB.';
    let rejectSave!: (error: unknown) => void;
    storage.saveDocument.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectSave = reject; }));
    const onClose = await startImport();
    expect(screen.getByRole('button', { name: 'Đang lưu…' })).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('dashboard-notice')).not.toHaveTextContent('Đã nhập');
    await act(async () => rejectSave(new DashboardSizeError(message)));
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByTestId('active-dashboard')).toHaveTextContent(current.name);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('reports the on-device pending copy instead of claiming a timeout was stored in the extension', async () => {
    storage.saveDocument.mockResolvedValueOnce('pending');
    const onClose = await startImport();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(screen.getByTestId('dashboard-notice')).toHaveTextContent('đang chờ lưu vào Side Panel');
    expect(screen.getByTestId('active-dashboard')).toHaveTextContent(incoming.name);
  });

  it('reports success after acknowledgement', async () => {
    storage.saveDocument.mockResolvedValueOnce(undefined);
    const onClose = await startImport();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(screen.getByTestId('dashboard-notice')).toHaveTextContent('Đã nhập cấu hình');
    expect(screen.getByTestId('active-dashboard')).toHaveTextContent(incoming.name);
  });
});
