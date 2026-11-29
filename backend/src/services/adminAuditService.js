import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';

export const AUDIT_LOG_EVENT_TYPE = 'ADMIN_AUDIT_LOG';
export const AUDIT_LOG_REMOTE_JID = '__admin_audit__';
export const AUDIT_VAULT_KEY_EVENT_TYPE = 'SYSTEM_ADMIN_AUDIT_VAULT_KEY';
export const AUDIT_VAULT_KEY_REMOTE_JID = '__system_audit_vault__';

const VAULT_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 horas por sessao desbloqueada
const MAX_VAULT_FAILURES = 6;
const VAULT_LOCK_WINDOW_MS = 15 * 60 * 1000;

let dedicatedTableAvailable = null;
let dedicatedTableProbedAt = 0;
const failedVaultAttempts = new Map();

function getVaultHmacSecret() {
  const seed =
    process.env.ADMIN_AUDIT_VAULT_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'isaac-audit-vault-fallback-secret';
  return crypto.createHash('sha256').update(`audit-vault:${seed}`).digest();
}

async function hasDedicatedAuditTable() {
  const now = Date.now();
  if (dedicatedTableAvailable !== null && now - dedicatedTableProbedAt < 120_000) {
    return dedicatedTableAvailable;
  }
  try {
    const { error } = await supabaseAdmin
      .from('izaque_admin_audit_logs')
      .select('id', { head: true, count: 'exact' })
      .limit(1);
    dedicatedTableAvailable = !error;
  } catch {
    dedicatedTableAvailable = false;
  }
  dedicatedTableProbedAt = now;
  return dedicatedTableAvailable;
}

const SENSITIVE_KEY_RE = /(password|senha|secret|token|apikey|api_key|authorization|private_key)/i;
const BASE64_KEY_RE = /(base64|filedata|pdfbase64|audiobase64|mediabase64|imagebase64)/i;

/**
 * Remove segredos e blobs base64 gigantes antes de salvar no log forense.
 */
export function sanitizeAuditData(input, depth = 0) {
  if (input === null || input === undefined) return input ?? null;
  if (depth > 5) return '[profundidade maxima atingida]';

  if (typeof input === 'string') {
    if (input.startsWith('data:') && input.includes(';base64,')) {
      const approxKb = Math.max(1, Math.round((input.length * 0.75) / 1024));
      return `[data-url base64 omitido • ~${approxKb} KB]`;
    }
    if (input.length > 1200) {
      return `${input.slice(0, 1200)}… (+${input.length - 1200} chars)`;
    }
    return input;
  }

  if (typeof input === 'number' || typeof input === 'boolean') return input;

  if (Array.isArray(input)) {
    const slice = input.slice(0, 40).map((item) => sanitizeAuditData(item, depth + 1));
    if (input.length > 40) {
      slice.push(`... (+${input.length - 40} itens)`);
    }
    return slice;
  }

  if (typeof input === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(input)) {
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] = '[PROTEGIDO]';
        continue;
      }
      if (BASE64_KEY_RE.test(key) && typeof val === 'string' && val.length > 80) {
        const approxKb = Math.max(1, Math.round((val.length * 0.75) / 1024));
        out[key] = `[arquivo base64 omitido • ~${approxKb} KB]`;
        continue;
      }
      out[key] = sanitizeAuditData(val, depth + 1);
    }
    return out;
  }

  return String(input);
}

function stableEquals(a, b) {
  if (a === b) return true;
  if (a === null || a === undefined || b === null || b === undefined) {
    return (a ?? null) === (b ?? null);
  }
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return String(a) === String(b);
  }
}

/**
 * Calcula diferenca campo a campo entre o estado anterior no banco e o payload enviado.
 */
export function computeFieldChanges(beforeObj, afterObj) {
  const safeAfter =
    afterObj && typeof afterObj === 'object' && !Array.isArray(afterObj)
      ? sanitizeAuditData(afterObj)
      : {};
  const safeBefore =
    beforeObj && typeof beforeObj === 'object' && !Array.isArray(beforeObj)
      ? sanitizeAuditData(beforeObj)
      : null;

  const changedFields = [];
  const changes = [];

  for (const [field, afterVal] of Object.entries(safeAfter)) {
    if (field === 'updated_at' || field === 'created_at') continue;
    const beforeVal = safeBefore ? safeBefore[field] ?? null : null;
    if (!safeBefore || !stableEquals(beforeVal, afterVal)) {
      changedFields.push(field);
      changes.push({
        field,
        before: beforeVal,
        after: afterVal,
      });
    }
  }

  return { changedFields, changes };
}

/**
 * Mapeia todas as rotas /api/admin/* para modulo visual, tipo de acao e resumo legivel em PT-BR.
 */
