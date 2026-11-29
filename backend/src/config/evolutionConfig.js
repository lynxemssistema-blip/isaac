export const DEFAULT_EVO_URL = 'https://evo.lynxems.com.br';
export const DEFAULT_EVO_INSTANCE = 'Suporte Lynx';
export const DEFAULT_EVO_DISPLAY_NAME = 'Plataforma Isaac';
export const DEFAULT_EVO_JID = '553171094030@s.whatsapp.net';
export const DEFAULT_CRON_TIME = '09:50';
export const DEFAULT_APP_URL = 'https://isaac.lynxems.com.br/';

/**
 * Configuracao centralizada da Evolution API para integracao com o usuario na Plataforma ISAAC.
 * Mantem o nome tecnico da instancia Evolution separado do nome de exibicao amigavel ("Plataforma Isaac").
 */
export function getEvolutionConfig() {
  const baseUrl = (process.env.EVOLUTION_API_URL || DEFAULT_EVO_URL).replace(/\/$/, '');
  const instanceName = (process.env.EVOLUTION_INSTANCE_NAME || DEFAULT_EVO_INSTANCE).trim();
  const instanceDisplayName = (
    process.env.EVOLUTION_INSTANCE_DISPLAY_NAME || DEFAULT_EVO_DISPLAY_NAME
  ).trim();
  const apiKey = (process.env.EVOLUTION_API_KEY || '').trim();
  const instanceJid = (process.env.EVOLUTION_INSTANCE_JID || DEFAULT_EVO_JID).trim();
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
