import { supabaseAdmin } from '../config/supabase.js';
import {
  sendWhatsAppTextSafe,
  sendWhatsAppAudioSafe,
  registerBotSentMessageId,
  clearHumanTakeoverSilence,
  invalidateContactAttendanceCache,
  parseUniversalPhone,
  extractComparablePhoneKey,
  normalizeWhatsAppPhone,
} from './evolutionService.js';
import {
  sendWhatsAppImageSafe,
  getSavedOutreachTemplates,
  resolveContactIdentity,
  isEvolutionInstanceConnected,
} from './evolutionOutreachService.js';
import { getDynamicPublicStorePayload } from './ebookCatalogService.js';

const DEFAULT_EVO_URL = 'https://evo.lynxems.com.br';
const DEFAULT_EVO_INSTANCE = 'isaac';

function getEvoApiCfg() {
  return {
    baseUrl: (process.env.EVOLUTION_API_URL || DEFAULT_EVO_URL).replace(/\/$/, ''),
    instanceName: (process.env.EVOLUTION_INSTANCE_NAME || DEFAULT_EVO_INSTANCE).trim(),
    apiKey: (process.env.EVOLUTION_API_KEY || '').trim(),
  };
}

function toDirectJid(rawJidOrPhone = '') {
  const raw = String(rawJidOrPhone || '').trim();
  if (!raw) return '';
  if (raw.includes('@s.whatsapp.net')) return raw;
  const digits = normalizeWhatsAppPhone(raw.split('@')[0]);
  return digits ? `${digits}@s.whatsapp.net` : raw;
}

function normalizeAttendanceTuple({ aiEnabled, humanEnabled, mode } = {}) {
  if (mode && ['both', 'ai', 'human', 'paused'].includes(String(mode).toLowerCase())) {
    const cleanMode = String(mode).toLowerCase();
    return {
      attendanceMode: cleanMode,
      aiEnabled: cleanMode === 'both' || cleanMode === 'ai',
      humanEnabled: cleanMode === 'both' || cleanMode === 'human',
    };
  }
  const nextAi = aiEnabled !== undefined ? Boolean(aiEnabled) : true;
  const nextHuman = humanEnabled !== undefined ? Boolean(humanEnabled) : true;
  const derivedMode =
    nextAi && nextHuman ? 'both' : nextAi ? 'ai' : nextHuman ? 'human' : 'paused';
  return {
    attendanceMode: derivedMode,
    aiEnabled: nextAi,
    humanEnabled: nextHuman,
  };
}

function extractMessageContentFromRecord(rec = {}) {
  const msgObj = rec?.message || {};
  const unwrapped = msgObj?.ephemeralMessage?.message || msgObj?.viewOnceMessage?.message || msgObj;

  if (unwrapped?.conversation) {
    return { messageType: 'text', text: unwrapped.conversation, caption: '', hasMedia: false };
  }
  if (unwrapped?.extendedTextMessage?.text) {
    return {
      messageType: 'text',
      text: unwrapped.extendedTextMessage.text,
      caption: '',
      hasMedia: false,
    };
  }
  if (unwrapped?.imageMessage) {
    return {
      messageType: 'image',
      text: unwrapped.imageMessage.caption || '',
      caption: unwrapped.imageMessage.caption || '',
      hasMedia: true,
    };
  }
  if (unwrapped?.audioMessage) {
    return {
      messageType: 'audio',
      text: '[Mensagem de áudio]',
      caption: '',
      hasMedia: true,
    };
  }
  if (unwrapped?.videoMessage) {
    return {
      messageType: 'video',
      text: unwrapped.videoMessage.caption || '[Vídeo]',
      caption: unwrapped.videoMessage.caption || '',
      hasMedia: true,
    };
  }
  if (unwrapped?.documentMessage) {
    return {
      messageType: 'document',
      text: unwrapped.documentMessage.fileName || unwrapped.documentMessage.title || '[Documento]',
      caption: unwrapped.documentMessage.caption || '',
      hasMedia: true,
    };
  }
  if (unwrapped?.stickerMessage) {
    return { messageType: 'sticker', text: '[Figurinha]', caption: '', hasMedia: false };
  }
  if (unwrapped?.reactionMessage?.text) {
    return {
      messageType: 'text',
      text: `Reagiu com ${unwrapped.reactionMessage.text}`,
      caption: '',
      hasMedia: false,
    };
  }
  return {
    messageType: rec?.messageType || 'other',
    text: '[Mensagem]',
    caption: '',
    hasMedia: false,
  };
}

