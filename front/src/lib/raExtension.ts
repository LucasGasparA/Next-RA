/** Conversa com a extensão do Next RA via chrome.runtime.sendMessage (externally_connectable). */

interface ChromeRuntime {
  sendMessage: (id: string, msg: unknown, cb: (res: unknown) => void) => void;
  lastError?: { message?: string };
}

function runtime(): ChromeRuntime | null {
  const c = (window as unknown as { chrome?: { runtime?: ChromeRuntime } }).chrome;
  return c?.runtime && typeof c.runtime.sendMessage === 'function' ? c.runtime : null;
}

const TIMEOUT = Symbol('timeout');

/** Envia uma mensagem; resolve null se a extensão não existe/não responde, TIMEOUT se demorou. */
function send(id: string, msg: unknown, timeoutMs: number): Promise<unknown> {
  return new Promise((resolve) => {
    const rt = runtime();
    if (!rt) {
      resolve(null);
      return;
    }
    const timer = setTimeout(() => resolve(TIMEOUT), timeoutMs);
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

/** Versão da extensão instalada ('0' se ela não informar), ou null se ela não respondeu. */
export async function pingExtension(id: string): Promise<string | null> {
  const res = await send(id, { type: 'ping' }, 1500);
  if (typeof res !== 'object' || res === null || (res as { ok?: unknown }).ok !== true) return null;
  const v = (res as { version?: unknown }).version;
  return typeof v === 'string' && v ? v : '0';
}

/** Primeira versão com o "sync" (a 1.1 só capturava token e ignora a mensagem). */
export const MIN_EXTENSION_VERSION = '1.2';

/** a >= b, comparando "1.10" > "1.2" por partes numéricas. */
export function versionAtLeast(a: string, b: string): boolean {
  const pa = a.split('.').map((x) => Number.parseInt(x, 10) || 0);
  const pb = b.split('.').map((x) => Number.parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d > 0;
  }
  return true;
}

export type SyncResult =
  | { ok: true; items: Array<Record<string, unknown>>; complete: boolean }
  | { ok: false; error: 'not_logged_in' | 'http' | 'network' | 'timeout' | 'unknown'; status?: number };

export const SYNC_TIMEOUT_MS = 3 * 60 * 1000;

/** Pede à extensão para buscar todas as reclamações numa aba logada do Reclame Aqui. */
export async function syncViaExtension(id: string, timeoutMs = SYNC_TIMEOUT_MS): Promise<SyncResult> {
  const res = await send(id, { type: 'sync' }, timeoutMs);
  if (res === TIMEOUT) return { ok: false, error: 'timeout' };
  if (typeof res !== 'object' || res === null) return { ok: false, error: 'unknown' };
  const r = res as { ok?: unknown; items?: unknown; complete?: unknown; error?: unknown; status?: unknown };
  if (r.ok === true && Array.isArray(r.items)) return { ok: true, items: r.items as Array<Record<string, unknown>>, complete: r.complete === true };
  if (r.error === 'not_logged_in' || r.error === 'network' || r.error === 'timeout') return { ok: false, error: r.error };
  if (r.error === 'http') return { ok: false, error: 'http', status: typeof r.status === 'number' ? r.status : undefined };
  return { ok: false, error: 'unknown' };
}

export function syncErrorMessage(r: Extract<SyncResult, { ok: false }>): string {
  switch (r.error) {
    case 'not_logged_in':
      return 'Faça login no Reclame Aqui (área da empresa) neste navegador e tente de novo.';
    case 'http':
      return `O Reclame Aqui recusou a busca (status ${r.status ?? '?'}). Tente de novo em instantes.`;
    case 'timeout':
      return 'O Reclame Aqui demorou para responder. Tente de novo.';
    case 'network':
      return 'Não consegui falar com o Reclame Aqui. Confira a internet e tente de novo.';
    default:
      return 'A extensão não conseguiu buscar as reclamações. Tente de novo.';
  }
}
