-- ============================================================================
-- PLATAFORMA ISAAC — MIGRATION IDEMPOTENTE DE COBERTURA INTEGRAL DE RLS
-- Garante que 100% das tabelas public.izaque_* tenham Row Level Security ativo,
-- bloqueando leitura/escrita anônima via PostgREST em novos ambientes ou DR.
-- Todas as operações administrativas e de usuário são orquestradas pelo backend
-- via SUPABASE_SERVICE_ROLE_KEY (que ignora RLS com segurança).
-- ============================================================================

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
