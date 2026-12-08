/* global chrome, importScripts */

importScripts("account-background.js");

async function configureSidePanel() {
  // Opera declares its sidebar in the generated manifest instead.
  if (!chrome.sidePanel?.setPanelBehavior) return;
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch (error) {
    console.error('[VN Life Dashboard] Không thể cấu hình Side Panel:', error);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void configureSidePanel();
});

chrome.runtime.onStartup.addListener(() => {
  void configureSidePanel();
});

void configureSidePanel();
