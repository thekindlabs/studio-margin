// Studio Margin - background service worker.
// The panel is registered once, globally (no per-tab options), so it stays
// open when you switch tabs. If the browser has no chrome.sidePanel API
// (possible in some Brave builds), a single docked popup window is used.

const HAS_SIDE_PANEL = !!(chrome.sidePanel && chrome.sidePanel.setPanelBehavior);
const PANEL_URL = chrome.runtime.getURL("sidepanel.html");

function setup() {
  if (HAS_SIDE_PANEL) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
}

chrome.runtime.onInstalled.addListener(() => {
  setup();
  chrome.contextMenus.create({
    id: "add-selection",
    title: "Add selection to Studio Margin",
    contexts: ["selection"],
  });
});
chrome.runtime.onStartup.addListener(setup);

async function openFallbackWindow() {
  const { popupId } = await chrome.storage.session.get("popupId");
  if (popupId) {
    try {
      await chrome.windows.update(popupId, { focused: true });
      return;
    } catch (e) {
      // window was closed, fall through and create a new one
    }
  }
  const host = await chrome.windows.getLastFocused({ windowTypes: ["normal"] });
  const width = 380;
  const win = await chrome.windows.create({
    url: PANEL_URL,
    type: "popup",
    width,
    height: host.height || 800,
    left: (host.left || 0) + (host.width || 1200) - width,
    top: host.top || 0,
  });
  await chrome.storage.session.set({ popupId: win.id });
}

function openPanel(windowId) {
  if (HAS_SIDE_PANEL && windowId != null) {
    return chrome.sidePanel.open({ windowId });
  }
  return openFallbackWindow();
}

if (!HAS_SIDE_PANEL) {
  chrome.action.onClicked.addListener(() => openFallbackWindow());
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "open-panel") {
    openPanel(tab && tab.windowId).catch(() => {});
  }
});

// Right-click selected text. The panel is the only writer of note data, so
// the selection is queued in session storage and the panel appends it.
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== "add-selection" || !info.selectionText || !tab) return;
  const opened = openPanel(tab.windowId); // must start inside the user gesture
  (async () => {
    const { pending = [] } = await chrome.storage.session.get("pending");
    pending.push({ text: info.selectionText, url: tab.url || "", title: tab.title || "" });
    await chrome.storage.session.set({ pending });
    await opened.catch(() => {});
  })();
});
