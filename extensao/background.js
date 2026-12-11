importScripts("token-logic.js", "sync-logic.js");

// O servidor do Next RA não consegue falar com o Reclame Aqui (Cloudflare bloqueia).
// Quem busca as reclamações é esta extensão, de dentro de uma aba do RA já logada,
// usando o token do próprio site. Só quando alguém clica em "Atualizar agora".

const RA_TAB_PATTERN = "https://www.reclameaqui.com.br/*";
const RA_START_URL = "https://www.reclameaqui.com.br/area-da-empresa/";
const LOAD_TIMEOUT_MS = 45000;
const AFTER_LOAD_DELAY_MS = 2000;
// Tudo termina antes de 2,5 min (a página do Next RA desiste em 3 min e o Chrome
// encerra o service worker em 5): assim a aba que abrimos sempre é fechada.
const SYNC_BUDGET_MS = 140000;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function waitTabComplete(tabId, maxMs) {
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
    const timer = setTimeout(finish, Math.max(0, maxMs));
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError) return finish();
      if (tab && tab.status === "complete") finish();
    });
  });
}

async function runInTab(tabId, deadlineAt) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func: fetchAllInPage,
    args: [{ deadlineAt }],
  });
  const res = results && results[0] && results[0].result;
  return res || { error: "script" };
}

async function syncWithNewTab(deadlineAt) {
  const tab = await chrome.tabs.create({ url: RA_START_URL, active: false });
  try {
    await waitTabComplete(tab.id, Math.min(LOAD_TIMEOUT_MS, deadlineAt - Date.now()));
    await sleep(AFTER_LOAD_DELAY_MS); // tempo para o site gravar o token (tk)
    if (Date.now() >= deadlineAt) return { error: "timeout" };
    try {
      const res = await runInTab(tab.id, deadlineAt);
      return res.error === "script" ? { error: "not_logged_in" } : res;
    } catch (e) {
      // A aba nova caiu no login, num desafio ou em outro domínio: o RA não está logado aqui.
      return { error: "not_logged_in" };
    }
  } finally {
    chrome.tabs.remove(tab.id, () => void chrome.runtime.lastError);
  }
}

async function runSync() {
  const deadlineAt = Date.now() + SYNC_BUDGET_MS;
  const tabs = await chrome.tabs.query({ url: RA_TAB_PATTERN });
  const existing =
    tabs.find((t) => !t.discarded && t.url && t.url.includes("/area-da-empresa")) || tabs.find((t) => !t.discarded);
  if (existing) {
    try {
      const res = await runInTab(existing.id, deadlineAt);
      // Aba aberta mas com token vencido (ou numa página pública): tenta numa aba nova da área da empresa.
      if (res.error !== "not_logged_in") return res;
    } catch (e) {
      /* aba inacessível: cai para uma aba nova */
    }
  }
  if (Date.now() >= deadlineAt) return { error: "timeout" };
  return syncWithNewTab(deadlineAt);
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
