/* global DASHBOARD_EMBED_URL */

const frame = document.getElementById('hud-frame');
const statusOverlay = document.getElementById('status-overlay');
const statusTitle = document.getElementById('status-title');
const statusMessage = document.getElementById('status-message');
const retryButton = document.getElementById('retry-btn');
const targetUrlLabel = document.getElementById('target-url');

let activeAbortController = null;
let loadTimeoutId = null;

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
