-- ============================================================================
-- PLATAFORMA ISAAC — MIGRATION IDEMPOTENTE DE ISOLAMENTO & HARDENING INTEGRAL
-- Garante:
-- 1. 100% das 38 tabelas public.izaque_* com Row Level Security ativo e audit log blindado.
-- 2. Bloqueio de leitura anônima/pública em public.izaque_ebooks_catalog (conteúdo pago).
-- 3. Fechamento do bucket privado storage.objects ('audio_cache') e escopo de 'avatars'.
-- 4. Trigger BEFORE INSERT OR UPDATE em public.izaque_profiles impedindo escalação de role,
--    plano, IDs Asaas e chaves privilegiadas em preferences.
-- 5. Revogação de EXECUTE direto em funções SECURITY DEFINER para PUBLIC, anon e authenticated.
-- 6. Desvinculação de customer_id legado contaminado com outro grupo Asaas.
-- ============================================================================

-- 1. Garantir tabela de auditoria administrativa blindada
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
REVOKE ALL ON TABLE public.izaque_admin_audit_logs FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.izaque_admin_audit_logs TO postgres, service_role;

-- 2. Habilitar RLS em todas as 38 tabelas public.izaque_*
DO $$
DECLARE
  tbl text;
  rls_tables text[] := ARRAY[
    'izaque_profiles',
    'izaque_agents',
    'izaque_agent_documents',
    'izaque_agent_knowledge',
    'izaque_chat_sessions',
    'izaque_messages',
    'izaque_user_memories',
    'izaque_creative_troubles',
    'izaque_creator',
    'izaque_plans',
    'izaque_subscriptions',
    'izaque_feedbacks',
    'izaque_inscriptions',
    'izaque_terms_acceptances',
    'izaque_system_settings',
    'izaque_guided_conversations',
    'izaque_pdf_campaigns',
    'izaque_pdf_deliveries',
    'izaque_user_groups',
    'izaque_user_group_members',
    'izaque_group_broadcasts',
    'izaque_user_notifications',
    'izaque_project_members',
    'izaque_project_milestones',
    'izaque_project_tasks',
    'izaque_project_notifications_log',
    'izaque_project_discussions',
    'izaque_project_discussion_messages',
    'izaque_project_builder_directives',
    'izaque_marketing_creatives',
    'izaque_ebooks_catalog',
    'izaque_ebook_orders',
    'izaque_whatsapp_followups',
    'izaque_whatsapp_webhook_events',
    'izaque_whatsapp_contacts',
    'izaque_whatsapp_outreach_campaigns',
    'izaque_whatsapp_outreach_logs',
    'izaque_admin_audit_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY rls_tables LOOP
    IF EXISTS (
      SELECT 1 FROM pg_tables
      WHERE schemaname = 'public' AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    END IF;
  END LOOP;
END $$;

-- 3. Remover exposição pública de capítulos pagos em izaque_ebooks_catalog via PostgREST anon
DROP POLICY IF EXISTS "izaque_ebooks_catalog_public_read" ON public.izaque_ebooks_catalog;
REVOKE ALL ON TABLE public.izaque_ebooks_catalog FROM PUBLIC, anon;
GRANT ALL ON TABLE public.izaque_ebooks_catalog TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.izaque_ebooks_catalog TO authenticated;

-- 4. Fechar leitura pública do bucket privado audio_cache e escopar uploads em avatars
DROP POLICY IF EXISTS "Public read access for audio_cache" ON storage.objects;

DROP POLICY IF EXISTS "Avatars public read" ON storage.objects;
CREATE POLICY "Avatars public read"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Users upload own avatar" ON storage.objects;
CREATE POLICY "Users upload own avatar"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      name LIKE ((SELECT auth.uid())::text || '_%')
      OR EXISTS (
        SELECT 1 FROM public.izaque_profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = true
          AND p.role IN ('admin', 'master')
      )
    )
  );

DROP POLICY IF EXISTS "Users update own avatar" ON storage.objects;
CREATE POLICY "Users update own avatar"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      name LIKE ((SELECT auth.uid())::text || '_%')
      OR EXISTS (
        SELECT 1 FROM public.izaque_profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = true
          AND p.role IN ('admin', 'master')
      )
    )
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      name LIKE ((SELECT auth.uid())::text || '_%')
      OR EXISTS (
        SELECT 1 FROM public.izaque_profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = true
          AND p.role IN ('admin', 'master')
      )
    )
  );

