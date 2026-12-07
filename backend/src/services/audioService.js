import { genAI, CHAT_MODEL, FALLBACK_CHAT_MODELS } from '../config/gemini.js';

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
]);

function normalizeAudioMimeType(rawMime = 'audio/webm') {
  const cleaned = String(rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME_TYPES.has(cleaned)) return cleaned;
  if (cleaned === 'audio/m4a' || cleaned === 'audio/x-m4a') return 'audio/mp4';
  if (cleaned === 'audio/mp3') return 'audio/mpeg';
  return 'audio/webm';
}

/**
 * Transcreve um áudio enviado pelo usuário usando a capacidade multimodal do Gemini
 * @param {string} audioBase64 Dados do áudio em base64
 * @param {string} mimeType Tipo MIME do áudio (ex: 'audio/webm', 'audio/mp4', 'audio/wav')
 * @returns {Promise<string>} Texto transcrito
 */
export async function transcribeAudioWithGemini(audioBase64, mimeType = 'audio/webm') {
  const modelsToTry = ['gemini-3.5-flash-lite', CHAT_MODEL, ...(FALLBACK_CHAT_MODELS || [])].filter(
    (m, i, arr) => Boolean(m) && arr.indexOf(m) === i
  );
  let lastError;

  const audioPart = {
    inlineData: {
      data: audioBase64,
      mimeType: normalizeAudioMimeType(mimeType),
    },
  };

  const prompt = `
Você é o transcritor de áudio do sistema "ISAAC".
Sua função é ouvir atentamente este áudio em português e transcrever com máxima precisão palavra por palavra o desabafo ou pergunta do usuário.

REGRAS:
- Retorne EXCLUSIVAMENTE o texto transcrito.
- Não adicione introduções, explicações, comentários ou aspas (ex: NUNCA diga "Aqui está a transcrição:").
- Se o áudio for inaudível ou não contiver fala humana perceptível, retorne apenas: "[Áudio inaudível]".
`;

  for (const modelCandidate of modelsToTry) {
    let timerId = null;
    try {
      const model = genAI.getGenerativeModel({
        model: modelCandidate,
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 1024,
        },
      });

      const timeoutPromise = new Promise((_, reject) => {
        timerId = setTimeout(
          () => reject(new Error(`Timeout após 22s na transcrição (${modelCandidate})`)),
          22_000
        );
      });

      const result = await Promise.race([
        model.generateContent([prompt, audioPart]),
        timeoutPromise,
      ]);
      const transcription = result.response.text().trim();

      console.log(`🎙️ [Audio Transcription] Transcrição concluída com ${modelCandidate} (${transcription.length} caracteres): "${transcription.slice(0, 60)}..."`);
      return transcription;
    } catch (error) {
      lastError = error;
      console.warn(`⚠️ [Audio Fallback] Modelo ${modelCandidate} falhou (${error?.message || error}), tentando alternativa...`);
      continue;
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }

  throw new Error(`Falha ao transcrever áudio: ${lastError?.message || 'Erro desconhecido'}`);
}