export function classifyAdminRequest(method = 'GET', rawPath = '', body = {}) {
  const m = String(method || 'GET').toUpperCase();
  const path = String(rawPath || '').split('?')[0].replace(/^\/api\/admin/, '') || '/';
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(m);

  const actionFromMethod = () => {
    if (m === 'POST') return 'CREATE';
    if (m === 'PUT' || m === 'PATCH') return 'UPDATE';
    if (m === 'DELETE') return 'DELETE';
    return 'READ';
  };

  let screenModule = 'Painel Administrativo';
  let screenName = screenModule;
  let actionType = actionFromMethod();
  let resourceType = 'system';
  let resourceId = '';
  let actionSummary = `${m} ${path}`;

  // 1. Usuarios & Acessos
  if (path.startsWith('/users') || path.startsWith('/inscriptions')) {
    screenModule = 'Usuários & Acessos';
    screenName = screenModule;
    resourceType = path.startsWith('/inscriptions') ? 'inscription' : 'user_profile';
    const matchId = path.match(/^\/(?:users|inscriptions)\/([^/]+)/);
    resourceId = matchId?.[1] || body?.userId || body?.id || '';

    if (path === '/users' && m === 'GET') {
      actionSummary = 'Consultou a lista de usuários e fichas de inscrição';
    } else if (path === '/users/role') {
      actionType = 'UPDATE';
      actionSummary = `Alterou o papel (permissão) de um usuário para "${body?.role || '-'}"`;
    } else if (path === '/users/status') {
      actionType = 'UPDATE';
      actionSummary = `${body?.is_active ? 'Ativou' : 'Desativou'} a conta de um usuário`;
    } else if (path === '/users/plan') {
      actionType = 'UPDATE';
      actionSummary = `Atualizou plano/assinatura manual de usuário (${body?.plan_id || '-'})`;
    } else if (path === '/users/whatsapp-access') {
      actionType = 'UPDATE';
      actionSummary = `${body?.action === 'grant' || body?.enabled ? 'Liberou' : 'Alterou'} acesso manual do usuário no WhatsApp`;
    } else if (path.match(/^\/users\/[^/]+\/groups$/)) {
      screenModule = 'Grupos & Disparos';
      screenName = screenModule;
      actionType = m === 'POST' ? 'UPDATE' : 'READ';
      actionSummary =
        m === 'POST'
          ? 'Atualizou os grupos atribuídos a um usuário'
          : 'Consultou os grupos de um usuário';
    } else if (m === 'DELETE') {
      actionSummary = `Excluiu ${path.includes('inscriptions') ? 'ficha de inscrição' : 'usuário'} (${resourceId || '-'})`;
    } else if (m === 'PUT') {
      actionSummary = `Editou dados cadastrais (${resourceId || '-'})`;
    }
  }
  // 2. Mentores & Base RAG + Taxonomias
  else if (path.startsWith('/agents') || path.startsWith('/agent-taxonomies')) {
    screenModule = 'Mentores & Estudos';
    screenName = screenModule;
    resourceType = path.includes('/documents') ? 'agent_document' : 'agent';
    const matchAgent = path.match(/^\/agents\/([^/]+)/);
    resourceId = matchAgent?.[1] || '';

    if (path === '/agent-taxonomies') {
      actionType = m === 'GET' ? 'READ' : 'UPDATE';
      actionSummary =
        m === 'GET'
          ? 'Consultou taxonomias de categorias dos mentores'
          : 'Atualizou categorias dinâmicas (taxonomias) dos mentores';
    } else if (path.includes('/documents')) {
      if (m === 'POST') {
        actionType = 'UPLOAD';
        actionSummary = `Enviou material/texto "${body?.title || 'Documento'}" para base RAG do mentor ${resourceId}`;
      } else if (m === 'DELETE') {
        actionSummary = `Removeu documento da base de conhecimento do mentor ${resourceId}`;
      } else {
        actionSummary = `Consultou base de estudos/trechos do mentor ${resourceId}`;
      }
    } else if (m === 'POST') {
      actionSummary = `Cadastrou novo mentor especialista "${body?.name || '-'}"`;
    } else if (m === 'PUT') {
      actionSummary = `Editou configurações do mentor "${body?.name || resourceId}"`;
    } else if (m === 'DELETE') {
      actionSummary = `Excluiu mentor especialista (${resourceId})`;
    } else {
      actionSummary = 'Consultou lista de mentores especialistas';
    }
  }
  // 3. WhatsApp Contatos, Modelos, Artes & Disparo Anti-Ban
  else if (path.startsWith('/whatsapp')) {
    screenModule = 'Contatos WhatsApp & Envios';
    screenName = screenModule;
    resourceType = 'whatsapp_outreach';

    if (path === '/whatsapp/outreach/overview' && m === 'GET') {
      actionSummary = 'Consultou painel de contatos e campanhas WhatsApp';
    } else if (path.match(/^\/whatsapp\/outreach\/contacts\/([^/]+)\/name$/)) {
      resourceId = path.split('/')[4] || '';
      actionType = 'UPDATE';
      actionSummary = `Renomeou contato WhatsApp na agenda para "${body?.customName || body?.name || '-'}"`;
    } else if (path === '/whatsapp/outreach/sync-contacts') {
      actionType = 'UPDATE';
      actionSummary = 'Sincronizou agenda de contatos com a Evolution API';
    } else if (path.startsWith('/whatsapp/outreach/campaigns')) {
      const campId = path.split('/')[4] || '';
      resourceId = campId;
      if (path.endsWith('/control')) {
        actionType = 'UPDATE';
        actionSummary = `Alterou status da campanha WhatsApp (${campId}): ${body?.action || body?.status || '-'}`;
      } else if (path.endsWith('/settings')) {
        actionType = 'UPDATE';
        actionSummary = `Alterou parâmetros da campanha WhatsApp (${campId})`;
      } else {
        actionType = 'SEND';
        actionSummary = `Criou/disparou campanha WhatsApp "${body?.name || '-'}"`;
      }
    } else if (path === '/whatsapp/outreach/send-preview' || path === '/whatsapp/send-test') {
      actionType = 'SEND';
      actionSummary = `Enviou mensagem de teste/prévia no WhatsApp (${body?.phone || body?.to || '-'})`;
    } else if (path === '/whatsapp/outreach/process-now') {
      actionType = 'SEND';
      actionSummary = 'Forçou processamento imediato da fila de envios WhatsApp';
    } else if (path === '/whatsapp/outreach/safety') {
      actionType = 'UPDATE';
      actionSummary = 'Alterou parâmetros de segurança Anti-Ban do WhatsApp';
    } else if (path === '/whatsapp/outreach/templates' && m === 'PUT') {
      actionType = 'UPDATE';
      actionSummary = 'Salvou alteração nos modelos padrão de mensagem WhatsApp';
    } else if (path.startsWith('/whatsapp/outreach/custom-templates')) {
      resourceId = path.split('/')[4] || '';
      actionSummary =
        m === 'POST'
          ? `Criou mensagem personalizada "${body?.title || '-'}"`
          : m === 'PUT'
            ? `Editou mensagem personalizada "${body?.title || resourceId}"`
            : `Excluiu mensagem personalizada (${resourceId})`;
    } else if (path.startsWith('/whatsapp/outreach/images')) {
      resourceId = path.split('/')[4] || '';
      actionType = m === 'POST' ? 'UPLOAD' : actionFromMethod();
      actionSummary =
        m === 'POST'
          ? `Subiu nova arte oficial de convite WhatsApp "${body?.shortTitle || body?.fileName || '-'}"`
          : m === 'DELETE'
            ? `Removeu arte oficial de convite WhatsApp (${resourceId})`
            : 'Consultou artes oficiais de convite WhatsApp';
    } else if (path === '/whatsapp/toggle') {
      screenModule = 'Parâmetros Avançados';
      screenName = screenModule;
      actionType = 'UPDATE';
      actionSummary = `${body?.enabled ? 'Ativou' : 'Desativou'} integração geral da Evolution API`;
    }
  }
  // 4. Grupos & Disparos
  else if (path.startsWith('/user-groups') || path.startsWith('/group-broadcasts')) {
    screenModule = 'Grupos & Disparos';
    screenName = screenModule;
    resourceType = path.startsWith('/group-broadcasts') ? 'group_broadcast' : 'user_group';
    const matchGrp = path.match(/^\/user-groups\/([^/]+)/);
    resourceId = matchGrp?.[1] || '';

    if (path.startsWith('/group-broadcasts') && m === 'POST') {
      actionType = 'SEND';
      actionSummary = `Disparou comunicado de grupo "${body?.title || '-'}"`;
    } else if (m === 'POST') {
      actionSummary = `Criou novo grupo de usuários "${body?.name || '-'}"`;
    } else if (m === 'PUT') {
      actionSummary = `Editou grupo de usuários "${body?.name || resourceId}"`;
    } else if (m === 'DELETE') {
      actionSummary = `Excluiu grupo de usuários (${resourceId})`;
    } else {
      actionSummary = 'Consultou grupos e histórico de disparos';
    }
  }
  // 5. Comunicacao & E-mails
  else if (path.startsWith('/broadcast')) {
    screenModule = 'Comunicação & E-mails';
    screenName = screenModule;
    resourceType = 'email_broadcast';
    if (path === '/broadcast/send') {
      actionType = 'SEND';
      actionSummary = body?.testEmail
        ? `Enviou e-mail de teste para ${body.testEmail}`
        : `Disparou e-mail em massa "${body?.subject || '-'}"`;
    } else if (path === '/broadcast/draft') {
      actionType = 'CREATE';
      actionSummary = 'Gerou rascunho de e-mail com Inteligência Artificial';
    } else {
      actionSummary = 'Consultou métricas de audiência para e-mail';
    }
  }
  // 6. Conversas Direcionadas
  else if (path.startsWith('/guided-conversations')) {
    screenModule = 'Conversas Direcionadas';
    screenName = screenModule;
    resourceType = 'guided_conversation';
    resourceId = path.split('/')[2] || '';
    actionSummary =
      m === 'POST'
        ? `Criou conversa direcionada "${body?.title || '-'}"`
        : m === 'PUT'
          ? `Editou conversa direcionada "${body?.title || resourceId}"`
          : m === 'DELETE'
            ? `Excluiu conversa direcionada (${resourceId})`
            : 'Consultou roteiros de conversas direcionadas';
  }
  // 7. Links & PDFs de Cadastro
  else if (path.startsWith('/pdf-campaigns') || path.startsWith('/pdf-deliveries')) {
    screenModule = 'Links & PDFs de Cadastro';
    screenName = screenModule;
    resourceType = 'pdf_campaign';
    resourceId = path.split('/')[2] || '';
    if (path.endsWith('/send')) {
      actionType = 'SEND';
      actionSummary = `Disparou/reenviou PDF da campanha ${resourceId} para ${body?.email || '-'}`;
    } else if (m === 'POST') {
      actionSummary = `Criou campanha de link/PDF "${body?.title || body?.slug || '-'}"`;
    } else if (m === 'PUT') {
      actionSummary = `Editou campanha de link/PDF "${body?.title || resourceId}"`;
    } else if (m === 'DELETE') {
      actionSummary = `Excluiu campanha de link/PDF (${resourceId})`;
    } else {
      actionSummary = 'Consultou campanhas e entregas de PDF';
    }
  }
  // 8. Financeiro Asaas & Planos
  else if (path.startsWith('/asaas') || path.startsWith('/plans') || path.startsWith('/subscriptions')) {
    screenModule = 'Planos & Pagamentos Asaas';
    screenName = screenModule;
    resourceType = 'billing';
    if (path.includes('/approve')) {
      actionType = 'UPDATE';
      actionSummary = 'Aprovou assinatura manualmente';
    } else if (m === 'PUT' && path.startsWith('/plans/')) {
      resourceId = path.split('/')[2] || '';
      actionSummary = `Alterou configurações de plano (${resourceId})`;
    } else if (isMutation) {
      actionSummary = `Executou operação financeira/Asaas (${path})`;
    } else {
      actionSummary = 'Consultou painel financeiro Asaas, assinaturas e cobranças';
    }
  }
  // 9. Gestao do Projeto
  else if (path.startsWith('/project')) {
    screenModule = 'Gestão do Projeto';
    screenName = screenModule;
    resourceType = 'project_planning';
    if (isMutation) {
      actionSummary = `Alterou registro em Gestão do Projeto (${m} ${path})`;
    } else {
      actionSummary = `Consultou módulo de Gestão do Projeto (${path})`;
    }
  }
  // 10. Idealizador do ISAAC
  else if (path.startsWith('/creator')) {
    screenModule = 'Idealizador do ISAAC';
    screenName = screenModule;
    resourceType = 'creator_profile';
    actionSummary =
      m === 'PUT'
        ? `Atualizou perfil público do Idealizador (${body?.name || 'Thiago Prata'})`
        : 'Consultou perfil do Idealizador';
  }
  // 11. Parametros Avancados & Motor IA
  else if (path.startsWith('/system-settings') || path.startsWith('/ai-config')) {
    screenModule = 'Parâmetros Avançados';
    screenName = screenModule;
    resourceType = 'system_settings';
    if (path.includes('/test')) {
      actionType = 'SEND';
      actionSummary = `Executou teste ao vivo no motor de IA (${body?.engine || '-'})`;
    } else if (isMutation) {
      actionType = 'UPDATE';
      actionSummary = path.startsWith('/ai-config')
        ? `Alterou motor/parâmetros de IA (modo: ${body?.ai_provider_mode || '-'})`
        : 'Atualizou parâmetros globais e toggles de visibilidade do sistema';
    } else {
      actionSummary = 'Consultou Parâmetros Avançados do sistema';
    }
  }
  // 12. Memorias RAG, Chamados, Incomodo Criativo & Metricas
  else if (path.startsWith('/memories')) {
    screenModule = 'Lembranças RAG';
    screenName = screenModule;
    resourceType = 'memories';
    actionSummary = 'Consultou lembranças psicológicas extraídas pelo RAG';
  } else if (path.startsWith('/feedbacks')) {
    screenModule = 'Chamados & Suporte';
    screenName = screenModule;
    resourceType = 'feedback';
    actionSummary = 'Consultou lista de chamados e feedbacks';
  } else if (path.startsWith('/creative-troubles')) {
    screenModule = 'Incômodo Criativo';
    screenName = screenModule;
    resourceType = 'creative_trouble';
    actionSummary = isMutation
      ? 'Alterou registro no Incômodo Criativo'
      : 'Consultou registros do Laboratório do Incômodo Criativo';
  } else if (path === '/metrics') {
    screenModule = 'Painel de Gestão';
    screenName = screenModule;
    actionSummary = 'Carregou métricas gerais do painel administrativo';
  }

  return {
    screenModule,
    screenName,
    actionType,
    resourceType,
    resourceId: String(resourceId || ''),
    actionSummary,
  };
}

