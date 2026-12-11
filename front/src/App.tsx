import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router';
import { setUnauthorizedHandler } from './api';
import { LoadError } from './components/LoadError';
import { ToastProvider } from './components/Toast';
import { AccessPage } from './pages/AccessPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { SetupPage } from './pages/SetupPage';
import { useMe } from './hooks/useMe';
import { isAdmin } from './types';

function UnauthorizedBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    setUnauthorizedHandler(() => navigate('/login', { replace: true }));
  }, [navigate]);
  return null;
}

/** Guarda de rota: chama /api/me; um 401 leva para /login (via api). */
function RequireUser({ adminOnly, children }: { adminOnly?: boolean; children: ReactNode }) {
  const me = useMe();
  if (!me.data) return me.isError ? <LoadError error={me.error} onRetry={() => void me.refetch()} /> : null;
  if (adminOnly && !isAdmin(me.data.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App({ client }: { client?: QueryClient }) {
  const [qc] = useState(() => client ?? new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }));
  return (
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <UnauthorizedBridge />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/setup" element={<RequireUser adminOnly><SetupPage /></RequireUser>} />
          <Route path="/acessos" element={<RequireUser><AccessPage /></RequireUser>} />
          <Route path="/" element={<RequireUser><DashboardPage /></RequireUser>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </QueryClientProvider>
  );
}
