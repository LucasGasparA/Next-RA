import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api, errMessage } from '../api';
import { pingExtension, pollToken } from '../lib/raExtension';
import { useToast } from './Toast';

type Phase = 'idle' | 'checking' | 'missing' | 'waiting' | 'saving';

interface Props {
  /** Chamado depois que o token foi salvo no servidor. */
  onConnected: () => void;
}

/** Botão "Conectar ao Reclame Aqui": pega o token pela extensão, sem copiar e colar. */
export function ConnectRaButton({ onConnected }: Props) {
  const toast = useToast();
  const config = useQuery({ queryKey: ['config'], queryFn: () => api.get<{ raExtensionId: string | null }>('/api/config') });
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  async function start() {
    setError(null);
    const ctl = new AbortController();
    abort.current = ctl;
    const id = config.data?.raExtensionId ?? null;
    if (!id) {
      setPhase('missing');
      return;
    }
    setPhase('checking');
    const present = await pingExtension(id);
    if (ctl.signal.aborted) return;
    if (!present) {
      setPhase('missing');
      return;
    }
    const requestedAt = Date.now();
    window.open('https://www.reclameaqui.com.br/', '_blank');
    setPhase('waiting');
    let token: string;
    try {
      token = await pollToken(id, requestedAt, ctl.signal);
    } catch {
      if (!ctl.signal.aborted) setError('Não recebi o token a tempo. Tente conectar de novo.');
      setPhase('idle');
      return;
    }
    if (ctl.signal.aborted) return;
    setPhase('saving');
    try {
      await api.post('/api/token', { refresh_token: token });
    } catch (err) {
      setError(errMessage(err));
      setPhase('idle');
      return;
    }
    setPhase('idle');
    toast.show('Conectado ao Reclame Aqui', 'ok');
    onConnected();
  }

  function cancel() {
    abort.current?.abort();
    setPhase('idle');
  }

  return (
    <div className="connect-ra">
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      {phase === 'missing' && (
        <div className="panel-note" role="status">
          <p style={{ margin: '0 0 6px' }}>Não encontrei a extensão neste navegador. Para instalar:</p>
          <ol style={{ margin: '0 0 10px', paddingLeft: 18 }}>
            <li>
              Baixe a pasta <code>extensao</code> do{' '}
              <a href="https://github.com/LucasGasparA/Next-RA/tree/main/extensao" target="_blank" rel="noopener noreferrer">
                repositório
              </a>
              .
            </li>
            <li>
              Abra <code>chrome://extensions</code> e ative o Modo do desenvolvedor.
            </li>
            <li>Clique em Carregar sem compactação e escolha a pasta.</li>
          </ol>
        </div>
      )}
      {phase === 'waiting' ? (
        <>
          <p className="panel-note" role="status">
            Aguardando login no Reclame Aqui…
          </p>
          <button type="button" className="btn btn-ghost" onClick={cancel}>
            Cancelar
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn"
          disabled={phase === 'checking' || phase === 'saving' || config.isPending}
          onClick={() => void start()}
        >
          {phase === 'checking' ? 'Procurando a extensão...' : phase === 'saving' ? 'Salvando...' : 'Conectar ao Reclame Aqui'}
        </button>
      )}
    </div>
  );
}
