import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { getOrFetchCached, invalidateCache } from '../utils/memoryCache.js';

const CONFIGS_CACHE_KEY = 'agents:configs_map';
const TAXONOMIES_CACHE_KEY = 'agents:taxonomies';
const CACHE_TTL_MS = 60_000;

export const VALID_CATEGORIES = ['Pilar', 'Alinhamento', 'Externo', 'Personalizado'];
export const VALID_PILLARS = [
  'Inovação',
  'Sustentabilidade',
  'Amor',
  'Atitude',
  'Competências',
  'Geral',
];
export const VALID_PRIORITIES = ['Essencial', 'Complementar', 'Contextual'];
export const VALID_ROLES = ['user', 'admin', 'master'];
export const VALID_PLANS = ['gratuito', 'pago', 'corporativo'];

export const DEFAULT_AGENT_TAXONOMIES = {
  text: ['Glossário', 'Metodologia ISAAC', 'Conceito-Chave', 'Processo', 'Geral'],
  question: ['Diagnóstico Inicial', 'Aprofundamento', 'Clareza & Decisão', 'Compromisso 24h', 'Geral'],
  restriction: ['Postura & Tom', 'Ética & Sigilo', 'Escopo de Atuação', 'Formato de Resposta', 'Geral'],
};

function cleanTaxonomyArray(list, fallbackList) {
  if (!Array.isArray(list)) return [...fallbackList];
  const seen = new Set();
  const out = [];
  for (const rawItem of list) {
    const clean = String(rawItem || '').trim().slice(0, 60);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.length > 0 ? out : [...fallbackList];
}

export function sanitizeAgentTaxonomies(raw = {}) {
  return {
    text: cleanTaxonomyArray(raw?.text, DEFAULT_AGENT_TAXONOMIES.text),
    question: cleanTaxonomyArray(raw?.question, DEFAULT_AGENT_TAXONOMIES.question),
    restriction: cleanTaxonomyArray(raw?.restriction, DEFAULT_AGENT_TAXONOMIES.restriction),
  };
}

function sanitizeCategorizedEntries(rawList, maxItems = 40, maxTextLen = 1000, defaultCategory = 'Geral') {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  for (let i = 0; i < rawList.length && out.length < maxItems; i++) {
    const item = rawList[i] || {};
    const text = String(item.text || '').trim().slice(0, maxTextLen);
    if (!text) continue;
    const category = String(item.category || defaultCategory).trim().slice(0, 60) || defaultCategory;
    const id = String(item.id || `item_${crypto.randomUUID().slice(0, 8)}`).trim();
    out.push({ id, category, text });
  }
  return out;
}

function sanitizeKeywords(rawList, maxItems = 20, maxLen = 50) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  for (const rawKw of rawList) {
    const kw = String(rawKw || '').trim().slice(0, maxLen);
    if (!kw) continue;
    const norm = kw.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(kw);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function sanitizeAgentConfig(raw = {}, fallbackAgent = {}) {
  const safeRaw = raw && typeof raw === 'object' ? raw : {};

  const category = VALID_CATEGORIES.includes(safeRaw.category)
    ? safeRaw.category
    : 'Personalizado';
  const pillarRef = VALID_PILLARS.includes(safeRaw.pillarRef) ? safeRaw.pillarRef : 'Geral';
  const priorityWeight = VALID_PRIORITIES.includes(safeRaw.priorityWeight)
    ? safeRaw.priorityWeight
    : 'Complementar';
  const description = String(safeRaw.description || fallbackAgent?.description || '')
    .trim()
    .slice(0, 200);

  const knowledgeTexts = sanitizeCategorizedEntries(safeRaw.knowledgeTexts, 40, 1000, 'Geral');
  const activationKeywords = sanitizeKeywords(safeRaw.activationKeywords, 20, 50);
  const restrictionCommands = sanitizeCategorizedEntries(safeRaw.restrictionCommands, 40, 200, 'Geral');

  const rawFeatures = safeRaw.features && typeof safeRaw.features === 'object' ? safeRaw.features : {};
  const features = {
    allowCrossContext:
      rawFeatures.allowCrossContext !== undefined ? Boolean(rawFeatures.allowCrossContext) : true,
    enableRagSearch:
      rawFeatures.enableRagSearch !== undefined ? Boolean(rawFeatures.enableRagSearch) : true,
    enableEbooksSearch:
      rawFeatures.enableEbooksSearch !== undefined ? Boolean(rawFeatures.enableEbooksSearch) : true,
    enableGuidedSearch:
      rawFeatures.enableGuidedSearch !== undefined ? Boolean(rawFeatures.enableGuidedSearch) : true,
  };

  const accessScope = safeRaw.accessScope === 'restrito' ? 'restrito' : 'todos';

  const rawRoles = Array.isArray(safeRaw.allowedRoles)
    ? safeRaw.allowedRoles.filter((r) => VALID_ROLES.includes(String(r).trim().toLowerCase()))
    : [];
  const allowedRoles = rawRoles.length > 0 ? [...new Set(rawRoles)] : [...VALID_ROLES];

  const rawPlans = Array.isArray(safeRaw.allowedPlans)
    ? safeRaw.allowedPlans.filter((p) => VALID_PLANS.includes(String(p).trim().toLowerCase()))
    : [];
  const allowedPlans = rawPlans.length > 0 ? [...new Set(rawPlans)] : [...VALID_PLANS];

  return {
    category,
    pillarRef,
    priorityWeight,
    description,
    knowledgeTexts,
    activationKeywords,
    restrictionCommands,
    features,
    accessScope,
    allowedRoles,
    allowedPlans,
  };
}

async function loadMasterProfilePrefs() {
  const superAdminEmail = (process.env.SUPERADMIN_EMAIL || 'edsonmanoel2012@gmail.com')
    .trim()
    .toLowerCase();
  const { data: edsonRow, error } = await supabaseAdmin
    .from('izaque_profiles')
    .select('id, preferences')
    .eq('email', superAdminEmail)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') throw error;
  return edsonRow || null;
}

export async function getAgentConfigsMap() {
  return getOrFetchCached(
    CONFIGS_CACHE_KEY,
    async () => {
      try {
        const row = await loadMasterProfilePrefs();
        const rawMap = row?.preferences?.agent_configs_map;
        if (!rawMap || typeof rawMap !== 'object') return {};
        const out = {};
        for (const [id, cfg] of Object.entries(rawMap)) {
          out[id] = sanitizeAgentConfig(cfg);
        }
        return out;
      } catch (err) {
        console.warn('⚠️ [AgentConfig] Erro ao carregar configs:', err.message);
        return {};
      }
    },
    CACHE_TTL_MS
  );
}

export async function saveAgentConfigForId(agentId, rawConfig = {}) {
  const cleanId = String(agentId || '').trim();
  if (!cleanId) throw new Error('ID do agente inválido para salvar configuração.');
  const normalized = sanitizeAgentConfig(rawConfig);

  const row = await loadMasterProfilePrefs();
  if (!row?.id) {
    throw new Error('Perfil administrador mestre não encontrado para salvar configuração do agente.');
  }

  const currentMap =
    row.preferences?.agent_configs_map && typeof row.preferences.agent_configs_map === 'object'
      ? { ...row.preferences.agent_configs_map }
      : {};
  currentMap[cleanId] = normalized;

  const { error: updErr } = await supabaseAdmin
    .from('izaque_profiles')
    .update({
      preferences: {
        ...(row.preferences || {}),
        agent_configs_map: currentMap,
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id);

  if (updErr) throw updErr;

  invalidateCache(CONFIGS_CACHE_KEY);
  invalidateCache('agents:active_full');
  return normalized;
}

export async function deleteAgentConfigForId(agentId) {
  const cleanId = String(agentId || '').trim();
  if (!cleanId) return;
  try {
    const row = await loadMasterProfilePrefs();
    if (!row?.id) return;
    const currentMap =
      row.preferences?.agent_configs_map && typeof row.preferences.agent_configs_map === 'object'
        ? { ...row.preferences.agent_configs_map }
        : {};
    if (!(cleanId in currentMap)) return;
    delete currentMap[cleanId];

    await supabaseAdmin
      .from('izaque_profiles')
      .update({
        preferences: {
          ...(row.preferences || {}),
          agent_configs_map: currentMap,
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id);

    invalidateCache(CONFIGS_CACHE_KEY);
    invalidateCache('agents:active_full');
  } catch (err) {
    console.warn('⚠️ [AgentConfig] Aviso ao remover config de agente excluído:', err.message);
  }
}

export async function attachConfigsToAgents(agentsList = []) {
  const map = await getAgentConfigsMap();
  return (agentsList || []).map((ag) => ({
    ...ag,
    agent_config: sanitizeAgentConfig(map[ag.id] || {}, ag),
  }));
}

export async function getAgentTaxonomies() {
  return getOrFetchCached(
    TAXONOMIES_CACHE_KEY,
    async () => {
      try {
        const row = await loadMasterProfilePrefs();
        return sanitizeAgentTaxonomies(row?.preferences?.agent_taxonomies || {});
      } catch (err) {
        console.warn('⚠️ [AgentConfig] Erro ao carregar taxonomias:', err.message);
        return sanitizeAgentTaxonomies({});
      }
    },
    CACHE_TTL_MS
  );
}

export async function saveAgentTaxonomies(rawTaxonomies = {}) {
  const sanitized = sanitizeAgentTaxonomies(rawTaxonomies);
  const row = await loadMasterProfilePrefs();
  if (!row?.id) {
    throw new Error('Perfil administrador mestre não encontrado para salvar categorias.');
  }

  const { error } = await supabaseAdmin
    .from('izaque_profiles')
    .update({
      preferences: {
        ...(row.preferences || {}),
        agent_taxonomies: sanitized,
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id);

  if (error) throw error;
  invalidateCache(TAXONOMIES_CACHE_KEY);
  return sanitized;
}

export async function resolveUserAccessContext(userId) {
  const cleanId = String(userId || '').trim();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId);
  if (!isUuid) return { role: 'user', plan: 'gratuito' };

  return getOrFetchCached(
    `user:access_ctx:${cleanId}`,
    async () => {
      try {
        const { data: profile } = await supabaseAdmin
          .from('izaque_profiles')
          .select('*')
          .eq('id', cleanId)
          .maybeSingle();

        if (!profile) return { role: 'user', plan: 'gratuito' };
        const role = VALID_ROLES.includes(String(profile.role || '').toLowerCase())
          ? String(profile.role).toLowerCase()
          : 'user';

        const isCorp =
          Boolean(profile.preferences?.is_corporate) ||
          String(profile.preferences?.account_tier || '').toLowerCase() === 'corporativo';

        const isPaid =
          role === 'master' ||
          Boolean(profile.whatsapp_access_granted) ||
          String(profile.plan_status || '').toLowerCase() === 'active' ||
          String(profile.subscription_status || '').toLowerCase() === 'active';

        const plan = isCorp ? 'corporativo' : isPaid ? 'pago' : 'gratuito';
        return { role, plan };
      } catch {
        return { role: 'user', plan: 'gratuito' };
      }
    },
    30_000
  );
}

export const normalizeAgentConfig = sanitizeAgentConfig;

export function isAgentAllowedForUser(agent, userCtx = { role: 'user', plan: 'gratuito' }) {
  if (!agent) return false;
  if (agent.slug === 'izaque-master' || agent.slug === 'isaac-master') return true;
  const cfg = agent.agent_config;
  if (!cfg || cfg.accessScope !== 'restrito') return true;
  const safeRole = VALID_ROLES.includes(userCtx?.role) ? userCtx.role : 'user';
  if (safeRole === 'master') return true;
  const rawPlan = userCtx?.planTier || userCtx?.plan;
  const safePlan = VALID_PLANS.includes(rawPlan) ? rawPlan : 'gratuito';
  const allowedRoles = Array.isArray(cfg.allowedRoles) ? cfg.allowedRoles : VALID_ROLES;
  const allowedPlans = Array.isArray(cfg.allowedPlans) ? cfg.allowedPlans : VALID_PLANS;
  return allowedRoles.includes(safeRole) && allowedPlans.includes(safePlan);
}

export const canUserAccessAgent = isAgentAllowedForUser;

export function buildAgentRuntimeDirectives(agent) {
  if (!agent) return '';
  const cfg = sanitizeAgentConfig(agent.agent_config, agent);
  const blocks = [];

  if (cfg.description) {
    blocks.push(`OBJETIVO RESUMIDO DO ESPECIALISTA:\n${cfg.description}`);
  }

  if (cfg.knowledgeTexts.length > 0) {
    const formatted = cfg.knowledgeTexts
      .map((item, idx) => `${idx + 1}. [${item.category}] ${item.text}`)
      .join('\n');
    blocks.push(`CONHECIMENTO TEXTUAL CATEGORIZADO DO ESPECIALISTA:\n${formatted}`);
  }

  const starterQuestions = Array.isArray(agent.starter_questions) ? agent.starter_questions : [];
  const validQs = starterQuestions
    .map((q) => (typeof q === 'string' ? { category: 'Geral', text: q } : q))
    .filter((q) => q && String(q.text || '').trim());

  if (validQs.length > 0) {
    const formattedQs = validQs
      .map((q, idx) => `${idx + 1}. [${q.category || 'Geral'}] ${String(q.text).trim()}`)
      .join('\n');
    blocks.push(
      `PERGUNTAS-CHAVE DE CONDUÇÃO DO ESPECIALISTA (explore naturalmente, no máximo uma por vez, sem transformar em interrogatório):\n${formattedQs}`
    );
  }

  if (cfg.restrictionCommands.length > 0) {
    const formattedRestrictions = cfg.restrictionCommands
      .map((item, idx) => `${idx + 1}. [${item.category}] ${item.text}`)
      .join('\n');
    blocks.push(`LIMITES E RESTRIÇÕES OBRIGATÓRIAS (O QUE NÃO FAZER):\n${formattedRestrictions}`);
  }

  if (cfg.features?.enableEbooksSearch === false) {
    blocks.push('DIRETRIZ DE ACERVO: Não recomende nem mencione eBooks durante esta interação.');
  }

  return blocks.length > 0 ? `\n\n${blocks.join('\n\n')}` : '';
}
