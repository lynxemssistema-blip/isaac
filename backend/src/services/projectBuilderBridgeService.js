import { supabaseAdmin } from '../config/supabase.js';
import { generateUnifiedText, extractCleanJsonText } from './aiProviderService.js';

const VALID_DISCUSSION_CATEGORIES = new Set(['adjustment', 'bugfix', 'new_feature', 'ux_design', 'general']);
const VALID_DIRECTIVE_CATEGORIES = new Set(['adjustment', 'bugfix', 'new_feature', 'ux_design']);
const VALID_PRIORITIES = new Set(['low', 'medium', 'high', 'critical']);
const VALID_DIRECTIVE_STATUSES = new Set([
  'draft_review',
  'queued_for_agent',
  'agent_studying',
  'approved_implementing',
  'implemented',
  'rejected',
]);
const VALID_DIFFICULTIES = new Set(['low', 'medium', 'high']);
const VALID_MESSAGE_TYPES = new Set(['comment', 'decision_note', 'agent_update']);

const DIRECTIVE_SELECT = `
  *,
  discussion:izaque_project_discussions(id, title, category, status),
  task:izaque_project_tasks(id, title, status)
`;

const DISCUSSION_SELECT = `
  *,
  task:izaque_project_tasks(id, title, status),
  milestone:izaque_project_milestones(id, title, color)
`;

/**
 * Resolve o nome legível e papel oficial do autor logado a partir de izaque_profiles.
 */
async function resolveAuthorInfo(reqUser) {
  const userId = reqUser?.id || null;
  const fallbackEmail = String(reqUser?.email || '').trim().toLowerCase() || null;
  const fallbackName = fallbackEmail ? fallbackEmail.split('@')[0] : 'Administrador';

  if (!userId) {
    return {
      id: null,
      name: fallbackName,
      email: fallbackEmail,
      role: reqUser?.role || 'admin',
    };
  }

  try {
    const { data: profile } = await supabaseAdmin
      .from('izaque_profiles')
      .select('id, full_name, email, role')
      .eq('id', userId)
      .maybeSingle();

    return {
      id: userId,
      name: String(profile?.full_name || '').trim() || fallbackName,
      email: profile?.email || fallbackEmail,
      role: profile?.role || reqUser?.role || 'admin',
    };
  } catch {
    return {
      id: userId,
      name: fallbackName,
      email: fallbackEmail,
      role: reqUser?.role || 'admin',
    };
  }
}

function normalizeStringList(value, maxItems = 15) {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item ?? '').trim())
      .filter(Boolean)
      .slice(0, maxItems);
  }
  if (typeof value === 'string') {
    return value
      .split(/\r?\n|;/)
      .map((item) => item.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean)
      .slice(0, maxItems);
  }
  return [];
}

function formatDirectiveCode(num) {
  if (!num && num !== 0) return '#---';
  return `#${String(num).padStart(3, '0')}`;
}

async function appendSystemDiscussionMessage({
  discussionId,
  authorName = 'Agente Builder (Antigravity)',
  authorRole = 'agent',
  messageType = 'agent_update',
  content,
}) {
  if (!discussionId || !content) return null;
  const nowIso = new Date().toISOString();

  const { data: insertedMsg, error: msgErr } = await supabaseAdmin
    .from('izaque_project_discussion_messages')
    .insert({
      discussion_id: discussionId,
      author_user_id: null,
      author_name: authorName,
      author_email: null,
      author_role: authorRole,
      message_type: messageType,
      content,
    })
    .select()
    .single();

  if (msgErr) throw msgErr;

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

  return insertedMsg;
}

/**
 * 1. Listar tópicos de discussão da equipe
 * GET /api/admin/project/discussions
 */
export async function getProjectDiscussions(req, res) {
  try {
    const { data, error } = await supabaseAdmin
      .from('izaque_project_discussions')
      .select(DISCUSSION_SELECT)
      .order('last_message_at', { ascending: false });

    if (error) throw error;
    res.status(200).json(data || []);
  } catch (error) {
    console.error('❌ Erro ao listar discussões do projeto:', error);
    res.status(500).json({ error: 'Erro ao listar discussões da equipe: ' + error.message });
  }
}

