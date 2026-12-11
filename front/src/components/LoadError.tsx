import { ApiError } from '../api';

/** Estado de erro de carregamento (500, rede) com "Tentar novamente". Um 401 já redireciona: não mostra nada. */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (error instanceof ApiError && error.status === 401) return null;
  return (
    <>
      <div className="bg-glow"></div>
      <div className="empty-state" role="alert">
        <p>Não foi possível carregar os dados. Verifique a conexão e tente de novo.</p>
        <button type="button" className="btn" onClick={onRetry}>
          Tentar novamente
        </button>
      </div>
    </>
  );
}
