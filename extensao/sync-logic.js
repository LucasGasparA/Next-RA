// Busca todas as reclamações de dentro de uma aba do Reclame Aqui já logada.
//
// IMPORTANTE: esta função é serializada por chrome.scripting.executeScript (world MAIN),
// então precisa ser AUTOCONTIDA: nada de referências a variáveis de fora dela.
// Na página ela usa window.fetch, localStorage e setTimeout; nos testes tudo isso
// vem injetado em `deps`. Carregada no service worker via importScripts e nos
// testes via `module`.
//
// `deps` só tem funções nos testes; o background passa só dados (JSON): {deadlineAt}.
// Resultado: {ok:true, items, complete} | {error:'not_logged_in'} | {error:'http', status}
//          | {error:'network'} | {error:'timeout'}
async function fetchAllInPage(deps) {
  const d = deps || {};
  const fetchImpl = d.fetch || ((url, init) => fetch(url, init));
  const storage = d.storage || localStorage;
  const nowMs = d.now || (() => Date.now());
  const sleep = d.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  // O site pode estar renovando o token bem nessa hora: espera um pouco por um válido.
  const waitMs = typeof d.waitMs === "number" ? d.waitMs : 10000;
  // Limites de tempo: cada página até 30 s; tudo até deadlineAt (padrão: 2 min a partir de agora).
  const pageTimeoutMs = typeof d.pageTimeoutMs === "number" ? d.pageTimeoutMs : 30000;
  const deadlineAt = typeof d.deadlineAt === "number" ? d.deadlineAt : nowMs() + 120000;
  const setTimer = d.setTimeout || ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = d.clearTimeout || ((t) => clearTimeout(t));

  const COMPANY_ID = "p1Btc0t8z6-PpaR3";
  const URL_BASE = "https://iosearch.reclameaqui.com.br/raichu-io-site-search-v1/complains/company";
  const PAGE_SIZE = 10;
  const MAX_INDEX = 200000;

  function jwtExpMs(token) {
    try {
      const part = token.split(".")[1];
      if (!part) return null;
      const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
      const padded = b64 + "===".slice((b64.length + 3) % 4);
      const payload = JSON.parse(atob(padded));
      return typeof payload.exp === "number" ? payload.exp * 1000 : null;
    } catch (e) {
      return null;
    }
  }

  function freshToken() {
    let tk = null;
    try {
      tk = storage.getItem("tk");
    } catch (e) {
      return null;
    }
    if (typeof tk !== "string") return null;
    tk = tk.trim().replace(/^"(.*)"$/, "$1");
    if (!tk) return null;
    const exp = jwtExpMs(tk);
    // Margem de 30 s para não começar com um token prestes a vencer.
    if (exp === null || exp <= nowMs() + 30000) return null;
    return tk;
  }

  let token = freshToken();
  for (let waited = 0; !token && waited < waitMs && nowMs() < deadlineAt; waited += 500) {
    await sleep(500);
    token = freshToken();
  }
  if (!token) return { error: "not_logged_in" };

  const items = [];
  const seen = new Set();
  let index = 0;
  let totalExpected = null;
  const body = JSON.stringify({ filtroModeracao: null, filtroStatusDeAvaliacao: null });

  for (;;) {
    const remaining = deadlineAt - nowMs();
    if (remaining <= 0) return { error: "timeout" };
    const qs =
      "index=" + index + "&deleted=bool:false&offset=" + PAGE_SIZE + "&company=" + COMPANY_ID + "&order=created&orderType=desc";
    let resp;
    let payload;
    const ctl = new AbortController();
    let timedOut = false;
    const timer = setTimer(() => {
      timedOut = true;
      ctl.abort();
    }, Math.min(pageTimeoutMs, remaining));
    try {
      resp = await fetchImpl(URL_BASE + "?" + qs, {
        method: "POST",
        headers: {
          Accept: "application/json, text/plain, */*",
          "company-id": COMPANY_ID,
          realm: "reclameaqui-company",
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body,
        signal: ctl.signal,
      });
      if (resp.status === 401) return { error: "not_logged_in" };
      if (!resp.ok) return { error: "http", status: resp.status };
      try {
        payload = await resp.json();
      } catch (e) {
        if (timedOut) return { error: "timeout" };
        return { error: "http", status: resp.status };
      }
    } catch (e) {
      return { error: timedOut ? "timeout" : "network" };
    } finally {
      clearTimer(timer);
    }
    const page = (payload && Array.isArray(payload.data) && payload.data) || [];
    if (payload && payload.count !== undefined && payload.count !== null) totalExpected = payload.count;

    const fresh = [];
    for (const it of page) {
      const id = String((it && (it.id || it.legacyId)) || "");
      if (!id || seen.has(id)) continue;
      seen.add(id);
      fresh.push(it);
    }
    for (const it of fresh) items.push(it);

    if (page.length === 0 || fresh.length === 0) break;
    if (totalExpected !== null && items.length >= totalExpected) break;
    index += PAGE_SIZE;
    if (index > MAX_INDEX) break;
  }

  const complete = totalExpected !== null && items.length >= totalExpected;
  return { ok: true, items, complete };
}

if (typeof module !== "undefined") module.exports = { fetchAllInPage };