/**
 * 2. Criar novo tópico de discussão da equipe
 * POST /api/admin/project/discussions
 */
export async function createProjectDiscussion(req, res) {
  try {
    const {
      title,
      category = 'adjustment',
      linked_task_id = null,
      linked_milestone_id = null,
      initial_message = '',
      message_type = 'comment',
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'O título do tópico de conversa é obrigatório.' });
    }

    const author = await resolveAuthorInfo(req.user);
    const cleanCategory = VALID_DISCUSSION_CATEGORIES.has(category) ? category : 'adjustment';
    const cleanMsg = String(initial_message || '').trim();
    const cleanMsgType = VALID_MESSAGE_TYPES.has(message_type) ? message_type : 'comment';
    const nowIso = new Date().toISOString();

    const { data: created, error: createErr } = await supabaseAdmin
      .from('izaque_project_discussions')
      .insert({
        title: String(title).trim(),
        category: cleanCategory,
        linked_task_id: linked_task_id || null,
        linked_milestone_id: linked_milestone_id || null,
        status: 'open',
        created_by_user_id: author.id,
        created_by_name: author.name,
        created_by_email: author.email,
        created_by_role: author.role,
        messages_count: cleanMsg ? 1 : 0,
        last_message_at: nowIso,
      })
      .select(DISCUSSION_SELECT)
      .single();

    if (createErr) throw createErr;

    if (cleanMsg) {
      const { error: msgErr } = await supabaseAdmin
        .from('izaque_project_discussion_messages')
        .insert({
          discussion_id: created.id,
          author_user_id: author.id,
          author_name: author.name,
          author_email: author.email,
          author_role: author.role === 'master' ? 'master' : 'admin',
          message_type: cleanMsgType,
          content: cleanMsg,
        });
      if (msgErr) throw msgErr;
    }

    res.status(201).json(created);
  } catch (error) {
    console.error('❌ Erro ao criar discussão do projeto:', error);
    res.status(500).json({ error: 'Erro ao criar tópico de conversa: ' + error.message });
  }
}

/**
 * 3. Excluir tópico de discussão (somente master ou criador do tópico)
 * DELETE /api/admin/project/discussions/:id
 */
export async function deleteProjectDiscussion(req, res) {
  try {
    const { id } = req.params;
    const { data: existing, error: lookupErr } = await supabaseAdmin
      .from('izaque_project_discussions')
      .select('id, title, created_by_user_id')
      .eq('id', id)
      .maybeSingle();

    if (lookupErr) throw lookupErr;
    if (!existing) {
      return res.status(404).json({ error: 'Tópico de conversa não encontrado.' });
    }

    const isMaster = req.user?.role === 'master';
    const isCreator =
      req.user?.id &&
      existing.created_by_user_id &&
      String(existing.created_by_user_id) === String(req.user.id);

    if (!isMaster && !isCreator) {
      return res.status(403).json({
        error: 'Apenas o criador do tópico ou um Super Admin (master) pode excluir esta conversa.',
      });
    }

    const { error: delErr } = await supabaseAdmin
      .from('izaque_project_discussions')
      .delete()
      .eq('id', id);

    if (delErr) throw delErr;
    res.status(200).json({ success: true, message: 'Tópico removido com sucesso.' });
  } catch (error) {
    console.error('❌ Erro ao excluir discussão:', error);
    res.status(500).json({ error: 'Erro ao excluir conversa: ' + error.message });
  }
}

/**
 * 4. Listar mensagens cronológicas de uma discussão
 * GET /api/admin/project/discussions/:id/messages
 */
