/** Conversa com a extensão "RA Token Capturer" via chrome.runtime.sendMessage (externally_connectable). */

interface ChromeRuntime {
  sendMessage: (id: string, msg: unknown, cb: (res: unknown) => void) => void;
  lastError?: { message?: string };
}

function runtime(): ChromeRuntime | null {
  const c = (window as unknown as { chrome?: { runtime?: ChromeRuntime } }).chrome;
  return c?.runtime && typeof c.runtime.sendMessage === 'function' ? c.runtime : null;
}

/** Envia uma mensagem; resolve null se a extensão não existe/não responde. */
function send(id: string, msg: unknown, timeoutMs: number): Promise<unknown> {
  return new Promise((resolve) => {
    const rt = runtime();
    if (!rt) {
      resolve(null);
      return;
    }
    const timer = setTimeout(() => resolve(null), timeoutMs);
    try {
      rt.sendMessage(id, msg, (res) => {
        clearTimeout(timer);
        // Ler lastError evita o aviso "Unchecked runtime.lastError".
        resolve(rt.lastError ? null : res);
      });
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

export async function pingExtension(id: string): Promise<boolean> {
  const res = await send(id, { type: 'ping' }, 1500);
  return typeof res === 'object' && res !== null && (res as { ok?: unknown }).ok === true;
}

const POLL_EVERY_MS = 2000;
const POLL_MAX_MS = 5 * 60 * 1000;

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal.removeEventListener('abort', done);
      resolve();
    }
    signal.addEventListener('abort', done);
  });
}

/** Pergunta à extensão a cada 2 s (até 5 min) pelo refresh_token capturado depois de requestedAt. */
export async function pollToken(id: string, requestedAt: number, signal: AbortSignal): Promise<string> {
  const deadline = Date.now() + POLL_MAX_MS;
  while (!signal.aborted && Date.now() < deadline) {
    const res = await send(id, { type: 'getToken', requestedAt }, 5000);
    const token = typeof res === 'object' && res !== null ? (res as { refresh_token?: unknown }).refresh_token : null;
    if (typeof token === 'string' && token) return token;
    await sleep(POLL_EVERY_MS, signal);
  }
  throw new Error(signal.aborted ? 'Cancelado.' : 'Tempo esgotado.');
}
