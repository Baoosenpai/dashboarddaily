/* global DASHBOARD_EMBED_URL, chrome */

const frame = document.getElementById('hud-frame');
const statusOverlay = document.getElementById('status-overlay');
const statusTitle = document.getElementById('status-title');
const statusMessage = document.getElementById('status-message');
const retryButton = document.getElementById('retry-btn');
const targetUrlLabel = document.getElementById('target-url');

const DEFAULT_DASHBOARD_STORAGE_KEY = 'vn_dashboard_doc_v1';
// Match the dashboard importer's normalized document cap (UTF-8 bytes).
const MAX_STORAGE_UTF8_BYTES = 2 * 1024 * 1024;
const ALLOWED_STORAGE_KEYS = new Set([
  DEFAULT_DASHBOARD_STORAGE_KEY,
  'vn_dashboard_corrupted_backup',
]);

let activeAbortController = null;
let loadTimeoutId = null;

function getExpectedEmbedOrigin() {
  const raw =
    typeof DASHBOARD_EMBED_URL === 'string' ? DASHBOARD_EMBED_URL.trim() : '';
  if (!isAllowedEmbedUrl(raw)) {
    return null;
  }
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

function sendStorageReply(source, targetOrigin, payload) {
  if (!source || typeof source.postMessage !== 'function') {
    return;
  }
  source.postMessage(payload, targetOrigin);
}

async function handleFrameMessage(event) {
  const expectedOrigin = getExpectedEmbedOrigin();
  if (!expectedOrigin || event.origin !== expectedOrigin) {
    return;
  }
  if (!frame || event.source !== frame.contentWindow) {
    return;
  }

  const data = event.data;
  if (!data || typeof data !== 'object') {
    return;
  }

  const { type, requestId } = data;
  if (typeof requestId !== 'string' || !requestId || requestId.length > 128) {
    return;
  }

  if (
    type !== 'HUD_STORAGE_GET' &&
    type !== 'HUD_STORAGE_SET' &&
    type !== 'HUD_STORAGE_REMOVE'
  ) {
    return;
  }

  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    sendStorageReply(event.source, event.origin, {
      type: 'HUD_STORAGE_RESULT',
      requestId,
      ok: false,
      error: 'STORAGE_UNAVAILABLE',
    });
    return;
  }

  try {
    if (type === 'HUD_STORAGE_GET') {
      const key =
        typeof data.key === 'string' && ALLOWED_STORAGE_KEYS.has(data.key)
          ? data.key
          : DEFAULT_DASHBOARD_STORAGE_KEY;
      const stored = await chrome.storage.local.get(key);
      sendStorageReply(event.source, event.origin, {
        type: 'HUD_STORAGE_RESULT',
        requestId,
        ok: true,
        value: stored[key] ?? null,
      });
      return;
    }

    if (type === 'HUD_STORAGE_SET') {
      const key =
        typeof data.key === 'string' && ALLOWED_STORAGE_KEYS.has(data.key)
          ? data.key
          : null;
      if (!key || typeof data.value !== 'string') {
        sendStorageReply(event.source, event.origin, {
          type: 'HUD_STORAGE_RESULT',
          requestId,
          ok: false,
          error: 'INVALID_PAYLOAD',
        });
        return;
      }
      if (data.value.length > MAX_STORAGE_UTF8_BYTES ||
          new TextEncoder().encode(data.value).byteLength > MAX_STORAGE_UTF8_BYTES) {
        sendStorageReply(event.source, event.origin, {
          type: 'HUD_STORAGE_RESULT',
          requestId,
          ok: false,
          error: 'PAYLOAD_TOO_LARGE',
        });
        return;
      }
      await chrome.storage.local.set({ [key]: data.value });
      sendStorageReply(event.source, event.origin, {
        type: 'HUD_STORAGE_RESULT',
        requestId,
        ok: true,
      });
      return;
    }

    const rawKeys = Array.isArray(data.keys)
      ? data.keys
      : typeof data.key === 'string'
        ? [data.key]
        : [DEFAULT_DASHBOARD_STORAGE_KEY];
    const safeKeys = rawKeys.filter(
      (k) => typeof k === 'string' && ALLOWED_STORAGE_KEYS.has(k),
    );
    if (safeKeys.length > 0) {
      await chrome.storage.local.remove(safeKeys);
    }
    sendStorageReply(event.source, event.origin, {
      type: 'HUD_STORAGE_RESULT',
      requestId,
      ok: true,
    });
  } catch {
    sendStorageReply(event.source, event.origin, {
      type: 'HUD_STORAGE_RESULT',
      requestId,
      ok: false,
      error: 'STORAGE_FAILED',
    });
  }
}

function isAllowedEmbedUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') {
      return true;
    }
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

function clearPendingTimers() {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (loadTimeoutId !== null) {
    window.clearTimeout(loadTimeoutId);
    loadTimeoutId = null;
  }
}

function showLoadingState() {
  statusOverlay.hidden = false;
  statusOverlay.dataset.state = 'loading';
  statusTitle.textContent = 'Đang kết nối Dashboard...';
  statusMessage.textContent =
    'Đang tải thanh phụ VN Life Dashboard. Vui lòng đợi trong giây lát.';
  retryButton.hidden = true;
  retryButton.disabled = false;
}

function showErrorState(customMessage) {
  clearPendingTimers();
  frame.hidden = true;
  statusOverlay.hidden = false;
  statusOverlay.dataset.state = 'error';
  statusTitle.textContent = 'Chưa kết nối được tới VN Life Dashboard';
  statusMessage.textContent =
    customMessage ||
    'Hãy bật server local (npm run dev tại localhost:3000) hoặc kiểm tra mạng và URL trong extension/config.js.';
  retryButton.hidden = false;
  retryButton.disabled = false;
}

function showFrameReady() {
  clearPendingTimers();
  statusOverlay.hidden = true;
  statusOverlay.dataset.state = 'ready';
  frame.hidden = false;
}

async function probeEndpointReachable(url, signal) {
  await fetch(url, {
    method: 'HEAD',
    mode: 'no-cors',
    cache: 'no-store',
    signal,
  });
}

async function connectDashboard() {
  clearPendingTimers();

  const embedUrl =
    typeof DASHBOARD_EMBED_URL === 'string' ? DASHBOARD_EMBED_URL.trim() : '';
  targetUrlLabel.textContent = embedUrl || 'Chưa cấu hình URL';

  if (!isAllowedEmbedUrl(embedUrl)) {
    showErrorState(
      'URL nhúng trong extension/config.js không hợp lệ. Chỉ cho phép https:// hoặc http://localhost.',
    );
    return;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    showErrorState(
      'Trình duyệt đang ngoại tuyến. Vui lòng kiểm tra kết nối mạng rồi thử lại.',
    );
    return;
  }

  showLoadingState();
  const controller = new AbortController();
  activeAbortController = controller;
  const probeTimer = window.setTimeout(() => controller.abort(), 5000);

  try {
    await probeEndpointReachable(embedUrl, controller.signal);
  } catch {
    window.clearTimeout(probeTimer);
    if (controller.signal.aborted) {
      showErrorState(
        'Hết thời gian chờ kết nối tới máy chủ Dashboard. Kiểm tra lại npm run dev hoặc URL đã cấu hình.',
      );
    } else {
      showErrorState();
    }
    return;
  }

  window.clearTimeout(probeTimer);

  loadTimeoutId = window.setTimeout(() => {
    if (statusOverlay.dataset.state !== 'ready') {
      showErrorState(
        'Khung Side Panel phản hồi chậm bất thường. Bấm "Thử kết nối lại" để tải lại.',
      );
    }
  }, 10000);

  frame.hidden = true;
  frame.src = embedUrl;
}

frame.addEventListener('load', () => {
  if (frame.getAttribute('src')) {
    showFrameReady();
  }
});

frame.addEventListener('error', () => {
  showErrorState();
});

retryButton.addEventListener('click', () => {
  retryButton.disabled = true;
  void connectDashboard();
});

window.addEventListener('message', (event) => {
  void handleFrameMessage(event);
});

window.addEventListener('offline', () => {
  showErrorState(
    'Mất kết nối mạng. Vui lòng kiểm tra lại Internet hoặc máy chủ local rồi thử lại.',
  );
});

window.addEventListener('online', () => {
  if (statusOverlay.dataset.state === 'error') {
    void connectDashboard();
  }
});

void connectDashboard();