async function evolutionPostJson(endpointPath, body = {}, timeoutMs = 8500) {
  const cfg = getEvoApiCfg();
  if (!cfg.apiKey) {
    throw new Error('EVOLUTION_API_KEY não configurada.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`${cfg.baseUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        apikey: cfg.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => '');
      throw new Error(`Evolution HTTP ${resp.status}: ${errTxt.slice(0, 180)}`);
    }
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

async function resolveOrCreateContactRow(jidOrId) {
  const clean = String(jidOrId || '').trim();
  if (!clean) throw new Error('Identificador de contato/JID ausente.');

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean);
  if (isUuid) {
    const { data: byId } = await supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('*')
      .eq('id', clean)
      .maybeSingle();
    if (byId) return byId;
  }

  const targetJid = toDirectJid(clean);
  const { data: byJid } = await supabaseAdmin
    .from('izaque_whatsapp_contacts')
    .select('*')
    .eq('jid', targetJid)
    .maybeSingle();
  if (byJid) return byJid;

  const compKey = extractComparablePhoneKey(targetJid);
  if (compKey) {
    const { data: byComp } = await supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('*')
      .eq('comparable_phone', compKey)
      .limit(1)
      .maybeSingle();
    if (byComp) return byComp;
  }

  // Cria registro mínimo para este JID caso tenha chegado pela Evolution antes do sync
  const digits = targetJid.split('@')[0].replace(/\D/g, '');
  const nowIso = new Date().toISOString();
  const { data: created, error: insErr } = await supabaseAdmin
    .from('izaque_whatsapp_contacts')
    .insert({
      jid: targetJid,
      phone_digits: digits,
      comparable_phone: compKey || digits,
      attendance_mode: 'both',
      ai_enabled: true,
      human_enabled: true,
      contact_group_ids: [],
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select('*')
    .single();

  if (insErr) throw insErr;
  return created;
}

export async function getSuperAdminWhatsWebBootstrap() {
  const cfg = getEvoApiCfg();

  const [
    evoChatsResult,
    contactsRes,
    groupsRes,
    groupMembersRes,
    broadcastsRes,
    templates,
    evoConnected,
    ebookStore,
  ] = await Promise.all([
    evolutionPostJson(`/chat/findChats/${encodeURIComponent(cfg.instanceName)}`, {}, 8000).catch(
      () => []
    ),
    supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(2500),
    supabaseAdmin
      .from('izaque_user_groups')
      .select('*')
      .order('created_at', { ascending: false }),
    supabaseAdmin.from('izaque_user_group_members').select('group_id, user_id'),
    supabaseAdmin
      .from('izaque_group_broadcasts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(80),
    getSavedOutreachTemplates(),
    isEvolutionInstanceConnected().catch(() => false),
    getDynamicPublicStorePayload().catch(() => ({ ebooks: [], bundle: null })),
  ]);

  const contactsRows = contactsRes.data || [];
  const rawEvoChats = Array.isArray(evoChatsResult) ? evoChatsResult : [];
  const userGroupMembers = groupMembersRes.data || [];

  // Mapa userId -> [groupId]
  const userGroupMap = new Map();
  userGroupMembers.forEach((m) => {
    if (!userGroupMap.has(m.user_id)) userGroupMap.set(m.user_id, []);
    userGroupMap.get(m.user_id).push(m.group_id);
  });

  // Indexar contatos por jid e comparable_phone
  const contactByJid = new Map();
  const contactByComp = new Map();

  const enrichContact = (c) => {
    const phoneMeta = parseUniversalPhone(c.jid || c.phone_digits);
    const identity = resolveContactIdentity(c);
    const att = normalizeAttendanceTuple({
      aiEnabled: c.ai_enabled,
      humanEnabled: c.human_enabled,
      mode: c.attendance_mode,
    });
    const appGroupIds = c.app_user_id ? userGroupMap.get(c.app_user_id) || [] : [];
    const directGroupIds = Array.isArray(c.contact_group_ids) ? c.contact_group_ids : [];
    const mergedGroupIds = Array.from(new Set([...appGroupIds, ...directGroupIds]));

    return {
      contactId: c.id,
      jid: toDirectJid(c.jid || c.phone_digits),
      phoneDigits: c.phone_digits || '',
      formattedPhone: phoneMeta.displayFormatted || c.phone_digits || '',
      countryFlag: phoneMeta.flag || (phoneMeta.isBrazil ? '🇧🇷' : '🌏'),
      countryName: phoneMeta.country || (phoneMeta.isBrazil ? 'Brasil' : 'Internacional'),
      isInternational: !phoneMeta.isBrazil,
      displayName: identity.displayName || c.push_name || phoneMeta.displayFormatted || c.phone_digits,
      firstName: identity.firstName || '',
      hasValidName: identity.hasValidName,
      profilePicUrl: c.profile_pic_url || null,
      isRegisteredUser: Boolean(c.is_registered_user),
      appUserId: c.app_user_id || null,
      appEmail: c.app_email || null,
      appPlanId: c.app_plan_id || null,
      optOut: Boolean(c.opt_out),
      aiEnabled: att.aiEnabled,
      humanEnabled: att.humanEnabled,
      attendanceMode: att.attendanceMode,
      groupIds: mergedGroupIds,
      outreachCount: Number(c.outreach_count || 0),
      lastOutreachAt: c.last_outreach_at || null,
    };
  };

  const enrichedContacts = contactsRows.map((c) => {
    const ec = enrichContact(c);
    if (ec.jid) contactByJid.set(ec.jid, ec);
    const comp = c.comparable_phone || extractComparablePhoneKey(ec.jid);
    if (comp) contactByComp.set(comp, ec);
    return ec;
  });

  // Mescla chats ao vivo da Evolution API (@s.whatsapp.net) com metadados do banco
  const chatMap = new Map();
  for (const rawChat of rawEvoChats) {
    const rawJid = String(rawChat?.remoteJid || rawChat?.id || '').trim();
    if (!rawJid || !rawJid.endsWith('@s.whatsapp.net')) continue;
    const comp = extractComparablePhoneKey(rawJid);
    const matched = contactByJid.get(rawJid) || (comp ? contactByComp.get(comp) : null) || null;
    const phoneMeta = parseUniversalPhone(rawJid);

    const parsedLast = rawChat?.lastMessage
      ? extractMessageContentFromRecord(rawChat.lastMessage)
      : null;
    const tsSec = Number(rawChat?.lastMessage?.messageTimestamp || 0);
    const lastMessageAt = tsSec
      ? new Date(tsSec * 1000).toISOString()
      : rawChat?.updatedAt || matched?.lastOutreachAt || null;

    const baseAtt = matched
      ? {
          aiEnabled: matched.aiEnabled,
          humanEnabled: matched.humanEnabled,
          attendanceMode: matched.attendanceMode,
        }
      : normalizeAttendanceTuple({ mode: 'both' });

    chatMap.set(rawJid, {
      jid: rawJid,
      contactId: matched?.contactId || null,
      phoneDigits: matched?.phoneDigits || rawJid.split('@')[0],
      formattedPhone: matched?.formattedPhone || phoneMeta.displayFormatted || rawJid.split('@')[0],
      countryFlag: matched?.countryFlag || phoneMeta.flag || '🇧🇷',
      countryName: matched?.countryName || phoneMeta.country || 'Brasil',
      isInternational: matched ? matched.isInternational : !phoneMeta.isBrazil,
      displayName:
        matched?.displayName ||
        rawChat?.pushName ||
        phoneMeta.displayFormatted ||
        rawJid.split('@')[0],
      firstName: matched?.firstName || '',
      profilePicUrl: rawChat?.profilePicUrl || matched?.profilePicUrl || null,
      isRegisteredUser: Boolean(matched?.isRegisteredUser),
      appUserId: matched?.appUserId || null,
      appEmail: matched?.appEmail || null,
      appPlanId: matched?.appPlanId || null,
      optOut: Boolean(matched?.optOut),
      aiEnabled: baseAtt.aiEnabled,
      humanEnabled: baseAtt.humanEnabled,
      attendanceMode: baseAtt.attendanceMode,
      groupIds: matched?.groupIds || [],
      lastMessageText: parsedLast?.text || '',
      lastMessageFromMe: Boolean(rawChat?.lastMessage?.key?.fromMe),
      lastMessageAt,
      unreadCount: Number(rawChat?.unreadCount || 0),
      hasLiveChat: true,
    });
  }

  const chats = Array.from(chatMap.values()).sort((a, b) => {
    const ta = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const tb = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    return tb - ta;
  });

  // Calcula contagem unificada de membros por grupo (App + WhatsApp contacts)
  const memberSetsByGroup = new Map();
  userGroupMembers.forEach((m) => {
    if (!memberSetsByGroup.has(m.group_id)) memberSetsByGroup.set(m.group_id, new Set());
    memberSetsByGroup.get(m.group_id).add(`user:${m.user_id}`);
  });
  enrichedContacts.forEach((c) => {
    (c.groupIds || []).forEach((gid) => {
      if (!memberSetsByGroup.has(gid)) memberSetsByGroup.set(gid, new Set());
      if (c.appUserId) {
        memberSetsByGroup.get(gid).add(`user:${c.appUserId}`);
      } else {
        memberSetsByGroup.get(gid).add(`wa:${c.contactId || c.jid}`);
      }
    });
  });

  const groups = (groupsRes.data || []).map((g) => ({
    ...g,
    member_count: memberSetsByGroup.get(g.id)?.size || 0,
  }));

  return {
    evolutionConnection: {
      connected: Boolean(evoConnected),
      instanceName: cfg.instanceName,
      managerUrl: `${cfg.baseUrl}/manager`,
    },
    chats,
    allContacts: enrichedContacts,
    groups,
    groupBroadcasts: broadcastsRes.data || [],
    templates,
    ebooks: ebookStore.ebooks || [],
    ebookBundle: ebookStore.bundle || null,
  };
}

export async function getSuperAdminWhatsWebMessages(rawJid, limit = 60) {
  const cfg = getEvoApiCfg();
  const targetJid = toDirectJid(rawJid);
  if (!targetJid) throw new Error('JID inválido.');

  const safeLimit = Math.max(10, Math.min(150, Number(limit) || 60));
  let normalized = [];

  try {
    const evoResp = await evolutionPostJson(
      `/chat/findMessages/${encodeURIComponent(cfg.instanceName)}`,
      { where: { key: { remoteJid: targetJid } }, limit: safeLimit },
      9000
    );
    const records = Array.isArray(evoResp)
      ? evoResp
      : evoResp?.messages?.records || evoResp?.records || [];

    normalized = records.map((rec) => {
      const content = extractMessageContentFromRecord(rec);
      const tsSec = Number(rec?.messageTimestamp || 0);
      const tsMs = tsSec > 1e12 ? tsSec : tsSec * 1000;
      return {
        id: rec?.key?.id || rec?.id || `${targetJid}-${tsMs}-${Math.random()}`,
        fromMe: Boolean(rec?.key?.fromMe),
        pushName: rec?.pushName || '',
        messageType: content.messageType,
        text: content.text,
        caption: content.caption,
        hasMedia: content.hasMedia,
        mediaKey: content.hasMedia ? rec?.key || null : null,
        timestampMs: tsMs || Date.now(),
        timestampIso: new Date(tsMs || Date.now()).toISOString(),
        status: rec?.status || null,
      };
    });
  } catch {
    normalized = [];
  }

  // Fallback p/ histórico salvo no Supabase se a Evolution estiver desconectada ou sem cache
  if (normalized.length === 0) {
    const { data: evRows } = await supabaseAdmin
      .from('izaque_whatsapp_webhook_events')
      .select('id, from_me, message_text, event_type, created_at, payload')
      .eq('remote_jid', targetJid)
      .order('created_at', { ascending: false })
      .limit(safeLimit);

    normalized = (evRows || [])
      .filter((r) => r.message_text)
      .map((r) => ({
        id: r.payload?.key?.id || r.id,
        fromMe: Boolean(r.from_me),
        pushName: r.payload?.pushName || '',
        messageType: 'text',
        text: r.message_text,
        caption: '',
        hasMedia: false,
        mediaKey: null,
        timestampMs: new Date(r.created_at).getTime(),
        timestampIso: r.created_at,
        status: null,
      }));
  }

  // Deduplica por id e ordena em ordem cronológica ascendente
  const uniqueMap = new Map();
  for (const item of normalized) {
    uniqueMap.set(item.id, item);
  }

  return Array.from(uniqueMap.values()).sort((a, b) => a.timestampMs - b.timestampMs);
}

export async function getSuperAdminWhatsWebMedia({ key } = {}) {
  const cfg = getEvoApiCfg();
  if (!key || !key.id) {
    throw new Error('Chave da mensagem necessária para carregar a mídia.');
  }
  const resp = await evolutionPostJson(
    `/chat/getBase64FromMediaMessage/${encodeURIComponent(cfg.instanceName)}`,
    { message: { key }, convertToMp4: false },
    12000
  );
  const cleanB64 = String(resp?.base64 || '').replace(/^data:[^;]+;base64,/, '');
  if (!cleanB64) {
    throw new Error('Mídia indisponível na Evolution API.');
  }
  return {
    base64: cleanB64,
    mimetype: resp?.mimetype || 'application/octet-stream',
  };
}

export async function setSuperAdminContactAttendance({
  jidOrId,
  aiEnabled,
  humanEnabled,
  mode,
} = {}) {
  const contact = await resolveOrCreateContactRow(jidOrId);
  const nextTuple = normalizeAttendanceTuple({ aiEnabled, humanEnabled, mode });
  const nowIso = new Date().toISOString();

  const { data: updated, error } = await supabaseAdmin
    .from('izaque_whatsapp_contacts')
    .update({
      attendance_mode: nextTuple.attendanceMode,
      ai_enabled: nextTuple.aiEnabled,
      human_enabled: nextTuple.humanEnabled,
      attendance_updated_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', contact.id)
    .select('*')
    .single();

  if (error) throw error;

  invalidateContactAttendanceCache();
  if (nextTuple.aiEnabled) {
    clearHumanTakeoverSilence(updated.jid || contact.jid);
  }

  return {
    contactId: updated.id,
    jid: toDirectJid(updated.jid),
    attendanceMode: nextTuple.attendanceMode,
    aiEnabled: nextTuple.aiEnabled,
    humanEnabled: nextTuple.humanEnabled,
    attendanceUpdatedAt: updated.attendance_updated_at,
  };
}

export async function setSuperAdminContactGroups({ jidOrId, groupIds = [] } = {}) {
  const contact = await resolveOrCreateContactRow(jidOrId);
  const cleanGroupIds = Array.isArray(groupIds)
    ? Array.from(new Set(groupIds.map((g) => String(g || '').trim()).filter(Boolean)))
    : [];

  const nowIso = new Date().toISOString();
  const { error } = await supabaseAdmin
    .from('izaque_whatsapp_contacts')
    .update({
      contact_group_ids: cleanGroupIds,
      updated_at: nowIso,
    })
    .eq('id', contact.id);

  if (error) throw error;

  // Se o contato estiver vinculado a um usuário do App, sincroniza também izaque_user_group_members
  if (contact.app_user_id) {
    await supabaseAdmin
      .from('izaque_user_group_members')
      .delete()
      .eq('user_id', contact.app_user_id);

    if (cleanGroupIds.length > 0) {
      await supabaseAdmin
        .from('izaque_user_group_members')
        .insert(cleanGroupIds.map((gid) => ({ group_id: gid, user_id: contact.app_user_id })));
    }
  }

  return {
    contactId: contact.id,
    jid: toDirectJid(contact.jid),
    groupIds: cleanGroupIds,
  };
}

export async function sendSuperAdminWhatsWebMessage({
  jid,
  text = '',
  imageUrl = '',
  audioBase64 = '',
  caption = '',
} = {}) {
  const targetJid = toDirectJid(jid);
  if (!targetJid) throw new Error('Destinatário inválido.');

  const contact = await resolveOrCreateContactRow(targetJid);
  if (contact.human_enabled === false || contact.attendance_mode === 'paused') {
    throw new Error(
      'O Atendimento Humano está desativado para este contato. Ative o modo Humano ou Híbrido (Agente + Humano) no topo da conversa para enviar.'
    );
  }

  let sendRes = null;
  let storedText = '';

  if (audioBase64) {
    const cleanB64 = String(audioBase64).replace(/^data:[^;]+;base64,/, '').trim();
    const audioBuffer = Buffer.from(cleanB64, 'base64');
    if (audioBuffer.length < 32) {
      throw new Error('Áudio inválido ou muito curto.');
    }
    sendRes = await sendWhatsAppAudioSafe({ jidOrNumber: targetJid, audioBuffer });
    storedText = '[Áudio enviado pelo Admin]';
  } else if (imageUrl && String(imageUrl).trim()) {
    const cleanCaption = String(caption || text || '').trim();
    sendRes = await sendWhatsAppImageSafe({
      jidOrNumber: targetJid,
      mediaUrl: String(imageUrl).trim(),
      caption: cleanCaption,
      fileSeed: `whatsweb:${targetJid}:${Date.now()}`,
    });
    storedText = cleanCaption ? `[Imagem] ${cleanCaption}` : '[Imagem enviada pelo Admin]';
  } else {
    const cleanText = String(text || '').trim();
    if (!cleanText) {
      throw new Error('Digite uma mensagem antes de enviar.');
    }
    sendRes = await sendWhatsAppTextSafe({ jidOrNumber: targetJid, text: cleanText });
    storedText = cleanText;
  }

  if (sendRes?.messageId) {
    registerBotSentMessageId(sendRes.messageId);
  }

  // Registra no log de eventos sem alterar o toggle explícito ai_enabled/human_enabled do contato
  await supabaseAdmin
    .from('izaque_whatsapp_webhook_events')
    .insert({
      event_type: 'WHATSWEB_MANUAL_SEND',
      instance_name: getEvoApiCfg().instanceName,
      remote_jid: targetJid,
      matched_user_id: contact.app_user_id || null,
      from_me: true,
      message_text: storedText.slice(0, 2000),
      payload: {
        source: 'whatsweb_superadmin',
        key: { id: sendRes?.messageId || null, fromMe: true, remoteJid: targetJid },
      },
    })
    .then(() => {})
    .catch(() => {});

  return {
    success: true,
    jid: targetJid,
    messageId: sendRes?.messageId || null,
    sentAt: new Date().toISOString(),
  };
}
