import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { supabaseAdmin } from '../config/supabase.js';
import { invalidateCache } from '../utils/memoryCache.js';
import {
  COMPLETE_BUNDLE_PRODUCT,
  findEbookProductBySlug,
} from '../data/superadminEbooksCatalog.js';
import {
  normalizeBrazilPhone,
  normalizeWhatsAppPhone,
  extractComparablePhoneKey,
  parseUniversalPhone,
  formatUniversalPhoneDisplay,
  resolveWhatsAppJid,
  sendWhatsAppTextSafe,
  registerBotSentMessageId,
  isEvolutionEnabledInDatabase,
  randomBetween,
  sleep,
} from './evolutionService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_EVO_URL = 'https://evo.lynxems.com.br';
const DEFAULT_EVO_INSTANCE = 'isaac';
const DEFAULT_EVO_JID = '553175235531@s.whatsapp.net';
const DEFAULT_APP_URL = 'https://isaac.lynxems.com.br';
const DEFAULT_ISAAC_IMAGE_URL = 'https://isaac.lynxems.com.br/og-isaac-cover.jpg';
export const OFFICIAL_INVITE_IMAGES = [
  {
    id: 'og-cover',
    label: 'Capa Oficial Refúgio Ouro & Obsidiana (Atual)',
    fileName: 'og-isaac-cover.jpg',
    url: 'https://isaac.lynxems.com.br/og-isaac-cover.jpg',
  },
  {
    id: 'isaac-black',
    label: 'Logo ISAAC Fundo Preto & Pilares (Nova)',
    fileName: 'invite-isaac-black.jpg',
    url: 'https://isaac.lynxems.com.br/invite-isaac-black.jpg',
  },
  {
    id: 'isaac-white',
    label: 'Logo ISAAC Fundo Branco & Pilares (Nova)',
    fileName: 'invite-isaac-white.jpg',
    url: 'https://isaac.lynxems.com.br/invite-isaac-white.jpg',
  },
  {
    id: 'isaac-mint',
    label: 'Logo ISAAC Fundo Verde Menta (Nova)',
    fileName: 'invite-isaac-mint.jpg',
    url: 'https://isaac.lynxems.com.br/invite-isaac-mint.jpg',
  },
];
const OFFICIAL_ASAAS_MONTHLY_URL = 'https://www.asaas.com/000/c/ak85n2ouw2z6j6xv';
const STRICT_DEFAULT_SAFE_PHONE = '31995574906';
const TIMEZONE = 'America/Sao_Paulo';

export const DEFAULT_UNREGISTERED_TEMPLATE = `{saudacao}, {nome}! Tudo bem com você?

Quero te apresentar uma ferramenta maravilhosa de clareza mental e desenvolvimento pessoal: a *Plataforma ISAAC*.

O ISAAC é um mentor confidencial, disponível 24h em texto e voz, criado para ouvir sem julgamentos, ajudar a desatar bloqueios emocionais e trazer direção para as suas decisões.

O acesso completo pelo App Web é *100% gratuito*. Venha conhecer e experimentar agora:
https://isaac.lynxems.com.br/

_(Se não desejar receber convites por aqui, basta responder "parar".)_`;

export const DEFAULT_REGISTERED_TEMPLATE = `{saudacao}, {nome}! Que alegria ter você na *Plataforma ISAAC*. {contexto}

Agora sua conta está integrada ao nosso canal e queremos lembrar como funcionam os nossos *2 planos* para você aproveitar cada recurso da melhor forma:

✅ *Plano Gratuito (R$ 0,00 — Sempre Livre):*
• Acesso 100% liberado no App Web em texto e voz
• Agente Orquestrador ISAAC + todos os Mentores Especialistas
• Memória evolutiva contínua e Laboratório do Incômodo Criativo
• Sem cartão de crédito e sem vínculo financeiro

💬 *Plano Pago — ISAAC no WhatsApp (R$ 14,99 / vencimento mensal):*
• Tudo do Plano Gratuito liberado no App
• Conversa direta aqui pelo *WhatsApp em Texto e Áudio* com o Agente Orquestrador ISAAC
• Reconhecimento automático pelo seu telefone e sincronização imediata no mesmo chat do App
• Assinatura mensal segura via Asaas (PIX, Cartão ou Boleto)

👉 Acesse a plataforma ou veja os detalhes dos planos aqui:
https://isaac.lynxems.com.br/#planos

_(Se preferir não receber comunicados no WhatsApp, basta responder "parar".)_`;

export const DEFAULT_INTL_UNREGISTERED_TEMPLATE = `{saudacao}, {nome}! How are you doing?

I would love to introduce you to a wonderful tool for mental clarity and personal growth: the *ISAAC Platform*.

ISAAC is a confidential mentor available 24/7 by text and voice, created to listen without judgement, help untangle emotional blocks, and bring clear direction to your decisions.

Full access via the Web App is *100% free of charge*. Come and experience your personalised space for reflection right now:
https://isaac.lynxems.com.br/

_(If you would rather not receive invitations here, simply reply "stop".)_`;

export const DEFAULT_INTL_REGISTERED_TEMPLATE = `{saudacao}, {nome}! It is a pleasure to have you with us on the *ISAAC Platform*. {contexto}

Your account is now connected to our channel, and we would like to share a quick reminder of how our *2 plans* work so you can make the most of every feature:

✅ *Free Plan (100% Free — Always Open):*
• Full access on the Web App via text and voice
• ISAAC Orchestrator Agent + all Specialist Mentors
• Continuous evolutionary memory & Creative Trouble Lab
• No credit card required and no financial commitment

💬 *WhatsApp Plan — ISAAC on WhatsApp (Monthly Subscription):*
• Everything included in the Free Plan on the Web App
• Direct conversations right here on *WhatsApp via Text and Voice* with ISAAC
• Automatic recognition by your phone number and instant sync with your App chat
• Simple and secure monthly subscription

👉 Access the platform or view plan details here:
https://isaac.lynxems.com.br/#planos

_(If you prefer not to receive updates on WhatsApp, simply reply "stop".)_`;

const HONORIFIC_PREFIXES = new Set([
  'dr', 'dra', 'prof', 'profa', 'pr', 'pra', 'pe', 'sr', 'sra', 'srta',
  'dona', 'seu', 'ir', 'irma', 'irmã', 'eng', 'arq', 'adv', 'mr', 'mrs', 'ms', 'miss',
]);

const BLOCKED_NAME_WORDS = new Set([
  'whatsapp', 'business', 'contato', 'cliente', 'suporte', 'atendimento',
  'voce', 'você', 'desconhecido', 'unknown', 'numero', 'número', 'empresa',
  'loja', 'comercial', 'vendas', 'financeiro', 'recepcao', 'recepção',
  'secretaria', 'portaria', 'sac', 'adm', 'admin', 'rh', 'ti', 'ok', 'oi',
  'ola', 'olá', 'teste', 'test', 'null', 'undefined', 'user', 'usuario',
  'usuário', 'membro', 'visitante', 'amigo', 'amiga', 'friend', 'member',
]);

const DDI_TIMEZONES = [
  { prefix: '351', tz: 'Europe/Lisbon' },
  { prefix: '353', tz: 'Europe/Dublin' },
  { prefix: '244', tz: 'Africa/Luanda' },
  { prefix: '258', tz: 'Africa/Maputo' },
  { prefix: '971', tz: 'Asia/Dubai' },
  { prefix: '972', tz: 'Asia/Jerusalem' },
  { prefix: '61', tz: 'Australia/Sydney' },
  { prefix: '64', tz: 'Pacific/Auckland' },
  { prefix: '44', tz: 'Europe/London' },
  { prefix: '34', tz: 'Europe/Madrid' },
  { prefix: '33', tz: 'Europe/Paris' },
  { prefix: '39', tz: 'Europe/Rome' },
  { prefix: '49', tz: 'Europe/Berlin' },
  { prefix: '41', tz: 'Europe/Zurich' },
  { prefix: '81', tz: 'Asia/Tokyo' },
  { prefix: '54', tz: 'America/Argentina/Buenos_Aires' },
  { prefix: '56', tz: 'America/Santiago' },
  { prefix: '57', tz: 'America/Bogota' },
  { prefix: '52', tz: 'America/Mexico_City' },
  { prefix: '1', tz: 'America/New_York' },
];

export function isInternationalContact(contactOrPhone) {
  const raw =
    typeof contactOrPhone === 'string'
      ? contactOrPhone
      : contactOrPhone?.jid || contactOrPhone?.phone_digits || '';
  if (!raw || raw === 'sample') return false;
  if (raw === 'sample_intl') return true;
  const meta = parseUniversalPhone(raw);
  if (!meta.e164Digits) return false;
  return !meta.isBrazil;
}

function getGreetingForContact(contactOrPhone, forceIntl = null, date = new Date()) {
  const isIntl = forceIntl !== null ? Boolean(forceIntl) : isInternationalContact(contactOrPhone);
  let tz = TIMEZONE;

  if (isIntl) {
    const raw =
      typeof contactOrPhone === 'string'
        ? contactOrPhone
        : contactOrPhone?.phone_digits || contactOrPhone?.jid || '';
    const digits = String(raw).split('@')[0].replace(/\D/g, '');
    const matchedTz = DDI_TIMEZONES.find((item) => digits.startsWith(item.prefix));
    tz = matchedTz ? matchedTz.tz : 'Europe/London';
  }

  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
    const hourNum = Number(parts.hour === '24' ? 0 : parts.hour);
    if (isIntl) {
      return hourNum < 12 ? 'Good morning' : hourNum < 18 ? 'Good afternoon' : 'Good evening';
    }
    return hourNum < 12 ? 'Bom dia' : hourNum < 18 ? 'Boa tarde' : 'Boa noite';
  } catch {
    return isIntl ? 'Good morning' : 'Bom dia';
  }
}

function getBrtTimeInfo(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const hourNum = Number(parts.hour === '24' ? 0 : parts.hour);
  const hhmm = `${String(hourNum).padStart(2, '0')}:${parts.minute}`;
  const greeting = hourNum < 12 ? 'Bom dia' : hourNum < 18 ? 'Boa tarde' : 'Boa noite';
  return { hourNum, hhmm, greeting };
}

/**
 * Calcula a hora local exata do país do destinatário (ex: Australia/Sydney p/ +61, Europe/London p/ +44, America/Sao_Paulo p/ +55)
 * para NUNCA disparar links de venda de madrugada no país do contato (principal gatilho de denúncia/bloqueio na Meta).
 */
export function getRecipientLocalHhmm(contactOrPhone, date = new Date()) {
  const isIntl = isInternationalContact(contactOrPhone);
  let tz = TIMEZONE;
  if (isIntl) {
    const raw =
      typeof contactOrPhone === 'string'
        ? contactOrPhone
        : contactOrPhone?.phone_digits || contactOrPhone?.jid || '';
    const digits = String(raw).split('@')[0].replace(/\D/g, '');
    const matchedTz = DDI_TIMEZONES.find((item) => digits.startsWith(item.prefix));
    tz = matchedTz ? matchedTz.tz : 'Europe/London';
  }

  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
    const hourNum = Number(parts.hour === '24' ? 0 : parts.hour);
    return {
      tz,
      hhmm: `${String(hourNum).padStart(2, '0')}:${parts.minute}`,
    };
  } catch {
    return { tz: TIMEZONE, hhmm: getBrtTimeInfo(date).hhmm };
  }
}

export function isContactWithinLocalWindow(contactOrPhone, startHhmm = '08:30', endHhmm = '20:00', date = new Date()) {
  const { hhmm } = getRecipientLocalHhmm(contactOrPhone, date);
  const safeStart = startHhmm || '08:30';
  const safeEnd = endHhmm || '20:00';
  return hhmm >= safeStart && hhmm <= safeEnd;
}

/**
 * Analisa se o nome do contato possui um Primeiro Nome próprio válido e retorna o Primeiro Nome formatado.
 * Rejeita vazios, emojis, números de telefone, letras isoladas ("M", "A."), siglas sem vogal ("CP", "RD", "M.A.G") e termos genéricos.
 */
export function analyzeContactName(rawName) {
  if (!rawName) {
    return { hasValidName: false, firstName: '', cleanedFullName: '' };
  }

  const normalized = String(rawName).normalize('NFKC').trim();
  if (!normalized) {
    return { hasValidName: false, firstName: '', cleanedFullName: '' };
  }

  // Se parece número de telefone (6+ dígitos), não é nome próprio
  const digitCount = (normalized.match(/\d/g) || []).length;
  if (digitCount >= 6) {
    return { hasValidName: false, firstName: '', cleanedFullName: '' };
  }

  // Separa tokens formados apenas por letras (incluindo acentos)
  const rawLetterTokens = normalized.match(/\p{L}+/gu) || [];
  if (rawLetterTokens.length === 0) {
    return { hasValidName: false, firstName: '', cleanedFullName: '' };
  }

  let idx = 0;
  while (
    idx < rawLetterTokens.length - 1 &&
    HONORIFIC_PREFIXES.has(rawLetterTokens[idx].toLowerCase())
  ) {
    idx += 1;
  }

  const rawFirst = rawLetterTokens[idx] || '';
  const lowerFirst = rawFirst.toLowerCase();

  if (rawFirst.length < 2) {
    return { hasValidName: false, firstName: '', cleanedFullName: '' };
  }

  if (BLOCKED_NAME_WORDS.has(lowerFirst)) {
    return { hasValidName: false, firstName: '', cleanedFullName: '' };
  }

  // Deve conter ao menos 1 vogal (rejeita siglas como CP, RD, MG, LTDA, CNPJ, MKT)
  const hasVowel = /[aeiouáàâãäéèêëíìîïóòôõöúùûüýÿ]/i.test(rawFirst);
  if (!hasVowel) {
    return { hasValidName: false, firstName: '', cleanedFullName: '' };
  }

  // Sigla curta de 2 letras em CAIXA ALTA isolada (ex: "PJ", "TV", "SP") sem sobrenome válido
  const secondToken = rawLetterTokens[idx + 1] || '';
  const hasRealSecondToken =
    secondToken.length >= 3 && /[aeiouáàâãäéèêëíìîïóòôõöúùûüýÿ]/i.test(secondToken);
  if (
    rawFirst.length === 2 &&
    rawFirst === rawFirst.toUpperCase() &&
    !/[áàâãäéèêëíìîïóòôõöúùûü]/i.test(rawFirst) &&
    !hasRealSecondToken
  ) {
    return { hasValidName: false, firstName: '', cleanedFullName: '' };
  }

  const formattedFirst = rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1).toLowerCase();
  const formattedFull = rawLetterTokens
    .slice(idx)
    .filter((t) => t.length >= 2 || /^(e|da|de|do|das|dos)$/i.test(t))
    .map((t) =>
      /^(e|da|de|do|das|dos)$/i.test(t)
        ? t.toLowerCase()
        : t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()
    )
    .join(' ');

  return {
    hasValidName: true,
    firstName: formattedFirst,
    cleanedFullName: formattedFull || formattedFirst,
  };
}

export function resolveContactIdentity(contact) {
  const candidates = [contact?.custom_name, contact?.app_full_name, contact?.push_name];
  for (const src of candidates) {
    const res = analyzeContactName(src);
    if (res.hasValidName) {
      return {
        hasValidName: true,
        firstName: res.firstName,
        displayName: String(contact?.custom_name || contact?.app_full_name || contact?.push_name || res.cleanedFullName).trim(),
        isCustomEdited: Boolean(contact?.custom_name && String(contact.custom_name).trim()),
      };
    }
  }
  const rawFallback = String(contact?.custom_name || contact?.app_full_name || contact?.push_name || '').trim();
  return {
    hasValidName: false,
    firstName: '',
    displayName: rawFallback,
    isCustomEdited: Boolean(contact?.custom_name && String(contact.custom_name).trim()),
  };
}

function cleanContactFirstName(rawName) {
  return analyzeContactName(rawName).firstName;
}

/**
 * Carrega a imagem oficial do ISAAC do disco (base64 rápido e 100% confiável) ou URL externa
 */
function getEvoConfig() {
  return {
    baseUrl: (process.env.EVOLUTION_API_URL || DEFAULT_EVO_URL).replace(/\/$/, ''),
    instanceName: (process.env.EVOLUTION_INSTANCE_NAME || DEFAULT_EVO_INSTANCE).trim(),
    apiKey: (process.env.EVOLUTION_API_KEY || '').trim(),
    instanceJid: (process.env.EVOLUTION_INSTANCE_JID || DEFAULT_EVO_JID).trim(),
    appUrl: (process.env.APP_URL || DEFAULT_APP_URL).replace(/\/$/, ''),
  };
}

function stripMediaUrlMeta(mediaUrl = '') {
  return String(mediaUrl || '')
    .trim()
    .split('#')[0]
    .split('?')[0];
}

