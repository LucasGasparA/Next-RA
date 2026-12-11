import { api } from '../api';
import { pingExtension, syncErrorMessage, syncViaExtension } from './raExtension';

/** A extensão do Next RA não está instalada (ou não respondeu) neste navegador. */
export class ExtensionMissingError extends Error {
  constructor() {
    super('Extensão do Next RA não encontrada neste navegador.');
    this.name = 'ExtensionMissingError';
  }
}

interface RefreshResponse {
  ok: true;
  total_ativas: number;
}

/**
 * "Atualizar agora": o servidor não fala com o Reclame Aqui (Cloudflare bloqueia), então a
 * extensão busca as reclamações numa aba logada do RA e a página as envia para /api/ingest.
 * No modo demo o servidor carrega o exemplo, sem extensão. Devolve o total de ativas.
 */
export async function updateNow(demo: boolean): Promise<number> {
  if (demo) return (await api.post<RefreshResponse>('/api/refresh')).total_ativas;
  const { raExtensionId } = await api.get<{ raExtensionId: string | null }>('/api/config');
  if (!raExtensionId || !(await pingExtension(raExtensionId))) throw new ExtensionMissingError();
  const res = await syncViaExtension(raExtensionId);
  if (!res.ok) throw new Error(syncErrorMessage(res));
  return (await api.post<RefreshResponse>('/api/ingest', { items: res.items, complete: res.complete })).total_ativas;
}
