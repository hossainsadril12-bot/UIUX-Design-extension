import { browser, defineBackground } from '#imports';

export default defineBackground(() => {
  browser.action.onClicked.addListener((tab) => {
    if (tab.id === undefined) return;
    browser.tabs.sendMessage(tab.id, { type: 'toggle-panel' }).catch(() => {
      // No content script: restricted page, or tab opened before install. Reload the tab.
    });
  });
});
