/**
 * Cliente de API para o Backend Hermes (Orquestrador ISAAC)
 * Nenhuma chave de API de LLM fica exposta no Frontend.
 */

import { supabase } from './supabase';
import { authFetch, BACKEND_URL } from './authFetch';
import { formatBrazilTime, formatBrazilDate, sortChatMessagesChronologically } from '../utils/dateTimeBrazil';

/**
 * Remove formatações Markdown, emojis, URLs e caracteres que quebram o fluxo da fala.
 * Otimizado para entonação calma e meditativa da plataforma.
 */
export function cleanTextForSpeech(text) {
  if (!text) return '';

  return text
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`.*?`/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#~>]/g, '')
    .replace(/^\s*[-•*]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1FA70}-\u{1FAFF}]/gu, '')
    .replace(/\r\n/g, ' ')
    .replace(/\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\.{3,}/g, '... ')
    .trim();
}

/**
 * Calcula o hash SHA-256 do texto para verificação de cache no Supabase Storage
 */
export async function getCleanTextAndHash(text, voiceName = 'Charon') {
  const clean = cleanTextForSpeech(text);
  if (!clean) return { cleanText: '', fileName: '' };
  try {
    const normalizedVoice = (voiceName || 'Charon').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (typeof window !== 'undefined' && window.crypto?.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(`${normalizedVoice}_${clean}`);
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
      const fileName = `voice_${normalizedVoice}_${hashHex.slice(0, 24)}.wav`;
      return { cleanText: clean, fileName };
    }
    return { cleanText: clean, fileName: '' };
  } catch {
    return { cleanText: clean, fileName: '' };
  }
}

/**
 * Converte resposta da API para JSON com validação segura de Content-Type.
 * Evita que páginas HTML de servidores estáticos quebrem a aplicação com "Unexpected token <".
 */
async function safeParseJson(response) {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const textSnippet = await response.text().catch(() => '');
    if (textSnippet.includes('<!doctype') || textSnippet.includes('<html')) {
      throw new Error(
        `O servidor web estático respondeu com HTML (index.html). O Backend Hermes Node.js precisa estar rodando ou configurado em VITE_BACKEND_URL.`
      );
    }
    throw new Error(`Resposta não-JSON recebida da API (status ${response.status})`);
  }
  return await response.json();
}

/**
 * Envia uma mensagem para o Backend Hermes processar com RAG e Gemini
 * @param {object} params
 * @param {string} params.message Texto enviado pelo usuário
 * @param {string} params.userId ID único do usuário autenticado no Supabase
 * @param {string} [params.agentId] ID do agente/mentor selecionado (opcional)
 * @param {Array} [params.history] Histórico recente da conversa
 * @returns {Promise<{reply: string, memoriesUsed: Array, timestamp: string}>}
 */
