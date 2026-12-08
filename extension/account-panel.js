/* global chrome */
(() => {
  const get = id => document.getElementById(id);
  const shell = get('panel-account');
  const button = get('panel-account-button');
  const menu = get('panel-account-menu');
  const status = get('panel-account-status');
  const retry = get('panel-account-retry');
  if (!shell || !button || !menu || !status || !retry) return;
  let current = null;
  let busy = false;
  let refreshing = false;
  let waiting = false;
  let refreshGeneration = 0;

  const messages = {
    'not-configured': 'Đăng nhập chưa bật cho bản extension này.',
    'not-allowed': 'Tài khoản Google này chưa được phép đăng nhập.',
    'profile-unavailable': 'Chưa tạo được hồ sơ. Vui lòng thử lại sau.',
    'session-unavailable': 'Web đã đăng nhập nhưng Side Panel chưa nhận được phiên.',
    'failed': 'Đăng nhập chưa hoàn tất. Bạn có thể thử lại.',
    'cancelled': 'Đã hủy đăng nhập. Bạn vẫn có thể dùng Dashboard.',
    'network': 'Chưa kết nối được. Vui lòng thử lại.',
  };

  function message(value = '', showRetry = false) {
    status.textContent = value;
    status.hidden = !value;
    retry.hidden = !showRetry;
  }

  function closeMenu() {
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }

  function renderAccount(account) {
    if (account && current && account.name === current.name && account.avatarUrl === current.avatarUrl) return;
    current = account;
    button.replaceChildren();
    if (!account) {
      closeMenu();
      button.removeAttribute('aria-expanded');
      button.setAttribute('aria-label', 'Đăng nhập bằng Google trong tab mới');
      button.textContent = 'Đăng nhập ↗';
      return;
    }

    const avatar = document.createElement('span');
    avatar.className = 'panel-account-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = Array.from(account.name || 'D')[0].toUpperCase();
    try {
      const url = new URL(account.avatarUrl);
      if (url.protocol === 'https:' && /^lh[0-9]+\.googleusercontent\.com$/.test(url.hostname) &&
          !url.username && !url.password && !url.port) {
        const image = new Image();
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        image.addEventListener('load', () => avatar.replaceChildren(image), { once: true });
        image.src = url.href;
      }
    } catch { /* Initial remains visible. */ }
    button.append(avatar, 'Tài khoản');
    button.setAttribute('aria-expanded', String(!menu.hidden));
    button.setAttribute('aria-label', 'Tùy chọn tài khoản');
    get('panel-account-name').textContent = account.name || 'Tài khoản Google';
  }

  async function refresh() {
    if (refreshing || busy) return;
    refreshing = true;
    const generation = refreshGeneration;
    try {
      const info = await chrome.runtime.sendMessage({ type: 'account-status' });
      if (generation !== refreshGeneration) return;
      if (info?.checkFailed || !info || typeof info.available !== 'boolean') {
        message(messages.network, true);
        return;
      }
      if (!info.available) {
        message(messages['not-configured'], true);
        return;
      }
      waiting = Boolean(info?.pending);
      renderAccount(info?.account ?? null);
      button.disabled = false;
      if (info?.pending && !current) message('Đang chờ đăng nhập ở tab mới…');
      else if (info?.result && messages[info.result]) message(messages[info.result], info.result === 'session-unavailable');
      else message();
    } catch {
      if (generation === refreshGeneration) message(messages.network, true);
    } finally { refreshing = false; }
  }

  button.addEventListener('click', async () => {
    if (current) {
      menu.hidden = !menu.hidden;
      button.setAttribute('aria-expanded', String(!menu.hidden));
      return;
    }
    busy = true;
    button.disabled = true;
    try {
      const result = await chrome.runtime.sendMessage({ type: 'account-login' });
      if (!result?.ok) message(messages[result?.reason] || messages.network, true);
      else if (!result.alreadySignedIn) { waiting = true; message('Đang chờ đăng nhập ở tab mới…'); }
      if (result?.alreadySignedIn) { busy = false; void refresh(); }
    } catch { message(messages.network); }
    finally { busy = false; button.disabled = false; }
  });

  get('panel-account-sign-out').addEventListener('click', async () => {
    busy = true;
    ++refreshGeneration; // Ignore a refresh that started before this logout.

    try {
      const result = await chrome.runtime.sendMessage({ type: 'account-logout' });
      if (result?.ok) { renderAccount(null); message('Đã đăng xuất.'); button.focus(); }
      else message('Chưa đăng xuất được. Vui lòng thử lại.');
    } catch { message(messages.network); }
    finally { busy = false; }
  });

  document.addEventListener('click', event => {
    if (!shell.contains(event.target)) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) { closeMenu(); button.focus(); }
  });
  window.addEventListener('focus', () => void refresh());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refresh();
  });
  retry.addEventListener('click', () => void refresh());
  let lastPoll = 0;
  setInterval(() => {
    if (document.visibilityState !== 'visible' || (!waiting && Date.now() - lastPoll < 30_000)) return;
    lastPoll = Date.now();
    void refresh();
  }, 3000);
  shell.hidden = false;
  void refresh();
})();
