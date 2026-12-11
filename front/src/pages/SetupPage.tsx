import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { ConnectRaButton } from '../components/ConnectRaButton';
import { useToast } from '../components/Toast';
import { TokenForm } from '../components/TokenForm';
import { useMe } from '../hooks/useMe';
import { isAdmin } from '../types';

export function SetupPage() {
  const me = useMe();
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();

  const forbidden = me.data !== undefined && !isAdmin(me.data.role);
  useEffect(() => {
    if (forbidden) navigate('/', { replace: true });
  }, [forbidden, navigate]);

  if (!me.data || forbidden) return null;

  return (
    <>
      <div className="bg-glow"></div>
      <div className="auth-wrap">
        <div className="auth-card" style={{ width: 430 }}>
          <div className="auth-wordmark">
            <span className="dot"></span>Next RA
          </div>
          <p className="auth-meta">Conectar ao Reclame Aqui</p>
          <p className="auth-note">
            Cole o <code>refresh_token</code> capturado pela extensão do navegador (ou obtido via Postman/DevTools com{' '}
            <code>scope=openid offline_access</code>). Ele fica salvo cifrado no servidor — não precisa colar de novo a
            cada visita, só se expirar ou for revogado.
          </p>
          <ConnectRaButton
            onConnected={() => {
              void qc.invalidateQueries({ queryKey: ['dashboard'] });
              navigate('/');
            }}
          />
          <p className="auth-note" style={{ marginTop: 14 }}>
            Ou cole o token manualmente:
          </p>
          <TokenForm
            autoFocus
            onSuccess={() => {
              toast.queue('Token conectado com sucesso.', 'ok');
              void qc.invalidateQueries({ queryKey: ['dashboard'] });
              navigate('/');
            }}
          />
        </div>
      </div>
    </>
  );
}