export async function sendChatMessage({ message, userId, agentId, history = [], sessionId, guidedConversationId }) {
  try {
    const response = await authFetch(`${BACKEND_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message,
        userId,
        agentId,
        sessionId,
        guidedConversationId,
        history: (Array.isArray(history) ? history : []).slice(-16).map((item) => ({
          role: item.role,
          content: item.content,
        })),
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Erro na requisição: status ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Erro na comunicação com o Backend Hermes:', error);
    throw error;
  }
}

/**
 * Envia mensagem com Streaming SSE token a token (POST /api/chat/stream) e fallback automático para JSON padrão
 */
export async function sendChatMessageStream(
  { message, userId, agentId, history = [], sessionId, guidedConversationId },
  { onMeta, onDelta, onDone } = {}
) {
  const cleanHistory = (Array.isArray(history) ? history : []).slice(-16).map((item) => ({
    role: item.role,
    content: item.content,
  }));

  let receivedAnyDelta = false;

  try {
    const response = await authFetch(`${BACKEND_URL}/api/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        message,
        userId,
        agentId,
        sessionId,
        guidedConversationId,
        history: cleanHistory,
      }),
    });

    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !response.body || !contentType.includes('text/event-stream')) {
      throw new Error(`SSE indisponível (${response.status})`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let finalPayload = null;
    let accumulatedReply = '';
    let latestMeta = {};

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split('\n\n');
      buffer = events.pop() || '';

      for (const rawEvt of events) {
        const lines = rawEvt.split('\n');
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          let evt;
          try {
            evt = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          if (evt.type === 'meta') {
            latestMeta = evt;
            onMeta?.(evt);
          } else if (evt.type === 'delta' && evt.text) {
            receivedAnyDelta = true;
            accumulatedReply += evt.text;
            onDelta?.(evt.text, accumulatedReply);
          } else if (evt.type === 'done') {
            finalPayload = evt;
          } else if (evt.type === 'error') {
            throw new Error(evt.error || 'Erro no streaming SSE.');
          }
        }
      }
    }

    const result = finalPayload || {
      ...latestMeta,
      reply: accumulatedReply,
      timestamp: new Date().toISOString(),
    };

    if (!result.reply && !receivedAnyDelta) {
      throw new Error('Stream encerrado sem tokens.');
    }

    onDone?.(result);
    return result;
  } catch (streamErr) {
    if (receivedAnyDelta) {
      throw streamErr;
    }
    console.warn('⚠️ [Chat SSE Fallback] Usando modo JSON padrão:', streamErr.message);
    const fallbackRes = await sendChatMessage({
      message,
      userId,
      agentId,
      history: cleanHistory,
      sessionId,
      guidedConversationId,
    });
    onMeta?.(fallbackRes);
    if (fallbackRes?.reply) {
      onDelta?.(fallbackRes.reply, fallbackRes.reply);
    }
    onDone?.(fallbackRes);
    return fallbackRes;
  }
}

/**
 * Verifica o status de saúde do Backend
 */