export function extractTwoStepShieldSlug(mediaUrl = '') {
  const raw = String(mediaUrl || '').trim();
  const match = raw.match(/#(?:shield|two_step_shield)=([a-z0-9_-]+)/i);
  return match ? match[1].toLowerCase() : null;
}

export function extractAwaitingReplySlug(mediaUrl = '') {
  const raw = String(mediaUrl || '').trim();
  const match = raw.match(/#awaiting_link_reply:([a-z0-9_-]+)/i);
  return match ? match[1].toLowerCase() : null;
}

function loadLocalCoverImageBase64(mediaUrl = '') {
  const cleanUrl = stripMediaUrlMeta(mediaUrl);
  const ebookCoverMatch = cleanUrl.match(/\/ebooks\/covers\/([a-z0-9_-]+\.(?:jpg|jpeg|png))$/i);
  if (ebookCoverMatch) {
    const coverFile = ebookCoverMatch[1];
    const ebookCandidates = [
      path.resolve(__dirname, `../assets/ebooks/covers/${coverFile}`),
      path.resolve(__dirname, `../../../frontend/public/ebooks/covers/${coverFile}`),
      path.resolve(__dirname, `../../../frontend/dist/ebooks/covers/${coverFile}`),
      path.resolve(process.cwd(), `backend/src/assets/ebooks/covers/${coverFile}`),
      path.resolve(process.cwd(), `frontend/public/ebooks/covers/${coverFile}`),
    ];
    for (const filePath of ebookCandidates) {
      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath).toString('base64');
      }
    }
  }

  const inviteImgMatch = cleanUrl.match(
    /\/(og-isaac-cover\.jpg|invite-isaac-black\.jpg|invite-isaac-white\.jpg|invite-isaac-mint\.jpg)$/i
  );
  const targetInviteFile = !cleanUrl
    ? 'og-isaac-cover.jpg'
    : inviteImgMatch
    ? inviteImgMatch[1]
    : null;

  if (targetInviteFile) {
    const candidates = [
      path.resolve(__dirname, `../../../frontend/public/${targetInviteFile}`),
      path.resolve(__dirname, `../../../frontend/dist/${targetInviteFile}`),
      path.resolve(process.cwd(), `frontend/public/${targetInviteFile}`),
      path.resolve(process.cwd(), `frontend/dist/${targetInviteFile}`),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath).toString('base64');
      }
    }
  }
  return null;
}

function shortDeterministicHash(seed = '') {
  return crypto
    .createHash('sha256')
    .update(String(seed || Date.now()))
    .digest('hex')
    .slice(0, 6);
}

/**
 * Resolve blocos Spintax {opção A|opção B|opção C} de forma determinística por destinatário + dia,
 * garantindo que cada contato receba uma redação humana exclusiva (anti-hash Meta).
 */
export function resolveSpintaxDeterministic(rawText = '', seed = '') {
  const text = String(rawText || '');
  if (!text) return '';

  let blockIndex = 0;
  return text.replace(/\{([^{}|]+\|[^{}]+)\}/g, (_, group) => {
    const options = group.split('|').map((s) => s.trim()).filter(Boolean);
    if (options.length === 0) return '';
    const h = crypto
      .createHash('md5')
      .update(`${seed}:b${blockIndex++}`)
      .digest();
    const pick = h.readUInt16BE(0) % options.length;
    return options[pick];
  });
}

const EDITORIAL_SALES_ROUTE_PREFIXES = ['biblioteca', 'leituras', 'acervo'];

/**
 * Gera URL editorial limpa no domínio oficial SSL (sem a palavra comercial "/loja/" e sem encurtadores externos),
 * rotacionando entre /biblioteca, /leituras e /acervo + token único por destinatário (?v=xxxxxx)
 * para blindar o link de venda contra marcação de hash repetido na Meta!
 */
export function buildProtectedEbookSalesUrl(slugOrMode = 'loja-geral', seed = '') {
  const cfg = getEvoConfig();
  const baseOrigin = (cfg.appUrl || DEFAULT_APP_URL).replace(/\/$/, '');
  const token = shortDeterministicHash(`${seed}:${new Date().toISOString().slice(0, 10)}`);
  const routeIdx = parseInt(token.slice(0, 2), 16) % EDITORIAL_SALES_ROUTE_PREFIXES.length;
  const routePrefix = EDITORIAL_SALES_ROUTE_PREFIXES[routeIdx];
  const cleanSlug = String(slugOrMode || 'loja-geral').trim().toLowerCase();

  if (!cleanSlug || cleanSlug === 'loja-geral') {
    return `${baseOrigin}/${routePrefix}?v=${token}`;
  }
  return `${baseOrigin}/${routePrefix}/${encodeURIComponent(cleanSlug)}?v=${token}`;
}

/**
 * Reescreve automaticamente qualquer link /loja/ebooks, /biblioteca, /leituras ou /acervo dentro da mensagem
 * para a rota editorial rotacionada + token único por destinatário.
 */
export function rewriteSalesLinksAntiBan(rawText = '', seed = '') {
  const text = String(rawText || '');
  if (!text) return '';
  return text.replace(
    /https?:\/\/isaac\.lynxems\.com\.br\/(?:loja\/ebooks|biblioteca|leituras|acervo)(?:\/([a-z0-9_-]+))?(?:\?[a-z0-9=&_-]*)?/gi,
    (_, slugPart) => buildProtectedEbookSalesUrl(slugPart || 'loja-geral', seed)
  );
}

let cachedConnCheck = { at: 0, connected: true };
export async function isEvolutionInstanceConnected() {
  const now = Date.now();
  if (now - cachedConnCheck.at < 15_000) {
    return cachedConnCheck.connected;
  }
  const cfg = getEvoConfig();
  if (!cfg.apiKey) return false;
  try {
    const resp = await fetch(
      `${cfg.baseUrl}/instance/connectionState/${encodeURIComponent(cfg.instanceName)}`,
      { headers: { apikey: cfg.apiKey } }
    );
    if (!resp.ok) {
      cachedConnCheck = { at: now, connected: false };
      return false;
    }
    const json = await resp.json();
    const state = String(json?.instance?.state || json?.state || '').toLowerCase();
    const isOpen = state === 'open' || state === 'connected';
    cachedConnCheck = { at: now, connected: isOpen };
    return isOpen;
  } catch {
    cachedConnCheck = { at: now, connected: false };
    return false;
  }
}

/**
 * Envia Imagem + Legenda via Evolution API v2 (/message/sendMedia/:instance) com cadência humana Anti-Ban
 * e nome de arquivo variado por envio (evita assinatura repetida de mídia idêntica).
 */
export async function sendWhatsAppImageSafe({ jidOrNumber, caption, mediaUrl, fileSeed = '' }) {
  const cfg = getEvoConfig();
  if (!cfg.apiKey) {
    throw new Error('EVOLUTION_API_KEY não configurada no servidor.');
  }

  const interRequestJitterMs = randomBetween(340, 680);
  await sleep(interRequestJitterMs);

  const typingPresenceMs = randomBetween(2400, 4600);
  const cleanMediaUrl = stripMediaUrlMeta(mediaUrl) || DEFAULT_ISAAC_IMAGE_URL;

  let mediaPayload = cleanMediaUrl;
  const localBase64 = loadLocalCoverImageBase64(cleanMediaUrl);
  if (localBase64) {
    mediaPayload = localBase64;
  }

  const uniqueTag = shortDeterministicHash(`${jidOrNumber}:${fileSeed || Date.now()}`).slice(0, 5);
  const cleanLower = cleanMediaUrl.split('?')[0].toLowerCase();
  const inferredMime = cleanLower.endsWith('.png')
    ? 'image/png'
    : cleanLower.endsWith('.webp')
    ? 'image/webp'
    : 'image/jpeg';
  const inferredExt =
    inferredMime === 'image/png' ? 'png' : inferredMime === 'image/webp' ? 'webp' : 'jpg';
  const dynamicFileName = cleanMediaUrl.includes('/ebooks/covers/')
    ? `edicao-isaac-${uniqueTag}.${inferredExt}`
    : `isaac-${uniqueTag}.${inferredExt}`;

  const resp = await fetch(`${cfg.baseUrl}/message/sendMedia/${encodeURIComponent(cfg.instanceName)}`, {
    method: 'POST',
    headers: {
      apikey: cfg.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      number: jidOrNumber,
      mediatype: 'image',
      mimetype: inferredMime,
      caption: caption || '',
      media: mediaPayload,
      fileName: dynamicFileName,
      delay: typingPresenceMs,
    }),
  });

  const bodyText = await resp.text();
  if (!resp.ok) {
    throw new Error(`Evolution sendMedia HTTP ${resp.status}: ${bodyText.slice(0, 280)}`);
  }

  let parsed = {};
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    parsed = { raw: bodyText };
  }

  const sentImgMsgId = parsed?.key?.id || null;
  if (sentImgMsgId) registerBotSentMessageId(sentImgMsgId);

  return {
    messageId: sentImgMsgId,
    remoteJid: parsed?.key?.remoteJid || jidOrNumber,
    interRequestJitterMs,
    typingPresenceMs,
    totalCadenceMs: interRequestJitterMs + typingPresenceMs,
    raw: parsed,
  };
}

/**
 * Envio Único Enxuto e Protegido para páginas de eBooks (1 Mensagem c/ Card OpenGraph Nativo):
 * Envia APENAS 1 mensagem humana enxuta (Saudação pelo Primeiro Nome + frase natural + Link Editorial rotacionado
 * /biblioteca, /leituras ou /acervo + token único ?v=xxxxxx) com linkPreview nativo do WhatsApp que já renderiza
 * automaticamente o card oficial da capa, título e descrição — sem disparar 2 mensagens!
 */
