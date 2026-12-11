importScripts("token-logic.js");

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === "ra-tokens-captured") {
    const payload = msg.payload || {};
    const record = {
      access_token: payload.access_token || null,
      refresh_token: payload.refresh_token || null,
      expires_in: payload.expires_in || null,
      captured_at: new Date().toISOString(),
    };

    chrome.storage.local.set({ ra_last_tokens: record }, () => {
      chrome.action.setBadgeText({ text: record.refresh_token ? "OK" : "" });
      chrome.action.setBadgeBackgroundColor({ color: "#45B8A6" });
    });
  }
});



// Conversa com a página do Next RA (externally_connectable).
chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
  if (!isAllowedOrigin(senderOrigin(sender))) {
    sendResponse({ ok: false });
    return false;
  }
  if (!msg) return false;
  if (msg.type === "ping") {
    sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
    return false;
  }
  if (msg.type === "getToken") {
    chrome.storage.local.get("ra_last_tokens", (data) => {
      const record = data && data.ra_last_tokens;
      const token = pickToken(record, msg.requestedAt);
      if (token) {
        chrome.storage.local.remove("ra_last_tokens", () => {
          chrome.action.setBadgeText({ text: "" });
          sendResponse({ refresh_token: token });
        });
      } else {
        sendResponse({ refresh_token: null });
      }
    });
    return true;
  }
  return false;
});