-- 5. Blindagem anti-escalação BEFORE INSERT OR UPDATE em public.izaque_profiles
CREATE OR REPLACE FUNCTION public.izaque_guard_profile_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_caller_uid uuid := auth.uid();
  v_is_active_master boolean := false;
  v_clean_prefs jsonb;
BEGIN
  IF v_jwt_role = 'service_role'
     OR (current_user NOT IN ('anon', 'authenticated') AND v_jwt_role NOT IN ('anon', 'authenticated')) THEN
    RETURN NEW;
  END IF;

  IF v_caller_uid IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.izaque_profiles p
      WHERE p.id = v_caller_uid
        AND p.is_active = true
        AND p.role = 'master'
    ) INTO v_is_active_master;
  END IF;

  IF v_is_active_master THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.role := 'user';
    NEW.is_active := true;
    NEW.plan_id := 'free';
    NEW.plan_status := 'free';
    NEW.plan_activated_at := NULL;
    NEW.plan_expires_at := NULL;
    NEW.asaas_customer_id := NULL;
    NEW.asaas_subscription_id := NULL;
    NEW.preferences := coalesce(NEW.preferences, '{}'::jsonb)
      - 'whatsapp_admin_override'
      - 'whatsapp_access_source'
      - 'system_ai_config';
    RETURN NEW;
  END IF;

  -- TG_OP = 'UPDATE'
  NEW.role := OLD.role;
  NEW.is_active := OLD.is_active;
  NEW.email := OLD.email;
  NEW.plan_id := OLD.plan_id;
  NEW.plan_status := OLD.plan_status;
  NEW.plan_activated_at := OLD.plan_activated_at;
  NEW.plan_expires_at := OLD.plan_expires_at;
  NEW.asaas_customer_id := OLD.asaas_customer_id;
  NEW.asaas_subscription_id := OLD.asaas_subscription_id;

  v_clean_prefs := coalesce(NEW.preferences, '{}'::jsonb)
    - 'whatsapp_admin_override'
    - 'whatsapp_access_source'
    - 'system_ai_config';

  IF OLD.preferences IS NOT NULL THEN
    IF OLD.preferences ? 'whatsapp_admin_override' THEN
      v_clean_prefs := jsonb_set(v_clean_prefs, '{whatsapp_admin_override}', OLD.preferences->'whatsapp_admin_override', true);
    END IF;
    IF OLD.preferences ? 'whatsapp_access_source' THEN
      v_clean_prefs := jsonb_set(v_clean_prefs, '{whatsapp_access_source}', OLD.preferences->'whatsapp_access_source', true);
    END IF;
    IF OLD.preferences ? 'system_ai_config' THEN
      v_clean_prefs := jsonb_set(v_clean_prefs, '{system_ai_config}', OLD.preferences->'system_ai_config', true);
    END IF;
  END IF;

  NEW.preferences := v_clean_prefs;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_izaque_guard_profile_escalation ON public.izaque_profiles;
CREATE TRIGGER trg_izaque_guard_profile_escalation
  BEFORE INSERT OR UPDATE ON public.izaque_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.izaque_guard_profile_escalation();

-- 6. Revogar EXECUTE direto em funções SECURITY DEFINER para PUBLIC, anon e authenticated
DO $$
DECLARE
  fn_sig text;
  fn_name text;
BEGIN
  FOR fn_sig, fn_name IN
    SELECT p.oid::regprocedure::text, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'izaque_match_memories',
        'izaque_match_agent_knowledge',
        'izaque_guard_profile_escalation',
        'handle_new_izaque_user'
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn_sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO postgres, service_role', fn_sig);
    IF fn_name = 'handle_new_izaque_user' THEN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO supabase_auth_admin', fn_sig);
      END IF;
    END IF;
  END LOOP;
END $$;

-- 7. Desvincular customer_id legado contaminado com outro grupo no Asaas (Horeb/Isaac)
UPDATE public.izaque_profiles
SET asaas_customer_id = NULL,
    updated_at = now()
WHERE email = 'edsonmanoel2012@gmail.com'
  AND asaas_customer_id = 'cus_000216719938';

-- 8. Políticas RLS para fallback seguro de aceite de termos (INSERT e SELECT próprios, sem UPDATE/DELETE)
DROP POLICY IF EXISTS "Users insert own terms acceptance" ON public.izaque_terms_acceptances;
CREATE POLICY "Users insert own terms acceptance"
  ON public.izaque_terms_acceptances
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users read own terms acceptance" ON public.izaque_terms_acceptances;
CREATE POLICY "Users read own terms acceptance"
  ON public.izaque_terms_acceptances
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

NOTIFY pgrst, 'reload schema';