export async function getProjectDiscussionMessages(req, res) {
  try {
    const { id } = req.params;
    const { data, error } = await supabaseAdmin
      .from('izaque_project_discussion_messages')
      .select('*')
      .eq('discussion_id', id)
      .order('created_at', { ascending: true });

    if (error) throw error;
    res.status(200).json(data || []);
  } catch (error) {
    console.error('❌ Erro ao carregar mensagens da discussão:', error);
    res.status(500).json({ error: 'Erro ao carregar mensagens da equipe: ' + error.message });
  }
}

/**
 * 5. Postar mensagem na discussão da equipe
 * POST /api/admin/project/discussions/:id/messages
 */
export async function createProjectDiscussionMessage(req, res) {
  try {
    const { id } = req.params;
    const { content, message_type = 'comment' } = req.body || {};
    const cleanContent = String(content || '').trim();

    if (!cleanContent) {
      return res.status(400).json({ error: 'Escreva uma mensagem antes de enviar.' });
    }

    const { data: discussion, error: discErr } = await supabaseAdmin
      .from('izaque_project_discussions')
      .select('id')
      .eq('id', id)
      .maybeSingle();

    if (discErr) throw discErr;
    if (!discussion) {
      return res.status(404).json({ error: 'Tópico de conversa não encontrado.' });
    }

    const author = await resolveAuthorInfo(req.user);
    const safeMsgType = VALID_MESSAGE_TYPES.has(message_type) && message_type !== 'agent_update'
      ? message_type
      : 'comment';
    const nowIso = new Date().toISOString();

    const { data: createdMsg, error: msgErr } = await supabaseAdmin
      .from('izaque_project_discussion_messages')
      .insert({
        discussion_id: id,
        author_user_id: author.id,
        author_name: author.name,
        author_email: author.email,
        author_role: author.role === 'master' ? 'master' : 'admin',
        message_type: safeMsgType,
        content: cleanContent,
      })
      .select()
      .single();

    if (msgErr) throw msgErr;

    const { count } = await supabaseAdmin
      .from('izaque_project_discussion_messages')
      .select('id', { count: 'exact', head: true })
      .eq('discussion_id', id);

    await supabaseAdmin
      .from('izaque_project_discussions')
      .update({
        messages_count: count || 1,
        last_message_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', id);

    res.status(201).json(createdMsg);
  } catch (error) {
    console.error('❌ Erro ao enviar mensagem da equipe:', error);
    res.status(500).json({ error: 'Erro ao enviar mensagem: ' + error.message });
  }
}

/**
 * Monta fallback determinístico caso a IA externa esteja indisponível ou retorne JSON inválido.
 */
function buildFallbackDirectiveFromMessages(discussion, messages, customNotes, requestedPriority) {
  const decisionMsgs = messages.filter((m) => m.message_type === 'decision_note');
  const humanMsgs = messages.filter((m) => m.author_role !== 'agent');
  const sourceMsgs = decisionMsgs.length > 0 ? decisionMsgs : humanMsgs;

  const bullets = sourceMsgs
    .slice(-8)
    .map((m) => `${m.author_name}: ${String(m.content || '').trim()}`)
    .filter(Boolean);

  if (customNotes) {
    bullets.push(`Observação de fechamento: ${customNotes}`);
  }

  const fallbackCategory = VALID_DIRECTIVE_CATEGORIES.has(discussion.category)
    ? discussion.category
    : 'adjustment';

  const summaryParts = [];
  if (bullets.length > 0) {
    summaryParts.push(bullets.join('\n'));
  } else {
    summaryParts.push(`Demanda originada da conversa "${discussion.title}".`);
  }

  return {
    title: discussion.title,
    category: fallbackCategory,
    priority: VALID_PRIORITIES.has(requestedPriority) ? requestedPriority : 'medium',
    team_summary: summaryParts.join('\n\n'),
    technical_instructions: bullets.slice(0, 6),
    acceptance_criteria: ['Validar atendimento aos pontos definidos pela equipe na Plataforma ISAAC'],
    affected_areas: ['Plataforma ISAAC'],
  };
}

/**
 * 6. Sintetizar conversa da equipe com IA em Diretiva Estruturada para o Agente Builder Antigravity
 * POST /api/admin/project/discussions/:id/generate-directive
 */
export async function generateDirectiveFromDiscussion(req, res) {
  try {
    const { id } = req.params;
    const {
      priority = 'medium',
      autoQueue = true,
      createKanbanTask = false,
      customNotes = '',
    } = req.body || {};

    const cleanNotes = String(customNotes || '').trim();

    const [{ data: discussion, error: discErr }, { data: messages, error: msgErr }] = await Promise.all([
      supabaseAdmin
        .from('izaque_project_discussions')
        .select(DISCUSSION_SELECT)
        .eq('id', id)
        .maybeSingle(),
      supabaseAdmin
        .from('izaque_project_discussion_messages')
        .select('*')
        .eq('discussion_id', id)
        .order('created_at', { ascending: true }),
    ]);

    if (discErr) throw discErr;
    if (msgErr) throw msgErr;
    if (!discussion) {
      return res.status(404).json({ error: 'Tópico de conversa não encontrado.' });
    }

    const msgList = messages || [];
    if (msgList.length === 0 && !cleanNotes) {
      return res.status(400).json({
        error: 'Adicione pelo menos uma mensagem ou instrução antes de gerar o resumo para o Builder.',
      });
    }

    const transcriptText = msgList
      .map((m) => {
        const typeLabel =
          m.message_type === 'decision_note'
            ? '[DECISÃO DA EQUIPE]'
            : m.message_type === 'agent_update'
            ? '[AGENTE BUILDER]'
            : '[COMENTÁRIO]';
        return `${typeLabel} ${m.author_name} (${new Date(m.created_at).toLocaleString('pt-BR')}):\n${m.content}`;
      })
      .join('\n\n');

    const systemInstruction = `Você é o Arquiteto de Produto e Engenharia da Plataforma ISAAC (sempre escreva "Plataforma ISAAC", nunca use a palavra "Mentoria").
Sua missão é ler o debate da equipe autorizada e consolidar EXCLUSIVAMENTE o que foi decidido e solicitado em uma Especificação Técnica clara para o Agente Desenvolvedor (Antigravity Builder).

Responda estritamente em JSON válido em português (pt-BR) com exatamente estas chaves:
{
  "title": "Título curto e objetivo da demanda (máx. 90 caracteres)",
  "category": "adjustment | bugfix | new_feature | ux_design",
  "priority": "low | medium | high | critical",
  "team_summary": "Resumo executivo em 1 a 3 parágrafos claros do que a equipe decidiu que deve ser alterado ou criado na Plataforma ISAAC.",
  "technical_instructions": ["Passo/instrução técnica objetiva 1", "Passo 2", "..."],
  "acceptance_criteria": ["Critério verificável de aceite 1", "Critério 2"],
  "affected_areas": ["Área/Tela/Módulo 1", "Backend/Supabase/etc."]
}

Priorize mensagens marcadas como [DECISÃO DA EQUIPE] e observações finais do responsável. Não invente requisitos que não estão na conversa.`;

    const userPrompt = `Tópico da Conversa: ${discussion.title}
Categoria sugerida: ${discussion.category}
Prioridade indicada pelo operador: ${priority}
${discussion.milestone?.title ? `Etapa vinculada: ${discussion.milestone.title}` : ''}
${discussion.task?.title ? `Atividade Kanban vinculada: ${discussion.task.title}` : ''}

HISTÓRICO DA CONVERSA:
${transcriptText || '(Sem mensagens anteriores)'}

${cleanNotes ? `OBSERVAÇÕES FINAIS AO GERAR RESUMO:\n${cleanNotes}` : ''}`.trim();

    let synthesized = null;
    try {
      const rawJson = await generateUnifiedText({
        systemInstruction,
        message: userPrompt,
        temperature: 0.25,
        maxOutputTokens: 2048,
        jsonMode: true,
        purpose: 'chat',
      });
      const parsed = JSON.parse(extractCleanJsonText(rawJson));
      if (parsed && parsed.team_summary) {
        synthesized = {
          title: String(parsed.title || discussion.title).trim().slice(0, 140),
          category: VALID_DIRECTIVE_CATEGORIES.has(parsed.category)
            ? parsed.category
            : VALID_DIRECTIVE_CATEGORIES.has(discussion.category)
            ? discussion.category
            : 'adjustment',
          priority: VALID_PRIORITIES.has(priority)
            ? priority
            : VALID_PRIORITIES.has(parsed.priority)
            ? parsed.priority
            : 'medium',
          team_summary: String(parsed.team_summary).trim(),
          technical_instructions: normalizeStringList(parsed.technical_instructions, 12),
          acceptance_criteria: normalizeStringList(parsed.acceptance_criteria, 10),
          affected_areas: normalizeStringList(parsed.affected_areas, 10),
        };
      }
    } catch (aiErr) {
      console.warn('⚠️ [Builder Bridge] Fallback determinístico na síntese da conversa:', aiErr.message);
    }

    if (!synthesized) {
      synthesized = buildFallbackDirectiveFromMessages(discussion, msgList, cleanNotes, priority);
    }

    const author = await resolveAuthorInfo(req.user);
    const nowIso = new Date().toISOString();
    let effectiveTaskId = discussion.linked_task_id || null;
    let createdTask = null;

    if (Boolean(createKanbanTask) && !effectiveTaskId) {
      const { data: newTask, error: taskErr } = await supabaseAdmin
        .from('izaque_project_tasks')
        .insert({
          milestone_id: discussion.linked_milestone_id || null,
          title: synthesized.title,
          description: synthesized.team_summary,
          status: 'pending',
          priority: synthesized.priority,
        })
        .select(`
          *,
          milestone:izaque_project_milestones(id, title, color, status),
          member:izaque_project_members(id, name, email, role_title)
        `)
        .single();

      if (taskErr) {
        console.warn('⚠️ Não foi possível criar atividade Kanban vinculada:', taskErr.message);
      } else if (newTask?.id) {
        effectiveTaskId = newTask.id;
        createdTask = newTask;
      }
    }

    const directiveStatus = autoQueue ? 'queued_for_agent' : 'draft_review';
    const { data: directive, error: dirErr } = await supabaseAdmin
      .from('izaque_project_builder_directives')
      .insert({
        discussion_id: discussion.id,
        linked_task_id: effectiveTaskId,
        title: synthesized.title,
        category: synthesized.category,
        priority: synthesized.priority,
        team_summary: synthesized.team_summary,
        technical_instructions: synthesized.technical_instructions,
        acceptance_criteria: synthesized.acceptance_criteria,
        affected_areas: synthesized.affected_areas,
        status: directiveStatus,
        created_by_user_id: author.id,
        created_by_name: author.name,
        created_by_email: author.email,
        approved_by_name: autoQueue ? author.name : null,
        approved_at: autoQueue ? nowIso : null,
      })
      .select(DIRECTIVE_SELECT)
      .single();

    if (dirErr) throw dirErr;

    const code = formatDirectiveCode(directive.directive_number);
    const noticeContent = autoQueue
      ? `✅ Resumo oficial gerado por ${author.name} e enviado para a Fila do Agente Builder (${code}): "${directive.title}".`
      : `📝 Rascunho de diretiva ${code} gerado por ${author.name} para revisão antes do envio ao Agente Builder.`;

    await appendSystemDiscussionMessage({
      discussionId: discussion.id,
      authorName: 'Sistema de Síntese ISAAC',
      authorRole: 'agent',
      messageType: 'agent_update',
      content: noticeContent,
    });

    await supabaseAdmin
      .from('izaque_project_discussions')
      .update({
        status: 'summarized',
        linked_task_id: effectiveTaskId,
        updated_at: nowIso,
      })
      .eq('id', discussion.id);

    res.status(201).json({
      directive,
      discussionStatus: 'summarized',
      createdTask,
    });
  } catch (error) {
    console.error('❌ Erro ao gerar diretiva para o Builder:', error);
    res.status(500).json({ error: 'Erro ao sintetizar conversa para o Builder: ' + error.message });
  }
}

/**
 * 7. Listar diretivas da Fila do Builder Antigravity
 * GET /api/admin/project/builder-directives
 */
export async function getProjectBuilderDirectives(req, res) {
  try {
    const { status } = req.query || {};

    let query = supabaseAdmin
      .from('izaque_project_builder_directives')
      .select(DIRECTIVE_SELECT)
      .order('directive_number', { ascending: false });

    if (status && status !== 'all' && VALID_DIRECTIVE_STATUSES.has(status)) {
      query = query.eq('status', status);
    }

    const { data, error } = await query;
    if (error) throw error;
    res.status(200).json(data || []);
  } catch (error) {
    console.error('❌ Erro ao listar diretivas do Builder:', error);
    res.status(500).json({ error: 'Erro ao listar fila do Builder: ' + error.message });
  }
}

/**
 * 8. Criar diretiva direta na Fila do Builder Antigravity
 * POST /api/admin/project/builder-directives
 */
export async function createProjectBuilderDirective(req, res) {
  try {
    const {
      title,
      category = 'adjustment',
      priority = 'medium',
      team_summary,
      technical_instructions = [],
      acceptance_criteria = [],
      affected_areas = [],
      status = 'queued_for_agent',
      linked_task_id = null,
      discussion_id = null,
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'O título da instrução é obrigatório.' });
    }
    if (!team_summary || !String(team_summary).trim()) {
      return res.status(400).json({ error: 'O resumo do que precisa ser feito é obrigatório.' });
    }

    const author = await resolveAuthorInfo(req.user);
    const cleanStatus = VALID_DIRECTIVE_STATUSES.has(status) ? status : 'queued_for_agent';
    const nowIso = new Date().toISOString();

    const { data, error } = await supabaseAdmin
      .from('izaque_project_builder_directives')
      .insert({
        discussion_id: discussion_id || null,
        linked_task_id: linked_task_id || null,
        title: String(title).trim(),
        category: VALID_DIRECTIVE_CATEGORIES.has(category) ? category : 'adjustment',
        priority: VALID_PRIORITIES.has(priority) ? priority : 'medium',
        team_summary: String(team_summary).trim(),
        technical_instructions: normalizeStringList(technical_instructions),
        acceptance_criteria: normalizeStringList(acceptance_criteria),
        affected_areas: normalizeStringList(affected_areas),
        status: cleanStatus,
        created_by_user_id: author.id,
        created_by_name: author.name,
        created_by_email: author.email,
        approved_by_name: cleanStatus === 'queued_for_agent' ? author.name : null,
        approved_at: cleanStatus === 'queued_for_agent' ? nowIso : null,
      })
      .select(DIRECTIVE_SELECT)
      .single();

    if (error) throw error;
    res.status(201).json(data);
  } catch (error) {
    console.error('❌ Erro ao criar diretiva do Builder:', error);
    res.status(500).json({ error: 'Erro ao criar instrução na fila do Builder: ' + error.message });
  }
}

