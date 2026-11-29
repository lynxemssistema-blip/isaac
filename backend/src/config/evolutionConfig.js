import { supabaseAdmin } from './supabase.js';

export const DEFAULT_EVO_URL = 'https://evo.lynxems.com.br';
export const DEFAULT_EVO_INSTANCE = 'Suporte Lynx';
export const DEFAULT_EVO_DISPLAY_NAME = 'Plataforma Isaac';
export const DEFAULT_EVO_JID = '553171094030@s.whatsapp.net';
export const DEFAULT_CRON_TIME = '09:50';
export const DEFAULT_APP_URL = 'https://isaac.lynxems.com.br/';

export const SYSTEM_EVO_CONFIG_EVENT_TYPE = 'SYSTEM_EVOLUTION_INSTANCE_CONFIG';
export const SYSTEM_EVO_CONFIG_JID = '__system_config__';

const CACHE_TTL_MS = 60_000;
let runtimeOverride = null;
let lastLoadedAt = 0;
let refreshPromise = null;

/**
 * Hidrata em memoria a configuracao ativa da instancia Evolution a partir do Supabase
 * (protegida por RLS), garantindo troca imediata em producao sem depender de restart ou segredos em Git.
 */
export async function hydrateEvolutionConfigFromDb({ force = false } = {}) {
  const now = Date.now();
  if (!force && runtimeOverride && now - lastLoadedAt < CACHE_TTL_MS) {
    return runtimeOverride;
  }
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const { data, error } = await supabaseAdmin
        .from('izaque_whatsapp_webhook_events')
        .select('payload, created_at')
        .eq('event_type', SYSTEM_EVO_CONFIG_EVENT_TYPE)
        .eq('remote_jid', SYSTEM_EVO_CONFIG_JID)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data?.payload && typeof data.payload === 'object') {
        const p = data.payload;
        if (p.instanceName || p.apiKey || p.instanceJid || p.baseUrl) {
          runtimeOverride = {
            baseUrl: String(p.baseUrl || '').trim().replace(/\/$/, ''),
            instanceName: String(p.instanceName || '').trim(),
            instanceDisplayName: String(p.instanceDisplayName || '').trim(),
            apiKey: String(p.apiKey || '').trim(),
            instanceJid: String(p.instanceJid || '').trim(),
          };
          lastLoadedAt = Date.now();
        }
      }
    } catch {
      // Fallback silencioso para env/defaults em testes unitarios ou offline
    } finally {
      refreshPromise = null;
    }
    return runtimeOverride;
  })();

  return refreshPromise;
}

/**
 * Configuracao centralizada da Evolution API para integracao com o usuario na Plataforma ISAAC.
 * Mantem o nome tecnico da instancia Evolution separado do nome de exibicao amigavel ("Plataforma Isaac").
 */
export function getEvolutionConfig() {
  if (Date.now() - lastLoadedAt >= CACHE_TTL_MS && !refreshPromise) {
    hydrateEvolutionConfigFromDb().catch(() => {});
  }

  const baseUrl = (
    runtimeOverride?.baseUrl ||
    process.env.EVOLUTION_API_URL ||
    DEFAULT_EVO_URL
  ).replace(/\/$/, '');
  const instanceName = (
    runtimeOverride?.instanceName ||
    process.env.EVOLUTION_INSTANCE_NAME ||
    DEFAULT_EVO_INSTANCE
  ).trim();
  const instanceDisplayName = (
    runtimeOverride?.instanceDisplayName ||
    process.env.EVOLUTION_INSTANCE_DISPLAY_NAME ||
    DEFAULT_EVO_DISPLAY_NAME
  ).trim();
  const apiKey = (
    runtimeOverride?.apiKey ||
    process.env.EVOLUTION_API_KEY ||
    ''
  ).trim();
  const instanceJid = (
    runtimeOverride?.instanceJid ||
    process.env.EVOLUTION_INSTANCE_JID ||
    DEFAULT_EVO_JID
  ).trim();
  const rawPhone = instanceJid.split('@')[0].replace(/\D/g, '');
  const instancePhone = rawPhone || '553171094030';
  const cronTime = (process.env.EVOLUTION_DAILY_CRON_TIME || DEFAULT_CRON_TIME).trim();
  const enabled = String(process.env.EVOLUTION_FOLLOWUP_ENABLED ?? 'true').toLowerCase() !== 'false';
  const appUrl = (process.env.APP_URL || DEFAULT_APP_URL).replace(/\/$/, '') + '/';

  return {
    baseUrl,
    instanceName,
    instanceDisplayName,
    apiKey,
    instanceJid,
    instancePhone,
    cronTime,
    enabled,
    appUrl,
  };
}
