-- Schema for Dynamic Super Admin eBooks Management (Catalog, Pricing, Covers & Custom PDF Overrides)
-- Plataforma ISAAC®

CREATE TABLE IF NOT EXISTS public.izaque_ebooks_catalog (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  is_bundle boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  volume_number integer NOT NULL DEFAULT 1,
  segment_badge text DEFAULT '',
  accent_color text NOT NULL DEFAULT 'teal',
  title text NOT NULL,
  subtitle text DEFAULT '',
  en_title text DEFAULT '',
  en_subtitle text DEFAULT '',
  price numeric(10,2) NOT NULL DEFAULT 19.90,
  original_price numeric(10,2),
  discount_percent integer NOT NULL DEFAULT 0,
  bilingual_badge text DEFAULT 'Português + Inglês Britânico no mesmo PDF',
  author_name text NOT NULL DEFAULT 'Thiago Prata',
  author_role text DEFAULT 'Mentor & Idealizador da Plataforma ISAAC®',
  reading_time_min integer NOT NULL DEFAULT 28,
  cover_url text DEFAULT '',
  illustration_url text DEFAULT '',
  illustration_caption_pt text DEFAULT '',
  illustration_caption_en text DEFAULT '',
  executive_summary text DEFAULT '',
  en_executive_summary text DEFAULT '',
  trello_sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  visual_spec jsonb NOT NULL DEFAULT '{}'::jsonb,
  sales_kit jsonb NOT NULL DEFAULT '{}'::jsonb,
  en_sales_kit jsonb NOT NULL DEFAULT '{}'::jsonb,
  chapters jsonb NOT NULL DEFAULT '[]'::jsonb,
  en_chapters jsonb NOT NULL DEFAULT '[]'::jsonb,
  custom_pdf_storage_path text,
  custom_pdf_file_name text,
  custom_pdf_size_bytes bigint,
  custom_pdf_updated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_izaque_ebooks_catalog_active_order
  ON public.izaque_ebooks_catalog (is_active, is_bundle, volume_number);

ALTER TABLE public.izaque_ebooks_catalog ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE public.izaque_ebooks_catalog TO postgres, service_role;
GRANT SELECT ON TABLE public.izaque_ebooks_catalog TO anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'izaque_ebooks_catalog'
      AND policyname = 'izaque_ebooks_catalog_public_read'
  ) THEN
    CREATE POLICY izaque_ebooks_catalog_public_read
      ON public.izaque_ebooks_catalog
      FOR SELECT
      TO anon, authenticated
      USING (is_active = true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'izaque_ebooks_catalog'
      AND policyname = 'izaque_ebooks_catalog_superadmin_all'
  ) THEN
    CREATE POLICY izaque_ebooks_catalog_superadmin_all
      ON public.izaque_ebooks_catalog
      FOR ALL
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.izaque_profiles u
          WHERE u.id = (SELECT auth.uid()) AND u.role = 'master'
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.izaque_profiles u
          WHERE u.id = (SELECT auth.uid()) AND u.role = 'master'
        )
      );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
