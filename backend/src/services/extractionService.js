import { saveMemory } from './memoryService.js';
import { generateUnifiedText } from './aiProviderService.js';

const MAX_CONCURRENT_EXTRACTIONS = 2;
const MAX_EXTRACTION_QUEUE = 200;
let activeExtractions = 0;
const extractionQueue = [];

function enqueueBackgroundExtraction(taskFn) {
  if (extractionQueue.length >= MAX_EXTRACTION_QUEUE) {
    extractionQueue.shift();
  }
  extractionQueue.push(taskFn);
  drainExtractionQueue();
}

function drainExtractionQueue() {
  while (activeExtractions < MAX_CONCURRENT_EXTRACTIONS && extractionQueue.length > 0) {
    const nextTask = extractionQueue.shift();
    activeExtractions += 1;
    setImmediate(async () => {
      try {
        await nextTask();
      } catch {} finally {
        activeExtractions -= 1;
        drainExtractionQueue();
      }
    });
  }
}

/**
 * Analisa a interação de forma assíncrona em background com fila controlada (máx. 2 simultâneas)
 * para extrair aprendizados duradouros sem competir por cota RPM do Gemini durante picos de 100+ usuários.
 * 
 * @param {string} userId ID do usuário
 * @param {string} userMessage Mensagem enviada pelo usuário
 * @param {string} assistantReply Resposta fornecida pelo mentor
 */
const META_OR_TEST_QUERY_RE =
  /^(qual\s+(?:é|e|que\s+é)\s+o?\s*meu\s+(?:nome|apelido|usu[aá]rio)|bom\s+dia.*teste|ol[aá]\b|oi\b|teste\b)/i;
const INVALID_EXTRACTED_MEMORY_RE =
  /respondeu reflexivamente|perguntou (?:qual|sobre) (?:é )?o seu nome|áudio de teste|gatilho de beber quando chega em casa cansado/i;

export async function extractAndSaveMemoryAsync(userId, userMessage, assistantReply = '') {
  const trimmedMsg = String(userMessage || '').trim();
  if (trimmedMsg.length < 18 || META_OR_TEST_QUERY_RE.test(trimmedMsg)) {
    return;
  }
  enqueueBackgroundExtraction(async () => {
    try {
      const extractionPrompt = `
Você é um observador psicológico sênior e guardião de memória contínua do sistema "ISAAC".
Sua missão essencial é analisar a fala do usuário (especialmente quando responde a perguntas de condução dos mentores) e extrair FATOS DURADOUROS, APRENDIZADOS, VIVÊNCIAS E GATILHOS reais ditos explicitamente pelo usuário para personalizar o acompanhamento.

Critérios para extrair e registrar na memória permanente:
- Respostas substanciais a perguntas reflexivas e de condução dos mentores (histórico pessoal, desabafos, rotina real)
- Luta contra vícios, sobriedade ou gatilhos explicitamente relatados nesta mensagem
- Bloqueios emocionais, medos ou traumas relatados pelo usuário nesta mensagem
- Crenças limitantes sobre merecimento, dinheiro, valor do trabalho ou história familiar citadas nesta mensagem
- Padrões de autossabotagem, procrastinação, fuga ou centralização excessiva citados nesta mensagem
- Princípios espirituais, fé em Deus, oração ou dúvidas existenciais citadas nesta mensagem
- Metas transformacionais, compromissos assumidos ou vitórias concretas relatadas nesta mensagem

NÃO EXTRAIA:
- Saudações simples ("olá", "bom dia", "boa tarde") ou testes de áudio/microfone
- Perguntas meta sobre o sistema ou perguntas como "qual é o meu nome?" / "você lembra de mim?"
- Confirmações puramente mecânicas ("ok", "entendi", "valeu")
- Jamais invente nem copie exemplos se o usuário não tiver dito exatamente aquele fato na Entrada do Usuário abaixo.

Entrada do Usuário: "${trimmedMsg}"
Contexto da Resposta do Mentor: "${String(assistantReply || '').slice(0, 300)}"

Retorne EXCLUSIVAMENTE um objeto JSON válido no seguinte formato:
{
  "shouldStore": true ou false,
  "category": "sobriety" | "blocker" | "belief" | "pattern" | "goal" | "reflection" | "spirituality" | "finance" | "leadership",
  "content": "Resumo sintético factual em 1 frase na 3ª pessoa fiel exclusivamente ao que o usuário afirmou.",
  "importanceScore": número de 1 a 5
}
Se nada relevante e factual foi revelado na Entrada do Usuário, retorne apenas: {"shouldStore": false}
`;

      const { text: responseText } = await generateUnifiedText({
        message: extractionPrompt,
        temperature: 0.1,
        maxOutputTokens: 450,
        jsonMode: true,
        purpose: 'background',
      });

      let parsed;
      try {
        parsed = JSON.parse(responseText);
      } catch {
        console.warn('⚠️ [Memory Extraction] Falha ao parsear JSON da extração:', responseText);
        return;
      }

      const candidateContent = String(parsed?.content || '').trim();
      if (
        parsed?.shouldStore &&
        candidateContent.length > 5 &&
        !INVALID_EXTRACTED_MEMORY_RE.test(candidateContent)
      ) {
        console.log(`💡 [Memory Extraction] Fato psicológico identificado: "${candidateContent}"`);
        await saveMemory({
          userId,
          content: candidateContent,
          category: parsed.category || 'blocker',
          importanceScore: parsed.importanceScore || 3,
        });
      }
    } catch (err) {
      console.error('⚠️ [Memory Extraction] Erro durante o processo de extração em background:', err.message);
    }
  });
}