export async function checkBackendHealth() {
  try {
    const res = await authFetch(`${BACKEND_URL}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Busca todos os agentes especialistas ativos para o seletor do chat
 */
export async function fetchActiveAgents() {
  // 1. Tenta via Backend Hermes
  try {
    const res = await authFetch(`${BACKEND_URL}/api/agents`);
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) return data;
      }
    }
  } catch {}

  // 2. Fallback direto ao Supabase (garante que os agentes carreguem 100% mesmo com backend offline)
  try {
    const { data, error } = await supabase
      .from('izaque_agents')
      .select('id, name, slug, type, temperature, system_prompt, is_active, starter_questions')
      .eq('is_active', true)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.warn('⚠️ Falha ao buscar especialistas no Supabase:', error?.message);
    return [];
  }
}

/**
 * Envia um áudio de voz para transcrição e processamento com RAG no Backend Hermes
 * @param {object} params
 * @param {string} params.audioBase64 Áudio gravado em base64
 * @param {string} [params.mimeType] Tipo MIME (ex: audio/webm, audio/wav)
 * @param {string} params.userId ID único do usuário autenticado no Supabase
 * @param {string} [params.agentId] ID do mentor especialista (ou 'auto')
 * @param {number} [params.durationSeconds] Duração do áudio gravado em segundos
 * @param {Array} [params.history] Histórico recente da conversa
 * @param {string} [params.sessionId] ID da sessão de conversa
 * @returns {Promise<{transcription: string, reply: string, agentUsed: object, memoriesUsed: Array, knowledgeUsed: Array, timestamp: string}>}
 */
function blobToBase64Data(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const commaIdx = raw.indexOf(',');
      resolve(commaIdx !== -1 ? raw.slice(commaIdx + 1) : raw);
    };
    reader.onerror = () => reject(new Error('Falha ao converter áudio gravado.'));
    reader.readAsDataURL(blob);
  });
}

export async function sendAudioChatMessage({
  audioBlob = null,
  audioBase64 = null,
  mimeType = 'audio/webm',
  userId,
  agentId,
  durationSeconds,
  history = [],
  sessionId,
  guidedConversationId,
}) {
  const cleanHistory = (Array.isArray(history) ? history : []).slice(-16).map((item) => ({
    role: item.role,
    content: item.content,
  }));

  if (audioBlob instanceof Blob && audioBlob.size === 0) {
    throw new Error('O áudio gravado ficou vazio. Verifique a permissão do microfone e tente novamente.');
  }

  try {
    let response;
    if (audioBlob instanceof Blob) {
      const formData = new FormData();
      const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('aac') ? 'aac' : 'webm';
      formData.append('audio', audioBlob, `reflexao.${ext}`);
      formData.append('mimeType', mimeType);
      formData.append('userId', userId || '');
      if (agentId) formData.append('agentId', agentId);
      if (durationSeconds != null) formData.append('durationSeconds', String(durationSeconds));
      if (sessionId) formData.append('sessionId', sessionId);
      if (guidedConversationId) formData.append('guidedConversationId', guidedConversationId);
      formData.append('history', JSON.stringify(cleanHistory));

      response = await authFetch(`${BACKEND_URL}/api/chat/audio`, {
        method: 'POST',
        body: formData,
      });

      if (response.status === 400 || response.status === 415) {
        const b64 = await blobToBase64Data(audioBlob);
        if (b64) {
          response = await authFetch(`${BACKEND_URL}/api/chat/audio`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              audioBase64: b64,
              mimeType,
              userId,
              agentId,
              durationSeconds,
              sessionId,
              guidedConversationId,
              history: cleanHistory,
            }),
          });
        }
      }
    } else {
      response = await authFetch(`${BACKEND_URL}/api/chat/audio`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          userId,
          agentId,
          durationSeconds,
          sessionId,
          guidedConversationId,
          history: cleanHistory,
        }),
      });
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const baseMsg = errorData.error || `Erro ao processar áudio: status ${response.status}`;
      const detailMsg = errorData.details ? String(errorData.details).trim() : '';
      const fullMsg =
        detailMsg && !baseMsg.includes(detailMsg)
          ? `${baseMsg} (${detailMsg.slice(0, 180)})`
          : baseMsg;
      throw new Error(fullMsg);
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Erro ao enviar mensagem de áudio:', error);
    throw error;
  }
}

/**
 * Solicita ao Backend Hermes a sintetização ou resgate do cache de áudio da reflexão.
 * Se o backend estiver offline ou retornar 404 (ex: em hospedagem estática/VPS sem proxy),
 * busca diretamente no cache do Supabase Storage ou ativa a Web Speech API nativa.
 * @param {object} params
 * @param {string} params.text Texto da reflexão
 * @param {string} [params.voiceName] Nome da voz (Charon, Aoede, Kore, etc.)
 * @returns {Promise<{audioUrl: string|null, fromCache: boolean, cleanedText: string, useSpeechSynthesis: boolean, voiceName?: string}>}
 */
// Cache rápido de Blobs de áudio em RAM no navegador (reprodução instantânea < 1ms ao repetir ou após pré-aquecimento)
const clientVoiceBlobCache = new Map();

export function clearClientVoiceCache() {
  for (const url of clientVoiceBlobCache.values()) {
    try {
      if (typeof url === 'string' && url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    } catch {}
  }
  clientVoiceBlobCache.clear();
}

function base64ToBlobUrl(base64, mimeType = 'audio/wav') {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

/**
 * Solicita ao Backend Hermes a sintetização ou resgate do cache de áudio da reflexão.
 * Converte audioBase64 diretamente para Blob URL em memória (sem segundo download e imune a falhas de bucket).
 * @param {object} params
 * @param {string} params.text Texto da reflexão
 * @param {string} [params.voiceName] Nome da voz (Aoede, Charon, Kore, etc.)
 * @param {boolean} [params.isPreview] Se true, permite testar voz candidata antes de salvar
 * @returns {Promise<{audioUrl: string|null, fromCache: boolean, cleanedText: string, useSpeechSynthesis: boolean, voiceName?: string}>}
 */
export async function fetchVoiceAudio({ text, messageId, voiceName = 'Aoede', isPreview = false }) {
  const { cleanText, fileName } = await getCleanTextAndHash(text, voiceName);
  if (!cleanText) {
    throw new Error('Texto não possui caracteres válidos para leitura.');
  }

  const normalizedMemVoice = String(voiceName || 'Aoede').trim().toLowerCase();
  const memKey = `${normalizedMemVoice}_${cleanText}`;
  const cachedBlobUrl = clientVoiceBlobCache.get(memKey);
  if (cachedBlobUrl) {
    return {
      audioUrl: cachedBlobUrl,
      fromCache: true,
      cleanedText: cleanText,
      useSpeechSynthesis: false,
      voiceName,
    };
  }

  // 1. Sintetiza ou busca do cache RAM/Storage via Backend Hermes
  try {
    const response = await authFetch(`${BACKEND_URL}/api/voice`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: cleanText, messageId, voiceName, isPreview }),
    });

    if (response.ok) {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await response.json();
        if (data?.audioBase64) {
          const blobUrl = base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
          if (!data.isFallback) {
            if (clientVoiceBlobCache.size >= 80) {
              const oldestKey = clientVoiceBlobCache.keys().next().value;
              if (oldestKey) {
                URL.revokeObjectURL(clientVoiceBlobCache.get(oldestKey));
                clientVoiceBlobCache.delete(oldestKey);
              }
            }
            clientVoiceBlobCache.set(memKey, blobUrl);
          }
          return {
            audioUrl: blobUrl,
            fromCache: Boolean(data.fromCache),
            cleanedText: cleanText,
            useSpeechSynthesis: false,
            voiceName: data.voiceName || voiceName,
          };
        }
        if (data?.audioUrl) {
          return {
            audioUrl: data.audioUrl,
            fromCache: Boolean(data.fromCache),
            cleanedText: cleanText,
            useSpeechSynthesis: false,
            voiceName: data.voiceName || voiceName,
          };
        }
      }
    }
  } catch (backendErr) {
    console.warn('⚠️ [Voice] Backend /api/voice indisponível, buscando alternativas:', backendErr?.message);
  }

  // 2. FALLBACK: Síntese nativa do navegador (Web Speech API pt-BR)
  return {
    audioUrl: null,
    fromCache: false,
    cleanedText: cleanText,
    useSpeechSynthesis: true,
  };
}

/**
 * Gera e baixa o arquivo completo de áudio da reflexão (MP3 pronto para WhatsApp)
 * @param {{ text: string, voiceName?: string }} payload
 * @returns {Promise<{ blob: Blob, ext: string }>}
 */
export async function downloadVoiceAudioBlob({ text, voiceName = 'Aoede' }) {
  const cleanText = cleanTextForSpeech(text);
  if (!cleanText) {
    throw new Error('Texto sem conteúdo válido para gerar áudio.');
  }

  const res = await authFetch(`${BACKEND_URL}/api/voice/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voiceName }),
  });

  if (!res.ok) {
    const errPayload = await res.json().catch(() => ({}));
    throw new Error(errPayload.error || `Falha ao baixar áudio (status ${res.status}).`);
  }

  const contentType = String(res.headers.get('content-type') || 'audio/mpeg').toLowerCase();
  const ext = contentType.includes('wav') ? 'wav' : 'mp3';
  const blob = await res.blob();
  if (!blob || blob.size < 100) {
    throw new Error('O arquivo de áudio retornado está vazio.');
  }
  return { blob, ext };
}

