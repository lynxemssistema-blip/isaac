import { supabaseAdmin } from '../config/supabase.js';
import {
  getEvolutionConfig,
  hydrateEvolutionConfigFromDb,
  SYSTEM_EVO_CONFIG_EVENT_TYPE,
  SYSTEM_EVO_CONFIG_JID,
} from '../config/evolutionConfig.js';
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

function getEvoApiCfg() {
  return getEvolutionConfig();
}

async function fetchAllWhatsappContacts(maxRows = 10000) {
  const pageSize = 1000;
  const rows = [];
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('*')
      .order('updated_at', { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return { data: rows };
}

function toDirectJid(rawJidOrPhone = '') {
  const raw = String(rawJidOrPhone || '').trim();
  if (!raw) return '';
  if (raw.includes('@s.whatsapp.net')) return raw;
  if (raw.endsWith('@lid')) return raw;
  const digits = normalizeWhatsAppPhone(raw.split('@')[0]);
  return digits ? `${digits}@s.whatsapp.net` : raw;
}

const phoneToLidMap = new Map();

function registerLidMapping(phoneJid = '', lidJid = '') {
  const cleanPhone = toDirectJid(phoneJid);
  const cleanLid = String(lidJid || '').trim();
  if (!cleanPhone.endsWith('@s.whatsapp.net') || !cleanLid.endsWith('@lid')) return;

  const keys = [cleanPhone];
  const comp = extractComparablePhoneKey(cleanPhone);
  if (comp) keys.push(`comp:${comp}`);

  for (const k of keys) {
    if (!phoneToLidMap.has(k)) phoneToLidMap.set(k, new Set());
    phoneToLidMap.get(k).add(cleanLid);
  }
}

function getKnownLidsForPhone(phoneJid = '') {
  const cleanPhone = toDirectJid(phoneJid);
  const result = new Set();
  if (cleanPhone && phoneToLidMap.has(cleanPhone)) {
    phoneToLidMap.get(cleanPhone).forEach((l) => result.add(l));
  }
  const comp = extractComparablePhoneKey(cleanPhone);
  if (comp && phoneToLidMap.has(`comp:${comp}`)) {
    phoneToLidMap.get(`comp:${comp}`).forEach((l) => result.add(l));
  }
  return Array.from(result);
}

function getBrazilAlternateJid(jid = '') {
  const clean = toDirectJid(jid);
  if (!clean.endsWith('@s.whatsapp.net')) return '';
  const digits = clean.split('@')[0].replace(/\D/g, '');
  if (/^55\d{10}$/.test(digits)) {
    return `${digits.slice(0, 4)}9${digits.slice(4)}@s.whatsapp.net`;
  }
  if (/^55\d{2}9\d{8}$/.test(digits)) {
    return `${digits.slice(0, 4)}${digits.slice(5)}@s.whatsapp.net`;
  }
  return '';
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

const mediaMemoryCache = new Map();
const MEDIA_CACHE_MAX_ENTRIES = 100;
const MEDIA_CACHE_TTL_MS = 30 * 60 * 1000;
const MEDIA_CACHE_MAX_BYTES = 6 * 1024 * 1024;

function toMediaCacheKey(key = {}) {
  return `${key.remoteJid || ''}:${key.fromMe ? '1' : '0'}:${key.id || ''}`;
}

function getCachedMedia(cacheKey) {
  const entry = mediaMemoryCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > MEDIA_CACHE_TTL_MS) {
    mediaMemoryCache.delete(cacheKey);
    return null;
  }
  // Atualiza ordem LRU
  mediaMemoryCache.delete(cacheKey);
  mediaMemoryCache.set(cacheKey, entry);
  return entry.value;
}

function setCachedMedia(cacheKey, value) {
  const b64Len = value?.base64?.length || 0;
  if (!cacheKey || !b64Len || Math.floor(b64Len * 0.75) > MEDIA_CACHE_MAX_BYTES) return;
  if (mediaMemoryCache.has(cacheKey)) {
    mediaMemoryCache.delete(cacheKey);
  } else if (mediaMemoryCache.size >= MEDIA_CACHE_MAX_ENTRIES) {
    const oldestKey = mediaMemoryCache.keys().next().value;
    if (oldestKey) mediaMemoryCache.delete(oldestKey);
  }
  mediaMemoryCache.set(cacheKey, { cachedAt: Date.now(), value });
}

function normalizeBinaryToBase64(val) {
  if (!val) return '';
  if (typeof val === 'string') {
    return val.replace(/^data:[^;]+;base64,/, '').trim();
  }
  if (Buffer.isBuffer(val)) {
    return val.toString('base64');
  }
  if (val instanceof Uint8Array) {
    return Buffer.from(val).toString('base64');
  }
  if (typeof val === 'object') {
    if (val.type === 'Buffer' && Array.isArray(val.data)) {
      return Buffer.from(val.data).toString('base64');
    }
    if (Array.isArray(val)) {
      return Buffer.from(val).toString('base64');
    }
    const keys = Object.keys(val);
    if (keys.length > 0 && keys.every((k) => /^\d+$/.test(k))) {
      const len = keys.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = Number(val[i] ?? val[String(i)] ?? 0);
      }
      return Buffer.from(bytes).toString('base64');
    }
  }
  return '';
}

function normalizeWaveform(raw) {
  if (!raw) return null;
  let bytes = null;
  if (typeof raw === 'string') {
    try {
      bytes = Buffer.from(raw.replace(/^data:[^;]+;base64,/, ''), 'base64');
    } catch {
      bytes = null;
    }
  } else if (Buffer.isBuffer(raw) || raw instanceof Uint8Array) {
    bytes = raw;
  } else if (raw?.type === 'Buffer' && Array.isArray(raw.data)) {
    bytes = raw.data;
  } else if (Array.isArray(raw)) {
    bytes = raw;
  } else if (typeof raw === 'object') {
    const keys = Object.keys(raw);
    if (keys.length > 0 && keys.every((k) => /^\d+$/.test(k))) {
      bytes = keys.sort((a, b) => Number(a) - Number(b)).map((k) => Number(raw[k] || 0));
    }
  }
  if (!bytes || !bytes.length) return null;

  const targetBars = 34;
  const out = [];
  for (let i = 0; i < targetBars; i++) {
    const idx = Math.min(bytes.length - 1, Math.floor((i / targetBars) * bytes.length));
    const v = Number(bytes[idx] || 0);
    out.push(Math.max(0, Math.min(100, Math.round(v > 100 ? (v / 255) * 100 : v))));
  }
  return out;
}

function unwrapMessageContainer(msgObj = {}) {
  let curr = msgObj && typeof msgObj === 'object' ? msgObj : {};
  for (let i = 0; i < 4; i++) {
    if (curr?.ephemeralMessage?.message) {
      curr = curr.ephemeralMessage.message;
    } else if (curr?.viewOnceMessage?.message) {
      curr = curr.viewOnceMessage.message;
    } else if (curr?.viewOnceMessageV2?.message) {
      curr = curr.viewOnceMessageV2.message;
    } else if (curr?.viewOnceMessageV2Extension?.message) {
      curr = curr.viewOnceMessageV2Extension.message;
    } else if (curr?.documentWithCaptionMessage?.message) {
      curr = curr.documentWithCaptionMessage.message;
    } else if (curr?.editedMessage?.message?.protocolMessage?.editedMessage) {
      curr = curr.editedMessage.message.protocolMessage.editedMessage;
    } else if (curr?.editedMessage?.message) {
      curr = curr.editedMessage.message;
    } else {
      break;
    }
  }
  return curr;
}

function extractPhoneFromVcard(vcard = '') {
  const match = String(vcard || '').match(/TEL[^:]*:([^\r\n]+)/i);
  return match ? match[1].trim() : '';
}

function extractQuotedInfo(rec = {}, unwrapped = {}) {
  const contextInfo =
    rec?.contextInfo ||
    unwrapped?.extendedTextMessage?.contextInfo ||
    unwrapped?.imageMessage?.contextInfo ||
    unwrapped?.audioMessage?.contextInfo ||
    unwrapped?.videoMessage?.contextInfo ||
    unwrapped?.documentMessage?.contextInfo ||
    unwrapped?.stickerMessage?.contextInfo ||
    null;

  if (!contextInfo?.quotedMessage) return null;
  const qUnwrapped = unwrapMessageContainer(contextInfo.quotedMessage);
  let qType = 'text';
  let qText = '';

  if (qUnwrapped?.conversation) {
    qText = qUnwrapped.conversation;
  } else if (qUnwrapped?.extendedTextMessage?.text) {
    qText = qUnwrapped.extendedTextMessage.text;
  } else if (qUnwrapped?.imageMessage) {
    qType = 'image';
    qText = qUnwrapped.imageMessage.caption ? `📷 ${qUnwrapped.imageMessage.caption}` : '📷 Foto';
  } else if (qUnwrapped?.audioMessage) {
    qType = 'audio';
    qText = '🎤 Áudio';
  } else if (qUnwrapped?.videoMessage) {
    qType = 'video';
    qText = qUnwrapped.videoMessage.caption ? `🎥 ${qUnwrapped.videoMessage.caption}` : '🎥 Vídeo';
  } else if (qUnwrapped?.documentMessage) {
    qType = 'document';
    qText = `📄 ${qUnwrapped.documentMessage.fileName || 'Documento'}`;
  } else if (qUnwrapped?.stickerMessage) {
    qType = 'sticker';
    qText = '💟 Figurinha';
  } else {
    qText = '[Mensagem]';
  }

  return {
    id: contextInfo.stanzaId || null,
    participant: contextInfo.participant || null,
    messageType: qType,
    text: String(qText || '').slice(0, 260),
  };
}

export function extractMessageContentFromRecord(rec = {}) {
  const msgObj = rec?.message || {};
  const unwrapped = unwrapMessageContainer(msgObj);
  const quoted = extractQuotedInfo(rec, unwrapped);

  if (unwrapped?.conversation) {
    return {
      messageType: 'text',
      text: unwrapped.conversation,
      caption: '',
      previewText: unwrapped.conversation,
      hasMedia: false,
      mediaMeta: null,
      quoted,
      location: null,
      contactCard: null,
      reaction: null,
    };
  }
  if (unwrapped?.extendedTextMessage?.text) {
    const txt = unwrapped.extendedTextMessage.text;
    return {
      messageType: 'text',
      text: txt,
      caption: '',
      previewText: txt,
      hasMedia: false,
      mediaMeta: null,
      quoted,
      location: null,
      contactCard: null,
      reaction: null,
    };
  }
  if (unwrapped?.imageMessage) {
    const img = unwrapped.imageMessage;
    const caption = img.caption || '';
    const thumbB64 = normalizeBinaryToBase64(img.jpegThumbnail);
    return {
      messageType: 'image',
      text: caption,
      caption,
      previewText: caption ? `📷 ${caption}` : '📷 Foto',
      hasMedia: true,
      mediaMeta: {
        mimetype: img.mimetype || 'image/jpeg',
        fileLength: Number(img.fileLength || 0) || null,
        width: Number(img.width || 0) || null,
        height: Number(img.height || 0) || null,
        thumbnailDataUrl: thumbB64 ? `data:image/jpeg;base64,${thumbB64}` : null,
      },
      quoted,
      location: null,
      contactCard: null,
      reaction: null,
    };
  }
  if (unwrapped?.audioMessage) {
    const aud = unwrapped.audioMessage;
    const isPtt = Boolean(aud.ptt);
    return {
      messageType: 'audio',
      text: '',
      caption: '',
      previewText: isPtt ? '🎤 Mensagem de voz' : '🎵 Áudio',
      hasMedia: true,
      mediaMeta: {
        mimetype: aud.mimetype || 'audio/ogg; codecs=opus',
        seconds: Number(aud.seconds || 0) || 0,
        ptt: isPtt,
        fileLength: Number(aud.fileLength || 0) || null,
        waveform: normalizeWaveform(aud.waveform),
      },
      quoted,
      location: null,
      contactCard: null,
      reaction: null,
    };
  }
  if (unwrapped?.videoMessage) {
    const vid = unwrapped.videoMessage;
    const caption = vid.caption || '';
    const thumbB64 = normalizeBinaryToBase64(vid.jpegThumbnail);
    return {
      messageType: 'video',
      text: caption,
      caption,
      previewText: caption ? `🎥 ${caption}` : '🎥 Vídeo',
      hasMedia: true,
      mediaMeta: {
        mimetype: vid.mimetype || 'video/mp4',
        seconds: Number(vid.seconds || 0) || 0,
        fileLength: Number(vid.fileLength || 0) || null,
        gifPlayback: Boolean(vid.gifPlayback),
        thumbnailDataUrl: thumbB64 ? `data:image/jpeg;base64,${thumbB64}` : null,
      },
      quoted,
      location: null,
      contactCard: null,
      reaction: null,
    };
  }
  if (unwrapped?.documentMessage) {
    const doc = unwrapped.documentMessage;
    const caption = doc.caption || '';
    const fileName = doc.fileName || doc.title || 'Documento';
    const thumbB64 = normalizeBinaryToBase64(doc.jpegThumbnail);
    return {
      messageType: 'document',
      text: caption,
      caption,
      previewText: `📄 ${fileName}`,
      hasMedia: true,
      mediaMeta: {
        mimetype: doc.mimetype || 'application/octet-stream',
        fileName,
        title: doc.title || fileName,
        fileLength: Number(doc.fileLength || 0) || null,
        pageCount: Number(doc.pageCount || 0) || null,
        thumbnailDataUrl: thumbB64 ? `data:image/jpeg;base64,${thumbB64}` : null,
      },
      quoted,
      location: null,
      contactCard: null,
      reaction: null,
    };
  }
  if (unwrapped?.stickerMessage) {
    const st = unwrapped.stickerMessage;
    return {
      messageType: 'sticker',
      text: '',
      caption: '',
      previewText: '💟 Figurinha',
      hasMedia: true,
      mediaMeta: {
        mimetype: st.mimetype || 'image/webp',
        isAnimated: Boolean(st.isAnimated),
      },
      quoted,
      location: null,
      contactCard: null,
      reaction: null,
    };
  }
  if (unwrapped?.locationMessage || unwrapped?.liveLocationMessage) {
    const loc = unwrapped.locationMessage || unwrapped.liveLocationMessage;
    const label = loc.name || loc.address || '';
    return {
      messageType: 'location',
      text: label,
      caption: '',
      previewText: label ? `📍 ${label}` : '📍 Localização',
      hasMedia: false,
      mediaMeta: null,
      quoted,
      location: {
        lat: Number(loc.degreesLatitude || 0),
        lng: Number(loc.degreesLongitude || 0),
        name: loc.name || '',
        address: loc.address || '',
      },
      contactCard: null,
      reaction: null,
    };
  }
  if (unwrapped?.contactMessage || unwrapped?.contactsArrayMessage) {
    const contactObj =
      unwrapped.contactMessage || unwrapped.contactsArrayMessage?.contacts?.[0] || {};
    const displayName = contactObj.displayName || 'Contato';
    const vcard = contactObj.vcard || '';
    return {
      messageType: 'contact',
      text: displayName,
      caption: '',
      previewText: `👤 Contato: ${displayName}`,
      hasMedia: false,
      mediaMeta: null,
      quoted,
      location: null,
      contactCard: {
        displayName,
        vcard,
        phone: extractPhoneFromVcard(vcard),
      },
      reaction: null,
    };
  }
  if (unwrapped?.reactionMessage) {
    const r = unwrapped.reactionMessage;
    return {
      messageType: 'reaction',
      text: r.text || '',
      caption: '',
      previewText: r.text ? `Reagiu com ${r.text}` : '',
      hasMedia: false,
      mediaMeta: null,
      quoted: null,
      location: null,
      contactCard: null,
      reaction: {
        targetMessageId: r.key?.id || null,
        emoji: r.text || '',
      },
    };
  }
  if (unwrapped?.protocolMessage && Number(unwrapped.protocolMessage.type) === 0) {
    return {
      messageType: 'revoked',
      text: 'Esta mensagem foi apagada',
      caption: '',
      previewText: '🚫 Mensagem apagada',
      hasMedia: false,
      mediaMeta: null,
      quoted: null,
      location: null,
      contactCard: null,
      reaction: null,
    };
  }

  return {
    messageType: rec?.messageType || 'other',
    text: '[Mensagem]',
    caption: '',
    previewText: '[Mensagem]',
    hasMedia: false,
    mediaMeta: null,
    quoted,
    location: null,
    contactCard: null,
    reaction: null,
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
  await hydrateEvolutionConfigFromDb().catch(() => {});
  const cfg = getEvoApiCfg();

  const [
    evoChatsResult,
    contactsRes,
    groupsRes,
    groupMembersRes,
    broadcastsRes,
    recentEventsRes,
    templates,
    evoConnected,
    ebookStore,
  ] = await Promise.all([
    evolutionPostJson(`/chat/findChats/${encodeURIComponent(cfg.instanceName)}`, {}, 8000).catch(
      () => []
    ),
    fetchAllWhatsappContacts(10000).catch(() => ({ data: [] })),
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
    supabaseAdmin
      .from('izaque_whatsapp_webhook_events')
      .select('remote_jid, from_me, message_text, created_at, payload')
      .neq('event_type', SYSTEM_EVO_CONFIG_EVENT_TYPE)
      .neq('remote_jid', SYSTEM_EVO_CONFIG_JID)
      .like('remote_jid', '%@s.whatsapp.net')
      .order('created_at', { ascending: false })
      .limit(600),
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

  // Mescla chats ao vivo da Evolution API (@s.whatsapp.net e @lid com remoteJidAlt) com metadados do banco
  const chatMap = new Map();
  for (const rawChat of rawEvoChats) {
    const rawJid = String(rawChat?.remoteJid || rawChat?.id || '').trim();
    if (!rawJid) continue;

    let phoneJid = '';
    if (rawJid.endsWith('@s.whatsapp.net')) {
      phoneJid = rawJid;
    } else if (rawJid.endsWith('@lid')) {
      const altCandidate = String(
        rawChat?.lastMessage?.key?.remoteJidAlt ||
          rawChat?.remoteJidAlt ||
          ''
      ).trim();
      const normalizedAlt = toDirectJid(altCandidate);
      if (!normalizedAlt.endsWith('@s.whatsapp.net')) continue;
      phoneJid = normalizedAlt;
      registerLidMapping(phoneJid, rawJid);
    } else {
      continue;
    }

    const comp = extractComparablePhoneKey(phoneJid);
    const matched = contactByJid.get(phoneJid) || (comp ? contactByComp.get(comp) : null) || null;
    const canonicalJid = matched?.jid || phoneJid;
    const phoneMeta = parseUniversalPhone(canonicalJid);

    const parsedLast = rawChat?.lastMessage
      ? extractMessageContentFromRecord(rawChat.lastMessage)
      : null;
    const tsSec = Number(rawChat?.lastMessage?.messageTimestamp || 0);
    const tsMs = tsSec > 1e12 ? tsSec : tsSec * 1000;
    const candidateLastAt = tsMs
      ? new Date(tsMs).toISOString()
      : rawChat?.updatedAt || matched?.lastOutreachAt || null;

    const baseAtt = matched
      ? {
          aiEnabled: matched.aiEnabled,
          humanEnabled: matched.humanEnabled,
          attendanceMode: matched.attendanceMode,
        }
      : normalizeAttendanceTuple({ mode: 'both' });

    const candidateText = parsedLast?.previewText || parsedLast?.text || '';
    const candidateType = parsedLast?.messageType || 'text';
    const candidateFromMe = Boolean(rawChat?.lastMessage?.key?.fromMe);
    const candidateUnread = Number(rawChat?.unreadCount || 0);
    const liveEvoPic = rawChat?.profilePicUrl || null;
    if (matched && liveEvoPic) {
      matched.profilePicUrl = liveEvoPic;
    }
    const candidatePic = liveEvoPic || matched?.profilePicUrl || null;
    const candidateDisplayName =
      matched?.displayName ||
      rawChat?.pushName ||
      phoneMeta.displayFormatted ||
      canonicalJid.split('@')[0];

    const existing = chatMap.get(canonicalJid);
    if (existing) {
      const existingTs = existing.lastMessageAt ? new Date(existing.lastMessageAt).getTime() : 0;
      const incomingTs = candidateLastAt ? new Date(candidateLastAt).getTime() : 0;
      if (incomingTs > existingTs || (!existing.lastMessageText && candidateText)) {
        if (candidateText) existing.lastMessageText = candidateText;
        if (candidateType) existing.lastMessageType = candidateType;
        existing.lastMessageFromMe = candidateFromMe;
        if (candidateLastAt) existing.lastMessageAt = candidateLastAt;
      }
      existing.unreadCount = Math.max(Number(existing.unreadCount || 0), candidateUnread);
      if (liveEvoPic) {
        existing.profilePicUrl = liveEvoPic;
      } else if (!existing.profilePicUrl && candidatePic) {
        existing.profilePicUrl = candidatePic;
      }
      if ((!existing.displayName || /^\+?\d[\d\s()-]+$/.test(existing.displayName)) && rawChat?.pushName) {
        existing.displayName = matched?.displayName || rawChat.pushName || existing.displayName;
      }
      continue;
    }

    chatMap.set(canonicalJid, {
      jid: canonicalJid,
      contactId: matched?.contactId || null,
      phoneDigits: matched?.phoneDigits || canonicalJid.split('@')[0],
      formattedPhone: matched?.formattedPhone || phoneMeta.displayFormatted || canonicalJid.split('@')[0],
      countryFlag: matched?.countryFlag || phoneMeta.flag || '🇧🇷',
      countryName: matched?.countryName || phoneMeta.country || 'Brasil',
      isInternational: matched ? matched.isInternational : !phoneMeta.isBrazil,
      displayName: candidateDisplayName,
      firstName: matched?.firstName || '',
      profilePicUrl: candidatePic,
      isRegisteredUser: Boolean(matched?.isRegisteredUser),
      appUserId: matched?.appUserId || null,
      appEmail: matched?.appEmail || null,
      appPlanId: matched?.appPlanId || null,
      optOut: Boolean(matched?.optOut),
      aiEnabled: baseAtt.aiEnabled,
      humanEnabled: baseAtt.humanEnabled,
      attendanceMode: baseAtt.attendanceMode,
      groupIds: matched?.groupIds || [],
      lastMessageText: candidateText,
      lastMessageType: candidateType,
      lastMessageFromMe: candidateFromMe,
      lastMessageAt: candidateLastAt,
      unreadCount: candidateUnread,
      hasLiveChat: true,
    });
  }

  // Garante preservação das conversas da instância anterior (webhook events + disparos) na lista de Conversas
  const seenCompInChats = new Set(
    Array.from(chatMap.keys()).map((j) => extractComparablePhoneKey(j)).filter(Boolean)
  );

  for (const ev of recentEventsRes?.data || []) {
    const rawJid = toDirectJid(ev?.remote_jid || '');
    if (!rawJid || !rawJid.endsWith('@s.whatsapp.net') || rawJid === cfg.instanceJid) continue;
    const comp = extractComparablePhoneKey(rawJid);
    if (chatMap.has(rawJid) || (comp && seenCompInChats.has(comp))) continue;
    if (comp) seenCompInChats.add(comp);

    const matched = contactByJid.get(rawJid) || (comp ? contactByComp.get(comp) : null) || null;
    const phoneMeta = parseUniversalPhone(rawJid);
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
        ev?.payload?.pushName ||
        phoneMeta.displayFormatted ||
        rawJid.split('@')[0],
      firstName: matched?.firstName || '',
      profilePicUrl: matched?.profilePicUrl || null,
      isRegisteredUser: Boolean(matched?.isRegisteredUser),
      appUserId: matched?.appUserId || null,
      appEmail: matched?.appEmail || null,
      appPlanId: matched?.appPlanId || null,
      optOut: Boolean(matched?.optOut),
      aiEnabled: baseAtt.aiEnabled,
      humanEnabled: baseAtt.humanEnabled,
      attendanceMode: baseAtt.attendanceMode,
      groupIds: matched?.groupIds || [],
      lastMessageText: ev?.message_text || ev?.payload?.caption || '',
      lastMessageType: 'text',
      lastMessageFromMe: Boolean(ev?.from_me),
      lastMessageAt: ev?.created_at || matched?.lastOutreachAt || null,
      unreadCount: 0,
      hasLiveChat: false,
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
      instanceName: cfg.instanceDisplayName,
      instanceDisplayName: cfg.instanceDisplayName,
      instancePhone: cfg.instancePhone,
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

export async function getSuperAdminWhatsWebMessages(rawJid, limit = 80) {
  await hydrateEvolutionConfigFromDb().catch(() => {});
  const cfg = getEvoApiCfg();
  const targetJid = toDirectJid(rawJid);
  if (!targetJid) throw new Error('JID inválido.');

  const safeLimit = Math.max(10, Math.min(250, Number(limit) || 80));
  const altBrJid = getBrazilAlternateJid(targetJid);
  const candidatePhoneJids = Array.from(new Set([targetJid, altBrJid].filter(Boolean)));
  const normalized = [];
  const rawReactions = [];

  const fetchEvoRecords = async (whereClause) => {
    try {
      const evoResp = await evolutionPostJson(
        `/chat/findMessages/${encodeURIComponent(cfg.instanceName)}`,
        { where: whereClause, limit: safeLimit },
        10000
      );
      return Array.isArray(evoResp)
        ? evoResp
        : evoResp?.messages?.records || evoResp?.records || [];
    } catch {
      return [];
    }
  };

  try {
    // 1. Busca direta por remoteJid e por remoteJidAlt (@s.whatsapp.net + variante 9º dígito BR)
    const primaryQueries = [];
    for (const pJid of candidatePhoneJids) {
      primaryQueries.push(fetchEvoRecords({ key: { remoteJid: pJid } }));
      primaryQueries.push(fetchEvoRecords({ key: { remoteJidAlt: pJid } }));
    }

    const knownLids = new Set();
    for (const pJid of candidatePhoneJids) {
      getKnownLidsForPhone(pJid).forEach((l) => knownLids.add(l));
    }

    const primaryResults = await Promise.all(primaryQueries);
    const allRecords = [];
    for (const batch of primaryResults) {
      for (const rec of batch) {
        allRecords.push(rec);
        const recRemote = String(rec?.key?.remoteJid || '').trim();
        if (recRemote.endsWith('@lid')) {
          knownLids.add(recRemote);
          registerLidMapping(targetJid, recRemote);
        }
      }
    }

    // 2. Descobre @lid via /chat/findChats se ainda não mapeado em memória
    if (knownLids.size === 0) {
      const evoChats = await evolutionPostJson(
        `/chat/findChats/${encodeURIComponent(cfg.instanceName)}`,
        {},
        6500
      ).catch(() => []);
      const compTarget = extractComparablePhoneKey(targetJid);
      for (const rc of Array.isArray(evoChats) ? evoChats : []) {
        const rj = String(rc?.remoteJid || rc?.id || '').trim();
        const rAlt = String(rc?.lastMessage?.key?.remoteJidAlt || rc?.remoteJidAlt || '').trim();
        if (rj.endsWith('@lid') && rAlt) {
          const compAlt = extractComparablePhoneKey(rAlt);
          if (candidatePhoneJids.includes(toDirectJid(rAlt)) || (compTarget && compAlt === compTarget)) {
            knownLids.add(rj);
            registerLidMapping(targetJid, rj);
          }
        }
      }
    }

    // 3. Busca histórico completo de cada @lid vinculado (inclui todas as mensagens recebidas pelo usuário!)
    if (knownLids.size > 0) {
      const lidBatches = await Promise.all(
        Array.from(knownLids).map((lidJid) => fetchEvoRecords({ key: { remoteJid: lidJid } }))
      );
      for (const batch of lidBatches) {
        allRecords.push(...batch);
      }
    }

    for (const rec of allRecords) {
      const content = extractMessageContentFromRecord(rec);
      const tsSec = Number(rec?.messageTimestamp || 0);
      const tsMs = tsSec > 1e12 ? tsSec : tsSec * 1000;
      const fromMe = Boolean(rec?.key?.fromMe);

      if (content.messageType === 'reaction' && content.reaction?.targetMessageId) {
        rawReactions.push({
          targetMessageId: content.reaction.targetMessageId,
          emoji: content.reaction.emoji || '',
          fromMe,
          timestampMs: tsMs || Date.now(),
        });
        continue;
      }

      normalized.push({
        id: rec?.key?.id || rec?.id || `${targetJid}-${tsMs}-${Math.random()}`,
        fromMe,
        pushName: rec?.pushName || '',
        messageType: content.messageType,
        text: content.text,
        caption: content.caption,
        previewText: content.previewText,
        hasMedia: content.hasMedia,
        mediaKey: content.hasMedia ? rec?.key || null : null,
        mediaMeta: content.mediaMeta,
        quoted: content.quoted,
        location: content.location,
        contactCard: content.contactCard,
        reactions: [],
        timestampMs: tsMs || Date.now(),
        timestampIso: new Date(tsMs || Date.now()).toISOString(),
        status: rec?.status || null,
      });
    }
  } catch {
    // fallback Supabase abaixo garantirá continuidade
  }

  // Fallback complementar no Supabase (preserva histórico anterior e eventos recentes caso algum lado não venha do cache da Evolution)
  try {
    const { data: evRows } = await supabaseAdmin
      .from('izaque_whatsapp_webhook_events')
      .select('id, from_me, message_text, event_type, created_at, payload')
      .in('remote_jid', candidatePhoneJids)
      .in('event_type', ['MESSAGES_UPSERT', 'SEND_MESSAGE', 'WHATSWEB_MANUAL_SEND'])
      .order('created_at', { ascending: false })
      .limit(safeLimit);

    for (const r of evRows || []) {
      if (!r.message_text && !r.payload?.messageType && !r.payload?.caption) continue;
      const rawType = String(r.payload?.messageType || 'text').toLowerCase();
      let messageType = 'text';
      if (rawType.includes('image')) messageType = 'image';
      else if (rawType.includes('audio')) messageType = 'audio';
      else if (rawType.includes('video')) messageType = 'video';
      else if (rawType.includes('document')) messageType = 'document';
      else if (rawType.includes('sticker')) messageType = 'sticker';

      const keyObj = r.payload?.key?.id ? r.payload.key : null;
      const hasMedia = messageType !== 'text' && Boolean(keyObj);
      const caption = r.payload?.caption || '';
      const text =
        messageType === 'audio' || messageType === 'sticker'
          ? ''
          : caption || r.message_text || '';
      const evTsMs = new Date(r.created_at).getTime();
      const evFromMe = Boolean(r.from_me);

      const alreadyEquivalent = normalized.some((existing) => {
        if (keyObj?.id && existing.id === keyObj.id) return true;
        if (existing.fromMe !== evFromMe) return false;
        if (Math.abs(existing.timestampMs - evTsMs) > 20000) return false;
        if (existing.messageType === messageType && existing.text === text) return true;
        if (messageType === 'audio' && existing.messageType === 'audio') return true;
        return false;
      });
      if (alreadyEquivalent) continue;

      normalized.push({
        id: keyObj?.id || r.id,
        fromMe: evFromMe,
        pushName: r.payload?.pushName || '',
        messageType,
        text,
        caption,
        previewText: r.message_text || caption || '',
        hasMedia,
        mediaKey: hasMedia ? keyObj : null,
        mediaMeta: r.payload?.mediaMeta || null,
        quoted: null,
        location: null,
        contactCard: null,
        reactions: [],
        timestampMs: evTsMs,
        timestampIso: r.created_at,
        status: r.payload?.status || null,
      });
    }
  } catch {
    // segue apenas com os registros retornados pela Evolution API
  }

  // Deduplica por id e ordena em ordem cronológica ascendente
  const uniqueMap = new Map();
  for (const item of normalized) {
    const prevItem = uniqueMap.get(item.id);
    if (!prevItem || (item.hasMedia && !prevItem.hasMedia) || (!prevItem.text && item.text)) {
      uniqueMap.set(item.id, item);
    }
  }

  // Aplica reações às respectivas mensagens alvo (última reação por lado fromMe vence)
  if (rawReactions.length > 0) {
    rawReactions.sort((a, b) => a.timestampMs - b.timestampMs);
    for (const react of rawReactions) {
      const target = uniqueMap.get(react.targetMessageId);
      if (!target) continue;
      target.reactions = (target.reactions || []).filter((x) => x.fromMe !== react.fromMe);
      if (react.emoji) {
        target.reactions.push({ emoji: react.emoji, fromMe: react.fromMe });
      }
    }
  }

  return Array.from(uniqueMap.values()).sort((a, b) => a.timestampMs - b.timestampMs);
}

export async function getSuperAdminWhatsWebMedia({ key } = {}) {
  await hydrateEvolutionConfigFromDb().catch(() => {});
  const cfg = getEvoApiCfg();
  if (!key || !key.id) {
    throw new Error('Chave da mensagem necessária para carregar a mídia.');
  }
  const cacheKey = toMediaCacheKey(key);
  const cached = getCachedMedia(cacheKey);
  if (cached) return cached;

  const resp = await evolutionPostJson(
    `/chat/getBase64FromMediaMessage/${encodeURIComponent(cfg.instanceName)}`,
    { message: { key }, convertToMp4: false },
    15000
  );
  const cleanB64 = String(resp?.base64 || '').replace(/^data:[^;]+;base64,/, '');
  if (!cleanB64) {
    throw new Error('Mídia indisponível na Evolution API.');
  }
  const result = {
    base64: cleanB64,
    mimetype: resp?.mimetype || 'application/octet-stream',
    fileName: resp?.fileName || null,
    mediaType: resp?.mediaType || null,
  };
  setCachedMedia(cacheKey, result);
  return result;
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

async function sendWhatsAppMediaBase64Safe({
  jidOrNumber,
  mediaType,
  mimeType,
  fileName,
  mediaBase64,
  caption = '',
}) {
  const cfg = getEvoApiCfg();
  if (!cfg.apiKey) {
    throw new Error('EVOLUTION_API_KEY não configurada no servidor.');
  }
  const cleanB64 = String(mediaBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  const decodedBytes = Math.floor(cleanB64.length * 0.75);
  if (!cleanB64 || decodedBytes < 16) {
    throw new Error('Arquivo de mídia inválido ou vazio.');
  }
  if (decodedBytes > 20 * 1024 * 1024) {
    throw new Error('Arquivo excede o limite de 20 MB para envio via WhatsApp.');
  }

  const safeType = ['image', 'video', 'document'].includes(mediaType) ? mediaType : 'document';
  const defaultMimes = {
    image: 'image/jpeg',
    video: 'video/mp4',
    document: 'application/pdf',
  };
  const defaultNames = {
    image: `isaac-img-${Date.now()}.jpg`,
    video: `isaac-video-${Date.now()}.mp4`,
    document: `documento-${Date.now()}.pdf`,
  };

  const resp = await fetch(
    `${cfg.baseUrl}/message/sendMedia/${encodeURIComponent(cfg.instanceName)}`,
    {
      method: 'POST',
      headers: {
        apikey: cfg.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        number: jidOrNumber,
        mediatype: safeType,
        mimetype: mimeType || defaultMimes[safeType],
        caption: caption || '',
        media: cleanB64,
        fileName: fileName || defaultNames[safeType],
        delay: 1200,
      }),
    }
  );

  const bodyText = await resp.text();
  if (!resp.ok) {
    throw new Error(`Evolution sendMedia HTTP ${resp.status}: ${bodyText.slice(0, 260)}`);
  }

  let parsed = {};
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    parsed = { raw: bodyText };
  }

  const sentMsgId = parsed?.key?.id || null;
  if (sentMsgId) registerBotSentMessageId(sentMsgId);

  return {
    messageId: sentMsgId,
    remoteJid: parsed?.key?.remoteJid || jidOrNumber,
    raw: parsed,
  };
}

export async function sendSuperAdminWhatsWebMessage({
  jid,
  text = '',
  imageUrl = '',
  audioBase64 = '',
  mediaBase64 = '',
  mediaType = '',
  mimeType = '',
  fileName = '',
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
  let loggedMessageType = 'conversation';
  let loggedCaption = null;
  let loggedMediaMeta = null;

  const normalizedType = String(mediaType || '').toLowerCase();

  if (audioBase64 || (normalizedType === 'audio' && mediaBase64)) {
    const cleanB64 = String(audioBase64 || mediaBase64)
      .replace(/^data:[^;]+;base64,/, '')
      .trim();
    const audioBuffer = Buffer.from(cleanB64, 'base64');
    if (audioBuffer.length < 32) {
      throw new Error('Áudio inválido ou muito curto.');
    }
    sendRes = await sendWhatsAppAudioSafe({ jidOrNumber: targetJid, audioBuffer });
    storedText = '[Áudio enviado pelo Admin]';
    loggedMessageType = 'audioMessage';
    loggedMediaMeta = { mimetype: mimeType || 'audio/ogg', ptt: true };
  } else if (mediaBase64) {
    const cleanCaption = String(caption || text || '').trim();
    const safeType = ['image', 'video', 'document'].includes(normalizedType)
      ? normalizedType
      : 'document';
    sendRes = await sendWhatsAppMediaBase64Safe({
      jidOrNumber: targetJid,
      mediaType: safeType,
      mimeType,
      fileName,
      mediaBase64,
      caption: cleanCaption,
    });
    loggedMessageType =
      safeType === 'image'
        ? 'imageMessage'
        : safeType === 'video'
          ? 'videoMessage'
          : 'documentMessage';
    loggedCaption = cleanCaption || null;
    loggedMediaMeta = {
      mimetype: mimeType || null,
      fileName: fileName || null,
    };
    storedText =
      safeType === 'document'
        ? `[Documento] ${fileName || 'Arquivo'}${cleanCaption ? ` — ${cleanCaption}` : ''}`
        : cleanCaption ||
          (safeType === 'image' ? '[Imagem enviada pelo Admin]' : '[Vídeo enviado pelo Admin]');
  } else if (imageUrl && String(imageUrl).trim()) {
    const cleanCaption = String(caption || text || '').trim();
    sendRes = await sendWhatsAppImageSafe({
      jidOrNumber: targetJid,
      mediaUrl: String(imageUrl).trim(),
      caption: cleanCaption,
      fileSeed: `whatsweb:${targetJid}:${Date.now()}`,
    });
    loggedMessageType = 'imageMessage';
    loggedCaption = cleanCaption || null;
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
        messageType: loggedMessageType,
        caption: loggedCaption,
        fileName: fileName || null,
        mediaMeta: loggedMediaMeta,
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

function escapeVCardField(value = '') {
  return String(value || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/([,;\\])/g, '\\$1')
    .trim();
}

/**
 * Gera arquivo vCard 3.0 (.vcf) com os contatos da agenda unificada para importar no celular / Google Contacts
 * da nova instancia Evolution ("Plataforma Isaac" / Suporte Lynx).
 */
export async function buildSuperAdminContactsVcf({ onlyLegacy = false } = {}) {
  await hydrateEvolutionConfigFromDb().catch(() => {});
  const cfg = getEvoApiCfg();
  const { data: allRows } = await fetchAllWhatsappContacts(10000);

  let currentInstanceJids = new Set();
  if (onlyLegacy) {
    try {
      const evoList = await evolutionPostJson(
        `/chat/findContacts/${encodeURIComponent(cfg.instanceName)}`,
        { where: {} },
        12000
      );
      if (Array.isArray(evoList)) {
        for (const item of evoList) {
          const j = String(item?.remoteJid || '').trim();
          if (j.endsWith('@s.whatsapp.net')) currentInstanceJids.add(j);
        }
      }
    } catch {
      currentInstanceJids = new Set();
    }
  }

  const filtered = (allRows || []).filter((c) => {
    const jid = String(c?.jid || '').trim();
    if (!jid.endsWith('@s.whatsapp.net') || jid === cfg.instanceJid) return false;
    if (onlyLegacy && currentInstanceJids.has(jid)) return false;
    const digits = String(c?.phone_digits || jid.split('@')[0]).replace(/\D/g, '');
    return digits.length >= 8;
  });

  const vcards = filtered.map((c) => {
    const digits = String(c?.phone_digits || c.jid.split('@')[0]).replace(/\D/g, '');
    const identity = resolveContactIdentity(c);
    const displayName =
      identity.displayName || c.push_name || c.app_full_name || `+${digits}`;
    const safeName = escapeVCardField(displayName);
    const tags = [
      'Plataforma ISAAC',
      c.is_registered_user ? 'Usuario do App' : 'Contato WhatsApp',
      onlyLegacy ? 'Instancia anterior ISAAC' : null,
    ]
      .filter(Boolean)
      .join(' | ');

    return [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${safeName}`,
      `N:;${safeName};;;`,
      `TEL;TYPE=CELL;TYPE=WA:+${digits}`,
      c.app_email ? `EMAIL:${escapeVCardField(c.app_email)}` : null,
      `NOTE:${escapeVCardField(tags)}`,
      'END:VCARD',
    ]
      .filter(Boolean)
      .join('\r\n');
  });

  return {
    filename: onlyLegacy
      ? 'contatos-instancia-anterior-isaac.vcf'
      : 'contatos-plataforma-isaac-completo.vcf',
    count: vcards.length,
    vcfContent: vcards.join('\r\n') + (vcards.length ? '\r\n' : ''),
  };
}
