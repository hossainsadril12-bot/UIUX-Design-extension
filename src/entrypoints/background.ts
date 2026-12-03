import { browser, defineBackground } from '#imports';
import { handleCapture } from '@/lib/capture-handler';

export default defineBackground(() => {
  browser.action.onClicked.addListener((tab) => {
    if (tab.id === undefined) return;
    browser.tabs.sendMessage(tab.id, { type: 'toggle-panel' }).catch(() => {
      // No content script: restricted page, or tab opened before install. Reload the tab.
    });
  });

  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    const keepOpen = handleCapture(
      message,
      sender,
      sendResponse,
      (windowId) => browser.tabs.captureVisibleTab(windowId, { format: 'png' }),
      browser.runtime.id, // must never come from the sender
    );
    return keepOpen ? true : undefined; // true keeps the channel open for the async response
  });
});