/**
 * Busca o histórico de conversas do usuário no Supabase (filtrado opcionalmente por sessão)
 * @param {string} userId ID único do usuário
 * @param {string} [sessionId] ID da sessão específica
 * @returns {Promise<Array<{id: string, sessionId?: string, role: string, content: string, isVoice: boolean, durationSeconds: number, timestamp: string}>>}
 */
export async function fetchChatHistory(userId, sessionId = null, { throwOnError = false } = {}) {
  if (!userId) return [];

  let lastError = null;

  // 1. Tenta buscar via Backend Hermes
  try {
    const url = sessionId
      ? `${BACKEND_URL}/api/chat/history/${userId}?sessionId=${sessionId}`
      : `${BACKEND_URL}/api/chat/history/${userId}`;
    const response = await authFetch(url);
    if (response.ok) {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await response.json();
        if (Array.isArray(data)) {
          return sortChatMessagesChronologically(data).map((msg) => ({
            ...msg,
            timestamp: msg.created_at ? formatBrazilTime(msg.created_at) : msg.timestamp,
            date: msg.created_at ? formatBrazilDate(msg.created_at) : msg.date,
          }));
        }
      }
    } else {
      lastError = new Error(`Falha ao carregar histórico (HTTP ${response.status}).`);
    }
  } catch (err) {
    lastError = err;
  }

  // 2. FALLBACK DIRETO AO BANCO SUPABASE: Garante que as mensagens do usuário
  // carreguem 100% diretamente da nuvem, mesmo sem o backend Node ativo na VPS!
  const mapSupabaseMessages = (messages) =>
    sortChatMessagesChronologically(messages || []).map((msg) => ({
      id: msg.id,
      sessionId: msg.session_id,
      role: msg.role === 'assistant' ? 'guide' : 'user',
      content: msg.content,
      isVoice: Boolean(msg.is_audio),
      durationSeconds: msg.audio_duration_seconds || 0,
      timestamp: formatBrazilTime(msg.created_at),
      date: formatBrazilDate(msg.created_at),
      created_at: msg.created_at,
      agentUsed: msg.izaque_agents ? {
        id: msg.izaque_agents.id,
        name: msg.izaque_agents.name,
        slug: msg.izaque_agents.slug,
        type: msg.izaque_agents.type,
      } : null,
    }));

  try {
    let query = supabase
      .from('izaque_messages')
      .select('id, session_id, role, content, is_audio, audio_duration_seconds, created_at, izaque_agents(id, name, slug, type)')
      .eq('user_id', userId);

    if (sessionId) {
      query = query.eq('session_id', sessionId);
    }

    const { data: messages, error } = await query
      .order('created_at', { ascending: false })
      .limit(200);

    if (!error) {
      return mapSupabaseMessages(messages);
    }
    lastError = error;

    // Fallback secundário sem o join de izaque_agents caso o relacionamento esteja restrito
    let simpleQuery = supabase
      .from('izaque_messages')
      .select('id, session_id, role, content, is_audio, audio_duration_seconds, created_at')
      .eq('user_id', userId);

    if (sessionId) {
      simpleQuery = simpleQuery.eq('session_id', sessionId);
    }

    const { data: simpleMsgs, error: simpleError } = await simpleQuery
      .order('created_at', { ascending: false })
      .limit(200);

    if (!simpleError) {
      return mapSupabaseMessages(simpleMsgs);
    }

    lastError = simpleError;
    console.warn('⚠️ Erro ao consultar Supabase izaque_messages:', simpleError.message);
  } catch (err) {
    lastError = err;
    console.warn('⚠️ Falha ao buscar histórico persistido do Supabase:', err?.message);
  }

  if (throwOnError && lastError) {
    throw lastError;
  }
  return [];
}

