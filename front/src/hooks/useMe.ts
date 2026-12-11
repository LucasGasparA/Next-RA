import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import type { DashboardResponse, Me } from '../types';

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api.get<Me>('/api/me') });
}

export function useDashboard(enabled = true) {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<DashboardResponse>('/api/dashboard'),
    enabled,
  });
}
