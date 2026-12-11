/** Reclame Aqui API client (main.py refresh_access_token / fetch_all_complaints). */
import type { RawComplaint } from '../domain/types.js';

export const AUTH_URL = 'https://www.reclameaqui.com.br/auth/token';
export const REALM = 'reclameaqui-company';
export const COMPANY_ID = 'p1Btc0t8z6-PpaR3';
export const COMPLAINTS_API_URL = 'https://iosearch.reclameaqui.com.br/raichu-io-site-search-v1/complains/company';
export const PAGE_SIZE = 10;

export const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
  Origin: 'https://www.reclameaqui.com.br',
  Referer: 'https://www.reclameaqui.com.br/',
};

export const COMPANY_HEADERS: Record<string, string> = {
  'company-id': COMPANY_ID,
  realm: REALM,
};

export class RaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RaError';
  }
}

export async function refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
  const resp = await fetch(AUTH_URL, {
    method: 'POST',
    headers: { ...BROWSER_HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ realm: REALM, refresh_token: refreshToken }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!resp.ok) {
    throw new RaError(
      `Falha ao renovar o token (${resp.status}). Se for 401, o refresh_token provavelmente expirou/foi revogado — ` +
        `reconecte ao Reclame Aqui (botão "Conectar ao Reclame Aqui") ou cole um novo token. ` +
        `Se for 403, pode ser bloqueio de bot/WAF na chamada.`,
    );
  }
  const payload = (await resp.json()) as { access_token: string; refresh_token?: string };
  return { accessToken: payload.access_token, refreshToken: payload.refresh_token ?? refreshToken };
}

export async function fetchAllComplaints(accessToken: string): Promise<{ items: RawComplaint[]; complete: boolean }> {
  const items: RawComplaint[] = [];
  const seen = new Set<string>();
  let index = 0;
  let totalExpected: number | null = null;
  const body = JSON.stringify({ filtroModeracao: null, filtroStatusDeAvaliacao: null });

  for (;;) {
    const qs = `index=${index}&deleted=bool:false&offset=${PAGE_SIZE}&company=${COMPANY_ID}&order=created&orderType=desc`;
    const resp = await fetch(`${COMPLAINTS_API_URL}?${qs}`, {
      method: 'POST',
      headers: {
        ...BROWSER_HEADERS,
        ...COMPANY_HEADERS,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body,
      signal: AbortSignal.timeout(30_000),
    });
    if (!resp.ok) throw new RaError(`Falha ao buscar reclamações (${resp.status}) em index=${index}.`);
    const payload = (await resp.json()) as { data?: RawComplaint[]; count?: number | null };

    const page = payload.data ?? [];
    if (payload.count !== undefined && payload.count !== null) totalExpected = payload.count;

    const idOf = (it: RawComplaint) => String(it.id || it.legacyId);
    const fresh = page.filter((it) => !seen.has(idOf(it)));
    for (const it of fresh) seen.add(idOf(it));
    items.push(...fresh);

    if (page.length === 0 || fresh.length === 0) break;
    if (totalExpected !== null && items.length >= totalExpected) break;
    index += PAGE_SIZE;
    if (index > 200_000) break;
  }

  const complete = totalExpected !== null && items.length >= totalExpected;
  if (!complete) {
    console.warn(
      totalExpected === null
        ? 'RA: a API não devolveu count; coleta tratada como PARCIAL (nada será desativado).'
        : `RA: coleta PARCIAL (count=${totalExpected}, coletadas=${items.length}); nada será desativado.`,
    );
  }
  return { items, complete };
}
