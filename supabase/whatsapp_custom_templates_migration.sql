-- Adiciona suporte a Mensagens Personalizadas criadas pelo Admin na Evolution / WhatsApp
-- Plataforma ISAAC

ALTER TABLE public.izaque_system_settings
  ADD COLUMN IF NOT EXISTS whatsapp_outreach_custom_templates jsonb NOT NULL DEFAULT '[]'::jsonb;

NOTIFY pgrst, 'reload schema';
