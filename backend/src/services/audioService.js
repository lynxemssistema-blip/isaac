import { spawn } from 'child_process';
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
 * Converte áudios de navegadores (webm/opus, mp4/aac, ogg, wav) para MP3 mono 16kHz 24kbps via FFmpeg
 * (~10x menor que WAV PCM) acelerando o upload e decodificação no Gemini; faz fallback seguro se FFmpeg não existir.
 */
async function transcodeAudioBase64ForFastStt(audioBase64, mimeType = 'audio/webm') {
  const normalizedMime = normalizeAudioMimeType(mimeType);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    try {
      const inputBuf = Buffer.from(audioBase64, 'base64');
      if (!inputBuf || inputBuf.length === 0) {
        return finish({ base64: audioBase64, mimeType: normalizedMime });
      }

      const ff = spawn(
        'ffmpeg',
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          'pipe:0',
          '-vn',
          '-ac',
          '1',
          '-ar',
          '16000',
          '-b:a',
          '24k',
          '-c:a',
          'libmp3lame',
          '-f',
          'mp3',
          'pipe:1',
        ],
        { windowsHide: true }
      );

      const outChunks = [];
      const timer = setTimeout(() => {
        try {
          ff.kill('SIGKILL');
        } catch {}
        finish({ base64: audioBase64, mimeType: normalizedMime });
      }, 10_000);

      ff.stdout.on('data', (chunk) => outChunks.push(chunk));
      ff.stdin.on('error', () => {});
      ff.on('error', () => {
        clearTimeout(timer);
        finish({ base64: audioBase64, mimeType: normalizedMime });
      });
      ff.on('close', (code) => {
        clearTimeout(timer);
        const outBuf = Buffer.concat(outChunks);
        if (code === 0 && outBuf.length > 64) {
          return finish({ base64: outBuf.toString('base64'), mimeType: 'audio/mpeg' });
        }
        return finish({ base64: audioBase64, mimeType: normalizedMime });
      });

      ff.stdin.end(inputBuf);
    } catch {
      finish({ base64: audioBase64, mimeType: normalizedMime });
    }
  });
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

  const preparedAudio = await transcodeAudioBase64ForFastStt(audioBase64, mimeType);
  const audioPart = {
    inlineData: {
      data: preparedAudio.base64,
      mimeType: preparedAudio.mimeType,
    },
  };

  const prompt =
    'Transcreva fielmente em português o áudio do usuário. Retorne apenas o texto falado, sem comentários ou aspas. Se não houver fala audível, retorne apenas: [Áudio inaudível]';

  for (const modelCandidate of modelsToTry) {
    let timerId = null;
    try {
      const model = genAI.getGenerativeModel({
        model: modelCandidate,
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 512,
        },
      });

      const timeoutPromise = new Promise((_, reject) => {
        timerId = setTimeout(
          () => reject(new Error(`Timeout após 28s na transcrição (${modelCandidate})`)),
          28_000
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
