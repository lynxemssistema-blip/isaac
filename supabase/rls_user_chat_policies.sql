-- ============================================================================
-- PLATAFORMA ISAAC — POLICIES RLS POR DONO PARA SESSÕES DE CHAT E DADOS DO USUÁRIO
-- Idempotente: garante que o fallback autenticado (supabase-js) respeite o dono.
-- Segue boas práticas Supabase/Postgres: TO authenticated + (select auth.uid()).
-- ============================================================================

DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'izaque_chat_sessions',
    'izaque_messages',
    'izaque_user_memories',
    'izaque_user_notifications',
    'izaque_creative_troubles'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    IF EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('GRANT ALL ON TABLE public.%I TO postgres, service_role', tbl);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated', tbl);

      EXECUTE format('DROP POLICY IF EXISTS "Users manage own rows" ON public.%I', tbl);
      EXECUTE format(
        'CREATE POLICY "Users manage own rows" ON public.%I FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id)',
        tbl
      );
    END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