/**
 * Limpa o histórico de conversas do usuário (ou de uma sessão específica)
 * @param {string} userId ID único do usuário
 * @param {string} [sessionId] ID da sessão
 */
export async function clearChatHistory(userId, sessionId = null) {
  try {
    if (!userId) return;
    const url = sessionId
      ? `${BACKEND_URL}/api/chat/history/${userId}?sessionId=${sessionId}`
      : `${BACKEND_URL}/api/chat/history/${userId}`;
    const response = await authFetch(url, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Falha ao limpar histórico');
    return await response.json();
  } catch (error) {
    console.error('❌ Erro ao limpar histórico:', error);
    throw error;
  }
}

/**
 * Busca todas as sessões de conversa do usuário
 * @param {string} userId
 */
export async function fetchUserSessions(userId, { throwOnError = false } = {}) {
  if (!userId) return [];

  let lastError = null;

  try {
    const res = await authFetch(`${BACKEND_URL}/api/chat/sessions/${userId}`);
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data)) return data;
      }
    } else {
      lastError = new Error(`Falha ao carregar sessões (HTTP ${res.status}).`);
    }
  } catch (err) {
    lastError = err;
  }

  // Fallback direto ao Supabase
  try {
    const { data, error } = await supabase
      .from('izaque_chat_sessions')
      .select('id, user_id, title, guided_conversation_id, created_at, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (!error && Array.isArray(data)) return data;
    if (error) lastError = error;
  } catch (err) {
    lastError = err;
  }

  if (throwOnError && lastError) {
    throw lastError;
  }
  return [];
}