/**
 * Busca retrato atual no Supabase ANTES de mutacoes para registrar "Antes -> Depois" exato.
 */
export async function fetchBeforeSnapshot(method = 'GET', rawPath = '', body = {}) {
  const m = String(method || 'GET').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(m)) return null;
  const path = String(rawPath || '').split('?')[0].replace(/^\/api\/admin/, '') || '/';

  try {
    if (path === '/users/role' || path === '/users/status' || path === '/users/plan' || path === '/users/whatsapp-access') {
      const uid = body?.userId || body?.id;
      if (!uid) return null;
      const { data } = await supabaseAdmin
        .from('izaque_profiles')
        .select('id, email, full_name, role, is_active, plan_id, plan_status, plan_expires_at, preferences')
        .eq('id', uid)
        .maybeSingle();
      return data || null;
    }

    if (m === 'DELETE' && path.match(/^\/users\/([^/]+)$/)) {
      const uid = path.split('/')[2];
      const { data } = await supabaseAdmin
        .from('izaque_profiles')
        .select('id, email, full_name, role, is_active, plan_id, plan_status')
        .eq('id', uid)
        .maybeSingle();
      return data || null;
    }

    if (path.match(/^\/agents\/([^/]+)$/) && (m === 'PUT' || m === 'DELETE')) {
      const id = path.split('/')[2];
      const { data } = await supabaseAdmin.from('izaque_agents').select('*').eq('id', id).maybeSingle();
      return data || null;
    }

    if (path.match(/^\/guided-conversations\/([^/]+)$/) && (m === 'PUT' || m === 'DELETE')) {
      const id = path.split('/')[2];
      const { data } = await supabaseAdmin.from('izaque_guided_conversations').select('*').eq('id', id).maybeSingle();
      return data || null;
    }

    if (path.match(/^\/user-groups\/([^/]+)$/) && (m === 'PUT' || m === 'DELETE')) {
      const id = path.split('/')[2];
      const { data } = await supabaseAdmin.from('izaque_user_groups').select('*').eq('id', id).maybeSingle();
      return data || null;
    }

    if (path.match(/^\/pdf-campaigns\/([^/]+)$/) && (m === 'PUT' || m === 'DELETE')) {
      const id = path.split('/')[2];
      const { data } = await supabaseAdmin.from('izaque_pdf_campaigns').select('*').eq('id', id).maybeSingle();
      return data || null;
    }

    if (path === '/creator' && m === 'PUT') {
      const { data } = await supabaseAdmin.from('izaque_creator').select('*').limit(1).maybeSingle();
      return data || null;
    }

    if (path === '/system-settings' && (m === 'PUT' || m === 'POST')) {
      const { data } = await supabaseAdmin.from('izaque_system_settings').select('*').eq('id', 'global').maybeSingle();
      return data || null;
    }

    if (path.match(/^\/inscriptions\/([^/]+)$/) && (m === 'PUT' || m === 'DELETE')) {
      const id = path.split('/')[2];
      const { data } = await supabaseAdmin.from('izaque_inscriptions').select('*').eq('id', id).maybeSingle();
      return data || null;
    }

    if (path.match(/^\/whatsapp\/outreach\/contacts\/([^/]+)\/name$/)) {
      const id = path.split('/')[4];
      const { data } = await supabaseAdmin
        .from('izaque_whatsapp_contacts')
        .select('id, jid, custom_name, push_name, first_name_clean')
        .eq('id', id)
        .maybeSingle();
      return data || null;
    }

    if (path === '/whatsapp/outreach/safety' || path === '/whatsapp/outreach/templates') {
      const { data } = await supabaseAdmin.from('izaque_system_settings').select('*').eq('id', 'global').maybeSingle();
      return data || null;
    }

    if (path.match(/^\/plans\/([^/]+)$/) && m === 'PUT') {
      const id = path.split('/')[2];
      const { data } = await supabaseAdmin.from('izaque_plans').select('*').eq('id', id).maybeSingle();
      return data || null;
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Grava um evento na auditoria de forma nao-bloqueante.
 */
export async function recordAdminAuditEvent(entry = {}) {
  try {
    const cleanEntry = {
      actor_user_id: entry.actorUserId || null,
      actor_email: String(entry.actorEmail || '').trim(),
      actor_name: String(entry.actorName || '').trim(),
      actor_role: String(entry.actorRole || 'admin').trim(),
      screen_module: String(entry.screenModule || 'Painel Administrativo').trim(),
      screen_name: String(entry.screenName || entry.screenModule || 'Painel Administrativo').trim(),
      action_type: String(entry.actionType || 'READ').trim(),
      action_summary: String(entry.actionSummary || '').slice(0, 500),
      http_method: entry.httpMethod || null,
      http_path: entry.httpPath || null,
      status_code: entry.statusCode ?? null,
      duration_ms: entry.durationMs ?? null,
      resource_type: entry.resourceType || null,
      resource_id: entry.resourceId ? String(entry.resourceId) : null,
      resource_label: entry.resourceLabel ? String(entry.resourceLabel).slice(0, 200) : null,
      changed_fields: Array.isArray(entry.changedFields) ? entry.changedFields : [],
      changes: Array.isArray(entry.changes) ? entry.changes : [],
      before_snapshot: entry.beforeSnapshot ?? null,
      after_payload: entry.afterPayload ?? null,
      metadata: entry.metadata || {},
      ip_address: entry.ipAddress || null,
      user_agent: entry.userAgent ? String(entry.userAgent).slice(0, 300) : null,
      created_at: entry.createdAt || new Date().toISOString(),
    };

    const useDedicated = await hasDedicatedAuditTable();
    if (useDedicated) {
      const { error } = await supabaseAdmin.from('izaque_admin_audit_logs').insert(cleanEntry);
      if (!error) return true;
    }

    // Fallback seguro e 100% protegido por RLS na tabela izaque_whatsapp_webhook_events
    await supabaseAdmin.from('izaque_whatsapp_webhook_events').insert({
      event_type: AUDIT_LOG_EVENT_TYPE,
      instance_name: cleanEntry.actor_role,
      remote_jid: AUDIT_LOG_REMOTE_JID,
      matched_user_id: cleanEntry.actor_user_id,
      from_me: false,
      message_text: cleanEntry.action_summary,
      payload: cleanEntry,
      created_at: cleanEntry.created_at,
    });
    return true;
  } catch (err) {
    console.warn('⚠️ [Admin Audit] Falha silenciosa ao gravar auditoria:', err.message);
    return false;
  }
}

function normalizeAuditRow(row = {}) {
  const src = row?.payload && typeof row.payload === 'object' && row.event_type === AUDIT_LOG_EVENT_TYPE
    ? { ...row.payload, id: row.id, created_at: row.payload.created_at || row.created_at }
    : row;

  return {
    id: src.id,
    actorUserId: src.actor_user_id || null,
    actorEmail: src.actor_email || '',
    actorName: src.actor_name || '',
    actorRole: src.actor_role || 'admin',
    screenModule: src.screen_module || 'Painel Administrativo',
    screenName: src.screen_name || src.screen_module || 'Painel Administrativo',
    actionType: src.action_type || 'READ',
    actionSummary: src.action_summary || '',
    httpMethod: src.http_method || '',
    httpPath: src.http_path || '',
    statusCode: src.status_code ?? null,
    durationMs: src.duration_ms ?? null,
    resourceType: src.resource_type || '',
    resourceId: src.resource_id || '',
    resourceLabel: src.resource_label || '',
    changedFields: Array.isArray(src.changed_fields) ? src.changed_fields : [],
    changes: Array.isArray(src.changes) ? src.changes : [],
    beforeSnapshot: src.before_snapshot ?? null,
    afterPayload: src.after_payload ?? null,
    metadata: src.metadata || {},
    ipAddress: src.ip_address || '',
    userAgent: src.user_agent || '',
    createdAt: src.created_at || null,
  };
}

export async function queryAdminAuditLogs({
  roleFilter = 'admin',
  actorEmail = 'all',
  screenModule = 'all',
  actionType = 'all',
  search = '',
  period = '30d',
  limit = 200,
} = {}) {
  const safeLimit = Math.min(500, Math.max(20, Number(limit) || 200));
  const useDedicated = await hasDedicatedAuditTable();

  let rawRows = [];
  if (useDedicated) {
    const { data, error } = await supabaseAdmin
      .from('izaque_admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(800);
    if (!error && Array.isArray(data)) {
      rawRows = data;
    }
  } else {
    const { data, error } = await supabaseAdmin
      .from('izaque_whatsapp_webhook_events')
      .select('id, event_type, created_at, payload')
      .eq('event_type', AUDIT_LOG_EVENT_TYPE)
      .eq('remote_jid', AUDIT_LOG_REMOTE_JID)
      .order('created_at', { ascending: false })
      .limit(800);
    if (!error && Array.isArray(data)) {
      rawRows = data;
    }
  }

  const allNormalized = rawRows.map(normalizeAuditRow);

  // Period cutoff
  const now = Date.now();
  let cutoffMs = 0;
  if (period === 'today') {
    cutoffMs = now - 24 * 60 * 60 * 1000;
  } else if (period === '7d') {
    cutoffMs = now - 7 * 24 * 60 * 60 * 1000;
  } else if (period === '30d') {
    cutoffMs = now - 30 * 24 * 60 * 60 * 1000;
  }

  const adminsFacet = Array.from(
    new Set(allNormalized.map((r) => r.actorEmail).filter(Boolean))
  ).sort();
  const modulesFacet = Array.from(
    new Set(allNormalized.map((r) => r.screenModule).filter(Boolean))
  ).sort();

  const q = String(search || '').trim().toLowerCase();

  const filtered = allNormalized.filter((item) => {
    if (cutoffMs && item.createdAt && new Date(item.createdAt).getTime() < cutoffMs) {
      return false;
    }
    if (roleFilter === 'admin' && item.actorRole !== 'admin') return false;
    if (roleFilter === 'master' && item.actorRole !== 'master') return false;
    if (actorEmail !== 'all' && item.actorEmail.toLowerCase() !== String(actorEmail).toLowerCase()) {
      return false;
    }
    if (screenModule !== 'all' && item.screenModule !== screenModule) return false;

    if (actionType !== 'all') {
      if (actionType === 'MUTATIONS') {
        if (!['CREATE', 'UPDATE', 'DELETE', 'SEND', 'UPLOAD'].includes(item.actionType)) return false;
      } else if (actionType === 'NAVIGATIONS') {
        if (!['NAVIGATION', 'UI_ACTION'].includes(item.actionType)) return false;
      } else if (item.actionType !== actionType) {
        return false;
      }
    }

    if (q) {
      const hay = [
        item.actorName,
        item.actorEmail,
        item.screenModule,
        item.actionSummary,
        item.httpPath,
        item.resourceId,
        ...(item.changedFields || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  const logs = filtered.slice(0, safeLimit);
  const mutations = filtered.filter((r) =>
    ['CREATE', 'UPDATE', 'DELETE', 'SEND', 'UPLOAD'].includes(r.actionType)
  ).length;
  const navigations = filtered.filter((r) =>
    ['NAVIGATION', 'UI_ACTION'].includes(r.actionType)
  ).length;
  const reads = filtered.filter((r) => r.actionType === 'READ').length;
  const uniqueAdmins = new Set(filtered.map((r) => r.actorEmail || r.actorUserId).filter(Boolean)).size;

  return {
    logs,
    summary: {
      total: filtered.length,
      mutations,
      navigations,
      reads,
      uniqueAdmins,
    },
    filters: {
      admins: adminsFacet,
      modules: modulesFacet,
    },
  };
}

export function buildAuditLogsCsv(logs = []) {
  const esc = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const header = [
    'Data/Hora (UTC)',
    'Administrador',
    'E-mail',
    'Papel',
    'Tela / Módulo',
    'Tipo de Ação',
    'Resumo',
    'Método HTTP',
    'Rota',
    'Status',
    'Campos Alterados',
    'Detalhes Antes -> Depois',
    'IP',
  ];
  const lines = [header.map(esc).join(',')];
  for (const l of logs) {
    const changesStr = (l.changes || [])
      .map((c) => `${c.field}: ${JSON.stringify(c.before)} -> ${JSON.stringify(c.after)}`)
      .join(' | ');
    lines.push(
      [
        l.createdAt,
        l.actorName,
        l.actorEmail,
        l.actorRole,
        l.screenModule,
        l.actionType,
        l.actionSummary,
        l.httpMethod,
        l.httpPath,
        l.statusCode,
        (l.changedFields || []).join('; '),
        changesStr,
        l.ipAddress,
      ]
        .map(esc)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

// ============================================================================
// SEGURANÇA DO COFRE DA AUDITORIA (SCRYPT HASH EM BANCO + TOKEN HMAC)
// ============================================================================

async function getStoredVaultKeyRecord() {
  const { data } = await supabaseAdmin
    .from('izaque_whatsapp_webhook_events')
    .select('id, payload')
    .eq('event_type', AUDIT_VAULT_KEY_EVENT_TYPE)
    .eq('remote_jid', AUDIT_VAULT_KEY_REMOTE_JID)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (data?.payload?.salt && data?.payload?.hash) {
    return { rowId: data.id, salt: data.payload.salt, hash: data.payload.hash };
  }
  return null;
}

function checkVaultRateLimit(key) {
  const now = Date.now();
  const entry = failedVaultAttempts.get(key);
  if (!entry) return false;
  if (now - entry.firstAt > VAULT_LOCK_WINDOW_MS) {
    failedVaultAttempts.delete(key);
    return false;
  }
  return entry.count >= MAX_VAULT_FAILURES;
}

function registerVaultFailure(key) {
  const now = Date.now();
  const cur = failedVaultAttempts.get(key);
  if (!cur || now - cur.firstAt > VAULT_LOCK_WINDOW_MS) {
    failedVaultAttempts.set(key, { count: 1, firstAt: now });
  } else {
    cur.count += 1;
  }
}

export async function verifyVaultPasswordAndIssueToken({ user, password = '', ip = '' }) {
  const rateKey = `${user?.id || 'anon'}:${ip || 'unknown'}`;
  if (checkVaultRateLimit(rateKey)) {
    const err = new Error('Muitas tentativas incorretas. Aguarde 15 minutos antes de tentar novamente.');
    err.status = 429;
    throw err;
  }

  const candidate = String(password || '');
  if (!candidate) {
    registerVaultFailure(rateKey);
    const err = new Error('Informe a senha de acesso ao cofre de auditoria.');
    err.status = 401;
    throw err;
  }

  let matched = false;
  const stored = await getStoredVaultKeyRecord();
  if (stored?.salt && stored?.hash) {
    const derived = crypto.scryptSync(candidate, stored.salt, 64);
    const expected = Buffer.from(stored.hash, 'hex');
    if (derived.length === expected.length && crypto.timingSafeEqual(derived, expected)) {
      matched = true;
    }
  } else if (process.env.ADMIN_AUDIT_VAULT_PASSWORD) {
    const bufA = Buffer.from(candidate, 'utf8');
    const bufB = Buffer.from(String(process.env.ADMIN_AUDIT_VAULT_PASSWORD), 'utf8');
    if (bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB)) {
      matched = true;
    }
  }

  if (!matched) {
    registerVaultFailure(rateKey);
    const err = new Error('Senha de auditoria incorreta.');
    err.status = 401;
    throw err;
  }

  failedVaultAttempts.delete(rateKey);

  const expiresAt = Date.now() + VAULT_TOKEN_TTL_MS;
  const payloadB64 = Buffer.from(
    JSON.stringify({
      uid: user.id,
      email: user.email,
      exp: expiresAt,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getVaultHmacSecret()).update(payloadB64).digest('base64url');

  return {
    unlocked: true,
    token: `${payloadB64}.${sig}`,
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

export function verifyAuditVaultToken(token = '', expectedUserId = '') {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getVaultHmacSecret()).update(payloadB64).digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!decoded?.exp || Date.now() > Number(decoded.exp)) return null;
    if (expectedUserId && String(decoded.uid) !== String(expectedUserId)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function updateAuditVaultPassword({ currentPassword, newPassword, actor, ip }) {
  await verifyVaultPasswordAndIssueToken({ user: actor, password: currentPassword, ip });
  const nextClean = String(newPassword || '');
  if (nextClean.length < 8) {
    const err = new Error('A nova senha do cofre deve ter no mínimo 8 caracteres.');
    err.status = 400;
    throw err;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(nextClean, salt, 64).toString('hex');
  const payload = {
    algorithm: 'scrypt',
    salt,
    hash,
    updatedBy: actor?.email || null,
    updatedAt: new Date().toISOString(),
  };

  const stored = await getStoredVaultKeyRecord();
  if (stored?.rowId) {
    const { error } = await supabaseAdmin
      .from('izaque_whatsapp_webhook_events')
      .update({ payload })
      .eq('id', stored.rowId);
    if (error) throw error;
  } else {
    const { error } = await supabaseAdmin.from('izaque_whatsapp_webhook_events').insert({
      event_type: AUDIT_VAULT_KEY_EVENT_TYPE,
      instance_name: 'master',
      remote_jid: AUDIT_VAULT_KEY_REMOTE_JID,
      matched_user_id: actor?.id || null,
      from_me: false,
      message_text: 'Chave scrypt do cofre de auditoria SuperAdmin',
      payload,
    });
    if (error) throw error;
  }

  await recordAdminAuditEvent({
    actorUserId: actor?.id,
    actorEmail: actor?.email,
    actorName: actor?.fullName || actor?.email,
    actorRole: actor?.role || 'master',
    screenModule: 'Auditoria de Admins',
    actionType: 'UPDATE',
    actionSummary: 'Alterou a senha do Cofre de Auditoria SuperAdmin',
    httpMethod: 'POST',
    httpPath: '/api/superadmin/audit-logs/change-password',
    statusCode: 200,
    ipAddress: ip,
  });

  return { success: true };
}