/**
 * 9. Atualizar diretiva da Fila do Builder (status, estudo técnico, prós/contras, entrega)
 * PUT /api/admin/project/builder-directives/:id
 */
export async function updateProjectBuilderDirective(req, res) {
  try {
    const { id } = req.params;
    const {
      title,
      category,
      priority,
      team_summary,
      technical_instructions,
      acceptance_criteria,
      affected_areas,
      status,
      difficulty_level,
      pros,
      cons,
      implementation_study,
      delivery_notes,
      linked_task_id,
    } = req.body || {};

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('izaque_project_builder_directives')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!existing) {
      return res.status(404).json({ error: 'Diretiva não encontrada.' });
    }

    const author = await resolveAuthorInfo(req.user);
    const nowIso = new Date().toISOString();
    const updateData = { updated_at: nowIso };

    if (title !== undefined) updateData.title = String(title).trim();
    if (category !== undefined && VALID_DIRECTIVE_CATEGORIES.has(category)) updateData.category = category;
    if (priority !== undefined && VALID_PRIORITIES.has(priority)) updateData.priority = priority;
    if (team_summary !== undefined) updateData.team_summary = String(team_summary).trim();
    if (technical_instructions !== undefined) updateData.technical_instructions = normalizeStringList(technical_instructions);
    if (acceptance_criteria !== undefined) updateData.acceptance_criteria = normalizeStringList(acceptance_criteria);
    if (affected_areas !== undefined) updateData.affected_areas = normalizeStringList(affected_areas);
    if (difficulty_level !== undefined) {
      updateData.difficulty_level = VALID_DIFFICULTIES.has(difficulty_level) ? difficulty_level : null;
    }
    if (pros !== undefined) updateData.pros = normalizeStringList(pros);
    if (cons !== undefined) updateData.cons = normalizeStringList(cons);
    if (implementation_study !== undefined) {
      updateData.implementation_study = implementation_study ? String(implementation_study).trim() : null;
    }
    if (delivery_notes !== undefined) {
      updateData.delivery_notes = delivery_notes ? String(delivery_notes).trim() : null;
    }
    if (linked_task_id !== undefined) {
      updateData.linked_task_id = linked_task_id || null;
    }

    let transitionedToImplemented = false;
    if (status !== undefined && VALID_DIRECTIVE_STATUSES.has(status)) {
      updateData.status = status;
      if (status === 'queued_for_agent' && existing.status !== 'queued_for_agent') {
        updateData.approved_by_name = existing.approved_by_name || author.name;
        updateData.approved_at = existing.approved_at || nowIso;
      } else if (status === 'agent_studying' && existing.status !== 'agent_studying') {
        updateData.studied_at = nowIso;
      } else if (status === 'implemented' && existing.status !== 'implemented') {
        updateData.implemented_at = nowIso;
        transitionedToImplemented = true;
      }
    }

    const { data: updated, error: updErr } = await supabaseAdmin
      .from('izaque_project_builder_directives')
      .update(updateData)
      .eq('id', id)
      .select(DIRECTIVE_SELECT)
      .single();

    if (updErr) throw updErr;

    if (transitionedToImplemented) {
      const targetTaskId = updated.linked_task_id || existing.linked_task_id;
      if (targetTaskId) {
        await supabaseAdmin
          .from('izaque_project_tasks')
          .update({
            status: 'completed',
            completed_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', targetTaskId);
      }

      if (existing.discussion_id) {
        const code = formatDirectiveCode(updated.directive_number);
        const notesSuffix = updated.delivery_notes ? `\nNotas: ${updated.delivery_notes}` : '';
        await appendSystemDiscussionMessage({
          discussionId: existing.discussion_id,
          authorName: 'Agente Builder (Antigravity)',
          authorRole: 'agent',
          messageType: 'agent_update',
          content: `✅ Demanda ${code} ("${updated.title}") marcada como implementada na Plataforma ISAAC.${notesSuffix}`,
        });
      }
    }

    res.status(200).json(updated);
  } catch (error) {
    console.error('❌ Erro ao atualizar diretiva do Builder:', error);
    res.status(500).json({ error: 'Erro ao atualizar diretiva do Builder: ' + error.message });
  }
}

/**
 * 10. Excluir diretiva da Fila do Builder
 * DELETE /api/admin/project/builder-directives/:id
 */
export async function deleteProjectBuilderDirective(req, res) {
  try {
    const { id } = req.params;
    const { error } = await supabaseAdmin
      .from('izaque_project_builder_directives')
      .delete()
      .eq('id', id);

    if (error) throw error;
    res.status(200).json({ success: true, message: 'Diretiva removida da fila com sucesso.' });
  } catch (error) {
    console.error('❌ Erro ao excluir diretiva:', error);
    res.status(500).json({ error: 'Erro ao excluir diretiva: ' + error.message });
  }
}