/**
 * Cria uma nova sessão de conversa vazia
 * @param {string} userId
 * @param {string} [title]
 * @param {string} [guidedConversationId]
 */
export async function createUserSession(userId, title = 'Nova Reflexão', guidedConversationId = null) {
  if (!userId) return null;

  try {
    const res = await authFetch(`${BACKEND_URL}/api/chat/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, title, guidedConversationId }),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {}

  // Fallback Supabase
  try {
    const { data, error } = await supabase
      .from('izaque_chat_sessions')
      .insert({
        user_id: userId,
        title,
        guided_conversation_id: guidedConversationId || null,
      })
      .select()
      .single();
    if (!error) return data;
  } catch {}

  return null;
}

/**
 * Renomeia o título de uma sessão
 * @param {string} sessionId
 * @param {string} title
 */
export async function updateUserSession(sessionId, title) {
  if (!sessionId || !title) return null;

  try {
    const res = await authFetch(`${BACKEND_URL}/api/chat/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {}

  // Fallback Supabase
  try {
    const { data, error } = await supabase
      .from('izaque_chat_sessions')
      .update({ title, updated_at: new Date().toISOString() })
      .eq('id', sessionId)
      .select()
      .single();
    if (!error) return data;
  } catch {}

  return null;
}

/**
 * Remove uma sessão de conversa e suas mensagens
 * @param {string} sessionId
 */
export async function deleteUserSession(sessionId) {
  if (!sessionId) return false;

  try {
    const res = await authFetch(`${BACKEND_URL}/api/chat/sessions/${sessionId}`, {
      method: 'DELETE',
    });
    if (res.ok) return true;
  } catch {}

  // Fallback Supabase
  try {
    const { error } = await supabase
      .from('izaque_chat_sessions')
      .delete()
      .eq('id', sessionId);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Atualiza os dados de perfil do usuário (nome, telefone/WhatsApp, foto/avatar)
 * @param {string} userId
 * @param {{full_name?: string, phone?: string, avatar_url?: string}} profileData
 */
export async function updateUserProfile(userId, profileData) {
  try {
    const response = await authFetch(`${BACKEND_URL}/api/profile/${userId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profileData),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || 'Falha ao atualizar dados de perfil');
    }

    return await response.json();
  } catch (error) {
    console.error('❌ Erro ao atualizar perfil via API:', error);
    throw error;
  }
}

/**
 * Upload de foto de perfil/avatar para o Supabase Storage (bucket avatars)
 * @param {string} userId
 * @param {File} file
 * @returns {Promise<string>} URL pública da foto
 */
export async function uploadUserAvatar(userId, file) {
  try {
    const fileExt = file.name.split('.').pop();
    const fileName = `${userId}_${Date.now()}.${fileExt}`;

    // Usa o import estático do topo do arquivo (evita aviso de chunk conflitante no Vite)
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(fileName, file, {
        cacheControl: '3600',
        upsert: true,
      });

    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage
      .from('avatars')
      .getPublicUrl(fileName);

    return publicUrlData.publicUrl;
  } catch (error) {
    console.error('❌ Erro ao fazer upload de foto de perfil:', error);
    throw error;
  }
}

/**
 * Upload de foto do idealizador para o Supabase Storage (bucket avatars)
 * @param {File} file
 * @returns {Promise<string>} URL pública da foto
 */
export async function uploadCreatorPhoto(file) {
  try {
    const fileExt = file.name.split('.').pop();
    const fileName = `creator_${Date.now()}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(fileName, file, {
        cacheControl: '3600',
        upsert: true,
      });

    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage
      .from('avatars')
      .getPublicUrl(fileName);

    return publicUrlData.publicUrl;
  } catch (error) {
    console.error('❌ Erro ao fazer upload de foto do idealizador:', error);
    throw error;
  }
}

/**
 * Solicita o envio do e-mail de recuperação de senha via suporte@lynxems.com.br
 * @param {string} email
 * @returns {Promise<{message: string, sentTo?: string}>}
 */
export async function requestPasswordReset(email) {
  try {
    const response = await authFetch(`${BACKEND_URL}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim() }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || 'Erro ao processar recuperação de senha.');
    }

    return data;
  } catch (error) {
    console.error('❌ Erro ao solicitar recuperação de senha:', error);
    throw error;
  }
}

/**
 * Busca planos ativos disponíveis para o cliente
 */
export async function fetchPublicPlans() {
  try {
    const res = await authFetch(`${BACKEND_URL}/api/plans`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) return data;
    }
  } catch {}

  // Fallback direto ao Supabase
  const { data, error } = await supabase
    .from('izaque_plans')
    .select('*')
    .eq('is_active', true)
    .order('price', { ascending: true });

  if (error) throw error;
  return data || [];
}

/**
 * Cria um pedido de assinatura PIX
 */
export async function createPixOrder({ planId, userId, userEmail, userName }) {
  const res = await authFetch(`${BACKEND_URL}/api/subscription/pix-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ planId, userId, userEmail, userName }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao processar pedido PIX.');
  }

  return data;
}

/**
 * Envia sugestão, reclamação ou pedido de suporte do assinante
 */
export async function sendSubscriberFeedback({ userId, userEmail, userName, type, subject, message }) {
  const res = await authFetch(`${BACKEND_URL}/api/subscription/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, userEmail, userName, type, subject, message }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao enviar mensagem ao suporte.');
  }

  return data;
}

/**
 * Consulta dados e status de assinatura do usuário
 */
export async function fetchUserSubscriptionStatus(userId) {
  try {
    const res = await authFetch(`${BACKEND_URL}/api/subscription/status/${userId}`);
    if (res.ok) return await res.json();
  } catch {}

  const { data: profile } = await supabase
    .from('izaque_profiles')
    .select('id, plan_id, is_active, plan_status, plan_activated_at, plan_expires_at')
    .eq('id', userId)
    .single();

  return { profile, latestOrder: null };
}

const CREATOR_LOCAL_CACHE_KEY = 'isaac_creator_cache_v1';

export function getInitialCachedCreator() {
  if (typeof window === 'undefined') return null;
  if (window.__ISAAC_CREATOR__ && typeof window.__ISAAC_CREATOR__ === 'object') {
    try {
      localStorage.setItem(CREATOR_LOCAL_CACHE_KEY, JSON.stringify(window.__ISAAC_CREATOR__));
    } catch {}
    return window.__ISAAC_CREATOR__;
  }
  try {
    const raw = localStorage.getItem(CREATOR_LOCAL_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return null;
}

function persistCreatorCache(data) {
  if (!data || typeof data !== 'object' || typeof window === 'undefined') return;
  window.__ISAAC_CREATOR__ = data;
  try {
    localStorage.setItem(CREATOR_LOCAL_CACHE_KEY, JSON.stringify(data));
  } catch {}
}

/**
 * Consulta dados públicos do Idealizador para a Landing Page
 */
export async function fetchPublicCreator() {
  try {
    const res = await authFetch(`${BACKEND_URL}/api/creator`);
    if (res.ok) {
      const json = await res.json();
      if (json && Object.keys(json).length > 0) {
        persistCreatorCache(json);
        return json;
      }
    }
  } catch (err) {
    console.warn('Aviso ao buscar dados do idealizador:', err);
  }

  const { data } = await supabase
    .from('izaque_creator')
    .select('name, title, bio, story, quote, image_url, social_instagram, social_linkedin, social_whatsapp, is_visible')
    .eq('id', 'main')
    .maybeSingle();

  if (data) {
    persistCreatorCache(data);
  }
  return data;
}

/**
 * Consulta dados completos do Idealizador para o Painel Admin
 */
export async function fetchAdminCreator() {
  const res = await authFetch(`${BACKEND_URL}/api/admin/creator`);
  if (!res.ok) throw new Error('Falha ao carregar perfil do idealizador.');
  return await res.json();
}

/**
 * Atualiza dados do Idealizador pelo Super Admin
 */
export async function updateAdminCreator(creatorData) {
  const res = await authFetch(`${BACKEND_URL}/api/admin/creator`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(creatorData),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao salvar dados do idealizador.');
  }

  if (data?.creator) {
    persistCreatorCache(data.creator);
  }
  return data;
}

/**
 * Consulta conversas direcionadas ativas para os usuários do sistema
 */
export async function fetchPublicGuidedConversations() {
  try {
    const res = await authFetch(`${BACKEND_URL}/api/guided-conversations`);
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) return await res.json();
    }
  } catch (err) {
    console.warn('Aviso ao buscar conversas direcionadas via backend:', err);
  }

  // Fallback Supabase
  try {
    const { data, error } = await supabase
      .from('izaque_guided_conversations')
      .select('*')
      .eq('is_active', true)
      .order('order_index', { ascending: true })
      .order('created_at', { ascending: false });

    if (!error && data) return data;
  } catch (err) {
    console.error('Erro no fallback de conversas direcionadas Supabase:', err);
  }

  return [];
}

/**
 * Notificações e Comunicados recebidos pelo Usuário (In-App)
 */
export async function fetchUserNotifications(userId) {
  if (!userId) return [];
  try {
    const res = await authFetch(`${BACKEND_URL}/api/user/notifications/${userId}`);
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) return await res.json();
    }
  } catch (err) {
    console.warn('Aviso ao buscar notificações via backend:', err);
  }

  // Fallback Supabase
  try {
    const { data, error } = await supabase
      .from('izaque_user_notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30);

    if (!error && data) return data;
  } catch (err) {
    console.error('Erro no fallback de notificações Supabase:', err);
  }

  return [];
}

export async function markNotificationAsRead(notificationId) {
  if (!notificationId) return null;
  try {
    const res = await authFetch(`${BACKEND_URL}/api/user/notifications/${notificationId}/read`, {
      method: 'PATCH',
    });
    if (res.ok) return await res.json();
  } catch {}

  const { data } = await supabase
    .from('izaque_user_notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .select()
    .single();

  return data;
}

export async function markAllNotificationsAsRead(userId) {
  if (!userId) return null;
  try {
    const res = await authFetch(`${BACKEND_URL}/api/user/notifications/read-all/${userId}`, {
      method: 'PATCH',
    });
    if (res.ok) return true;
  } catch {}

  await supabase
    .from('izaque_user_notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('is_read', false);

  return true;
}

/**
 * Assinatura Asaas — Plano ISAAC no WhatsApp (R$ 14,99/mês)
 * (O Plano Gratuito é 100% livre no App e nunca chama o Asaas)
 */
export async function createAsaasWhatsappCheckout({ cpfCnpj, phone }) {
  const res = await authFetch(`${BACKEND_URL}/api/subscriptions/asaas/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cpfCnpj, phone }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Não foi possível gerar a cobrança no Asaas.');
  }
  return data;
}

export async function fetchAsaasWhatsappPlanStatus() {
  const res = await authFetch(`${BACKEND_URL}/api/subscriptions/asaas/status`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Não foi possível consultar o status da assinatura.');
  }
  return data;
}

export async function cancelAsaasWhatsappSubscription() {
  const res = await authFetch(`${BACKEND_URL}/api/subscriptions/asaas/cancel`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Não foi possível cancelar a assinatura.');
  }
  return data;
}


