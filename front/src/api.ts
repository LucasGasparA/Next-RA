export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let onUnauthorized: () => void = () => {
  if (window.location.pathname !== '/login') window.location.assign('/login');
};

/** Troca o destino do redirecionamento em 401 (o App aponta para o roteador). */
export function setUnauthorizedHandler(fn: () => void): void {
  onUnauthorized = fn;
}

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    throw new ApiError(0, `Erro de rede: ${err instanceof Error ? err.message : String(err)}`);
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (res.status === 401) {
    onUnauthorized();
    throw new ApiError(401, errorOf(json) ?? 'Não autenticado.');
  }
  if (!res.ok) throw new ApiError(res.status, errorOf(json) ?? 'Erro desconhecido');
  return json as T;
}

function errorOf(json: unknown): string | null {
  if (json !== null && typeof json === 'object' && 'error' in json) {
    const e = (json as { error: unknown }).error;
    if (typeof e === 'string' && e) return e;
  }
  return null;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
};

/** Texto de um erro para os toasts ("Erro ao salvar ...: " + isto). */
export function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
