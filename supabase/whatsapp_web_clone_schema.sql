-- Controle granular de atendimento (Agente ISAAC / Humano / Ambos / Pausado) e grupos por contato no WhatsWeb
-- Plataforma ISAAC

ALTER TABLE public.izaque_whatsapp_contacts
  ADD COLUMN IF NOT EXISTS attendance_mode text NOT NULL DEFAULT 'both',
  ADD COLUMN IF NOT EXISTS ai_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS human_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS attendance_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS contact_group_ids jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_izaque_whatsapp_contacts_attendance_mode
  ON public.izaque_whatsapp_contacts (attendance_mode);

NOTIFY pgrst, 'reload schema';
