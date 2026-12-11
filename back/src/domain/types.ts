/** Shared domain types. JSON field names mirror the Python app (snake_case) — the front consumes them. */

export interface Interaction {
  type?: string | null;
  [key: string]: unknown;
}

/** A complaint as returned by the Reclame Aqui API (fields we read; others pass through). */
export interface RawComplaint {
  id?: string | number | null;
  legacyId?: string | number | null;
  title?: string | null;
  created?: string | null;
  status?: string | null;
  evaluated?: boolean | null;
  score?: number | null;
  solved?: boolean | null;
  dealAgain?: boolean | null;
  userCity?: string | null;
  userState?: string | null;
  complainOrigin?: string | null;
  interactions?: Interaction[] | null;
  [key: string]: unknown;
}

export interface ComplaintRecord extends RawComplaint {
  id: string;
  /** Multi-origin list; legacy data may hold a single string (see originsOf). */
  tag_origem: string[] | null;
  categoria: string | null;
  responsavel: string | null;
  first_seen: string | null;
  last_seen: string | null;
  deactivated_at: string | null;
  source?: string;
}

export interface CustomStatus {
  name: string;
  color: string;
}

export interface LastSync {
  at: string;
  complete: boolean;
  fetched: number;
}

export interface Db {
  tags: string[];
  categorias: string[];
  responsaveis: string[];
  custom_statuses: CustomStatus[];
  complaints: Record<string, ComplaintRecord>;
  monthly_overrides: Record<string, { sla: string | null }>;
  last_sync?: LastSync;
}

export interface Ra1000Criterion {
  label: string;
  ok: boolean;
  value: string;
}

export interface Ra1000Status {
  criteria: Ra1000Criterion[];
  met: number;
  total: number;
  eligible_numerically: boolean;
}

export interface GroupStats {
  total: number;
  answered: number;
  ir: number | null;
  n_evaluated: number;
  ma: number | null;
  solved: number;
  is_pct: number | null;
  deal_yes: number;
  in_pct: number | null;
  ar: number | null;
  label: string;
  label_color: string;
  ra1000: Ra1000Status;
}

export interface WindowStats extends GroupStats {
  window_start: string;
  window_end: string;
}

export interface ProjectionStats extends WindowStats {
  day_of_month: number;
  days_in_month: number;
  month_progress_pct: number;
}

export interface MonthlyRow extends GroupStats {
  month_key: string;
  is_current: boolean;
  total_raw: number;
  removed: number;
  active: number;
  month_label: string;
  eval_rate: number | null;
  sla_manual: string | null;
  origin_counts: Record<string, number>;
  categoria_counts: Record<string, number>;
}

export interface DailyVolume {
  date: string;
  count: number;
  avg_score: number | null;
}

export interface DashboardData {
  updated_at: string;
  total_active: number;
  total_deactivated: number;
  ar: WindowStats;
  projection: ProjectionStats;
  monthly: MonthlyRow[];
  origin: Record<string, number>;
  channel: Record<string, number>;
  status: Record<string, number>;
  daily: DailyVolume[];
  tags: string[];
  categorias: string[];
  responsaveis: string[];
  custom_statuses: CustomStatus[];
  recent: ComplaintRecord[];
}

export interface ExportFilters {
  start?: string | null;
  end?: string | null;
  status?: string | null;
  origem?: string | null;
  categoria?: string | null;
  responsavel?: string | null;
}
