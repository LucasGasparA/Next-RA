importScripts("token-logic.js", "sync-logic.js");

// O servidor do Next RA não consegue falar com o Reclame Aqui (Cloudflare bloqueia).
// Quem busca as reclamações é esta extensão, de dentro de uma aba do RA já logada,
// usando o token do próprio site. Só quando alguém clica em "Atualizar agora".

const RA_TAB_PATTERN = "https://www.reclameaqui.com.br/*";
const RA_START_URL = "https://www.reclameaqui.com.br/area-da-empresa/";
const LOAD_TIMEOUT_MS = 60000;
const AFTER_LOAD_DELAY_MS = 2000;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function waitTabComplete(tabId) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve();
    };
    const onUpdated = (id, info) => {
      if (id === tabId && info.status === "complete") finish();
    };
    const timer = setTimeout(finish, LOAD_TIMEOUT_MS);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError) return finish();
      if (tab && tab.status === "complete") finish();
    });
  });
}

async function runInTab(tabId) {
  const results = await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: fetchAllInPage });
  const res = results && results[0] && results[0].result;
  return res || { error: "script" };
}

async function syncWithNewTab() {
  const tab = await chrome.tabs.create({ url: RA_START_URL, active: false });
  try {
    await waitTabComplete(tab.id);
    await sleep(AFTER_LOAD_DELAY_MS); // tempo para o site gravar o token (tk)
    return await runInTab(tab.id);
  } finally {
    chrome.tabs.remove(tab.id, () => void chrome.runtime.lastError);
  }
}

async function runSync() {
  const tabs = await chrome.tabs.query({ url: RA_TAB_PATTERN });
  const existing =
    tabs.find((t) => !t.discarded && t.url && t.url.includes("/area-da-empresa")) || tabs.find((t) => !t.discarded);
  if (existing) {
    try {
      const res = await runInTab(existing.id);
      // Aba aberta mas com token vencido (ou numa página pública): tenta numa aba nova da área da empresa.
      if (res.error !== "not_logged_in") return res;
    } catch (e) {
      /* aba inacessível: cai para uma aba nova */
    }
  }
  return syncWithNewTab();
}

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
  if (msg.type === "sync") {
    runSync().then(sendResponse, (e) => sendResponse({ error: "script", message: String((e && e.message) || e) }));
    return true; // resposta assíncrona
  }
  return false;
});
