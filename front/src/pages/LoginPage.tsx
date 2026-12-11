import { useSearchParams } from 'react-router';

export const LOGIN_ERRORS: Record<string, string> = {
  not_allowed: 'Esse e-mail não tem acesso ao Next RA. Peça pra um admin liberar.',
  revoked: 'Seu acesso foi removido.',
  state: 'A sessão de login expirou. Tente de novo.',
  google: 'Não consegui confirmar o login com o Google. Tente de novo.',
  unverified: 'O e-mail dessa conta Google não está verificado.',
  config: 'Login com Google não está configurado no servidor.',
};

export function LoginPage() {
  const [params] = useSearchParams();
  const code = params.get('error');
  const error = code ? (LOGIN_ERRORS[code] ?? null) : null;
  return (
    <>
      <div className="bg-glow"></div>
      <div className="auth-wrap">
        <div className="auth-card">
          <div className="auth-wordmark">
            <span className="dot"></span>Next RA
          </div>
          <p className="auth-meta">Painel de reputação · Reclame Aqui</p>
          {error && <p className="auth-error">{error}</p>}
          <a className="google-btn" href="/auth/google">
            <svg viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
              <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3.1-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
              <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
            </svg>
            Entrar com Google
          </a>
        </div>
      </div>
    </>
  );
}
