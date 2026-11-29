-- ============================================================================
-- PLATAFORMA ISAAC — TABELA DE AUDITORIA DETALHADA DE ADMINISTRADORES
-- Exclusiva para leitura pelo SuperAdmin (via Backend + Senha do Cofre).
-- Row Level Security ativado sem policies publicas (acesso apenas service_role).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.izaque_admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  actor_email text,
  actor_name text,
  actor_role text NOT NULL,
  screen_module text NOT NULL,
  screen_name text,
  action_type text NOT NULL,
  action_summary text NOT NULL,
  http_method text,
  http_path text,
  status_code integer,
  duration_ms integer,
  resource_type text,
  resource_id text,
  resource_label text,
  changed_fields text[] NOT NULL DEFAULT '{}',
  changes jsonb NOT NULL DEFAULT '[]'::jsonb,
  before_snapshot jsonb,
  after_payload jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_izaque_admin_audit_created
  ON public.izaque_admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_izaque_admin_audit_role_created
  ON public.izaque_admin_audit_logs (actor_role, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_izaque_admin_audit_actor_created
  ON public.izaque_admin_audit_logs (actor_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_izaque_admin_audit_module_created
  ON public.izaque_admin_audit_logs (screen_module, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_izaque_admin_audit_action_created
  ON public.izaque_admin_audit_logs (action_type, created_at DESC);

ALTER TABLE public.izaque_admin_audit_logs ENABLE ROW LEVEL SECURITY;