export async function sendProtectedEbookSingleLinkDelivery({
  jidOrNumber,
  fullCaptionText,
  seed = '',
}) {
  const rewrittenSingleText = rewriteSalesLinksAntiBan(
    resolveSpintaxDeterministic(fullCaptionText, seed),
    seed
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const linkRes = await sendWhatsAppTextSafe({
    jidOrNumber,
    text: rewrittenSingleText,
  });

  return {
    messageId: linkRes?.messageId || null,
    remoteJid: linkRes?.remoteJid || jidOrNumber,
    totalCadenceMs: linkRes?.totalCadenceMs || 0,
    deliveredFinalText: rewrittenSingleText,
  };
}

/**
 * Monta automaticamente a Etapa 2 (1 Mensagem Única Enxuta com Saudação + Link Protegido c/ Card de Preview)
 * assim que o contato responde positivamente ao convite humano sem link (Modo Conversacional 2 Etapas).
 */
export async function handleIncomingReplyForPendingEbookLink(remoteJid, incomingText = '') {
  if (!remoteJid || !remoteJid.endsWith('@s.whatsapp.net')) {
    return { handled: false };
  }

  const cleanMsg = String(incomingText || '').trim();
  if (!cleanMsg) return { handled: false };

  const comparable = extractComparablePhoneKey(remoteJid);
  const since30dIso = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();

  // Busca se este contato possui algum convite Etapa 1 aguardando resposta para entregar o link dos eBooks
  const { data: recentLogs } = await supabaseAdmin
    .from('izaque_whatsapp_outreach_logs')
    .select('*')
    .eq('status', 'sent')
    .like('media_url', '%#awaiting_link_reply:%')
    .gte('sent_at', since30dIso)
    .order('sent_at', { ascending: false })
    .limit(40);

  if (!recentLogs || recentLogs.length === 0) {
    return { handled: false };
  }

  const matchedLog = recentLogs.find((row) => {
    if (row.jid === remoteJid) return true;
    const rowComp = extractComparablePhoneKey(row.jid || row.phone_digits);
    return Boolean(comparable && rowComp && comparable === rowComp);
  });

  if (!matchedLog) {
    return { handled: false };
  }

  const ebookSlug = extractAwaitingReplySlug(matchedLog.media_url) || 'loja-geral';
  const baseCoverUrl = stripMediaUrlMeta(matchedLog.media_url);
  const isIntl = isInternationalContact(remoteJid);

  // Verifica se a resposta foi uma recusa educada ("não", "no", "agora não", "not now")
  const politeDeclineRegex =
    /^(?:n[aã]o|nn|no|nope|nah|not\s+now|no\s+thanks|no\s+thank\s+you|agora\s+n[aã]o|obrigad[oa]\s+mas\s+n[aã]o|depois)\b/i;
  if (politeDeclineRegex.test(cleanMsg) && cleanMsg.length <= 35) {
    await supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .update({
        media_url: `${baseCoverUrl}#declined_politely:${ebookSlug}`,
      })
      .eq('id', matchedLog.id);

    await sleep(randomBetween(1500, 2800));
    await sendWhatsAppTextSafe({
      jidOrNumber: remoteJid,
      text: isIntl
        ? 'No problem at all! Thank you for replying, and wishing you a wonderful week ahead.'
        : 'Imagina, fique super à vontade! Muito obrigado por responder e desejo uma excelente semana para você.',
    }).catch(() => {});

    return { handled: true, outcome: 'declined_politely', ebookSlug };
  }

  // Contato respondeu positivamente -> entrega 1 única mensagem enxuta com link + card de preview
  const { data: contact } = matchedLog.contact_id
    ? await supabaseAdmin
        .from('izaque_whatsapp_contacts')
        .select('*')
        .eq('id', matchedLog.contact_id)
        .maybeSingle()
    : { data: null };

  const identity = resolveContactIdentity(
    contact || { push_name: matchedLog.recipient_name, jid: remoteJid }
  );
  const firstName = identity.firstName;
  const protectedUrl = buildProtectedEbookSalesUrl(ebookSlug, remoteJid);

  let coverToUse = baseCoverUrl || `${DEFAULT_APP_URL}${COMPLETE_BUNDLE_PRODUCT.coverUrl}`;
  let step2Text = '';

  if (ebookSlug === 'loja-geral') {
    coverToUse = `${DEFAULT_APP_URL}${COMPLETE_BUNDLE_PRODUCT.coverUrl}`;
    step2Text = isIntl
      ? `Thank you${firstName ? `, ${firstName}` : ''}! {Here is the official page link|Sharing the direct link} to the *ISAAC® Essential Bilingual eBooks* (by *Thiago Prata*) so you can {take a look at your own pace|browse the editions whenever you wish}:\n${protectedUrl}`
      : `Obrigado${firstName ? `, ${firstName}` : ''}! {Segue o link da página oficial|Aqui está o acesso direto} dos *eBooks ISAAC® Essential* (por *Thiago Prata*) para você {ver com calma|conhecer todas as edições}:\n${protectedUrl}`;
  } else if (ebookSlug === 'colecao-completa') {
    coverToUse = `${DEFAULT_APP_URL}${COMPLETE_BUNDLE_PRODUCT.coverUrl}`;
    step2Text = isIntl
      ? `Thank you${firstName ? `, ${firstName}` : ''}! {Here is the official page link|Sharing the direct link} to the *Complete ISAAC® Essential 8-in-1 Bilingual Collection* (by *Thiago Prata*) so you can take a look at your own pace:\n${protectedUrl}`
      : `Obrigado${firstName ? `, ${firstName}` : ''}! {Segue o link da página oficial|Aqui está o acesso direto} da *Coleção Completa ISAAC® Essential — 8 eBooks em PDF Único* (por *Thiago Prata*) para você ver com calma:\n${protectedUrl}`;
  } else {
    const prod = findEbookProductBySlug(ebookSlug);
    const volTitlePt = prod?.title || 'Edição ISAAC® Essential';
    const volTitleEn = prod?.enGb?.title || volTitlePt;
    if (prod?.coverUrl) {
      coverToUse = `${DEFAULT_APP_URL}${prod.coverUrl}`;
    }
    step2Text = isIntl
      ? `Thank you${firstName ? `, ${firstName}` : ''}! {Here is the official page link|Sharing the direct link} for *${volTitleEn}* (*ISAAC® Essential*, by *Thiago Prata*) so you can take a look at your own pace:\n${protectedUrl}`
      : `Obrigado${firstName ? `, ${firstName}` : ''}! {Segue o link da página oficial|Aqui está o acesso direto} do eBook *${volTitlePt}* (*ISAAC® Essential*, por *Thiago Prata*) para você ver com calma:\n${protectedUrl}`;
  }

  await supabaseAdmin
    .from('izaque_whatsapp_outreach_logs')
    .update({
      media_url: `${coverToUse}#link_delivered:${ebookSlug}`,
    })
    .eq('id', matchedLog.id);

  await sleep(randomBetween(1800, 3600));

  const delivery = await sendProtectedEbookSingleLinkDelivery({
    jidOrNumber: remoteJid,
    fullCaptionText: step2Text,
    seed: `${remoteJid}:step2:${matchedLog.id}`,
  });

  await supabaseAdmin
    .from('izaque_whatsapp_outreach_logs')
    .update({
      message_sent: `${matchedLog.message_sent || ''}\n\n--- [ETAPA 2 ENTREGUE APÓS RESPOSTA] ---\n${delivery.deliveredFinalText || step2Text}`,
    })
    .eq('id', matchedLog.id);

  return { handled: true, outcome: 'link_delivered_after_reply', ebookSlug };
}

/**
 * Obtém configuração da Trava de Segurança e limites Anti-Ban da Meta
 */
export async function getOutreachSafetyConfig() {
  try {
    const { data } = await supabaseAdmin
      .from('izaque_system_settings')
      .select(
        'whatsapp_outreach_restricted_mode, whatsapp_outreach_allowed_phones, whatsapp_outreach_daily_limit, whatsapp_outreach_cooldown_hours'
      )
      .eq('id', 'global')
      .maybeSingle();

    const restrictedMode =
      data?.whatsapp_outreach_restricted_mode !== undefined && data?.whatsapp_outreach_restricted_mode !== null
        ? Boolean(data.whatsapp_outreach_restricted_mode)
        : true;

    const allowedPhonesRaw = String(data?.whatsapp_outreach_allowed_phones || STRICT_DEFAULT_SAFE_PHONE).trim();
    const allowedPhonesList = allowedPhonesRaw
      .split(/[,;\s]+/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (allowedPhonesList.length === 0) {
      allowedPhonesList.push(STRICT_DEFAULT_SAFE_PHONE);
    }

    const allowedComparableKeys = Array.from(
      new Set(allowedPhonesList.map((p) => extractComparablePhoneKey(p)).filter(Boolean))
    );

    return {
      restrictedMode,
      allowedPhonesRaw: allowedPhonesList.join(', '),
      allowedPhonesList,
      allowedComparableKeys,
      dailyLimit: Number(data?.whatsapp_outreach_daily_limit) || 40,
      cooldownHours: Number(data?.whatsapp_outreach_cooldown_hours) || 72,
    };
  } catch {
    return {
      restrictedMode: true,
      allowedPhonesRaw: STRICT_DEFAULT_SAFE_PHONE,
      allowedPhonesList: [STRICT_DEFAULT_SAFE_PHONE],
      allowedComparableKeys: [extractComparablePhoneKey(STRICT_DEFAULT_SAFE_PHONE)],
      dailyLimit: 40,
      cooldownHours: 72,
    };
  }
}

export async function updateOutreachSafetyConfig({
  restrictedMode,
  allowedPhones,
  dailyLimit,
  cooldownHours,
  updatedBy,
}) {
  const payload = {
    updated_at: new Date().toISOString(),
    updated_by: updatedBy || null,
  };
  if (restrictedMode !== undefined) payload.whatsapp_outreach_restricted_mode = Boolean(restrictedMode);
  if (allowedPhones !== undefined) {
    payload.whatsapp_outreach_allowed_phones = String(allowedPhones || STRICT_DEFAULT_SAFE_PHONE).trim() || STRICT_DEFAULT_SAFE_PHONE;
  }
  if (dailyLimit !== undefined) payload.whatsapp_outreach_daily_limit = Math.max(1, Math.min(250, Number(dailyLimit) || 40));
  if (cooldownHours !== undefined) payload.whatsapp_outreach_cooldown_hours = Math.max(0, Number(cooldownHours) ?? 72);

  const { error } = await supabaseAdmin
    .from('izaque_system_settings')
    .update(payload)
    .eq('id', 'global');

  if (error) throw error;
  invalidateCache('system:settings');
  return getOutreachSafetyConfig();
}

function normalizeOutreachPlatformTerms(rawText) {
  if (!rawText) return '';
  return String(rawText)
    .replace(/Mentoria\s+ISAAC/g, 'Plataforma ISAAC')
    .replace(/mentoria\s+ISAAC/g, 'plataforma ISAAC')
    .replace(/MENTORIA\s+ISAAC/g, 'PLATAFORMA ISAAC')
    .replace(/Acesse\s+sua\s+mentoria/gi, 'Acesse a plataforma')
    .replace(/ISAAC®?\s+Mentoring/g, (m) => (m.includes('®') ? 'ISAAC® Platform' : 'ISAAC Platform'))
    .replace(/Access\s+your\s+mentoring\s+space/gi, 'Access the platform');
}

function sanitizeCustomTemplatesList(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => item && typeof item === 'object' && item.id && item.title)
    .map((item) => ({
      id: String(item.id).trim(),
      title: String(item.title).trim().slice(0, 120),
      sendWithImage: item.sendWithImage !== false,
      imageUrl: String(item.imageUrl || '').trim(),
      bodyPt: normalizeOutreachPlatformTerms(item.bodyPt || '').trim(),
      bodyEn: normalizeOutreachPlatformTerms(item.bodyEn || '').trim(),
      createdAt: item.createdAt || null,
      updatedAt: item.updatedAt || null,
    }));
}

const INVITE_IMAGES_BUCKET = 'izaque-invite-images';
const MAX_INVITE_IMAGE_BYTES = 6 * 1024 * 1024;
const ALLOWED_INVITE_IMAGE_MIMES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

const DEFAULT_INVITE_IMAGE_ENTRIES = [
  {
    id: 'og-cover',
    shortTitle: 'Capa Ouro & Obsidiana',
    subtitle: 'Imagem original da Plataforma',
    label: 'Capa Ouro & Obsidiana',
    previewSrc: '/og-isaac-cover.jpg',
    url: 'https://isaac.lynxems.com.br/og-isaac-cover.jpg',
    isBuiltin: true,
    storagePath: null,
  },
  {
    id: 'isaac-black',
    shortTitle: 'ISAAC Fundo Preto & Pilares',
    subtitle: 'Inovação • Sustentabilidade • Amor • Atitude • Competências',
    label: 'ISAAC Fundo Preto & Pilares',
    previewSrc: '/invite-isaac-black.jpg',
    url: 'https://isaac.lynxems.com.br/invite-isaac-black.jpg',
    isBuiltin: true,
    storagePath: null,
  },
  {
    id: 'isaac-white',
    shortTitle: 'ISAAC Fundo Branco & Pilares',
    subtitle: 'Inovação • Sustentabilidade • Amor • Atitude • Competências',
    label: 'ISAAC Fundo Branco & Pilares',
    previewSrc: '/invite-isaac-white.jpg',
    url: 'https://isaac.lynxems.com.br/invite-isaac-white.jpg',
    isBuiltin: true,
    storagePath: null,
  },
  {
    id: 'isaac-mint',
    shortTitle: 'ISAAC Fundo Verde Menta',
    subtitle: 'Estrela minimalista fundo menta',
    label: 'ISAAC Fundo Verde Menta',
    previewSrc: '/invite-isaac-mint.jpg',
    url: 'https://isaac.lynxems.com.br/invite-isaac-mint.jpg',
    isBuiltin: true,
    storagePath: null,
  },
];

async function ensureInviteImagesBucket() {
  try {
    const { data, error } = await supabaseAdmin.storage.getBucket(INVITE_IMAGES_BUCKET);
    if (!error && data) return;
  } catch {
    // bucket precisa ser criado abaixo
  }

  const { error: createError } = await supabaseAdmin.storage.createBucket(INVITE_IMAGES_BUCKET, {
    public: true,
    fileSizeLimit: MAX_INVITE_IMAGE_BYTES + 512 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  });

  if (createError && !String(createError.message || '').toLowerCase().includes('already exists')) {
    throw new Error(`Falha ao preparar bucket de imagens de convite: ${createError.message}`);
  }
}

async function loadMasterProfileForInviteImages() {
  const superAdminEmail = (process.env.SUPERADMIN_EMAIL || 'edsonmanoel2012@gmail.com')
    .trim()
    .toLowerCase();
  const { data: edsonRow, error } = await supabaseAdmin
    .from('izaque_profiles')
    .select('id, preferences')
    .eq('email', superAdminEmail)
    .maybeSingle();

  if (error) throw error;
  return edsonRow || null;
}

function sanitizeInviteImageEntry(item = {}) {
  const url = String(item?.url || '').trim();
  if (!url) return null;
  const shortTitle = String(item?.shortTitle || item?.label || 'Imagem de Convite').trim().slice(0, 80);
  const subtitle = String(item?.subtitle || 'Imagem personalizada').trim().slice(0, 140);
  return {
    id: String(item?.id || `img-${shortDeterministicHash(url)}`).trim(),
    shortTitle,
    subtitle,
    label: String(item?.label || shortTitle).trim().slice(0, 80),
    url,
    previewSrc: String(item?.previewSrc || url).trim(),
    isBuiltin: Boolean(item?.isBuiltin),
    storagePath: item?.storagePath ? String(item.storagePath).trim() : null,
    createdAt: item?.createdAt || null,
  };
}

export async function getSavedOutreachInviteImages() {
  try {
    const edsonRow = await loadMasterProfileForInviteImages();
    const rawList = edsonRow?.preferences?.whatsapp_invite_images;
    if (Array.isArray(rawList) && rawList.length > 0) {
      const cleaned = rawList.map(sanitizeInviteImageEntry).filter(Boolean);
      if (cleaned.length > 0) return cleaned;
    }
  } catch (err) {
    console.warn('⚠️ Falha ao carregar imagens de convite personalizadas:', err.message);
  }
  return DEFAULT_INVITE_IMAGE_ENTRIES.map((item) => ({ ...item }));
}

export async function uploadOutreachInviteImage({
  title = '',
  subtitle = '',
  fileName = 'convite-isaac.jpg',
  mimeType = '',
  base64Data = '',
}) {
  const rawInput = String(base64Data || '').trim();
  if (!rawInput) {
    throw new Error('Envie os dados da imagem em Base64.');
  }

  let detectedMime = String(mimeType || '').trim().toLowerCase();
  let cleanBase64 = rawInput;
  const dataUrlMatch = rawInput.match(/^data:([^;]+);base64,(.+)$/i);
  if (dataUrlMatch) {
    detectedMime = detectedMime || String(dataUrlMatch[1] || '').trim().toLowerCase();
    cleanBase64 = dataUrlMatch[2];
  }

  const normalizedMime = detectedMime === 'image/jpg' ? 'image/jpeg' : detectedMime;
  const ext = ALLOWED_INVITE_IMAGE_MIMES.get(normalizedMime);
  if (!ext) {
    throw new Error('Formato não suportado. Use apenas imagens JPEG, PNG ou WebP.');
  }

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (!buffer.length) {
    throw new Error('Arquivo de imagem vazio ou inválido.');
  }
  if (buffer.length > MAX_INVITE_IMAGE_BYTES) {
    throw new Error('Imagem excede o limite de 6 MB.');
  }

  await ensureInviteImagesBucket();

  const baseName = path.basename(String(fileName || 'convite-isaac'), path.extname(String(fileName || '')));
  const safeSlug =
    baseName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 40) || 'convite-isaac';

  const storagePath = `${safeSlug}-${Date.now()}-${shortDeterministicHash(cleanBase64.slice(0, 128))}.${ext}`;
  const { error: uploadError } = await supabaseAdmin.storage
    .from(INVITE_IMAGES_BUCKET)
    .upload(storagePath, buffer, {
      contentType: normalizedMime,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Falha ao salvar imagem no Storage: ${uploadError.message}`);
  }

  const { data: pubData } = supabaseAdmin.storage
    .from(INVITE_IMAGES_BUCKET)
    .getPublicUrl(storagePath);

  const publicUrl = String(pubData?.publicUrl || '').trim();
  if (!publicUrl) {
    throw new Error('Não foi possível obter a URL pública da imagem enviada.');
  }

  const derivedTitle = baseName.replace(/[_-]+/g, ' ').trim() || 'Nova Imagem de Convite';
  const cleanTitle = String(title || derivedTitle).trim().slice(0, 80);
  const cleanSubtitle = String(subtitle || 'Imagem personalizada enviada pelo SuperAdmin')
    .trim()
    .slice(0, 140);

  const newEntry = sanitizeInviteImageEntry({
    id: `custom-${crypto.randomUUID().slice(0, 8)}`,
    shortTitle: cleanTitle,
    subtitle: cleanSubtitle,
    label: cleanTitle,
    url: publicUrl,
    previewSrc: publicUrl,
    isBuiltin: false,
    storagePath,
    createdAt: new Date().toISOString(),
  });

  const edsonRow = await loadMasterProfileForInviteImages();
  if (!edsonRow?.id) {
    throw new Error('Perfil administrador mestre não encontrado para persistir a imagem.');
  }

  const currentList = await getSavedOutreachInviteImages();
  const nextList = [...currentList, newEntry];

  const { error: prefError } = await supabaseAdmin
    .from('izaque_profiles')
    .update({
      preferences: {
        ...(edsonRow.preferences || {}),
        whatsapp_invite_images: nextList,
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', edsonRow.id);

  if (prefError) {
    throw new Error(`Falha ao registrar imagem no perfil: ${prefError.message}`);
  }

  invalidateCache('system:settings');
  return {
    image: newEntry,
    images: nextList,
  };
}

export async function deleteOutreachInviteImage(imageId) {
  const cleanId = String(imageId || '').trim();
  if (!cleanId) {
    throw new Error('ID da imagem é obrigatório.');
  }

  const currentList = await getSavedOutreachInviteImages();
  const targetIndex = currentList.findIndex((item) => item.id === cleanId);
  if (targetIndex === -1) {
    throw new Error('Imagem não encontrada no seletor.');
  }
  if (currentList.length <= 1) {
    throw new Error('Mantenha pelo menos 1 imagem cadastrada no seletor.');
  }

  const removed = currentList[targetIndex];
  const nextList = currentList.filter((item) => item.id !== cleanId);

  if (removed.storagePath) {
    try {
      await supabaseAdmin.storage.from(INVITE_IMAGES_BUCKET).remove([removed.storagePath]);
    } catch (storageErr) {
      console.warn('⚠️ Aviso ao remover objeto do bucket izaque-invite-images:', storageErr.message);
    }
  }

  const edsonRow = await loadMasterProfileForInviteImages();
  if (!edsonRow?.id) {
    throw new Error('Perfil administrador mestre não encontrado.');
  }

  const { error: prefError } = await supabaseAdmin
    .from('izaque_profiles')
    .update({
      preferences: {
        ...(edsonRow.preferences || {}),
        whatsapp_invite_images: nextList,
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', edsonRow.id);

  if (prefError) {
    throw new Error(`Falha ao atualizar lista de imagens: ${prefError.message}`);
  }

  let activeImageUrl = nextList[0].url;
  try {
    const { data: sysRow } = await supabaseAdmin
      .from('izaque_system_settings')
      .select('whatsapp_outreach_image_url')
      .eq('id', 'global')
      .maybeSingle();

    const currentSavedUrl = stripMediaUrlMeta(sysRow?.whatsapp_outreach_image_url || '');
    const removedCleanUrl = stripMediaUrlMeta(removed.url);
    const matchesRemoved =
      currentSavedUrl === removedCleanUrl ||
      (removed.previewSrc && currentSavedUrl.endsWith(removed.previewSrc));

    if (matchesRemoved || !currentSavedUrl) {
      await supabaseAdmin
        .from('izaque_system_settings')
        .update({
          whatsapp_outreach_image_url: nextList[0].url,
          updated_at: new Date().toISOString(),
        })
        .eq('id', 'global');
      activeImageUrl = nextList[0].url;
    } else {
      activeImageUrl = sysRow?.whatsapp_outreach_image_url || nextList[0].url;
    }
  } catch (sysErr) {
    console.warn('⚠️ Aviso ao atualizar whatsapp_outreach_image_url após exclusão:', sysErr.message);
  }

  invalidateCache('system:settings');
  return {
    deletedId: cleanId,
    images: nextList,
    activeImageUrl,
  };
}

export async function getSavedOutreachTemplates() {
  let inviteImages = DEFAULT_INVITE_IMAGE_ENTRIES.map((item) => ({ ...item }));
  try {
    inviteImages = await getSavedOutreachInviteImages();
  } catch {
    inviteImages = DEFAULT_INVITE_IMAGE_ENTRIES.map((item) => ({ ...item }));
  }

  try {
    const { data } = await supabaseAdmin
      .from('izaque_system_settings')
      .select(
        'whatsapp_outreach_image_url, whatsapp_outreach_unregistered_template, whatsapp_outreach_registered_template, whatsapp_outreach_intl_unregistered_template, whatsapp_outreach_intl_registered_template, whatsapp_outreach_custom_templates'
      )
      .eq('id', 'global')
      .maybeSingle();

    const savedImageUrl = String(data?.whatsapp_outreach_image_url || '').trim();
    const savedUnregistered = normalizeOutreachPlatformTerms(data?.whatsapp_outreach_unregistered_template).trim();
    const savedRegistered = normalizeOutreachPlatformTerms(data?.whatsapp_outreach_registered_template).trim();
    const savedIntlUnregistered = normalizeOutreachPlatformTerms(data?.whatsapp_outreach_intl_unregistered_template).trim();
    const savedIntlRegistered = normalizeOutreachPlatformTerms(data?.whatsapp_outreach_intl_registered_template).trim();
    const customTemplates = sanitizeCustomTemplatesList(data?.whatsapp_outreach_custom_templates);

    return {
      unregisteredImageUrl: savedImageUrl || inviteImages[0]?.url || DEFAULT_ISAAC_IMAGE_URL,
      unregisteredTemplate: savedUnregistered,
      registeredTemplate: savedRegistered,
      intlUnregisteredTemplate: savedIntlUnregistered,
      intlRegisteredTemplate: savedIntlRegistered,
      effectiveUnregisteredTemplate: savedUnregistered || DEFAULT_UNREGISTERED_TEMPLATE,
      effectiveRegisteredTemplate: savedRegistered || DEFAULT_REGISTERED_TEMPLATE,
      effectiveIntlUnregisteredTemplate: savedIntlUnregistered || DEFAULT_INTL_UNREGISTERED_TEMPLATE,
      effectiveIntlRegisteredTemplate: savedIntlRegistered || DEFAULT_INTL_REGISTERED_TEMPLATE,
      customTemplates,
      hasCustomUnregistered: Boolean(savedUnregistered),
      hasCustomRegistered: Boolean(savedRegistered),
      hasCustomIntlUnregistered: Boolean(savedIntlUnregistered),
      hasCustomIntlRegistered: Boolean(savedIntlRegistered),
      defaultImageUrl: inviteImages[0]?.url || DEFAULT_ISAAC_IMAGE_URL,
      inviteImages,
      inviteImageOptions: inviteImages,
      defaultUnregisteredTemplate: DEFAULT_UNREGISTERED_TEMPLATE,
      defaultRegisteredTemplate: DEFAULT_REGISTERED_TEMPLATE,
      defaultIntlUnregisteredTemplate: DEFAULT_INTL_UNREGISTERED_TEMPLATE,
      defaultIntlRegisteredTemplate: DEFAULT_INTL_REGISTERED_TEMPLATE,
    };
  } catch {
    return {
      unregisteredImageUrl: inviteImages[0]?.url || DEFAULT_ISAAC_IMAGE_URL,
      unregisteredTemplate: '',
      registeredTemplate: '',
      intlUnregisteredTemplate: '',
      intlRegisteredTemplate: '',
      effectiveUnregisteredTemplate: DEFAULT_UNREGISTERED_TEMPLATE,
      effectiveRegisteredTemplate: DEFAULT_REGISTERED_TEMPLATE,
      effectiveIntlUnregisteredTemplate: DEFAULT_INTL_UNREGISTERED_TEMPLATE,
      effectiveIntlRegisteredTemplate: DEFAULT_INTL_REGISTERED_TEMPLATE,
      customTemplates: [],
      hasCustomUnregistered: false,
      hasCustomRegistered: false,
      hasCustomIntlUnregistered: false,
      hasCustomIntlRegistered: false,
      defaultImageUrl: inviteImages[0]?.url || DEFAULT_ISAAC_IMAGE_URL,
      inviteImages,
      inviteImageOptions: inviteImages,
      defaultUnregisteredTemplate: DEFAULT_UNREGISTERED_TEMPLATE,
      defaultRegisteredTemplate: DEFAULT_REGISTERED_TEMPLATE,
      defaultIntlUnregisteredTemplate: DEFAULT_INTL_UNREGISTERED_TEMPLATE,
      defaultIntlRegisteredTemplate: DEFAULT_INTL_REGISTERED_TEMPLATE,
    };
  }
}

export async function updateSavedOutreachTemplates({
  unregisteredImageUrl,
  unregisteredTemplate,
  registeredTemplate,
  intlUnregisteredTemplate,
  intlRegisteredTemplate,
  resetDefaults,
  updatedBy,
}) {
  const payload = {
    updated_at: new Date().toISOString(),
    updated_by: updatedBy || null,
  };

  if (resetDefaults === 'all') {
    payload.whatsapp_outreach_image_url = DEFAULT_ISAAC_IMAGE_URL;
    payload.whatsapp_outreach_unregistered_template = null;
    payload.whatsapp_outreach_registered_template = null;
    payload.whatsapp_outreach_intl_unregistered_template = null;
    payload.whatsapp_outreach_intl_registered_template = null;
  } else if (resetDefaults === 'unregistered') {
    payload.whatsapp_outreach_image_url = DEFAULT_ISAAC_IMAGE_URL;
    payload.whatsapp_outreach_unregistered_template = null;
  } else if (resetDefaults === 'registered') {
    payload.whatsapp_outreach_registered_template = null;
  } else if (resetDefaults === 'intl_unregistered') {
    payload.whatsapp_outreach_intl_unregistered_template = null;
  } else if (resetDefaults === 'intl_registered') {
    payload.whatsapp_outreach_intl_registered_template = null;
  } else {
    if (unregisteredImageUrl !== undefined) {
      payload.whatsapp_outreach_image_url =
        String(unregisteredImageUrl || '').trim() || DEFAULT_ISAAC_IMAGE_URL;
    }
    if (unregisteredTemplate !== undefined) {
      const cleanedUnreg = String(unregisteredTemplate || '').trim();
      payload.whatsapp_outreach_unregistered_template = cleanedUnreg || null;
    }
    if (registeredTemplate !== undefined) {
      const cleanedReg = String(registeredTemplate || '').trim();
      payload.whatsapp_outreach_registered_template = cleanedReg || null;
    }
    if (intlUnregisteredTemplate !== undefined) {
      const cleanedIntlUnreg = String(intlUnregisteredTemplate || '').trim();
      payload.whatsapp_outreach_intl_unregistered_template = cleanedIntlUnreg || null;
    }
    if (intlRegisteredTemplate !== undefined) {
      const cleanedIntlReg = String(intlRegisteredTemplate || '').trim();
      payload.whatsapp_outreach_intl_registered_template = cleanedIntlReg || null;
    }
  }

  const { error } = await supabaseAdmin
    .from('izaque_system_settings')
    .update(payload)
    .eq('id', 'global');

  if (error) throw error;
  invalidateCache('system:settings');
  return getSavedOutreachTemplates();
}

export async function createCustomOutreachTemplate({
  title,
  sendWithImage = true,
  imageUrl = '',
  bodyPt = '',
  bodyEn = '',
  updatedBy = null,
}) {
  const cleanTitle = String(title || '').trim().slice(0, 120);
  const cleanBodyPt = normalizeOutreachPlatformTerms(bodyPt).trim();
  const cleanBodyEn = normalizeOutreachPlatformTerms(bodyEn).trim();

  if (!cleanTitle) {
    throw new Error('Informe um nome para a mensagem personalizada.');
  }
  if (!cleanBodyPt) {
    throw new Error('O texto em Português da mensagem é obrigatório.');
  }

  const current = await getSavedOutreachTemplates();
  const nowIso = new Date().toISOString();
  const newItem = {
    id: `tpl-${crypto.randomUUID().slice(0, 8)}`,
    title: cleanTitle,
    sendWithImage: Boolean(sendWithImage),
    imageUrl: Boolean(sendWithImage)
      ? String(imageUrl || '').trim() || current.unregisteredImageUrl || DEFAULT_ISAAC_IMAGE_URL
      : '',
    bodyPt: cleanBodyPt,
    bodyEn: cleanBodyEn,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextList = [...(current.customTemplates || []), newItem];
  const { error } = await supabaseAdmin
    .from('izaque_system_settings')
    .update({
      whatsapp_outreach_custom_templates: nextList,
      updated_at: nowIso,
      updated_by: updatedBy || null,
    })
    .eq('id', 'global');

  if (error) throw error;
  invalidateCache('system:settings');
  const templates = await getSavedOutreachTemplates();
  return { template: newItem, templates };
}

export async function updateCustomOutreachTemplate(
  templateId,
  { title, sendWithImage, imageUrl, bodyPt, bodyEn, updatedBy = null }
) {
  const cleanId = String(templateId || '').trim();
  if (!cleanId) throw new Error('ID da mensagem personalizada não informado.');

  const current = await getSavedOutreachTemplates();
  const list = current.customTemplates || [];
  const idx = list.findIndex((t) => t.id === cleanId);
  if (idx === -1) {
    throw new Error('Mensagem personalizada não encontrada.');
  }

  const existing = list[idx];
  const nextSendWithImage = sendWithImage !== undefined ? Boolean(sendWithImage) : existing.sendWithImage;
  const nextTitle = title !== undefined ? String(title || '').trim().slice(0, 120) : existing.title;
  const nextBodyPt =
    bodyPt !== undefined ? normalizeOutreachPlatformTerms(bodyPt).trim() : existing.bodyPt;
  const nextBodyEn =
    bodyEn !== undefined ? normalizeOutreachPlatformTerms(bodyEn).trim() : existing.bodyEn;

  if (!nextTitle) throw new Error('O nome da mensagem personalizada não pode ficar vazio.');
  if (!nextBodyPt) throw new Error('O texto em Português da mensagem não pode ficar vazio.');

  const nowIso = new Date().toISOString();
  const updatedItem = {
    ...existing,
    title: nextTitle,
    sendWithImage: nextSendWithImage,
    imageUrl: nextSendWithImage
      ? (imageUrl !== undefined ? String(imageUrl || '').trim() : existing.imageUrl) ||
        current.unregisteredImageUrl ||
        DEFAULT_ISAAC_IMAGE_URL
      : '',
    bodyPt: nextBodyPt,
    bodyEn: nextBodyEn,
    updatedAt: nowIso,
  };

  const nextList = [...list];
  nextList[idx] = updatedItem;

  const { error } = await supabaseAdmin
    .from('izaque_system_settings')
    .update({
      whatsapp_outreach_custom_templates: nextList,
      updated_at: nowIso,
      updated_by: updatedBy || null,
    })
    .eq('id', 'global');

  if (error) throw error;
  invalidateCache('system:settings');
  const templates = await getSavedOutreachTemplates();
  return { template: updatedItem, templates };
}

export async function deleteCustomOutreachTemplate(templateId, { updatedBy = null } = {}) {
  const cleanId = String(templateId || '').trim();
  if (!cleanId) throw new Error('ID da mensagem personalizada não informado.');

  const current = await getSavedOutreachTemplates();
  const nextList = (current.customTemplates || []).filter((t) => t.id !== cleanId);
  const nowIso = new Date().toISOString();

  const { error } = await supabaseAdmin
    .from('izaque_system_settings')
    .update({
      whatsapp_outreach_custom_templates: nextList,
      updated_at: nowIso,
      updated_by: updatedBy || null,
    })
    .eq('id', 'global');

  if (error) throw error;
  invalidateCache('system:settings');
  const templates = await getSavedOutreachTemplates();
  return { deletedId: cleanId, templates };
}

function interpolateOutreachVariables(template, { greeting, firstName = '', contextHint = '' }) {
  const safeFirstName = String(firstName || '').trim();
  const cleanContext = String(contextHint || '').trim();

  return String(template || '')
    .replace(/\{saudacao\}\s*,\s*\{nome\}/gi, safeFirstName ? `${greeting}, ${safeFirstName}` : greeting)
    .replace(/,\s*\{nome\}/gi, safeFirstName ? `, ${safeFirstName}` : '')
    .replace(/\{saudacao\}/gi, greeting)
    .replace(/\{nome\}\s*,?\s*/gi, safeFirstName ? `${safeFirstName} ` : '')
    .replace(/[ \t]*\{contexto\}/gi, cleanContext ? ` ${cleanContext}` : '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function isPhoneAllowedBySafetyLock(phoneOrJid, safetyCfg) {
  if (!safetyCfg?.restrictedMode) return true;
  const targetKey = extractComparablePhoneKey(phoneOrJid);
  if (!targetKey) return false;
  return safetyCfg.allowedComparableKeys.includes(targetKey);
}

async function fetchPaginatedSupabaseRows(buildQueryFn, maxRows = 5000) {
  const pageSize = 1000;
  const allRows = [];
  let totalCount = 0;

  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const end = Math.min(offset + pageSize - 1, maxRows - 1);
    const { data, count, error } = await buildQueryFn().range(offset, end);
    if (error) throw error;
    if (typeof count === 'number') totalCount = count;
    if (!data || data.length === 0) break;
    allRows.push(...data);
    if (data.length < pageSize) break;
  }

  return { data: allRows, count: totalCount || allRows.length };
}

/**
 * 1. SINCRONIZAR CONTATOS DO WHATSAPP DA EVOLUTION API PARA O BANCO DO APP
 *    Cruza automaticamente pelo telefone para classificar quem JÁ ESTÁ no App e quem NÃO ESTÁ
 */
export async function syncEvolutionContactsToDatabase() {
  const cfg = getEvoConfig();
  if (!cfg.apiKey) {
    throw new Error('EVOLUTION_API_KEY não configurada.');
  }

  const [contactsResp, profilesRes, existingContactsRes] = await Promise.all([
    fetch(`${cfg.baseUrl}/chat/findContacts/${encodeURIComponent(cfg.instanceName)}`, {
      method: 'POST',
      headers: {
        apikey: cfg.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ where: {} }),
    }),
    fetchPaginatedSupabaseRows(
      () => supabaseAdmin.from('izaque_profiles').select('id, full_name, email, phone, plan_id, plan_status, main_goal, whatsapp_opt_out'),
      5000
    ),
    fetchPaginatedSupabaseRows(
      () =>
        supabaseAdmin
          .from('izaque_whatsapp_contacts')
          .select('jid, custom_name, opt_out, last_outreach_at, last_outreach_status, outreach_count'),
      5000
    ),
  ]);

  if (!contactsResp.ok) {
    const errTxt = await contactsResp.text();
    throw new Error(`Falha ao buscar contatos na Evolution (${contactsResp.status}): ${errTxt.slice(0, 200)}`);
  }

  const rawContacts = await contactsResp.json();
  if (!Array.isArray(rawContacts)) {
    throw new Error('Formato inesperado de contatos retornado pela Evolution API.');
  }

  // Mapa de perfis cadastrados no App por chave comparável de telefone (DDD + 8 dígitos finais)
  const profileByComparableKey = new Map();
  for (const prof of profilesRes.data || []) {
    if (!prof.phone) continue;
    const key = extractComparablePhoneKey(prof.phone);
    if (key) {
      // Prioriza perfil com email / master se houver duplicata
      const prev = profileByComparableKey.get(key);
      if (!prev || prof.email === 'edsonmanoel2012@gmail.com') {
        profileByComparableKey.set(key, prof);
      }
    }
  }

  const existingByJid = new Map();
  for (const ex of existingContactsRes.data || []) {
    existingByJid.set(ex.jid, ex);
  }

  const nowIso = new Date().toISOString();
  const dedupByJid = new Map();

  for (const c of rawContacts) {
    const jid = String(c?.remoteJid || '').trim();
    if (!jid.endsWith('@s.whatsapp.net')) continue;
    if (jid === '0@s.whatsapp.net' || jid === cfg.instanceJid) continue;

    const rawDigits = jid.split('@')[0].replace(/\D/g, '');
    if (rawDigits.length < 8 || rawDigits.length > 15) continue;

    // Passa o JID completo para preservar números internacionais (ex: 61434484212@s.whatsapp.net da Austrália)
    const comparable = extractComparablePhoneKey(jid) || `intl:${rawDigits}`;
    const matchedProfile = profileByComparableKey.get(comparable) || null;
    const existing = existingByJid.get(jid) || null;

    const optOut = Boolean(existing?.opt_out || matchedProfile?.whatsapp_opt_out);
    const preservedCustomName = existing?.custom_name ? String(existing.custom_name).trim() : null;
    const evoPushName = c.pushName || c.profileName || c.name || matchedProfile?.full_name || null;
    const effectivePushName = preservedCustomName || evoPushName;

    const identity = resolveContactIdentity({
      custom_name: preservedCustomName,
      app_full_name: matchedProfile?.full_name || null,
      push_name: effectivePushName,
    });

    dedupByJid.set(jid, {
      jid,
      phone_digits: rawDigits,
      comparable_phone: comparable,
      custom_name: preservedCustomName,
      push_name: effectivePushName,
      first_name_clean: identity.firstName || null,
      has_valid_name: identity.hasValidName,
      profile_pic_url: c.profilePicUrl || null,
      is_saved_in_phone: Boolean(c.isSaved),
      is_registered_user: Boolean(matchedProfile),
      app_user_id: matchedProfile?.id || null,
      app_full_name: matchedProfile?.full_name || null,
      app_email: matchedProfile?.email || null,
      app_plan_id: matchedProfile?.plan_id || null,
      app_plan_status: matchedProfile?.plan_status || null,
      app_main_goal: matchedProfile?.main_goal || null,
      opt_out: optOut,
      last_outreach_at: existing?.last_outreach_at || null,
      last_outreach_status: existing?.last_outreach_status || null,
      outreach_count: existing?.outreach_count || 0,
      synced_at: nowIso,
      updated_at: nowIso,
    });
  }

  // Inclui também usuários cadastrados no App (izaque_profiles) com telefone válido que ainda não estavam na agenda Evolution
  const seenComparables = new Set(Array.from(dedupByJid.values()).map((r) => r.comparable_phone));
  for (const prof of profilesRes.data || []) {
    if (!prof.phone) continue;
    const normalizedDigits = normalizeWhatsAppPhone(prof.phone);
    if (normalizedDigits.length < 10 || normalizedDigits.length > 15) continue;
    const jid = `${normalizedDigits}@s.whatsapp.net`;
    if (jid === cfg.instanceJid) continue;
    const comparable = extractComparablePhoneKey(jid) || `intl:${normalizedDigits}`;
    if (seenComparables.has(comparable) || dedupByJid.has(jid)) continue;
    seenComparables.add(comparable);

    const existing = existingByJid.get(jid) || null;
    const preservedCustomName = existing?.custom_name ? String(existing.custom_name).trim() : null;
    const identity = resolveContactIdentity({
      custom_name: preservedCustomName,
      app_full_name: prof.full_name || null,
      push_name: preservedCustomName || prof.full_name || null,
    });

    dedupByJid.set(jid, {
      jid,
      phone_digits: normalizedDigits,
      comparable_phone: comparable,
      custom_name: preservedCustomName,
      push_name: preservedCustomName || prof.full_name || normalizedDigits,
      first_name_clean: identity.firstName || null,
      has_valid_name: identity.hasValidName,
      profile_pic_url: null,
      is_saved_in_phone: false,
      is_registered_user: true,
      app_user_id: prof.id,
      app_full_name: prof.full_name || null,
      app_email: prof.email || null,
      app_plan_id: prof.plan_id || null,
      app_plan_status: prof.plan_status || null,
      app_main_goal: prof.main_goal || null,
      opt_out: Boolean(existing?.opt_out || prof.whatsapp_opt_out),
      last_outreach_at: existing?.last_outreach_at || null,
      last_outreach_status: existing?.last_outreach_status || null,
      outreach_count: existing?.outreach_count || 0,
      synced_at: nowIso,
      updated_at: nowIso,
    });
  }

  const rows = Array.from(dedupByJid.values());
  const chunkSize = 250;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize);
    const { error } = await supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .upsert(slice, { onConflict: 'jid' });
    if (error) throw error;
  }

  const registeredCount = rows.filter((r) => r.is_registered_user).length;
  const unregisteredCount = rows.length - registeredCount;
  const optOutCount = rows.filter((r) => r.opt_out).length;
  const validNameCount = rows.filter((r) => r.has_valid_name).length;
  const invalidNameCount = rows.length - validNameCount;

  return {
    syncedTotal: rows.length,
    registeredCount,
    unregisteredCount,
    optOutCount,
    validNameCount,
    invalidNameCount,
    syncedAt: nowIso,
  };
}

let evoDbPool = null;
async function tryUpdateEvolutionContactDb(remoteJid, newName) {
  const evoDbUrl = (process.env.EVOLUTION_DATABASE_URL || process.env.EVOLUTION_DB_URI || '').trim();
  if (!evoDbUrl) {
    return { updatedInEvoDb: false, reason: 'no_direct_evo_db_uri' };
  }
  try {
    if (!evoDbPool) {
      evoDbPool = new pg.Pool({ connectionString: evoDbUrl, max: 2, connectionTimeoutMillis: 4000 });
    }
    const res = await evoDbPool.query(
      'UPDATE "Contact" SET "pushName" = $1, "updatedAt" = NOW() WHERE "remoteJid" = $2',
      [newName, remoteJid]
    );
    return { updatedInEvoDb: (res.rowCount || 0) > 0, rowCount: res.rowCount || 0 };
  } catch (err) {
    console.warn('⚠️ [Evolution Contact DB Sync]:', err.message);
    return { updatedInEvoDb: false, reason: err.message };
  }
}

/**
 * 1.B EDITAR E SALVAR NOME DO CONTATO NA AGENDA (APP + EVOLUTION API)
 */
export async function updateOutreachContactName({ contactId, customName }) {
  if (!contactId) {
    throw new Error('ID do contato é obrigatório.');
  }

  const { data: existing, error: fetchErr } = await supabaseAdmin
    .from('izaque_whatsapp_contacts')
    .select('*')
    .eq('id', contactId)
    .maybeSingle();

  if (fetchErr || !existing) {
    throw new Error('Contato não encontrado.');
  }

  const trimmed = String(customName || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  const nextCustomName = trimmed || null;

  const identity = resolveContactIdentity({
    custom_name: nextCustomName,
    app_full_name: existing.app_full_name,
    push_name: nextCustomName || existing.push_name,
  });

  const nowIso = new Date().toISOString();
  const updatePayload = {
    custom_name: nextCustomName,
    push_name: nextCustomName || existing.push_name,
    first_name_clean: identity.firstName || null,
    has_valid_name: identity.hasValidName,
    updated_at: nowIso,
  };

  const { data: updatedContact, error: updErr } = await supabaseAdmin
    .from('izaque_whatsapp_contacts')
    .update(updatePayload)
    .eq('id', contactId)
    .select('*')
    .single();

  if (updErr) throw updErr;

  // Se o contato já é usuário do App e não tinha nome válido no perfil, sincroniza também
  if (existing.app_user_id && nextCustomName && !analyzeContactName(existing.app_full_name).hasValidName) {
    await supabaseAdmin
      .from('izaque_profiles')
      .update({ full_name: nextCustomName, updated_at: nowIso })
      .eq('id', existing.app_user_id)
      .then(() => {})
      .catch(() => {});
  }

  // Sincroniza também com a base da Evolution API quando disponível
  let evoSyncResult = { updatedInEvoDb: false };
  if (nextCustomName && existing.jid) {
    evoSyncResult = await tryUpdateEvolutionContactDb(existing.jid, nextCustomName);
  }

  const phoneMeta = parseUniversalPhone(updatedContact.jid || updatedContact.phone_digits);
  return {
    contact: {
      ...updatedContact,
      display_name: identity.displayName || updatedContact.push_name || '',
      first_name_clean: identity.firstName || null,
      has_valid_name: identity.hasValidName,
      formatted_phone: phoneMeta.displayFormatted || updatedContact.phone_digits,
      is_international: !phoneMeta.isBrazil,
      country_name: phoneMeta.country || (phoneMeta.isBrazil ? 'Brasil' : 'Internacional'),
      country_flag: phoneMeta.flag || (phoneMeta.isBrazil ? '🇧🇷' : '🌏'),
    },
    evolutionSync: evoSyncResult,
  };
}

/**
 * 2. MONTAGEM PERSONALIZADA E ANTI-BAN DAS MENSAGENS (NÃO CADASTRADO vs CADASTRADO)
 */
export function buildUnregisteredInviteMessage(contact, customTemplate = '', { forceIntl = null } = {}) {
  const isIntl = forceIntl !== null ? Boolean(forceIntl) : isInternationalContact(contact);
  const greeting = getGreetingForContact(contact, isIntl);
  const identity = resolveContactIdentity(contact);
  const firstName = identity.firstName; // Sempre Primeiro Nome (ou vazio se sem nome válido)

  if (customTemplate && customTemplate.trim()) {
    return interpolateOutreachVariables(customTemplate, {
      greeting,
      firstName,
    });
  }

  if (isIntl) {
    const intlHello = firstName
      ? `${greeting}, ${firstName}! How are you doing?`
      : `${greeting}! How are you doing?`;

    const intlVariations = [
      `${intlHello}\n\nI would love to introduce you to a wonderful tool for mental clarity and personal growth: *ISAAC Platform*.\n\nISAAC is a confidential mentor available 24/7 by text and voice, created to listen without judgement, help untangle emotional blocks, and bring clear direction to your decisions.\n\nFull access via the Web App is *100% free of charge*. Come and experience your personalised space for reflection right now:\nhttps://isaac.lynxems.com.br/\n\n_(If you would rather not receive invitations here, simply reply "stop".)_`,
      `${intlHello}\n\nJust dropping a quick note to share a truly meaningful experience with you: meet *ISAAC*, a confidential platform designed for deep listening, emotional clarity, and thoughtful decision-making.\n\nYou can reflect at your own pace by text or voice with complete privacy, 100% free of charge on the Web App:\nhttps://isaac.lynxems.com.br/\n\n_(Should you prefer not to receive messages here, simply reply "stop" at any time.)_`,
      `${intlHello}\n\nHave you heard of *ISAAC Platform*? It is a calm, confidential space built for anyone wishing to quiet the mind, overcome hesitation, and make clearer choices with purpose.\n\nExperience your personalised reflection session free of charge today:\nhttps://isaac.lynxems.com.br/\n\n_(To opt out of future invitations, simply reply "stop".)_`,
    ];

    const idx = Math.abs(
      String(contact?.jid || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
    ) % intlVariations.length;

    return intlVariations[idx];
  }

  const hello = firstName ? `${greeting}, ${firstName}! Tudo bem com você?` : `${greeting}! Tudo bem com você?`;

  const variations = [
    `${hello}\n\nQuero te apresentar uma ferramenta maravilhosa de clareza mental e desenvolvimento pessoal: a *Plataforma ISAAC*.\n\nO ISAAC é um mentor confidencial, disponível 24h em texto e voz, criado para ouvir sem julgamentos, ajudar a desatar bloqueios emocionais e trazer direção para as suas decisões.\n\nO acesso completo pelo App Web é *100% gratuito*. Venha conhecer e experimentar agora:\nhttps://isaac.lynxems.com.br/\n\n_(Se não desejar receber convites por aqui, basta responder "parar".)_`,
    `${hello}\n\nPassando para compartilhar com você uma experiência transformadora: conheça a *Plataforma ISAAC*, uma ferramenta maravilhosa de escuta profunda, clareza emocional e evolução pessoal.\n\nLá você pode conversar escrevendo ou gravando áudios com total sigilo, no seu próprio ritmo, e começar gratuitamente agora mesmo pelo App:\nhttps://isaac.lynxems.com.br/\n\n_(Caso prefira não receber mensagens, responda "parar" a qualquer momento.)_`,
    `${hello}\n\nVocê já conhece a *Plataforma ISAAC*? É uma ferramenta maravilhosa criada para quem busca desacelerar a mente, vencer a hesitação e tomar decisões com serenidade e propósito.\n\nExperimente gratuitamente hoje mesmo o seu espaço confidencial de reflexão:\nhttps://isaac.lynxems.com.br/\n\n_(Para não receber novas mensagens, basta responder "parar".)_`,
  ];

  const idx = Math.abs(
    String(contact?.jid || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
  ) % variations.length;

  return variations[idx];
}

export async function buildRegisteredPlansMessage(contact, customTemplate = '', { forceIntl = null } = {}) {
  const isIntl = forceIntl !== null ? Boolean(forceIntl) : isInternationalContact(contact);
  const greeting = getGreetingForContact(contact, isIntl);
  const identity = resolveContactIdentity(contact);
  const firstName = identity.firstName; // Sempre Primeiro Nome (ou vazio se sem nome válido)

  let recentTopicHint = '';
  if (contact?.app_user_id) {
    try {
      const { data: lastSess } = await supabaseAdmin
        .from('izaque_chat_sessions')
        .select('title')
        .eq('user_id', contact.app_user_id)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (lastSess?.title && !['Nova Reflexão', 'Reflexão Inicial'].includes(lastSess.title)) {
        recentTopicHint = isIntl
          ? ` Your conversations (such as *"${lastSess.title}"*) remain safely and confidentially stored waiting for you.`
          : ` Suas conversas (como *"${lastSess.title}"*) seguem guardadas com todo sigilo esperando por você.`;
      }
    } catch {}
  }

  if (!recentTopicHint && contact?.app_main_goal) {
    recentTopicHint = isIntl
      ? ` We continue supporting your focus on *${contact.app_main_goal}*.`
      : ` Seguimos juntos apoiando o seu foco em *${contact.app_main_goal}*.`;
  }

  if (customTemplate && customTemplate.trim()) {
    return interpolateOutreachVariables(customTemplate, {
      greeting,
      firstName,
      contextHint: recentTopicHint,
    });
  }

  if (isIntl) {
    return interpolateOutreachVariables(DEFAULT_INTL_REGISTERED_TEMPLATE, {
      greeting,
      firstName,
      contextHint: recentTopicHint,
    });
  }

  const opening = firstName
    ? `${greeting}, ${firstName}! Que alegria ter você na *Plataforma ISAAC*.`
    : `${greeting}! Que alegria ter você na *Plataforma ISAAC*.`;

  return `${opening}${recentTopicHint}\n\nAgora sua conta está integrada ao nosso canal e queremos lembrar como funcionam os nossos *2 planos* para você aproveitar cada recurso da melhor forma:\n\n✅ *Plano Gratuito (R$ 0,00 — Sempre Livre):*\n• Acesso 100% liberado no App Web em texto e voz\n• Agente Orquestrador ISAAC + todos os Mentores Especialistas\n• Memória evolutiva contínua e Laboratório do Incômodo Criativo\n• Sem cartão de crédito e sem vínculo financeiro\n\n💬 *Plano Pago — ISAAC no WhatsApp (R$ 14,99 / vencimento mensal):*\n• Tudo do Plano Gratuito liberado no App\n• Conversa direta aqui pelo *WhatsApp em Texto e Áudio* com o Agente Orquestrador ISAAC\n• Reconhecimento automático pelo seu telefone e sincronização imediata no mesmo chat do App\n• Assinatura mensal segura via Asaas (PIX, Cartão ou Boleto)\n\n👉 Acesse a plataforma ou veja os detalhes dos planos aqui:\nhttps://isaac.lynxems.com.br/#planos\n\n_(Se preferir não receber comunicados no WhatsApp, basta responder "parar".)_`;
}

function deterministicRangeFromSeed(minVal, maxVal, seed = '') {
  const low = Math.floor(Math.min(minVal, maxVal));
  const high = Math.floor(Math.max(minVal, maxVal));
  if (high <= low) return low;
  const h = crypto.createHash('md5').update(String(seed || 'isaac')).digest();
  return low + (h.readUInt32BE(0) % (high - low + 1));
}

async function hasRecentInbound24hWindow(jid, appUserId = null) {
  const since22hIso = new Date(Date.now() - 22 * 3600 * 1000).toISOString();
  try {
    if (appUserId) {
      const { data: prof } = await supabaseAdmin
        .from('izaque_profiles')
        .select('last_whatsapp_inbound_at')
        .eq('id', appUserId)
        .maybeSingle();
      if (prof?.last_whatsapp_inbound_at && prof.last_whatsapp_inbound_at >= since22hIso) {
        return true;
      }
    }
    if (jid) {
      const { count } = await supabaseAdmin
        .from('izaque_whatsapp_webhook_events')
        .select('id', { count: 'exact', head: true })
        .eq('remote_jid', jid)
        .eq('from_me', false)
        .gte('created_at', since22hIso);
      if ((count || 0) > 0) return true;
    }
  } catch {
    // fallback conservador: trata como janela fria
  }
  return false;
}

function buildDirectStep2TextForOpenWindow(ebookSlug, firstName, protectedUrl, isIntl, contactOrPhone = '') {
  const greeting = getGreetingForContact(contactOrPhone, isIntl);
  const salutation = firstName ? `${greeting}, ${firstName}!` : `${greeting}!`;

  if (ebookSlug === 'colecao-completa') {
    return isIntl
      ? `${salutation} {Here is the official page link|Sharing the direct link} to the *Complete ISAAC® Essential 8-in-1 Bilingual Collection* (by *Thiago Prata*) so you can {take a look at your own pace|explore it whenever you wish}:\n${protectedUrl}\n\n_(If you prefer not to receive updates here, simply reply "stop".)_`
      : `${salutation} {Segue o link da página oficial|Deixo aqui o acesso direto|Compartilho com você o link} da *Coleção Completa ISAAC® Essential — 8 eBooks em PDF Único* (por *Thiago Prata*) para você {ver com calma|conhecer os detalhes}:\n${protectedUrl}\n\n_(Se preferir não receber novidades por aqui, basta responder "parar".)_`;
  }
  if (ebookSlug && ebookSlug !== 'loja-geral') {
    const prod = findEbookProductBySlug(ebookSlug);
    const titlePt = prod?.title || 'Edição ISAAC® Essential';
    const titleEn = prod?.enGb?.title || titlePt;
    return isIntl
      ? `${salutation} {Here is the official page link|Sharing the direct link} for *${titleEn}* (*ISAAC® Essential Series*, by *Thiago Prata*) so you can {take a look at your own pace|see the details whenever you wish}:\n${protectedUrl}\n\n_(If you prefer not to receive updates here, simply reply "stop".)_`
      : `${salutation} {Segue o link da página oficial|Deixo aqui o acesso direto} do eBook *${titlePt}* (Série *ISAAC® Essential*, por *Thiago Prata*) para você {ver com calma|conhecer a edição}:\n${protectedUrl}\n\n_(Se preferir não receber novidades por aqui, basta responder "parar".)_`;
  }
  return isIntl
    ? `${salutation} {Here is the official page link|Sharing the direct access link|Here is the link} to the *ISAAC® Essential Bilingual eBooks* (by *Thiago Prata*) so you can {take a look at your own pace|browse the editions whenever you wish}:\n${protectedUrl}\n\n_(If you prefer not to receive updates here, simply reply "stop".)_`
    : `${salutation} {Segue o link da página oficial|Deixo aqui o acesso direto|Compartilho com você o link oficial} dos *eBooks ISAAC® Essential* (por *Thiago Prata*) para você {ver com calma|conhecer todas as edições}:\n${protectedUrl}\n\n_(Se preferir não receber novidades por aqui, basta responder "parar".)_`;
}

/**
 * 3. EXECUÇÃO UNITÁRIA CONTROLADA DE UM ITEM DE ENVIO (COM TRAVA DE SEGURANÇA, ZERO PERDA E PROTEÇÃO DE LINKS)
 */
export async function executeSingleOutreachLogItem(logItem, campaign, safetyCfg, { bypassCooldown = false } = {}) {
  const nowIso = new Date().toISOString();

  // Barreira 0: Evolution global habilitada? (Se desativada temporariamente em lote, mantém na fila sem perder!)
  const evoEnabled = await isEvolutionEnabledInDatabase();
  if (!evoEnabled) {
    if (!bypassCooldown) {
      return { outcome: 'deferred_evolution_disabled' };
    }
    await supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .update({
        status: 'failed',
        error_reason: 'Integração Evolution desativada no painel SuperAdmin.',
      })
      .eq('id', logItem.id);
    return { outcome: 'failed', reason: 'evolution_disabled' };
  }

  // Barreira 0b: Instância WhatsApp conectada neste exato segundo? (Zero perda em oscilação de rede/QR)
  if (!bypassCooldown && !(await isEvolutionInstanceConnected())) {
    return { outcome: 'deferred_reconnecting' };
  }

  // Barreira 1 (CRÍTICA): TRAVA DE SEGURANÇA — SÓ PERMITE NÚMEROS AUTORIZADOS QUANDO ATIVA
  if (!isPhoneAllowedBySafetyLock(logItem.jid || logItem.phone_digits, safetyCfg)) {
    await supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .update({
        status: 'blocked_safety_lock',
        error_reason: `Bloqueado pela Trava de Segurança: envio restrito somente a ${safetyCfg.allowedPhonesRaw}.`,
      })
      .eq('id', logItem.id);
    return { outcome: 'blocked_safety_lock' };
  }

  // Busca dados frescos do contato
  let contact = null;
  if (logItem.contact_id) {
    const { data } = await supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('*')
      .eq('id', logItem.contact_id)
      .maybeSingle();
    contact = data;
  }
  if (!contact) {
    const { data } = await supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('*')
      .eq('jid', logItem.jid)
      .maybeSingle();
    contact = data;
  }

  // Barreira 2: Opt-out respeitado rigorosamente (Regra Anti-Ban Meta)
  if (contact?.opt_out) {
    await supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .update({
        status: 'skipped_opt_out',
        error_reason: 'Contato solicitou opt-out ("parar") anteriormente.',
      })
      .eq('id', logItem.id);
    return { outcome: 'skipped_opt_out' };
  }

  const rawConfiguredMedia = String(logItem.media_url || campaign?.unregistered_image_url || '').trim();
  const isEbookDispatch = rawConfiguredMedia.includes('/ebooks/covers/');
  const effectiveCooldownHours = isEbookDispatch
    ? Math.max(24, Number(safetyCfg.cooldownHours) || 24)
    : Number(safetyCfg.cooldownHours) || 0;

  // Barreira 3: Cooldown Anti-Spam com REAGENDAMENTO AUTOMÁTICO (ZERO PERDA DE CONTATOS!)
  if (!bypassCooldown && effectiveCooldownHours > 0 && contact?.last_outreach_at) {
    const lastMs = new Date(contact.last_outreach_at).getTime();
    const minCooldownMs = effectiveCooldownHours * 3600 * 1000;
    if (Number.isFinite(lastMs) && Date.now() - lastMs < minCooldownMs) {
      const safeNextIso = new Date(lastMs + minCooldownMs + randomBetween(12, 48) * 60_000).toISOString();
      await supabaseAdmin
        .from('izaque_whatsapp_outreach_logs')
        .update({
          status: 'queued',
          scheduled_for: safeNextIso,
          error_reason: `Reagendado automaticamente p/ ${new Date(safeNextIso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} (intervalo seguro de ${effectiveCooldownHours}h por contato — zero perda).`,
        })
        .eq('id', logItem.id);
      return { outcome: 'rescheduled_cooldown', scheduledFor: safeNextIso };
    }
  }

  // Barreira 4: Validação prévia de número WhatsApp ativo na Evolution (protegida contra falha transitória de rede)
  let check;
  try {
    check = await resolveWhatsAppJid(logItem.phone_digits || logItem.jid);
  } catch (jidErr) {
    if (!bypassCooldown) {
      const retryIso = new Date(Date.now() + 12 * 60_000).toISOString();
      await supabaseAdmin
        .from('izaque_whatsapp_outreach_logs')
        .update({
          status: 'queued',
          scheduled_for: retryIso,
          error_reason: `[Aguardando Evolution] Reagendado automaticamente (+12min): ${String(jidErr?.message || '').slice(0, 180)}`,
        })
        .eq('id', logItem.id);
      return { outcome: 'retrying_transient', error: jidErr.message };
    }
    throw jidErr;
  }

  if (!check.exists || !check.jid) {
    await supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .update({
        status: 'skipped_invalid_whatsapp',
        error_reason: `Número sem WhatsApp ativo (${check.reason || 'not_found'}).`,
      })
      .eq('id', logItem.id);
    return { outcome: 'skipped_invalid_whatsapp' };
  }

  // Marca como enviando
  await supabaseAdmin
    .from('izaque_whatsapp_outreach_logs')
    .update({ status: 'sending' })
    .eq('id', logItem.id);

  try {
    let sendResult;
    let finalMessageText = logItem.message_sent || '';
    let finalMediaUrl = logItem.media_url || null;
    const savedTemplates = await getSavedOutreachTemplates();
    const isIntlTarget = isInternationalContact(contact || { jid: check.jid, phone_digits: logItem.phone_digits });
    const seed = `${check.jid}:${campaign?.id || logItem.id}`;

    if (logItem.flow_type === 'unregistered_invite_image') {
      const effectiveUnregTpl = isIntlTarget
        ? campaign?.intl_unregistered_template || savedTemplates.intlUnregisteredTemplate || ''
        : campaign?.unregistered_template || savedTemplates.unregisteredTemplate || '';
      finalMessageText =
        finalMessageText ||
        buildUnregisteredInviteMessage(
          contact || { push_name: logItem.recipient_name, jid: check.jid },
          effectiveUnregTpl,
          { forceIntl: isIntlTarget }
        );
      finalMediaUrl =
        finalMediaUrl ||
        campaign?.unregistered_image_url ||
        savedTemplates.unregisteredImageUrl ||
        DEFAULT_ISAAC_IMAGE_URL;
    } else {
      const effectiveRegTpl = isIntlTarget
        ? campaign?.intl_registered_template || savedTemplates.intlRegisteredTemplate || ''
        : campaign?.registered_template || savedTemplates.registeredTemplate || '';
      finalMessageText =
        finalMessageText ||
        (await buildRegisteredPlansMessage(
          contact || {
            app_user_id: logItem.app_user_id,
            app_full_name: logItem.recipient_name,
            jid: check.jid,
          },
          effectiveRegTpl,
          { forceIntl: isIntlTarget }
        ));
      const campaignCoverUrl = String(campaign?.unregistered_image_url || finalMediaUrl || '').trim();
      if (campaignCoverUrl.includes('/ebooks/covers/')) {
        finalMediaUrl = campaignCoverUrl;
      }
    }

    const rawMediaMeta = String(finalMediaUrl || campaign?.unregistered_image_url || '').trim();
    const shieldSlug = extractTwoStepShieldSlug(rawMediaMeta);
    const isEbookCoverCampaign = rawMediaMeta.includes('/ebooks/covers/');

    if (shieldSlug) {
      // MODO BLINDADO 2 ETAPAS (RECOMENDADO P/ LOTES COMO 501 CONTATOS):
      // Se o contato JÁ falou conosco nas últimas 22h, a janela oficial de 24h da Meta já está aberta -> entrega direto!
      // Caso contrário (contato frio/inativo), envia Etapa 1 100% SEM LINK FRIO pedindo um "sim" ou 👍,
      // e o webhook entrega Capa + Link Editorial automaticamente no segundo em que ele responder!
      const openWindow = await hasRecentInbound24hWindow(check.jid, logItem.app_user_id || contact?.app_user_id);
      const cleanCover = stripMediaUrlMeta(rawMediaMeta) || `${DEFAULT_APP_URL}${COMPLETE_BUNDLE_PRODUCT.coverUrl}`;

      if (openWindow) {
        const identity = resolveContactIdentity(contact || { push_name: logItem.recipient_name, jid: check.jid });
        const protectedUrl = buildProtectedEbookSalesUrl(shieldSlug, seed);
        const openWinText = buildDirectStep2TextForOpenWindow(
          shieldSlug,
          identity.firstName,
          protectedUrl,
          isIntlTarget,
          contact || check.jid
        );
        sendResult = await sendProtectedEbookSingleLinkDelivery({
          jidOrNumber: check.jid,
          fullCaptionText: openWinText,
          seed,
        });
        finalMessageText = sendResult.deliveredFinalText || openWinText;
        finalMediaUrl = `${cleanCover}#link_delivered:${shieldSlug}`;
      } else {
        const step1CleanText = resolveSpintaxDeterministic(finalMessageText, seed)
          .replace(/https?:\/\/[^\s]+/gi, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        sendResult = await sendWhatsAppTextSafe({
          jidOrNumber: check.jid,
          text: step1CleanText,
        });
        finalMessageText = step1CleanText;
        finalMediaUrl = `${cleanCover}#awaiting_link_reply:${shieldSlug}`;
      }
    } else if (isEbookCoverCampaign) {
      // MENSAGEM ÚNICA ENXUTA COM LINK EDITORIAL + CARD DE CAPA NATIVO (1 ÚNICO BALÃO):
      const cleanCover = stripMediaUrlMeta(rawMediaMeta);
      sendResult = await sendProtectedEbookSingleLinkDelivery({
        jidOrNumber: check.jid,
        fullCaptionText: finalMessageText,
        seed,
      });
      finalMessageText =
        sendResult.deliveredFinalText ||
        rewriteSalesLinksAntiBan(resolveSpintaxDeterministic(finalMessageText, seed), seed);
      finalMediaUrl = cleanCover;
    } else if (logItem.flow_type === 'unregistered_invite_image') {
      finalMessageText = resolveSpintaxDeterministic(finalMessageText, seed);
      finalMediaUrl = stripMediaUrlMeta(finalMediaUrl || DEFAULT_ISAAC_IMAGE_URL);
      sendResult = await sendWhatsAppImageSafe({
        jidOrNumber: check.jid,
        caption: finalMessageText,
        mediaUrl: finalMediaUrl,
        fileSeed: seed,
      });
    } else {
      finalMessageText = resolveSpintaxDeterministic(finalMessageText, seed);
      sendResult = await sendWhatsAppTextSafe({
        jidOrNumber: check.jid,
        text: finalMessageText,
      });
    }

    // Integração direta com o usuário no App (registra também no Mural de Notificações In-App)
    const targetUserId = logItem.app_user_id || contact?.app_user_id;
    if (targetUserId && (logItem.flow_type !== 'unregistered_invite_image' || isEbookCoverCampaign)) {
      const inAppUrl = buildProtectedEbookSalesUrl(shieldSlug || 'loja-geral', seed);
      const inAppContent =
        shieldSlug && !finalMessageText.includes('http')
          ? `${finalMessageText}\n\n${inAppUrl}`
          : finalMessageText;
      await supabaseAdmin
        .from('izaque_user_notifications')
        .insert({
          user_id: targetUserId,
          title: isEbookCoverCampaign
            ? isIntlTarget
              ? 'New Bilingual eBook by Thiago Prata — ISAAC®'
              : 'Novo eBook Bilíngue por Thiago Prata — ISAAC®'
            : isIntlTarget
              ? 'Discover ISAAC Free & WhatsApp Plans'
              : 'Conheça os Planos Grátis & WhatsApp do ISAAC',
          content: inAppContent,
          is_read: false,
        })
        .then(() => {})
        .catch(() => {});
    }

    const sentAtIso = new Date().toISOString();
    await supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .update({
        status: 'sent',
        jid: check.jid,
        media_url: finalMediaUrl,
        message_sent: finalMessageText,
        evolution_message_id: sendResult.messageId,
        anti_ban_delay_ms: sendResult.totalCadenceMs || 0,
        sent_at: sentAtIso,
        error_reason: null,
      })
      .eq('id', logItem.id);

    if (contact?.id) {
      await supabaseAdmin
        .from('izaque_whatsapp_contacts')
        .update({
          last_outreach_at: sentAtIso,
          last_outreach_status: 'sent',
          outreach_count: (contact.outreach_count || 0) + 1,
          updated_at: sentAtIso,
        })
        .eq('id', contact.id);
    }

    return {
      outcome: 'sent',
      messageId: sendResult.messageId,
      jid: check.jid,
      flowType: logItem.flow_type,
      twoStepAwaitingReply: Boolean(shieldSlug && String(finalMediaUrl || '').includes('#awaiting_link_reply:')),
    };
  } catch (err) {
    const errMsg = String(err?.message || 'Erro no disparo Evolution API.');

    // Disjuntor de Emergência Anti-Bloqueio Meta: se detectar rate-limit/restrição (429, 403, spam), pausa a campanha na hora e preserva o contato na fila!
    const isMetaRateOrRestriction =
      /(?:HTTP\s*(?:429|403)|rate[\s_-]*limit|too\s+many\s+requests|spam|restrict|ban|blocked|temporarily\s+unavailable)/i.test(
        errMsg
      );

    if (!bypassCooldown && isMetaRateOrRestriction) {
      const safeResumeIso = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
      await supabaseAdmin
        .from('izaque_whatsapp_outreach_logs')
        .update({
          status: 'queued',
          scheduled_for: safeResumeIso,
          error_reason: `[PAUSA DE PROTEÇÃO DA LINHA] Campanha pausada preventivamente: ${errMsg.slice(0, 200)}`,
        })
        .eq('id', logItem.id);

      if (campaign?.id) {
        await supabaseAdmin
          .from('izaque_whatsapp_outreach_campaigns')
          .update({ status: 'paused', updated_at: nowIso })
          .eq('id', campaign.id);
      }

      return { outcome: 'paused_circuit_breaker', error: errMsg };
    }

    // Reenvio Automático Zero-Perda p/ oscilações transitórias de internet / container Evolution (até 3 tentativas c/ +15min)
    const isTransientError =
      /(?:fetch\s+failed|ECONN|ETIMEDOUT|ENOTFOUND|socket|HTTP\s*(?:500|502|503|504)|Connection\s+Closed|not\s+connected|timed?\s*out|disconnec)/i.test(
        errMsg
      );
    const prevRetryMatch = String(logItem.error_reason || '').match(/\[retry:(\d+)\]/i);
    const prevRetries = prevRetryMatch ? Number(prevRetryMatch[1]) : 0;

    if (!bypassCooldown && isTransientError && prevRetries < 3) {
      const nextRetry = prevRetries + 1;
      const retryAtIso = new Date(Date.now() + 15 * 60_000 * nextRetry).toISOString();
      await supabaseAdmin
        .from('izaque_whatsapp_outreach_logs')
        .update({
          status: 'queued',
          scheduled_for: retryAtIso,
          error_reason: `[retry:${nextRetry}] Reconexão automática agendada (+${15 * nextRetry}min): ${errMsg.slice(0, 190)}`,
        })
        .eq('id', logItem.id);

      return { outcome: 'retrying_transient', retryAttempt: nextRetry, error: errMsg };
    }

    await supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .update({
        status: 'failed',
        error_reason: errMsg.slice(0, 300),
      })
      .eq('id', logItem.id);

    if (contact?.id) {
      await supabaseAdmin
        .from('izaque_whatsapp_contacts')
        .update({
          last_outreach_status: 'failed',
          updated_at: nowIso,
        })
        .eq('id', contact.id);
    }

    return { outcome: 'failed', error: errMsg };
  }
}

/**
 * 4. CRIAR / PROGRAMAR CAMPANHA DE DISPARO CONTROLADO (IMEDIATA OU AGENDADA)
 */
export async function createOrScheduleOutreachCampaign({
  title,
  audienceType = 'selected', // 'unregistered' | 'registered' | 'mixed' | 'selected'
  contactIds = [],
  scheduledAt = null,
  minDelaySec = 18,
  maxDelaySec = 38,
  dailyLimit = 40,
  windowStartHhmm = '08:30',
  windowEndHhmm = '20:00',
  respectWindow = true,
  unregisteredImageUrl = DEFAULT_ISAAC_IMAGE_URL,
  unregisteredTemplate = '',
  registeredTemplate = '',
  intlUnregisteredTemplate = '',
  intlRegisteredTemplate = '',
  forceFlowType = null, // permite testar ambos os fluxos no número autorizado 31995574906
  createdBy = null,
}) {
  const [safetyCfg, savedTemplates] = await Promise.all([
    getOutreachSafetyConfig(),
    getSavedOutreachTemplates(),
  ]);

  const resolvedImageUrl =
    String(unregisteredImageUrl || '').trim() ||
    savedTemplates.unregisteredImageUrl ||
    DEFAULT_ISAAC_IMAGE_URL;
  const resolvedUnregisteredTemplate =
    String(unregisteredTemplate || '').trim() ||
    savedTemplates.unregisteredTemplate ||
    null;
  const resolvedRegisteredTemplate =
    String(registeredTemplate || '').trim() ||
    savedTemplates.registeredTemplate ||
    null;
  const resolvedIntlUnregisteredTemplate =
    String(intlUnregisteredTemplate || '').trim() ||
    savedTemplates.intlUnregisteredTemplate ||
    null;
  const resolvedIntlRegisteredTemplate =
    String(intlRegisteredTemplate || '').trim() ||
    savedTemplates.intlRegisteredTemplate ||
    null;

  let candidates = [];
  if (Array.isArray(contactIds) && contactIds.length > 0) {
    const cleanIds = Array.from(new Set(contactIds.filter(Boolean)));
    const idChunkSize = 180;
    for (let i = 0; i < cleanIds.length; i += idChunkSize) {
      const sliceIds = cleanIds.slice(i, i + idChunkSize);
      const { data: batchRows, error: batchErr } = await supabaseAdmin
        .from('izaque_whatsapp_contacts')
        .select('*')
        .eq('opt_out', false)
        .in('id', sliceIds);
      if (batchErr) throw batchErr;
      if (batchRows) candidates.push(...batchRows);
    }
  } else {
    const pagedRes = await fetchPaginatedSupabaseRows(() => {
      let query = supabaseAdmin.from('izaque_whatsapp_contacts').select('*').eq('opt_out', false);
      if (audienceType === 'unregistered') {
        query = query.eq('is_registered_user', false);
      } else if (audienceType === 'registered') {
        query = query.eq('is_registered_user', true);
      } else if (audienceType === 'valid_name') {
        query = query.eq('has_valid_name', true);
      } else if (audienceType === 'international') {
        query = query.not('phone_digits', 'like', '55%');
      }
      return query.order('is_registered_user', { ascending: false }).order('id', { ascending: true });
    }, 5000);
    candidates = pagedRes.data || [];
  }

  // Filtra apenas contatos permitidos pela trava quando restrito
  const allowedCandidates = safetyCfg.restrictedMode
    ? (candidates || []).filter((c) => isPhoneAllowedBySafetyLock(c.jid || c.phone_digits, safetyCfg))
    : candidates || [];

  // Deduplicação estrita por telefone comparável (nunca envia 2x para o mesmo número no mesmo lote)
  const seenPhones = new Set();
  const dedupedContacts = [];
  for (const c of allowedCandidates) {
    const compKey = extractComparablePhoneKey(c.jid || c.phone_digits) || c.jid || c.id;
    if (seenPhones.has(compKey)) continue;
    seenPhones.add(compKey);
    dedupedContacts.push(c);
  }

  // Ordenação Warm-First Anti-Ban: prioriza contatos prontos (fora de cooldown) e, dentro deles,
  // usuários já cadastrados no App e contatos salvos na agenda c/ nome próprio!
  const cooldownWindowMs = (Number(safetyCfg.cooldownHours) || 0) * 3600 * 1000;
  const nowSortMs = Date.now();
  const isCurrentlyInCooldown = (c) => {
    if (!cooldownWindowMs || !c?.last_outreach_at) return false;
    const lastMs = new Date(c.last_outreach_at).getTime();
    return Number.isFinite(lastMs) && nowSortMs - lastMs < cooldownWindowMs;
  };

  const filteredContacts = dedupedContacts.sort((a, b) => {
    const coolA = isCurrentlyInCooldown(a) ? 1 : 0;
    const coolB = isCurrentlyInCooldown(b) ? 1 : 0;
    if (coolA !== coolB) return coolA - coolB;

    const scoreA =
      (a.is_registered_user ? 4 : 0) +
      (a.is_saved_in_phone ? 2 : 0) +
      (a.has_valid_name ? 1 : 0);
    const scoreB =
      (b.is_registered_user ? 4 : 0) +
      (b.is_saved_in_phone ? 2 : 0) +
      (b.has_valid_name ? 1 : 0);
    return scoreB - scoreA;
  });

  if (filteredContacts.length === 0) {
    throw new Error(
      safetyCfg.restrictedMode
        ? `Trava de Segurança ativa: apenas o número autorizado (${safetyCfg.allowedPhonesRaw}) pode receber disparos no momento.`
        : 'Nenhum contato elegível encontrado para os filtros selecionados.'
    );
  }

  const isBulkEbookCampaign =
    resolvedImageUrl.includes('/ebooks/covers/') && filteredContacts.length > 1;

  const schedDate = scheduledAt ? new Date(scheduledAt) : new Date();
  const safeMinDelay = isBulkEbookCampaign
    ? Math.max(48, Number(minDelaySec) || 52)
    : Math.max(12, Number(minDelaySec) || 18);
  const safeMaxDelay = isBulkEbookCampaign
    ? Math.max(safeMinDelay + 35, Number(maxDelaySec) || 118)
    : Math.max(safeMinDelay + 8, Number(maxDelaySec) || 38);
  const safeDailyLimit = isBulkEbookCampaign
    ? Math.min(safetyCfg.dailyLimit || 40, Math.max(1, Number(dailyLimit) || 30))
    : Math.max(1, Number(dailyLimit) || safetyCfg.dailyLimit || 40);
  const effectiveRespectWindow = isBulkEbookCampaign ? true : Boolean(respectWindow);

  const { data: campaign, error: campErr } = await supabaseAdmin
    .from('izaque_whatsapp_outreach_campaigns')
    .insert({
      title: String(title || 'Disparo Programado Plataforma ISAAC').trim(),
      audience_type: audienceType,
      status: 'scheduled',
      scheduled_at: schedDate.toISOString(),
      min_delay_sec: safeMinDelay,
      max_delay_sec: safeMaxDelay,
      daily_limit: safeDailyLimit,
      window_start_hhmm: windowStartHhmm || '08:30',
      window_end_hhmm: windowEndHhmm || '20:00',
      respect_window: effectiveRespectWindow,
      unregistered_image_url: resolvedImageUrl,
      unregistered_template: resolvedUnregisteredTemplate,
      registered_template: resolvedRegisteredTemplate,
      intl_unregistered_template: resolvedIntlUnregisteredTemplate,
      intl_registered_template: resolvedIntlRegisteredTemplate,
      total_targets: filteredContacts.length,
      created_by: createdBy || null,
    })
    .select()
    .single();

  if (campErr) throw campErr;

  // Escalonamento progressivo de horários individuais (scheduled_for) com pausas orgânicas a cada 7 envios
  let cursorMs = schedDate.getTime();
  const queueRows = filteredContacts.map((contact, idx) => {
    if (idx > 0) {
      cursorMs += randomBetween(safeMinDelay * 1000, safeMaxDelay * 1000);
      if (isBulkEbookCampaign && idx % 7 === 0) {
        cursorMs += randomBetween(14 * 60_000, 22 * 60_000);
      }
    }
    const flowType =
      forceFlowType === 'unregistered_invite_image' || forceFlowType === 'registered_plans_integration'
        ? forceFlowType
        : contact.is_registered_user
        ? 'registered_plans_integration'
        : 'unregistered_invite_image';

    return {
      campaign_id: campaign.id,
      contact_id: contact.id,
      app_user_id: contact.app_user_id || null,
      jid: contact.jid,
      phone_digits: contact.phone_digits,
      recipient_name: contact.custom_name || contact.app_full_name || contact.push_name || contact.phone_digits,
      is_registered_user: Boolean(contact.is_registered_user),
      flow_type: flowType,
      status: 'queued',
      media_url:
        flowType === 'unregistered_invite_image' || resolvedImageUrl.includes('/ebooks/covers/')
          ? resolvedImageUrl
          : null,
      scheduled_for: new Date(cursorMs).toISOString(),
    };
  });

  const insertBatchSize = 400;
  for (let i = 0; i < queueRows.length; i += insertBatchSize) {
    const batch = queueRows.slice(i, i + insertBatchSize);
    const { error: logsErr } = await supabaseAdmin.from('izaque_whatsapp_outreach_logs').insert(batch);
    if (logsErr) throw logsErr;
  }

  // Se agendado para agora (<= +5s), dispara o primeiro tick assíncrono (mantendo proteção de cooldown em lotes!)
  if (schedDate.getTime() <= Date.now() + 5000) {
    const allowBypassSingle = queueRows.length === 1;
    setImmediate(() => {
      processOutreachQueueTick({ bypassCooldown: allowBypassSingle }).catch((e) =>
        console.warn('⚠️ [Outreach Immediate Tick]:', e.message)
      );
    });
  }

  return {
    campaign,
    queuedCount: queueRows.length,
    safetyLockActive: safetyCfg.restrictedMode,
    allowedPhones: safetyCfg.allowedPhonesRaw,
  };
}

/**
 * 5. DISPARO DIRETO DE TESTE / DEMONSTRAÇÃO DOS 2 FLUXOS (RESPEITANDO A TRAVA DE SEGURANÇA 31995574906)
 */
export async function sendDirectOutreachPreview({
  phone = STRICT_DEFAULT_SAFE_PHONE,
  flowType = 'unregistered_invite_image', // 'unregistered_invite_image' | 'registered_plans_integration'
  customImageUrl = '',
  customTemplate = '',
  customTitle = '',
  createdBy = null,
}) {
  const [safetyCfg, savedTemplates] = await Promise.all([
    getOutreachSafetyConfig(),
    getSavedOutreachTemplates(),
  ]);
  if (!isPhoneAllowedBySafetyLock(phone, safetyCfg)) {
    throw new Error(
      `Bloqueado pela Trava de Segurança: o envio só está autorizado para ${safetyCfg.allowedPhonesRaw}.`
    );
  }

  const isIntlPreview = isInternationalContact(phone);
  const resolvedPreviewImageUrl =
    String(customImageUrl || '').trim() ||
    savedTemplates.unregisteredImageUrl ||
    DEFAULT_ISAAC_IMAGE_URL;
  const resolvedPreviewTemplate =
    String(customTemplate || '').trim() ||
    (flowType === 'unregistered_invite_image'
      ? isIntlPreview
        ? savedTemplates.intlUnregisteredTemplate
        : savedTemplates.unregisteredTemplate
      : isIntlPreview
      ? savedTemplates.intlRegisteredTemplate
      : savedTemplates.registeredTemplate) ||
    null;

  const comparable = extractComparablePhoneKey(phone);
  const { data: contact } = await supabaseAdmin
    .from('izaque_whatsapp_contacts')
    .select('*')
    .eq('comparable_phone', comparable)
    .maybeSingle();

  const check = await resolveWhatsAppJid(phone);
  if (!check.exists || !check.jid) {
    throw new Error(`O número ${phone} não possui WhatsApp ativo na Evolution API.`);
  }

  const { data: campaign } = await supabaseAdmin
    .from('izaque_whatsapp_outreach_campaigns')
    .insert({
      title:
        (customTitle && String(customTitle).trim()) ||
        (flowType === 'unregistered_invite_image'
          ? `Envio Convite com Imagem ISAAC (${phone})`
          : `Envio Integração Planos Grátis & Pago (${phone})`),
      audience_type: 'selected',
      status: 'running',
      scheduled_at: new Date().toISOString(),
      started_at: new Date().toISOString(),
      respect_window: false,
      unregistered_image_url: resolvedPreviewImageUrl,
      unregistered_template:
        !isIntlPreview && flowType === 'unregistered_invite_image' ? resolvedPreviewTemplate : null,
      registered_template:
        !isIntlPreview && flowType === 'registered_plans_integration' ? resolvedPreviewTemplate : null,
      intl_unregistered_template:
        isIntlPreview && flowType === 'unregistered_invite_image' ? resolvedPreviewTemplate : null,
      intl_registered_template:
        isIntlPreview && flowType === 'registered_plans_integration' ? resolvedPreviewTemplate : null,
      total_targets: 1,
      created_by: createdBy || null,
    })
    .select()
    .single();

  const { data: logRow, error: logErr } = await supabaseAdmin
    .from('izaque_whatsapp_outreach_logs')
    .insert({
      campaign_id: campaign?.id || null,
      contact_id: contact?.id || null,
      app_user_id: contact?.app_user_id || null,
      jid: check.jid,
      phone_digits: normalizeWhatsAppPhone(phone),
      recipient_name:
        contact?.custom_name || contact?.app_full_name || contact?.push_name || check.whatsappName || phone,
      is_registered_user: Boolean(contact?.is_registered_user),
      flow_type: flowType,
      status: 'queued',
      media_url: flowType === 'unregistered_invite_image' ? resolvedPreviewImageUrl : null,
      scheduled_for: new Date().toISOString(),
    })
    .select()
    .single();

  if (logErr) throw logErr;

  const execRes = await executeSingleOutreachLogItem(logRow, campaign, safetyCfg, { bypassCooldown: true });

  if (campaign?.id) {
    await supabaseAdmin
      .from('izaque_whatsapp_outreach_campaigns')
      .update({
        status: execRes.outcome === 'sent' ? 'completed' : 'failed',
        sent_count: execRes.outcome === 'sent' ? 1 : 0,
        blocked_safety_count: execRes.outcome === 'blocked_safety_lock' ? 1 : 0,
        failed_count: execRes.outcome === 'failed' ? 1 : 0,
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', campaign.id);
  }

  return execRes;
}

/**
 * 6. ATUALIZAR CONTADORES E STATUS DA CAMPANHA (PRESERVANDO PAUSAS DE PROTEÇÃO)
 */
async function refreshCampaignCounters(campaignId) {
  const [{ data: currentCamp }, logsRes] = await Promise.all([
    supabaseAdmin
      .from('izaque_whatsapp_outreach_campaigns')
      .select('status')
      .eq('id', campaignId)
      .maybeSingle(),
    fetchPaginatedSupabaseRows(
      () =>
        supabaseAdmin
          .from('izaque_whatsapp_outreach_logs')
          .select('status')
          .eq('campaign_id', campaignId)
          .order('id', { ascending: true }),
      6000
    ),
  ]);

  const list = logsRes.data || [];
  const queued = list.filter((l) => l.status === 'queued' || l.status === 'sending').length;
  const sent = list.filter((l) => l.status === 'sent').length;
  const blocked = list.filter((l) => l.status === 'blocked_safety_lock').length;
  const skipped = list.filter((l) =>
    ['skipped_opt_out', 'skipped_cooldown', 'skipped_invalid_whatsapp', 'cancelled'].includes(l.status)
  ).length;
  const failed = list.filter((l) => l.status === 'failed').length;

  const isDone = queued === 0;
  const nowIso = new Date().toISOString();
  const nextStatus = isDone
    ? 'completed'
    : currentCamp?.status === 'paused' || currentCamp?.status === 'cancelled'
      ? currentCamp.status
      : 'running';

  await supabaseAdmin
    .from('izaque_whatsapp_outreach_campaigns')
    .update({
      status: nextStatus,
      sent_count: sent,
      blocked_safety_count: blocked,
      skipped_count: skipped,
      failed_count: failed,
      completed_at: isDone ? nowIso : null,
      updated_at: nowIso,
    })
    .eq('id', campaignId);
}

/**
 * 7. MOTOR DE FILA ANTI-BAN PERSISTENTE E ZERO-PERDA:
 * - Verifica conexão ativa da Evolution antes de tirar qualquer item da fila
 * - Teto Global 24h + Teto por Campanha 24h + Teto Horário Móvel (máx. 10/hora)
 * - Cadência real dinâmica calculada sobre o último `sent_at` (elimina disparo fixo de 20s após virada de dia!)
 * - Pausa humana "Coffee Break" (14 a 22 min) a cada 7 envios
 * - Janela de fuso horário local por PAÍS do destinatário (Austrália +61, Reino Unido +44, Brasil +55, etc.)
 */
let isProcessingTick = false;
let outreachInterval = null;

export async function processOutreachQueueTick({ bypassCooldown = false } = {}) {
  if (isProcessingTick) return { skipped: 'already_running' };
  isProcessingTick = true;

  try {
    const evoEnabled = await isEvolutionEnabledInDatabase();
    if (!evoEnabled) return { skipped: 'evolution_disabled' };

    // Pré-checagem de saúde da instância WhatsApp: se desconectada, aguarda silenciosamente com 0% de perda na fila!
    if (!(await isEvolutionInstanceConnected())) {
      return { skipped: 'whatsapp_reconnecting_zero_loss' };
    }

    // Varredura leve de recuperação automática para compradores de eBook pagos que aguardavam reconexão (Zero Perda Pós-Compra)
    import('./ebookStoreService.js')
      .then((m) => m.retryPendingPaidEbookDeliveries?.())
      .catch(() => {});

    const safetyCfg = await getOutreachSafetyConfig();
    const now = new Date();
    const nowMs = now.getTime();
    const nowIso = now.toISOString();

    const since24hIso = new Date(nowMs - 24 * 3600 * 1000).toISOString();
    const since6hIso = new Date(nowMs - 6 * 3600 * 1000).toISOString();
    const since1hIso = new Date(nowMs - 3600 * 1000).toISOString();

    const [
      { count: sentLast24h },
      { count: sentLast1h },
      { count: sentLast6h },
      { data: lastSentRow },
    ] = await Promise.all([
      supabaseAdmin
        .from('izaque_whatsapp_outreach_logs')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'sent')
        .gte('sent_at', since24hIso),
      supabaseAdmin
        .from('izaque_whatsapp_outreach_logs')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'sent')
        .gte('sent_at', since1hIso),
      supabaseAdmin
        .from('izaque_whatsapp_outreach_logs')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'sent')
        .gte('sent_at', since6hIso),
      supabaseAdmin
        .from('izaque_whatsapp_outreach_logs')
        .select('id, sent_at, campaign_id')
        .eq('status', 'sent')
        .not('sent_at', 'is', null)
        .order('sent_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if ((sentLast24h || 0) >= safetyCfg.dailyLimit) {
      return { skipped: 'daily_limit_reached', sentLast24h };
    }

    // Teto horário móvel Anti-Ban (máximo 10 disparos por hora corrida em qualquer circunstância de lote)
    if (!bypassCooldown && (sentLast1h || 0) >= 10) {
      return { skipped: 'hourly_cap_protection', sentLast1h };
    }

    // Busca campanhas agendadas ou em andamento cujo horário já chegou
    const { data: activeCampaigns } = await supabaseAdmin
      .from('izaque_whatsapp_outreach_campaigns')
      .select('*')
      .in('status', ['scheduled', 'running'])
      .lte('scheduled_at', nowIso)
      .order('scheduled_at', { ascending: true })
      .limit(5);

    if (!activeCampaigns || activeCampaigns.length === 0) {
      return { processed: 0 };
    }

    let processedCount = 0;

    for (const camp of activeCampaigns) {
      // Verifica teto diário específico da campanha nas últimas 24h
      const effectiveCampDailyCap = Math.min(
        safetyCfg.dailyLimit,
        Math.max(1, Number(camp.daily_limit) || safetyCfg.dailyLimit)
      );
      const { count: campSentLast24h } = await supabaseAdmin
        .from('izaque_whatsapp_outreach_logs')
        .select('id', { count: 'exact', head: true })
        .eq('campaign_id', camp.id)
        .eq('status', 'sent')
        .gte('sent_at', since24hIso);

      if ((campSentLast24h || 0) >= effectiveCampDailyCap) {
        continue;
      }

      // Cadência Real Dinâmica baseada no último `sent_at` + Pausa Humana Coffee-Break a cada 7 envios!
      if (!bypassCooldown && lastSentRow?.sent_at) {
        const lastSentMs = new Date(lastSentRow.sent_at).getTime();
        if (Number.isFinite(lastSentMs)) {
          const isEbookCamp = String(camp.unregistered_image_url || '').includes('/ebooks/covers/');
          const minSec = isEbookCamp
            ? Math.max(48, Number(camp.min_delay_sec) || 52)
            : Math.max(12, Number(camp.min_delay_sec) || 18);
          const maxSec = Math.max(
            minSec + 25,
            Number(camp.max_delay_sec) || (isEbookCamp ? 118 : 38)
          );

          const isCoffeeBreakTurn = (sentLast6h || 0) > 0 && (sentLast6h || 0) % 7 === 0;
          const requiredGapMs = isCoffeeBreakTurn
            ? deterministicRangeFromSeed(14 * 60_000, 22 * 60_000, `coffee:${lastSentRow.id}`)
            : deterministicRangeFromSeed(minSec * 1000, maxSec * 1000, `gap:${lastSentRow.id}`);

          if (nowMs - lastSentMs < requiredGapMs) {
            continue;
          }
        }
      }

      if (!camp.started_at) {
        await supabaseAdmin
          .from('izaque_whatsapp_outreach_campaigns')
          .update({ status: 'running', started_at: nowIso, updated_at: nowIso })
          .eq('id', camp.id);
      }

      // Busca lote de candidatos prontos na fila para selecionar o primeiro cujo PAÍS esteja em horário comercial humano (08:30–20:00 local)
      let { data: readyCandidates } = await supabaseAdmin
        .from('izaque_whatsapp_outreach_logs')
        .select('*')
        .eq('campaign_id', camp.id)
        .eq('status', 'queued')
        .lte('scheduled_for', nowIso)
        .order('scheduled_for', { ascending: true })
        .limit(120);

      // Se os primeiros itens da fila foram reagendados por cooldown (72h), o próximo contato virgem já pode entrar imediatamente
      // desde que o intervalo Anti-Ban (requiredGapMs) desde o último envio real já tenha sido cumprido!
      if (!readyCandidates || readyCandidates.length === 0) {
        const { data: freshCandidates } = await supabaseAdmin
          .from('izaque_whatsapp_outreach_logs')
          .select('*')
          .eq('campaign_id', camp.id)
          .eq('status', 'queued')
          .is('error_reason', null)
          .order('scheduled_for', { ascending: true })
          .limit(60);

        if (freshCandidates && freshCandidates.length > 0) {
          readyCandidates = freshCandidates;
        }
      }

      if (!readyCandidates || readyCandidates.length === 0) {
        const { count: remaining } = await supabaseAdmin
          .from('izaque_whatsapp_outreach_logs')
          .select('id', { count: 'exact', head: true })
          .eq('campaign_id', camp.id)
          .in('status', ['queued', 'sending']);

        if ((remaining || 0) === 0) {
          await refreshCampaignCounters(camp.id);
        }
        continue;
      }

      const startW = camp.window_start_hhmm || '08:30';
      const endW = camp.window_end_hhmm || '20:00';
      const eligibleCandidates = camp.respect_window
        ? readyCandidates.filter((item) =>
            isContactWithinLocalWindow(
              { jid: item.jid, phone_digits: item.phone_digits },
              startW,
              endW,
              now
            )
          )
        : readyCandidates;

      if (!eligibleCandidates || eligibleCandidates.length === 0) {
        // Todos os contatos prontos estão fora do horário diurno em seus respectivos países (ex: madrugada na Austrália ou no Brasil) -> aguarda sem perder ninguém!
        continue;
      }

      let sentOrAttemptedInThisTick = false;
      for (const targetItem of eligibleCandidates.slice(0, 25)) {
        const execRes = await executeSingleOutreachLogItem(targetItem, camp, safetyCfg, { bypassCooldown });

        // Se o contato apenas foi reagendado por cooldown (72h) ou pulado sem disparo na Evolution,
        // avança imediatamente para o próximo contato elegível no mesmo ciclo sem perder 20s!
        if (
          execRes.outcome === 'rescheduled_cooldown' ||
          execRes.outcome === 'skipped_opt_out' ||
          execRes.outcome === 'skipped_invalid_whatsapp' ||
          execRes.outcome === 'blocked_safety_lock'
        ) {
          continue;
        }

        // Disjuntor de 3 falhas consecutivas na mesma campanha -> pausa preventiva para inspeção
        if (execRes.outcome === 'failed') {
          const { data: recentAttempted } = await supabaseAdmin
            .from('izaque_whatsapp_outreach_logs')
            .select('status')
            .eq('campaign_id', camp.id)
            .neq('status', 'queued')
            .order('id', { ascending: false })
            .limit(3);

          if (
            recentAttempted &&
            recentAttempted.length === 3 &&
            recentAttempted.every((r) => r.status === 'failed')
          ) {
            await supabaseAdmin
              .from('izaque_whatsapp_outreach_campaigns')
              .update({ status: 'paused', updated_at: new Date().toISOString() })
              .eq('id', camp.id);
          }
        }

        sentOrAttemptedInThisTick = true;
        break;
      }

      await refreshCampaignCounters(camp.id);
      if (sentOrAttemptedInThisTick) {
        processedCount += 1;
        break; // Apenas 1 disparo real por ciclo para nunca gerar rajadas simultâneas na Meta
      }
    }

    return { processed: processedCount };
  } finally {
    isProcessingTick = false;
  }
}

export async function updateCampaignControlStatus(campaignId, action) {
  const nowIso = new Date().toISOString();
  if (action === 'pause') {
    await supabaseAdmin
      .from('izaque_whatsapp_outreach_campaigns')
      .update({ status: 'paused', updated_at: nowIso })
      .eq('id', campaignId);
  } else if (action === 'resume') {
    await supabaseAdmin
      .from('izaque_whatsapp_outreach_campaigns')
      .update({ status: 'running', updated_at: nowIso })
      .eq('id', campaignId);
    setImmediate(() => {
      processOutreachQueueTick().catch(() => {});
    });
  } else if (action === 'cancel') {
    await supabaseAdmin
      .from('izaque_whatsapp_outreach_campaigns')
      .update({ status: 'cancelled', completed_at: nowIso, updated_at: nowIso })
      .eq('id', campaignId);
    await supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .update({ status: 'cancelled', error_reason: 'Campanha cancelada pelo administrador.' })
      .eq('campaign_id', campaignId)
      .eq('status', 'queued');
  }
  return { success: true };
}

/**
 * Atualiza em tempo real os parâmetros do Piloto Automático no Servidor de uma campanha ativa ou pausada
 * (Limite Diário 24h, Intervalo min/max em segundos, Janela de horário e Status), sincronizando o teto global
 * caso o novo limite diário da campanha seja maior.
 */
export async function updateOutreachCampaignSettings(
  campaignId,
  { dailyLimit, minDelaySec, maxDelaySec, windowStartHhmm, windowEndHhmm, respectWindow, status } = {}
) {
  if (!campaignId) {
    throw new Error('ID da campanha é obrigatório.');
  }
  const nowIso = new Date().toISOString();
  const updates = { updated_at: nowIso };

  if (dailyLimit !== undefined) {
    const cleanDaily = Math.max(1, Math.min(250, Number(dailyLimit) || 30));
    updates.daily_limit = cleanDaily;

    // Se o usuário elevou o limite diário da campanha acima do teto global atual, sincroniza o teto global automaticamente
    const safetyCfg = await getOutreachSafetyConfig();
    if (cleanDaily > (safetyCfg.dailyLimit || 40)) {
      await supabaseAdmin
        .from('izaque_system_settings')
        .update({
          whatsapp_outreach_daily_limit: cleanDaily,
          updated_at: nowIso,
        })
        .eq('id', 'global');
      invalidateCache('system:settings');
    }
  }

  if (minDelaySec !== undefined) {
    updates.min_delay_sec = Math.max(15, Math.min(600, Number(minDelaySec) || 52));
  }
  if (maxDelaySec !== undefined) {
    const minVal = updates.min_delay_sec || 52;
    updates.max_delay_sec = Math.max(minVal + 10, Math.min(900, Number(maxDelaySec) || 118));
  }
  if (windowStartHhmm !== undefined && /^\d{2}:\d{2}$/.test(String(windowStartHhmm))) {
    updates.window_start_hhmm = String(windowStartHhmm);
  }
  if (windowEndHhmm !== undefined && /^\d{2}:\d{2}$/.test(String(windowEndHhmm))) {
    updates.window_end_hhmm = String(windowEndHhmm);
  }
  if (respectWindow !== undefined) {
    updates.respect_window = Boolean(respectWindow);
  }
  if (status && ['running', 'paused', 'scheduled'].includes(status)) {
    updates.status = status;
  }

  const { data: updatedCamp, error } = await supabaseAdmin
    .from('izaque_whatsapp_outreach_campaigns')
    .update(updates)
    .eq('id', campaignId)
    .select('*')
    .single();

  if (error) throw error;

  if (updatedCamp?.status === 'running') {
    setImmediate(() => {
      processOutreachQueueTick().catch(() => {});
    });
  }

  return { campaign: updatedCamp };
}

export async function getOutreachDashboardOverview({ search = '', filter = 'all', limit = 2500 } = {}) {
  const [safetyCfg, savedTemplates] = await Promise.all([
    getOutreachSafetyConfig(),
    getSavedOutreachTemplates(),
  ]);
  const since24hIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

  const buildContactsQuery = () => {
    let q = supabaseAdmin.from('izaque_whatsapp_contacts').select('*', { count: 'exact' });

    if (filter === 'registered') {
      q = q.eq('is_registered_user', true);
    } else if (filter === 'unregistered') {
      q = q.eq('is_registered_user', false);
    } else if (filter === 'valid_name') {
      q = q.eq('has_valid_name', true);
    } else if (filter === 'invalid_name') {
      q = q.eq('has_valid_name', false);
    } else if (filter === 'opt_out') {
      q = q.eq('opt_out', true);
    } else if (filter === 'sent') {
      q = q.gt('outreach_count', 0);
    } else if (filter === 'allowed_only' && safetyCfg.restrictedMode) {
      q = q.in('comparable_phone', safetyCfg.allowedComparableKeys);
    } else if (filter === 'international') {
      q = q.not('phone_digits', 'like', '55%');
    } else if (filter === 'brazil') {
      q = q.like('phone_digits', '55%');
    }

    if (search && search.trim()) {
      const term = search.trim().replace(/[%_]/g, '');
      const digitsOnly = term.replace(/\D/g, '');
      const digitsClause = digitsOnly.length >= 4 ? `,phone_digits.ilike.%${digitsOnly}%` : '';
      q = q.or(
        `custom_name.ilike.%${term}%,push_name.ilike.%${term}%,app_full_name.ilike.%${term}%,first_name_clean.ilike.%${term}%,phone_digits.ilike.%${term}%,app_email.ilike.%${term}%${digitsClause}`
      );
    }

    return q
      .order('is_registered_user', { ascending: false })
      .order('has_valid_name', { ascending: false })
      .order('updated_at', { ascending: false })
      .order('id', { ascending: true });
  };

  const [
    contactsRes,
    { count: totalContacts },
    { count: totalRegistered },
    { count: totalUnregistered },
    { count: totalValidName },
    { count: totalInvalidName },
    { count: totalInternational },
    { count: totalOptOut },
    { count: sentLast24h },
    campaignsRes,
    logsRes,
  ] = await Promise.all([
    fetchPaginatedSupabaseRows(buildContactsQuery, Math.min(5000, Number(limit) || 2500)),
    supabaseAdmin.from('izaque_whatsapp_contacts').select('id', { count: 'exact', head: true }),
    supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('id', { count: 'exact', head: true })
      .eq('is_registered_user', true),
    supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('id', { count: 'exact', head: true })
      .eq('is_registered_user', false),
    supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('id', { count: 'exact', head: true })
      .eq('has_valid_name', true),
    supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('id', { count: 'exact', head: true })
      .eq('has_valid_name', false),
    supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('id', { count: 'exact', head: true })
      .not('phone_digits', 'like', '55%'),
    supabaseAdmin
      .from('izaque_whatsapp_contacts')
      .select('id', { count: 'exact', head: true })
      .eq('opt_out', true),
    supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'sent')
      .gte('sent_at', since24hIso),
    supabaseAdmin
      .from('izaque_whatsapp_outreach_campaigns')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(25),
    supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(60),
  ]);

  const contactsList = (contactsRes.data || []).map((c) => {
    const phoneMeta = parseUniversalPhone(c.jid || c.phone_digits);
    const identity = resolveContactIdentity(c);
    return {
      ...c,
      display_name: identity.displayName || c.push_name || '',
      first_name_clean: identity.firstName || c.first_name_clean || null,
      has_valid_name: identity.hasValidName,
      is_custom_name: identity.isCustomEdited,
      formatted_phone: phoneMeta.displayFormatted || c.phone_digits,
      is_international: !phoneMeta.isBrazil,
      country_name: phoneMeta.country || (phoneMeta.isBrazil ? 'Brasil' : 'Internacional'),
      country_flag: phoneMeta.flag || (phoneMeta.isBrazil ? '🇧🇷' : '🌏'),
      is_allowed_by_safety_lock: isPhoneAllowedBySafetyLock(c.jid || c.phone_digits, safetyCfg),
    };
  });

  contactsList.sort((a, b) => {
    if (a.is_allowed_by_safety_lock !== b.is_allowed_by_safety_lock) {
      return a.is_allowed_by_safety_lock ? -1 : 1;
    }
    if (a.is_registered_user !== b.is_registered_user) {
      return a.is_registered_user ? -1 : 1;
    }
    if (a.has_valid_name !== b.has_valid_name) {
      return a.has_valid_name ? -1 : 1;
    }
    return 0;
  });

  const campaignsList = campaignsRes.data || [];
  const activeCamp =
    campaignsList.find((c) => c.status === 'running') ||
    campaignsList.find((c) => c.status === 'scheduled') ||
    campaignsList.find((c) => c.status === 'paused' && (c.total_targets || 0) > (c.sent_count || 0)) ||
    null;

  const since1hIso = new Date(Date.now() - 3600 * 1000).toISOString();
  const since6hIso = new Date(Date.now() - 6 * 3600 * 1000).toISOString();

  const [
    { count: sentLast1h },
    { count: sentLast6h },
    { data: lastSentRow },
    { count: activeCampSent24h },
    { count: activeCampQueuedCount },
  ] = await Promise.all([
    supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'sent')
      .gte('sent_at', since1hIso),
    supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'sent')
      .gte('sent_at', since6hIso),
    supabaseAdmin
      .from('izaque_whatsapp_outreach_logs')
      .select('id, recipient_name, phone_digits, sent_at')
      .eq('status', 'sent')
      .order('sent_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    activeCamp
      ? supabaseAdmin
          .from('izaque_whatsapp_outreach_logs')
          .select('id', { count: 'exact', head: true })
          .eq('campaign_id', activeCamp.id)
          .eq('status', 'sent')
          .gte('sent_at', since24hIso)
      : Promise.resolve({ count: 0 }),
    activeCamp
      ? supabaseAdmin
          .from('izaque_whatsapp_outreach_logs')
          .select('id', { count: 'exact', head: true })
          .eq('campaign_id', activeCamp.id)
          .eq('status', 'queued')
      : Promise.resolve({ count: 0 }),
  ]);

  let nextDispatchReason = 'idle';
  let nextDispatchAtIso = null;
  let effectiveCampDailyCap = activeCamp
    ? Math.min(safetyCfg.dailyLimit, Math.max(1, Number(activeCamp.daily_limit) || safetyCfg.dailyLimit))
    : safetyCfg.dailyLimit;

  if (activeCamp) {
    if (activeCamp.status === 'paused') {
      nextDispatchReason = 'paused';
    } else if ((activeCampSent24h || 0) >= effectiveCampDailyCap || (sentLast24h || 0) >= safetyCfg.dailyLimit) {
      nextDispatchReason = 'daily_limit_reached';
    } else if ((sentLast1h || 0) >= 10) {
      nextDispatchReason = 'hourly_cap_reached';
    } else if (lastSentRow?.sent_at) {
      const lastSentMs = new Date(lastSentRow.sent_at).getTime();
      const isEbookCamp = String(activeCamp.unregistered_image_url || '').includes('/ebooks/covers/');
      const minSec = isEbookCamp
        ? Math.max(48, Number(activeCamp.min_delay_sec) || 52)
        : Math.max(12, Number(activeCamp.min_delay_sec) || 18);
      const maxSec = Math.max(
        minSec + 25,
        Number(activeCamp.max_delay_sec) || (isEbookCamp ? 118 : 38)
      );
      const isCoffeeBreakTurn = (sentLast6h || 0) > 0 && (sentLast6h || 0) % 7 === 0;
      const requiredGapMs = isCoffeeBreakTurn
        ? deterministicRangeFromSeed(14 * 60_000, 22 * 60_000, `coffee:${lastSentRow.id}`)
        : deterministicRangeFromSeed(minSec * 1000, maxSec * 1000, `gap:${lastSentRow.id}`);
      const nextMs = lastSentMs + requiredGapMs;
      if (nextMs > Date.now()) {
        nextDispatchReason = isCoffeeBreakTurn ? 'coffee_break' : 'cadence_wait';
        nextDispatchAtIso = new Date(nextMs).toISOString();
      } else {
        nextDispatchReason = 'ready';
      }
    } else {
      nextDispatchReason = 'ready';
    }
  }

  const evoCfg = getEvoConfig();
  const evoConnected = await isEvolutionInstanceConnected();

  return {
    safety: safetyCfg,
    evolutionConnection: {
      connected: Boolean(evoConnected),
      instanceName: evoCfg.instanceName,
      managerUrl: `${evoCfg.baseUrl}/manager`,
    },
    serverAutopilot: {
      workerRunning: Boolean(outreachInterval),
      cycleIntervalSeconds: 20,
      sentLast1h: sentLast1h || 0,
      hourlyCap: 10,
      sentLast6h: sentLast6h || 0,
      sentLast24h: sentLast24h || 0,
      globalDailyLimit: safetyCfg.dailyLimit,
      lastSentAt: lastSentRow?.sent_at || null,
      lastSentRecipient: lastSentRow?.recipient_name || null,
      activeCampaign: activeCamp
        ? {
            ...activeCamp,
            queuedCount: activeCampQueuedCount || 0,
            campSentLast24h: activeCampSent24h || 0,
            effectiveDailyCap: effectiveCampDailyCap,
            nextDispatchReason,
            nextDispatchAtIso,
          }
        : null,
    },
    stats: {
      totalContacts: totalContacts || 0,
      totalRegistered: totalRegistered || 0,
      totalUnregistered: totalUnregistered || 0,
      totalValidName: totalValidName || 0,
      totalInvalidName: totalInvalidName || 0,
      totalInternational: totalInternational || 0,
      totalOptOut: totalOptOut || 0,
      sentLast24h: sentLast24h || 0,
      dailyLimit: safetyCfg.dailyLimit,
    },
    contacts: contactsList,
    filteredTotal: contactsRes.count || contactsList.length,
    campaigns: campaignsList,
    recentLogs: logsRes.data || [],
    templates: savedTemplates,
    defaultImageUrl: DEFAULT_ISAAC_IMAGE_URL,
    sampleUnregisteredText: buildUnregisteredInviteMessage(
      { push_name: 'Thiago', jid: 'sample' },
      savedTemplates.unregisteredTemplate,
      { forceIntl: false }
    ),
    sampleRegisteredText: await buildRegisteredPlansMessage(
      { app_full_name: 'Edson', jid: 'sample' },
      savedTemplates.registeredTemplate,
      { forceIntl: false }
    ),
    sampleIntlUnregisteredText: buildUnregisteredInviteMessage(
      { push_name: 'Thiago', jid: 'sample_intl' },
      savedTemplates.intlUnregisteredTemplate,
      { forceIntl: true }
    ),
    sampleIntlRegisteredText: await buildRegisteredPlansMessage(
      { app_full_name: 'Thiago', jid: 'sample_intl' },
      savedTemplates.intlRegisteredTemplate,
      { forceIntl: true }
    ),
  };
}

export function startEvolutionOutreachScheduler() {
  if (outreachInterval) return;
  console.log('🛡️ [Evolution Outreach Scheduler] Motor de fila controlada Anti-Ban iniciado (ciclo 20s).');

  outreachInterval = setInterval(() => {
    processOutreachQueueTick().catch((err) => {
      console.error('⚠️ [Evolution Outreach Scheduler] Erro no ciclo:', err.message);
    });
  }, 20_000);

  if (typeof outreachInterval.unref === 'function') {
    outreachInterval.unref();
  }
}

