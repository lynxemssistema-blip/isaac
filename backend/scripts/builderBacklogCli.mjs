#!/usr/bin/env node
import { supabaseAdmin } from '../src/config/supabase.js';

const ACTIVE_QUEUE_STATUSES = ['queued_for_agent', 'agent_studying', 'approved_implementing'];
const VALID_DIFFICULTIES = new Set(['low', 'medium', 'high']);

const STATUS_LABELS = {
  draft_review: 'Rascunho em Revisão',
  queued_for_agent: 'Na Fila do Agente Builder',
  agent_studying: 'Em Estudo Técnico (Aguardando Aprovação)',
  approved_implementing: 'Aprovada / Em Implementação',
  implemented: 'Implementada e Publicada',
  rejected: 'Recusada / Arquivada',
};

const DIFFICULTY_LABELS = {
  low: 'Baixo',
  medium: 'Médio',
  high: 'Alto',
};

function parseCliArgs(argv) {
  const positionals = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx !== -1) {
        flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--')) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(token);
    }
  }

  return { command: positionals[0] || 'list', target: positionals[1] || null, flags };
}

function formatCode(num) {
  return num !== undefined && num !== null ? `#${String(num).padStart(3, '0')}` : '#---';
}

function splitPipeList(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function resolveDirective(idOrNumber) {
  if (!idOrNumber) {
    throw new Error('Informe o ID UUID ou o número da diretiva (ex: #001 ou 1).');
  }
  const clean = String(idOrNumber).trim();
  const numericMatch = clean.replace(/^#/, '');

  let query = supabaseAdmin
    .from('izaque_project_builder_directives')
    .select(`
      *,
      discussion:izaque_project_discussions(id, title, category, status, created_by_name),
      task:izaque_project_tasks(id, title, status)
    `);

  if (/^\d+$/.test(numericMatch)) {
    query = query.eq('directive_number', Number(numericMatch));
  } else {
    query = query.eq('id', clean);
  }

  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new Error(`Diretiva "${idOrNumber}" não encontrada no banco de produção.`);
  }
  return data;
}

async function postAgentMessageToDiscussion(discussionId, content) {
  if (!discussionId || !content) return;
  const nowIso = new Date().toISOString();

  await supabaseAdmin.from('izaque_project_discussion_messages').insert({
    discussion_id: discussionId,
    author_user_id: null,
    author_name: 'Agente Builder (Antigravity)',
    author_email: null,
    author_role: 'agent',
    message_type: 'agent_update',
    content,
  });

  const { count } = await supabaseAdmin
    .from('izaque_project_discussion_messages')
    .select('id', { count: 'exact', head: true })
    .eq('discussion_id', discussionId);

  await supabaseAdmin
    .from('izaque_project_discussions')
    .update({
      messages_count: count || 1,
      last_message_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', discussionId);
}

async function handleList(statusFilter) {
  let query = supabaseAdmin
    .from('izaque_project_builder_directives')
    .select(`
      *,
      discussion:izaque_project_discussions(id, title, status)
    `)
    .order('directive_number', { ascending: false });

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter);
  } else if (!statusFilter) {
    query = query.in('status', ACTIVE_QUEUE_STATUSES);
  }

  const { data, error } = await query;
  if (error) throw error;

  const list = data || [];
  if (list.length === 0) {
    console.log(
      statusFilter
        ? `Nenhuma diretiva encontrada com status="${statusFilter}".`
        : 'Nenhuma diretiva pendente na Fila ativa do Agente Builder no momento.'
    );
    return;
  }

  console.log(`\n=== FILA DO AGENTE BUILDER (${list.length} item(ns)) ===\n`);
  for (const d of list) {
    console.log(
      `${formatCode(d.directive_number)} | ${d.title}\n` +
        `  ID: ${d.id}\n` +
        `  Status: ${STATUS_LABELS[d.status] || d.status} (${d.status})\n` +
        `  Prioridade: ${d.priority} | Categoria: ${d.category} | Autor: ${d.created_by_name || '-'}\n` +
        `  Discussão Vinculada: ${d.discussion?.id ? `${d.discussion.id} ("${d.discussion.title}")` : 'Nenhuma'}\n` +
        `  Resumo: ${d.team_summary}`
    );
    if (Array.isArray(d.technical_instructions) && d.technical_instructions.length > 0) {
      console.log(`  Instruções: ${d.technical_instructions.map((s) => `[${s}]`).join('; ')}`);
    }
    if (Array.isArray(d.acceptance_criteria) && d.acceptance_criteria.length > 0) {
      console.log(`  Critérios de Aceite: ${d.acceptance_criteria.map((s) => `[${s}]`).join('; ')}`);
    }
    if (d.difficulty_level) {
      console.log(`  Dificuldade Estudada: ${DIFFICULTY_LABELS[d.difficulty_level] || d.difficulty_level}`);
    }
    console.log('');
  }
}

async function handleShow(target) {
  const d = await resolveDirective(target);
  console.log(`\n==================== DIRETIVA ${formatCode(d.directive_number)} ====================`);
  console.log(`Título: ${d.title}`);
  console.log(`ID: ${d.id}`);
  console.log(`Status: ${STATUS_LABELS[d.status] || d.status} (${d.status})`);
  console.log(`Categoria: ${d.category} | Prioridade: ${d.priority}`);
  console.log(`Criado por: ${d.created_by_name || '-'} (${d.created_by_email || '-'}) em ${d.created_at}`);
  if (d.approved_by_name) {
    console.log(`Aprovado p/ fila por: ${d.approved_by_name} em ${d.approved_at || '-'}`);
  }
  console.log(`Discussão ID: ${d.discussion_id || 'Nenhuma'}`);
  console.log(`Atividade Kanban ID: ${d.linked_task_id || 'Nenhuma'}`);

  console.log(`\n--- RESUMO DA EQUIPE ---\n${d.team_summary}`);

  if (Array.isArray(d.technical_instructions) && d.technical_instructions.length > 0) {
    console.log('\n--- INSTRUÇÕES TÉCNICAS ---');
    d.technical_instructions.forEach((item, idx) => console.log(`  ${idx + 1}. ${item}`));
  }

  if (Array.isArray(d.acceptance_criteria) && d.acceptance_criteria.length > 0) {
    console.log('\n--- CRITÉRIOS DE ACEITE ---');
    d.acceptance_criteria.forEach((item, idx) => console.log(`  ${idx + 1}. ${item}`));
  }

  if (Array.isArray(d.affected_areas) && d.affected_areas.length > 0) {
    console.log(`\n--- ÁREAS IMPACTADAS ---\n  ${d.affected_areas.join(', ')}`);
  }

  if (d.implementation_study || d.difficulty_level || (d.pros || []).length > 0 || (d.cons || []).length > 0) {
    console.log('\n--- ESTUDO TÉCNICO REGISTRADO ---');
    console.log(`Dificuldade: ${DIFFICULTY_LABELS[d.difficulty_level] || d.difficulty_level || 'Não definida'}`);
    if (d.implementation_study) console.log(`Plano Técnico:\n${d.implementation_study}`);
    if (Array.isArray(d.pros) && d.pros.length > 0) {
      console.log('Pontos Positivos:');
      d.pros.forEach((p) => console.log(`  + ${p}`));
    }
    if (Array.isArray(d.cons) && d.cons.length > 0) {
      console.log('Pontos Negativos / Riscos:');
      d.cons.forEach((c) => console.log(`  - ${c}`));
    }
  }

  if (d.delivery_notes) {
    console.log(`\n--- NOTAS DE ENTREGA ---\n${d.delivery_notes}`);
  }

  if (d.discussion_id) {
    const { data: msgs, error: msgErr } = await supabaseAdmin
      .from('izaque_project_discussion_messages')
      .select('*')
      .eq('discussion_id', d.discussion_id)
      .order('created_at', { ascending: true });

    if (msgErr) throw msgErr;

    console.log(`\n--- HISTÓRICO COMPLETO DA CONVERSA DA EQUIPE (${(msgs || []).length} msgs) ---`);
    for (const m of msgs || []) {
      const ts = new Date(m.created_at).toLocaleString('pt-BR');
      console.log(`[${ts}] (${m.message_type}) ${m.author_name}: ${m.content}`);
    }
  }
  console.log('==========================================================\n');
}

async function handleRecordStudy(target, flags) {
  const d = await resolveDirective(target);
  const difficulty = String(flags.difficulty || '').trim().toLowerCase();
  const study = String(flags.study || '').trim();
  const pros = splitPipeList(flags.pros);
  const cons = splitPipeList(flags.cons);

  if (!VALID_DIFFICULTIES.has(difficulty)) {
    throw new Error('Informe --difficulty <low|medium|high>.');
  }
  if (!study) {
    throw new Error('Informe --study "<plano técnico de implementação>".');
  }

  const nowIso = new Date().toISOString();
  const { error } = await supabaseAdmin
    .from('izaque_project_builder_directives')
    .update({
      status: 'agent_studying',
      difficulty_level: difficulty,
      implementation_study: study,
      pros,
      cons,
      studied_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', d.id);

  if (error) throw error;

  const code = formatCode(d.directive_number);
  const diffLabel = DIFFICULTY_LABELS[difficulty] || difficulty;
  const msgLines = [
    `🤖 Estudo Técnico concluído pelo Agente Builder para ${code} ("${d.title}").`,
    `• Grau de Dificuldade: ${diffLabel}`,
    pros.length > 0 ? `• Lados Positivos: ${pros.join(' | ')}` : '',
    cons.length > 0 ? `• Lados Negativos / Riscos: ${cons.join(' | ')}` : '',
    `• Como Aplicar: ${study}`,
    '⏳ Aguardando aprovação final do responsável no Antigravity antes de alterar o código.',
  ].filter(Boolean);

  await postAgentMessageToDiscussion(d.discussion_id, msgLines.join('\n'));
  console.log(`✅ Estudo técnico gravado na diretiva ${code} e notificado na conversa da equipe.`);
}

async function handleComplete(target, flags) {
  const d = await resolveDirective(target);
  const notes = String(flags.notes || '').trim() || 'Implementação concluída, validada e publicada na Plataforma ISAAC.';
  const nowIso = new Date().toISOString();

  const { error } = await supabaseAdmin
    .from('izaque_project_builder_directives')
    .update({
      status: 'implemented',
      delivery_notes: notes,
      implemented_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', d.id);

  if (error) throw error;

  if (d.linked_task_id) {
    await supabaseAdmin
      .from('izaque_project_tasks')
      .update({
        status: 'completed',
        completed_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', d.linked_task_id);
  }

  const code = formatCode(d.directive_number);
  await postAgentMessageToDiscussion(
    d.discussion_id,
    `✅ Demanda ${code} ("${d.title}") implementada e publicada na Plataforma ISAAC:\n${notes}`
  );

  console.log(`✅ Diretiva ${code} marcada como IMPLEMENTADA e comunicada à equipe.`);
}

async function main() {
  const { command, target, flags } = parseCliArgs(process.argv.slice(2));

  if (command === 'list') {
    await handleList(flags.status || null);
  } else if (command === 'show') {
    await handleShow(target);
  } else if (command === 'record-study') {
    await handleRecordStudy(target, flags);
  } else if (command === 'complete') {
    await handleComplete(target, flags);
  } else {
    console.log(
      'Uso:\n' +
        '  node backend/scripts/builderBacklogCli.mjs list [--status queued_for_agent|agent_studying|implemented|all]\n' +
        '  node backend/scripts/builderBacklogCli.mjs show <id_ou_numero>\n' +
        '  node backend/scripts/builderBacklogCli.mjs record-study <id_ou_numero> --difficulty <low|medium|high> --study "<plano>" --pros "<a|b>" --cons "<a|b>"\n' +
        '  node backend/scripts/builderBacklogCli.mjs complete <id_ou_numero> --notes "<resumo da entrega>"'
    );
  }
}

main().catch((err) => {
  console.error('❌ [builderBacklogCli]', err.message || err);
  process.exit(1);
});
