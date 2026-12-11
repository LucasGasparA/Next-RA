import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';

interface Props {
  onSuccess: () => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}

/** Formulário de colar o refresh_token (usado na Setup e no modal "Trocar token"). */
export function TokenForm({ onSuccess, onCancel, autoFocus }: Props) {
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post('/api/token', { refresh_token: token.trim() });
      onSuccess();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : 'Erro desconhecido');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <textarea
        placeholder="Cole o refresh_token aqui"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        autoFocus={autoFocus}
      />
      {onCancel ? (
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? 'Conectando...' : 'Conectar'}
          </button>
        </div>
      ) : (
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Conectando...' : 'Conectar'}
        </button>
      )}
    </form>
  );
}
