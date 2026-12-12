import { spawn } from 'child_process';
import '../config/gemini.js';

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/opus',
  'audio/flac',
]);

const STT_PROMPT =
  'Transcreva fielmente em português (pt-BR) o áudio do usuário. Retorne apenas o texto falado, sem comentários ou aspas. Se não houver fala audível, retorne apenas: [Áudio inaudível]';

function normalizeAudioMimeType(rawMime = 'audio/webm') {
  const cleaned = String(rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME_TYPES.has(cleaned)) return cleaned;
  if (cleaned === 'audio/x-m4a') return 'audio/m4a';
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
      }, 6_000);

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

function extractInteractionText(data) {
  if (typeof data?.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const texts = [];
  for (const step of data?.steps || []) {
    for (const content of step?.content || []) {
      if (typeof content?.text === 'string') {
        texts.push(content.text);
      }
    }
  }
  for (const output of data?.outputs || []) {
    if (typeof output?.text === 'string') {
      texts.push(output.text);
    }
  }
  return texts.join(' ').trim();
}

async function transcribeViaGenerateContent(modelName, base64Data, mimeType, apiKey, timeoutMs = 12_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
      {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: STT_PROMPT },
                {
                  inlineData: {
                    mimeType,
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 1024,
          },
        }),
      }
    );

    const rawText = await response.text();
    let data = null;
    try {
      data = JSON.parse(rawText);
    } catch {}

    if (!response.ok) {
      const apiMsg = data?.error?.message || rawText.slice(0, 240);
      throw new Error(`HTTP ${response.status} (${modelName}): ${apiMsg}`);
    }

    const candidate = data?.candidates?.[0];
    if (!candidate) {
      throw new Error(`Resposta sem candidates (${modelName})`);
    }

    const parts = candidate?.content?.parts || [];
    const text = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').trim();

    if (!text) {
      const finishReason = candidate?.finishReason;
      if (finishReason === 'STOP' || !finishReason) {
        return '[Áudio inaudível]';
      }
      throw new Error(`Transcrição vazia (${modelName}, finishReason=${finishReason})`);
    }

    return text;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Timeout após ${Math.round(timeoutMs / 1000)}s na transcrição (${modelName})`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function transcribeViaInteractionsApi(
  modelName,
  base64Data,
  mimeType,
  apiKey,
  timeoutMs = 14_000,
  { withTextPrompt = false, withTranscriptionConfig = true } = {}
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const input = [];
    if (withTextPrompt) {
      input.push({
        type: 'text',
        text: 'Transcreva fielmente em português o áudio. Retorne apenas o texto falado.',
      });
    }
    input.push({
      type: 'audio',
      data: base64Data,
      mime_type: mimeType,
    });

    const body = { model: modelName, input };
    if (withTranscriptionConfig) {
      body.generation_config = {
        transcription_config: {
          language_codes: ['pt-BR'],
        },
      };
    }

    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json',
        'Api-Revision': '2026-05-20',
      },
      signal: controller.signal,
      body: JSON.stringify(body),
    });

    const rawText = await response.text();
    let data = null;
    try {
      data = JSON.parse(rawText);
    } catch {}

    if (!response.ok) {
      const apiMsg = data?.error?.message || rawText.slice(0, 240);
      throw new Error(`HTTP ${response.status} (${modelName} interactions): ${apiMsg}`);
    }

    const text = extractInteractionText(data);
    if (!text) {
      if (data?.status === 'completed') {
        return '[Áudio inaudível]';
      }
      throw new Error(`Interactions sem texto (${modelName}, status=${data?.status || 'desconhecido'})`);
    }

    return text;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Timeout após ${Math.round(timeoutMs / 1000)}s na transcrição (${modelName})`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Transcreve um áudio enviado pelo usuário usando modelos dedicados de transcrição do Gemini
 * @param {string} audioBase64 Dados do áudio em base64
 * @param {string} mimeType Tipo MIME do áudio (ex: 'audio/webm', 'audio/mp4', 'audio/wav')
 * @returns {Promise<string>} Texto transcrito
 */
export async function transcribeAudioWithGemini(audioBase64, mimeType = 'audio/webm') {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no servidor.');
  }

  const startedAt = Date.now();
  const preparedAudio = await transcodeAudioBase64ForFastStt(audioBase64, mimeType);
  let lastError;

  const strategies = [
    {
      label: 'gemini-3.5-transcribe:generateContent',
      run: () =>
        transcribeViaGenerateContent('gemini-3.5-transcribe', preparedAudio.base64, preparedAudio.mimeType, apiKey, 12_000),
    },
    {
      label: 'gemini-3.5-transcribe:interactions',
      run: () =>
        transcribeViaInteractionsApi('gemini-3.5-transcribe', preparedAudio.base64, preparedAudio.mimeType, apiKey, 14_000, {
          withTextPrompt: false,
          withTranscriptionConfig: true,
        }),
    },
    {
      label: 'gemini-transcribe-1:generateContent',
      run: () =>
        transcribeViaGenerateContent('gemini-transcribe-1', preparedAudio.base64, preparedAudio.mimeType, apiKey, 12_000),
    },
    {
      label: 'gemini-4-hydrogen:interactions',
      run: () =>
        transcribeViaInteractionsApi('gemini-4-hydrogen', preparedAudio.base64, preparedAudio.mimeType, apiKey, 15_000, {
          withTextPrompt: true,
          withTranscriptionConfig: false,
        }),
    },
  ];

  for (const strategy of strategies) {
    try {
      const transcription = await strategy.run();
      const elapsedMs = Date.now() - startedAt;
      console.log(
        `🎙️ [Audio Transcription] Concluída via ${strategy.label} em ${elapsedMs}ms (${transcription.length} caracteres): "${transcription.slice(0, 60)}..."`
      );
      return transcription;
    } catch (error) {
      lastError = error;
      console.warn(`⚠️ [Audio Fallback] Estratégia ${strategy.label} falhou (${error?.message || error}), tentando alternativa...`);
    }
  }

  throw new Error(`Falha ao transcrever áudio: ${lastError?.message || 'Erro desconhecido'}`);
}
