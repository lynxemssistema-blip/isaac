import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calendar,
  CheckSquare,
  Clock,
  AlertTriangle,
  Plus,
  Edit3,
  Trash2,
  Users,
  Mail,
  Send,
  CheckCircle2,
  ChevronRight,
  Filter,
  Search,
  RefreshCw,
  Sliders,
  FolderPlus,
  UserPlus,
  Bell,
  X,
  ExternalLink,
  ChevronDown,
  Kanban,
  List,
  Layers,
  Sparkles,
  Info,
  MessageSquare,
  Bot,
  Terminal,
  Copy,
  Check,
  ArrowRight,
  FileText,
  Pin,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import {
  fetchProjectMembers,
  createProjectMember,
  updateProjectMember,
  deleteProjectMember,
  fetchProjectMilestones,
  createProjectMilestone,
  updateProjectMilestone,
  deleteProjectMilestone,
  fetchProjectTasks,
  createProjectTask,
  updateProjectTask,
  deleteProjectTask,
  createProjectTaskComment,
  updateProjectTaskComment,
  deleteProjectTaskComment,
  triggerTaskReminder,
  runAutomatedRemindersCheck,
  fetchProjectNotificationsLog,
  fetchProjectDiscussions,
  createProjectDiscussion,
  deleteProjectDiscussion,
  fetchProjectDiscussionMessages,
  createProjectDiscussionMessage,
  generateBuilderDirectiveFromDiscussion,
  fetchProjectBuilderDirectives,
  createProjectBuilderDirective,
  updateProjectBuilderDirective,
  deleteProjectBuilderDirective,
} from '../services/adminApi';

const STATUS_COLUMNS = [
  { id: 'pending', label: 'A Fazer', color: 'border-amber-400/50 bg-amber-500/5 text-amber-600 dark:text-amber-400' },
  { id: 'in_progress', label: 'Em Andamento', color: 'border-teal-500/50 bg-teal-500/5 text-teal-600 dark:text-teal-400' },
  { id: 'in_review', label: 'Em Revisão', color: 'border-indigo-500/50 bg-indigo-500/5 text-indigo-600 dark:text-indigo-400' },
  { id: 'completed', label: 'Concluído', color: 'border-emerald-500/50 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400' },
];

const PRIORITY_BADGES = {
  critical: { label: 'Crítica', bg: 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800' },
  high: { label: 'Alta', bg: 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800' },
  medium: { label: 'Média', bg: 'bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800' },
  low: { label: 'Baixa', bg: 'bg-stone-100 dark:bg-slate-700/60 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-slate-600' },
};

const TASK_COMMENT_CATEGORIES = {
  atualizacao: {
    id: 'atualizacao',
    label: 'Atualização',
    badgeCls: 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800',
    dotCls: 'bg-teal-600 dark:bg-teal-400',
  },
  decisao: {
    id: 'decisao',
    label: 'Decisão',
    badgeCls: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30',
    dotCls: 'bg-emerald-600 dark:bg-emerald-400',
  },
  duvida: {
    id: 'duvida',
    label: 'Dúvida',
    badgeCls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    dotCls: 'bg-amber-600 dark:bg-amber-400',
  },
  bloqueio: {
    id: 'bloqueio',
    label: 'Bloqueio',
    badgeCls: 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30',
    dotCls: 'bg-rose-600 dark:bg-rose-400',
  },
  referencia: {
    id: 'referencia',
    label: 'Referência',
    badgeCls: 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border-indigo-500/30',
    dotCls: 'bg-indigo-600 dark:bg-indigo-400',
  },
};

function getTaskCommentsList(task) {
  if (!task) return [];
  if (Array.isArray(task.comments)) return task.comments;
  if (Array.isArray(task.checklist)) {
    return task.checklist
      .filter((item) => item && typeof item === 'object' && item.kind === 'comment')
      .sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime());
  }
  return [];
}

function renderCommentWithClickableLinks(text) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  return String(text || '')
    .split(urlRegex)
    .map((part, idx) =>
      /^https?:\/\/[^\s]+$/.test(part) ? (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-teal-700 dark:text-teal-300 underline break-all hover:opacity-80"
        >
          {part}
        </a>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
}

const DISCUSSION_CATEGORIES = {
  adjustment: { label: 'Ajuste no ISAAC', color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  bugfix: { label: 'Correção de Bug', color: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' },
  new_feature: { label: 'Nova Funcionalidade', color: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30' },
  ux_design: { label: 'UX / Layout', color: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30' },
  general: { label: 'Alinhamento Geral', color: 'bg-stone-500/15 text-stone-700 dark:text-stone-300 border-stone-500/30' },
};

const DIRECTIVE_STATUS_META = {
  draft_review: { label: 'Rascunho', badge: 'bg-stone-100 dark:bg-slate-700 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-slate-600' },
  queued_for_agent: { label: 'Na Fila do Agente', badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  agent_studying: { label: 'Em Estudo (Aprovação)', badge: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30' },
  approved_implementing: { label: 'Aprovada (Executando)', badge: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30' },
  implemented: { label: 'Implementada', badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  rejected: { label: 'Recusada', badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' },
};

const DIFFICULTY_META = {
  low: { label: 'Baixo', badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  medium: { label: 'Médio', badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  high: { label: 'Alto', badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' },
};

const formatDirectiveCode = (num) => (num !== undefined && num !== null ? `#${String(num).padStart(3, '0')}` : '#---');

export default function AdminProjectPlanning({ currentUser }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [members, setMembers] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [notificationsLog, setNotificationsLog] = useState([]);

  // Modo de visualização: 'kanban' | 'roadmap' | 'list' | 'discussions' | 'builder_queue'
  const [viewMode, setViewMode] = useState('kanban');

  // Estados da Ponte Equipe ⇄ Agente Builder (Sala da Equipe + Fila)
  const [discussions, setDiscussions] = useState([]);
  const [directives, setDirectives] = useState([]);
  const [selectedDiscussionId, setSelectedDiscussionId] = useState(null);
  const [discussionMessages, setDiscussionMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [discussionSearch, setDiscussionSearch] = useState('');
  const [newMessageContent, setNewMessageContent] = useState('');
  const [newMessageType, setNewMessageType] = useState('comment');
  const [sendingMessage, setSendingMessage] = useState(false);

  const [isNewDiscussionModalOpen, setIsNewDiscussionModalOpen] = useState(false);
  const [newDiscussionForm, setNewDiscussionForm] = useState({
    title: '',
    category: 'adjustment',
    linked_task_id: '',
    linked_milestone_id: '',
    initial_message: '',
    message_type: 'comment',
  });
  const [creatingDiscussion, setCreatingDiscussion] = useState(false);

  const [isGenerateDirectiveModalOpen, setIsGenerateDirectiveModalOpen] = useState(false);
  const [generateDirectiveForm, setGenerateDirectiveForm] = useState({
    priority: 'medium',
    autoQueue: true,
    createKanbanTask: false,
    customNotes: '',
  });
  const [generatingDirective, setGeneratingDirective] = useState(false);

  const [directiveStatusFilter, setDirectiveStatusFilter] = useState('all');
  const [isDirectiveModalOpen, setIsDirectiveModalOpen] = useState(false);
  const [editingDirective, setEditingDirective] = useState(null);
  const [directiveForm, setDirectiveForm] = useState({
    title: '',
    category: 'adjustment',
    priority: 'medium',
    status: 'queued_for_agent',
    team_summary: '',
    technical_instructions: '',
    acceptance_criteria: '',
    affected_areas: '',
  });
  const [savingDirective, setSavingDirective] = useState(false);
  const [copiedDirectiveId, setCopiedDirectiveId] = useState(null);

  // Filtros
  const [filterMilestone, setFilterMilestone] = useState('all');
  const [filterMember, setFilterMember] = useState('all');
  const [filterSearch, setFilterSearch] = useState('');

  // Modais
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [viewingTaskId, setViewingTaskId] = useState(null);

  // Comentários estruturados da Atividade
  const [newCommentText, setNewCommentText] = useState('');
  const [newCommentCategory, setNewCommentCategory] = useState('atualizacao');
  const [savingComment, setSavingComment] = useState(false);
  const [commentFilterCategory, setCommentFilterCategory] = useState('all');
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [editingCommentCategory, setEditingCommentCategory] = useState('atualizacao');
  const [updatingComment, setUpdatingComment] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState(null);
  const commentSectionRef = useRef(null);
  const commentInputRef = useRef(null);
  const pendingFocusCommentRef = useRef(false);

  const [isMilestoneModalOpen, setIsMilestoneModalOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState(null);
  const [isMilestonesManagerOpen, setIsMilestonesManagerOpen] = useState(false);

  const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [memberForm, setMemberForm] = useState({ name: '', email: '', role_title: '', phone: '', is_active: true });

  const [isNotifLogModalOpen, setIsNotifLogModalOpen] = useState(false);

  // Estados de envio e feedback
  const [sendingReminderId, setSendingReminderId] = useState(null);
  const [runningAutoCheck, setRunningAutoCheck] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg, isError = false) => {
    setToastMessage({ text: msg, isError });
    setTimeout(() => setToastMessage(null), 4000);
  };

  const loadDiscussionMessages = async (discussionId) => {
    if (!discussionId) {
      setDiscussionMessages([]);
      return;
    }
    try {
      setLoadingMessages(true);
      const msgs = await fetchProjectDiscussionMessages(discussionId);
      setDiscussionMessages(msgs || []);
    } catch (err) {
      console.error('Erro ao carregar mensagens da discussão:', err);
      showToast('Erro ao carregar mensagens da conversa.', true);
    } finally {
      setLoadingMessages(false);
    }
  };

  const loadData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      else setRefreshing(true);

      const [membersData, milestonesData, tasksData, discussionsData, directivesData] = await Promise.all([
        fetchProjectMembers(),
        fetchProjectMilestones(),
        fetchProjectTasks(),
        fetchProjectDiscussions().catch(() => []),
        fetchProjectBuilderDirectives('all').catch(() => []),
      ]);

      const discList = discussionsData || [];
      setMembers(membersData || []);
      setMilestones(milestonesData || []);
      setTasks(tasksData || []);
      setDiscussions(discList);
      setDirectives(directivesData || []);

      if (discList.length > 0) {
        setSelectedDiscussionId((prev) =>
          prev && discList.some((d) => d.id === prev) ? prev : discList[0].id
        );
      } else {
        setSelectedDiscussionId(null);
      }
    } catch (err) {
      console.error('Erro ao carregar dados do projeto:', err);
      showToast('Erro ao carregar dados: ' + err.message, true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    loadDiscussionMessages(selectedDiscussionId);
  }, [selectedDiscussionId]);

  const viewingTask = useMemo(
    () => tasks.find((t) => t.id === viewingTaskId) || null,
    [tasks, viewingTaskId]
  );

  useEffect(() => {
    setNewCommentText('');
    setNewCommentCategory('atualizacao');
    setCommentFilterCategory('all');
    setEditingCommentId(null);
    setEditingCommentText('');
    if (viewingTaskId && pendingFocusCommentRef.current) {
      pendingFocusCommentRef.current = false;
      setTimeout(() => {
        commentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        commentInputRef.current?.focus();
      }, 120);
    }
  }, [viewingTaskId]);

  const openTaskDetailsWithComments = (taskId) => {
    pendingFocusCommentRef.current = true;
    setViewingTaskId(taskId);
  };

  const syncTaskCommentsInList = (taskId, nextComments, nextCount) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const nonComments = Array.isArray(t.checklist)
          ? t.checklist.filter((item) => !(item && typeof item === 'object' && item.kind === 'comment'))
          : [];
        return {
          ...t,
          checklist: [...nonComments, ...(nextComments || [])],
          comments: nextComments || [],
          comments_count: typeof nextCount === 'number' ? nextCount : (nextComments || []).length,
        };
      })
    );
  };

  const handleAddTaskComment = async (e) => {
    e?.preventDefault();
    if (!viewingTask?.id || savingComment) return;
    const clean = newCommentText.trim();
    if (!clean) return;
    setSavingComment(true);
    try {
      const res = await createProjectTaskComment(viewingTask.id, {
        content: clean,
        category: newCommentCategory,
      });
      syncTaskCommentsInList(viewingTask.id, res.comments, res.comments_count);
      setNewCommentText('');
      setCommentFilterCategory('all');
      showToast('Comentário adicionado à atividade!');
    } catch (err) {
      showToast(err.message || 'Erro ao adicionar comentário.', true);
    } finally {
      setSavingComment(false);
    }
  };

  const handleSaveEditedComment = async (commentId) => {
    if (!viewingTask?.id || updatingComment) return;
    const clean = editingCommentText.trim();
    if (!clean) return;
    setUpdatingComment(true);
    try {
      const res = await updateProjectTaskComment(viewingTask.id, commentId, {
        content: clean,
        category: editingCommentCategory,
      });
      syncTaskCommentsInList(viewingTask.id, res.comments, res.comments_count);
      setEditingCommentId(null);
      setEditingCommentText('');
      showToast('Comentário atualizado!');
    } catch (err) {
      showToast(err.message || 'Erro ao editar comentário.', true);
    } finally {
      setUpdatingComment(false);
    }
  };

  const handleDeleteTaskComment = async (commentId) => {
    if (!viewingTask?.id || deletingCommentId) return;
    if (!window.confirm('Excluir este comentário da atividade?')) return;
    setDeletingCommentId(commentId);
    try {
      const res = await deleteProjectTaskComment(viewingTask.id, commentId);
      syncTaskCommentsInList(viewingTask.id, res.comments, res.comments_count);
      if (editingCommentId === commentId) {
        setEditingCommentId(null);
        setEditingCommentText('');
      }
      showToast('Comentário removido.');
    } catch (err) {
      showToast(err.message || 'Erro ao remover comentário.', true);
    } finally {
      setDeletingCommentId(null);
    }
  };

  useEffect(() => {
    if (!viewingTaskId) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setViewingTaskId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewingTaskId]);

  const activeDiscussion = useMemo(
    () => discussions.find((d) => d.id === selectedDiscussionId) || null,
    [discussions, selectedDiscussionId]
  );

  const openDiscussionsCount = useMemo(
    () => discussions.filter((d) => d.status === 'open').length,
    [discussions]
  );

  const activeQueueCount = useMemo(
    () =>
      directives.filter((d) =>
        ['queued_for_agent', 'agent_studying', 'approved_implementing'].includes(d.status)
      ).length,
    [directives]
  );

  const filteredDiscussions = useMemo(() => {
    if (!discussionSearch.trim()) return discussions;
    const q = discussionSearch.toLowerCase();
    return discussions.filter(
      (d) =>
        (d.title || '').toLowerCase().includes(q) ||
        (d.created_by_name || '').toLowerCase().includes(q)
    );
  }, [discussions, discussionSearch]);

  const filteredDirectives = useMemo(() => {
    if (directiveStatusFilter === 'all') return directives;
    return directives.filter((d) => d.status === directiveStatusFilter);
  }, [directives, directiveStatusFilter]);

  const canDeleteDiscussion = (disc) =>
    Boolean(
      currentUser?.role === 'master' ||
        currentUser?.email === 'edsonmanoel2012@gmail.com' ||
        (currentUser?.id && disc?.created_by_user_id && String(disc.created_by_user_id) === String(currentUser.id))
    );

  const handleCreateDiscussion = async (e) => {
    e.preventDefault();
    if (!newDiscussionForm.title.trim()) {
      showToast('Informe um título para o tópico de conversa.', true);
      return;
    }
    try {
      setCreatingDiscussion(true);
      const created = await createProjectDiscussion({
        title: newDiscussionForm.title.trim(),
        category: newDiscussionForm.category,
        linked_task_id: newDiscussionForm.linked_task_id || null,
        linked_milestone_id: newDiscussionForm.linked_milestone_id || null,
        initial_message: newDiscussionForm.initial_message.trim(),
        message_type: newDiscussionForm.message_type,
      });
      setIsNewDiscussionModalOpen(false);
      setNewDiscussionForm({
        title: '',
        category: 'adjustment',
        linked_task_id: '',
        linked_milestone_id: '',
        initial_message: '',
        message_type: 'comment',
      });
      await loadData(true);
      if (created?.id) setSelectedDiscussionId(created.id);
      showToast('Tópico criado na Sala da Equipe!');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setCreatingDiscussion(false);
    }
  };

  const handleDeleteDiscussion = async (disc) => {
    if (!window.confirm(`Excluir o tópico "${disc.title}" e suas mensagens?`)) return;
    try {
      await deleteProjectDiscussion(disc.id);
      showToast('Tópico excluído.');
      await loadData(true);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!selectedDiscussionId || !newMessageContent.trim()) return;
    try {
      setSendingMessage(true);
      await createProjectDiscussionMessage(selectedDiscussionId, {
        content: newMessageContent.trim(),
        message_type: newMessageType,
      });
      setNewMessageContent('');
      setNewMessageType('comment');
      await Promise.all([loadDiscussionMessages(selectedDiscussionId), loadData(true)]);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setSendingMessage(false);
    }
  };

  const handleGenerateDirective = async (e) => {
    e.preventDefault();
    if (!activeDiscussion) return;
    try {
      setGeneratingDirective(true);
      const result = await generateBuilderDirectiveFromDiscussion(activeDiscussion.id, generateDirectiveForm);
      setIsGenerateDirectiveModalOpen(false);
      setGenerateDirectiveForm({
        priority: 'medium',
        autoQueue: true,
        createKanbanTask: false,
        customNotes: '',
      });
      await Promise.all([loadDiscussionMessages(activeDiscussion.id), loadData(true)]);
      const code = formatDirectiveCode(result?.directive?.directive_number);
      showToast(`Resumo ${code} gerado e enviado para a Fila do Builder!`);
      setViewMode('builder_queue');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setGeneratingDirective(false);
    }
  };

  const openCreateDirectiveModal = () => {
    setEditingDirective(null);
    setDirectiveForm({
      title: '',
      category: 'adjustment',
      priority: 'medium',
      status: 'queued_for_agent',
      team_summary: '',
      technical_instructions: '',
      acceptance_criteria: '',
      affected_areas: '',
    });
    setIsDirectiveModalOpen(true);
  };

  const openEditDirectiveModal = (dir) => {
    setEditingDirective(dir);
    setDirectiveForm({
      title: dir.title || '',
      category: dir.category || 'adjustment',
      priority: dir.priority || 'medium',
      status: dir.status || 'queued_for_agent',
      team_summary: dir.team_summary || '',
      technical_instructions: Array.isArray(dir.technical_instructions) ? dir.technical_instructions.join('\n') : '',
      acceptance_criteria: Array.isArray(dir.acceptance_criteria) ? dir.acceptance_criteria.join('\n') : '',
      affected_areas: Array.isArray(dir.affected_areas) ? dir.affected_areas.join(', ') : '',
    });
    setIsDirectiveModalOpen(true);
  };

  const handleSaveDirectiveModal = async (e) => {
    e.preventDefault();
    const splitLines = (txt) =>
      String(txt || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
    const splitAreas = (txt) =>
      String(txt || '')
        .split(/[,\r\n]/)
        .map((s) => s.trim())
        .filter(Boolean);

    const payload = {
      title: directiveForm.title.trim(),
      category: directiveForm.category,
      priority: directiveForm.priority,
      status: directiveForm.status,
      team_summary: directiveForm.team_summary.trim(),
      technical_instructions: splitLines(directiveForm.technical_instructions),
      acceptance_criteria: splitLines(directiveForm.acceptance_criteria),
      affected_areas: splitAreas(directiveForm.affected_areas),
    };

    try {
      setSavingDirective(true);
      if (editingDirective) {
        await updateProjectBuilderDirective(editingDirective.id, payload);
        showToast(`Diretiva ${formatDirectiveCode(editingDirective.directive_number)} atualizada!`);
      } else {
        await createProjectBuilderDirective(payload);
        showToast('Instrução criada na Fila do Builder!');
      }
      setIsDirectiveModalOpen(false);
      await loadData(true);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setSavingDirective(false);
    }
  };

  const handleDeleteDirective = async (dir) => {
    const code = formatDirectiveCode(dir.directive_number);
    if (!window.confirm(`Excluir a diretiva ${code} ("${dir.title}") da Fila do Builder?`)) return;
    try {
      await deleteProjectBuilderDirective(dir.id);
      showToast(`Diretiva ${code} removida.`);
      await loadData(true);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  const handleCopyPromptForAntigravity = async (dir) => {
    const code = formatDirectiveCode(dir.directive_number);
    const promptText = `Analise a demanda ${code} ("${dir.title}") da Fila do Builder na Gestão do Projeto, apresente os lados positivos, negativos e o grau de dificuldade, e peça minha aprovação.`;
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedDirectiveId(dir.id);
      setTimeout(() => setCopiedDirectiveId((cur) => (cur === dir.id ? null : cur)), 2500);
      showToast(`Prompt da demanda ${code} copiado para colar no Antigravity!`);
    } catch {
      showToast('Não foi possível copiar automaticamente. Selecione e copie o código manualmente.', true);
    }
  };

  // Métricas do Projeto
  const projectMetrics = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress' || t.status === 'in_review').length;
    const pending = tasks.filter((t) => t.status === 'pending').length;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const urgentCount = tasks.filter((t) => {
      if (t.status === 'completed' || !t.due_date) return false;
      const due = new Date(t.due_date + 'T00:00:00');
      const diffDays = Math.ceil((due - today) / (1000 * 60 * 60 * 24));
      return diffDays <= 2;
    }).length;

    const progressPercent = total > 0 ? Math.round((completed / total) * 100) : 0;

    return { total, completed, inProgress, pending, urgentCount, progressPercent };
  }, [tasks]);

  // Filtragem de Tarefas
  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (filterMilestone !== 'all' && task.milestone_id !== filterMilestone) return false;
      if (filterMember !== 'all' && task.assigned_member_id !== filterMember) return false;
      if (filterSearch.trim()) {
        const query = filterSearch.toLowerCase();
        const matchesTitle = task.title.toLowerCase().includes(query);
        const matchesDesc = (task.description || '').toLowerCase().includes(query);
        const matchesMember = (task.member?.name || '').toLowerCase().includes(query);
        if (!matchesTitle && !matchesDesc && !matchesMember) return false;
      }
      return true;
    });
  }, [tasks, filterMilestone, filterMember, filterSearch]);

  // Ações de Membros
  const handleSaveMember = async (e) => {
    e.preventDefault();
    if (!memberForm.name.trim() || !memberForm.email.trim()) {
      showToast('Nome e e-mail são obrigatórios.', true);
      return;
    }

    try {
      if (editingMember) {
        await updateProjectMember(editingMember.id, memberForm);
        showToast('Membro atualizado com sucesso!');
      } else {
        await createProjectMember(memberForm);
        showToast('Novo membro adicionado com sucesso!');
      }
      setMemberForm({ name: '', email: '', role_title: '', phone: '', is_active: true });
      setEditingMember(null);
      await loadData(true);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  const handleDeleteMember = async (id, name) => {
    if (!window.confirm(`Tem certeza que deseja remover o membro "${name}"?`)) return;
    try {
      await deleteProjectMember(id);
      showToast('Membro removido.');
      await loadData(true);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  // Ações de Etapas (Milestones)
  const handleSaveMilestone = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const milestoneData = {
      title: formData.get('title'),
      description: formData.get('description'),
      status: formData.get('status') || 'in_progress',
      start_date: formData.get('start_date') || null,
      target_date: formData.get('target_date') || null,
      color: formData.get('color') || '#0f766e',
      order_index: Number(formData.get('order_index')) || 0,
    };

    try {
      if (editingMilestone) {
        await updateProjectMilestone(editingMilestone.id, milestoneData);
        showToast('Etapa atualizada com sucesso!');
      } else {
        await createProjectMilestone(milestoneData);
        showToast('Nova etapa criada com sucesso!');
      }
      setIsMilestoneModalOpen(false);
      setEditingMilestone(null);
      await loadData(true);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  const handleDeleteMilestone = async (id, title) => {
    if (!window.confirm(`Excluir a etapa "${title}"? As atividades associadas não serão apagadas.`)) return;
    try {
      await deleteProjectMilestone(id);
      showToast('Etapa excluída.');
      await loadData(true);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  // Ações de Atividades (Tasks)
  const handleSaveTask = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const taskData = {
      title: formData.get('title'),
      description: formData.get('description'),
      milestone_id: formData.get('milestone_id') || null,
      assigned_member_id: formData.get('assigned_member_id') || null,
      status: formData.get('status'),
      priority: formData.get('priority'),
      start_date: formData.get('start_date') || null,
      due_date: formData.get('due_date') || null,
    };

    try {
      if (editingTask) {
        await updateProjectTask(editingTask.id, taskData);
        showToast('Atividade atualizada!');
      } else {
        await createProjectTask(taskData);
        showToast('Atividade criada com sucesso!');
      }
      setIsTaskModalOpen(false);
      setEditingTask(null);
      await loadData(true);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  const handleUpdateTaskStatus = async (taskId, newStatus) => {
    try {
      await updateProjectTask(taskId, { status: newStatus });
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
      );
      showToast(`Status atualizado para "${STATUS_COLUMNS.find((c) => c.id === newStatus)?.label}"`);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  const handleDeleteTask = async (id, title) => {
    if (!window.confirm(`Excluir a atividade "${title}"?`)) return;
    try {
      await deleteProjectTask(id);
      showToast('Atividade excluída.');
      await loadData(true);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  // Disparo manual de lembrete por e-mail para a tarefa
  const handleTriggerReminder = async (task) => {
    if (!task.member?.email) {
      showToast('Esta atividade não possui um responsável com e-mail associado.', true);
      return;
    }

    try {
      setSendingReminderId(task.id);
      const res = await triggerTaskReminder(task.id);
      showToast(res.message || `E-mail de cobrança enviado para ${task.member.name}!`);
      await loadData(true);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setSendingReminderId(null);
    }
  };

  // Executar checagem automática de todas as cobranças
  const handleRunAutoReminders = async () => {
    try {
      setRunningAutoCheck(true);
      const res = await runAutomatedRemindersCheck();
      if (res.dispatchedCount > 0) {
        showToast(`✅ ${res.dispatchedCount} e-mail(s) de cobrança disparado(s) com sucesso!`);
      } else {
        showToast(`ℹ️ Nenhuma cobrança pendente para hoje ou prévia imediata. (${res.scanned} tarefas analisadas)`);
      }
      await loadData(true);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setRunningAutoCheck(false);
    }
  };

  // Abrir Histórico de Notificações
  const handleOpenNotifLogs = async () => {
    try {
      setIsNotifLogModalOpen(true);
      const logs = await fetchProjectNotificationsLog();
      setNotificationsLog(logs || []);
    } catch (err) {
      showToast('Erro ao carregar logs: ' + err.message, true);
    }
  };

  // Auxiliar de cálculo de prazo
  const getDueDateBadge = (dueDate, status) => {
    if (!dueDate) return null;
    if (status === 'completed') {
      return (
        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1 shrink-0 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" /> Entregue
        </span>
      );
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(dueDate + 'T00:00:00');
    const diffDays = Math.ceil((due - today) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1 shrink-0 whitespace-nowrap">
          <AlertTriangle className="w-2.5 h-2.5" /> Atrasada ({Math.abs(diffDays)}d)
        </span>
      );
    }
    if (diffDays === 0) {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/40 animate-pulse flex items-center gap-1 shrink-0 whitespace-nowrap">
          <Clock className="w-2.5 h-2.5" /> Entrega HOJE
        </span>
      );
    }
    if (diffDays <= 2) {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1 shrink-0 whitespace-nowrap">
          <Clock className="w-2.5 h-2.5" /> {diffDays} dia(s) restante(s)
        </span>
      );
    }
    return (
      <span className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1 shrink-0 whitespace-nowrap">
        <Calendar className="w-3 h-3" /> {new Date(dueDate + 'T12:00:00Z').toLocaleDateString('pt-BR')}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-4 text-center">
        <div className="w-10 h-10 border-3 border-teal-700/30 border-t-teal-700 rounded-full animate-spin" />
        <p className="text-sm font-serif text-stone-600 dark:text-stone-400">
          Carregando governança e cronograma do projeto ISAAC...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn pb-12 w-full max-w-full min-w-0">
      {/* Toast Alert */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl border text-xs sm:text-sm font-medium flex items-center gap-3 transition-all transform animate-slideUp ${
            toastMessage.isError
              ? 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
              : 'bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
          }`}
        >
          {toastMessage.isError ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* CABEÇALHO DO MÓDULO */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-800/80 p-4 sm:p-6 rounded-3xl border border-stone-200/80 dark:border-slate-700 shadow-sm backdrop-blur-sm min-w-0">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wider uppercase bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20">
              Governança Master
            </span>
            <span className="text-xs text-stone-500 dark:text-stone-400">• Revisão Thiago</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-serif font-medium text-stone-900 dark:text-stone-100 flex items-center gap-2.5">
            <Calendar className="w-6 h-6 text-teal-700 dark:text-teal-400" />
            <span>Gestão & Cronograma do Projeto</span>
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 font-serif mt-1">
            Planejamento de etapas, sala de alinhamento da equipe e Fila Oficial de demandas para o Agente Builder Antigravity.
          </p>
        </div>

        {/* BOTÕES DE AÇÃO SUPERIORES */}
        <div className="flex flex-wrap items-center gap-2 pt-2 md:pt-0">
          <button
            onClick={() => setViewMode('discussions')}
            className={`px-3.5 py-2 rounded-xl font-medium text-xs shadow-sm transition flex items-center gap-1.5 border ${
              viewMode === 'discussions' || viewMode === 'builder_queue'
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border-amber-500/30'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Sala da Equipe & Builder</span>
            {activeQueueCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 text-amber-300 dark:bg-amber-950 dark:text-amber-200">
                {activeQueueCount}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setEditingTask(null);
              setIsTaskModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-medium text-xs shadow-sm transition flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Atividade</span>
          </button>

          <button
            onClick={() => {
              setEditingMilestone(null);
              setIsMilestoneModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-slate-700 hover:bg-stone-200 dark:hover:bg-slate-600 text-stone-700 dark:text-stone-200 font-medium text-xs transition flex items-center gap-1.5"
          >
            <FolderPlus className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Nova Etapa</span>
          </button>

          <button
            onClick={() => setIsMilestonesManagerOpen(true)}
            title="Listar, editar ou excluir as etapas definidas"
            className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-slate-700 hover:bg-stone-200 dark:hover:bg-slate-600 text-stone-700 dark:text-stone-200 font-medium text-xs transition flex items-center gap-1.5"
          >
            <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Etapas ({milestones.length})</span>
          </button>

          <button
            onClick={() => setIsMembersModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-slate-700 hover:bg-stone-200 dark:hover:bg-slate-600 text-stone-700 dark:text-stone-200 font-medium text-xs transition flex items-center gap-1.5"
          >
            <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Equipe ({members.length})</span>
          </button>

          <button
            onClick={handleRunAutoReminders}
            disabled={runningAutoCheck}
            title="Verifica tarefas que vencem hoje ou nos próximos dias e dispara as cobranças por e-mail"
            className="px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-medium text-xs transition flex items-center gap-1.5 disabled:opacity-60"
          >
            <Send className={`w-3.5 h-3.5 ${runningAutoCheck ? 'animate-pulse' : ''}`} />
            <span>{runningAutoCheck ? 'Checando...' : 'Disparar Cobranças'}</span>
          </button>

          <button
            onClick={handleOpenNotifLogs}
            className="p-2 rounded-xl bg-stone-100 dark:bg-slate-700 hover:bg-stone-200 dark:hover:bg-slate-600 text-stone-600 dark:text-stone-300 transition"
            title="Histórico de E-mails Enviados"
          >
            <Mail className="w-4 h-4" />
          </button>

          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="p-2 rounded-xl bg-stone-100 dark:bg-slate-700 hover:bg-stone-200 dark:hover:bg-slate-600 text-stone-600 dark:text-stone-300 transition"
            title="Atualizar Dados"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* CARDS EXECUTIVOS & BARRA DE PROGRESSO GLOBAL (Ocultos em dispositivos móveis/celulares) */}
      <div className="hidden md:grid md:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Progresso Global */}
        <div className="bg-white dark:bg-slate-800/80 p-5 rounded-3xl border border-stone-200/80 dark:border-slate-700 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-serif text-stone-500 dark:text-stone-400">Progresso Geral</span>
            <span className="text-sm font-bold text-teal-700 dark:text-teal-400">
              {projectMetrics.progressPercent}%
            </span>
          </div>
          <div className="w-full bg-stone-100 dark:bg-slate-700 h-2.5 rounded-full overflow-hidden mb-2">
            <div
              className="bg-teal-600 h-full rounded-full transition-all duration-700"
              style={{ width: `${projectMetrics.progressPercent}%` }}
            />
          </div>
          <span className="text-[11px] text-stone-400 dark:text-stone-500">
            {projectMetrics.completed} de {projectMetrics.total} atividades concluídas
          </span>
        </div>

        {/* Card 2: Em Andamento */}
        <div className="bg-white dark:bg-slate-800/80 p-5 rounded-3xl border border-stone-200/80 dark:border-slate-700 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-serif text-stone-500 dark:text-stone-400 block mb-1">Em Andamento</span>
            <span className="text-2xl font-bold text-stone-900 dark:text-stone-100">
              {projectMetrics.inProgress}
            </span>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        {/* Card 3: Concluídas */}
        <div className="bg-white dark:bg-slate-800/80 p-5 rounded-3xl border border-stone-200/80 dark:border-slate-700 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-serif text-stone-500 dark:text-stone-400 block mb-1">Entregas Feitas</span>
            <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {projectMetrics.completed}
            </span>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* Card 4: Entregas Iminentes / Críticas */}
        <div className="bg-white dark:bg-slate-800/80 p-5 rounded-3xl border border-stone-200/80 dark:border-slate-700 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-serif text-stone-500 dark:text-stone-400 block mb-1">Prazos Próximos</span>
            <span className={`text-2xl font-bold ${projectMetrics.urgentCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-stone-900 dark:text-stone-100'}`}>
              {projectMetrics.urgentCount}
            </span>
          </div>
          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${projectMetrics.urgentCount > 0 ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400' : 'bg-stone-100 dark:bg-slate-700 text-stone-400'}`}>
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* BARRA DE CONTROLE: MODOS DE VISUALIZAÇÃO E FILTROS */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-slate-800/60 p-4 rounded-2xl border border-stone-200/80 dark:border-slate-700 shadow-sm">
        {/* Alternador de Visualização */}
        <div className="flex flex-wrap items-center gap-1 bg-stone-100 dark:bg-slate-900/60 p-1 rounded-xl">
          <button
            onClick={() => setViewMode('kanban')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
              viewMode === 'kanban'
                ? 'bg-white dark:bg-slate-800 text-teal-800 dark:text-teal-300 shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            <Kanban className="w-3.5 h-3.5" />
            <span>Quadro Kanban</span>
          </button>

          <button
            onClick={() => setViewMode('roadmap')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
              viewMode === 'roadmap'
                ? 'bg-white dark:bg-slate-800 text-teal-800 dark:text-teal-300 shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Linha do Tempo (Roadmap)</span>
          </button>

          <button
            onClick={() => setViewMode('list')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
              viewMode === 'list'
                ? 'bg-white dark:bg-slate-800 text-teal-800 dark:text-teal-300 shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Lista Detalhada</span>
          </button>

          <button
            onClick={() => setViewMode('discussions')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
              viewMode === 'discussions'
                ? 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Sala da Equipe (Chat)</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
              {openDiscussionsCount > 0 ? openDiscussionsCount : discussions.length}
            </span>
          </button>

          <button
            onClick={() => setViewMode('builder_queue')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
              viewMode === 'builder_queue'
                ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Fila do Builder (Antigravity)</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
              {activeQueueCount > 0 ? activeQueueCount : directives.length}
            </span>
          </button>
        </div>

        {/* Filtros de Busca e Seleção (apenas Kanban/Roadmap/Lista) */}
        {(viewMode === 'kanban' || viewMode === 'roadmap' || viewMode === 'list') && (
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto min-w-0">
          {/* Busca por texto */}
          <div className="relative w-full sm:w-auto sm:flex-initial min-w-0">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              placeholder="Buscar atividade..."
              value={filterSearch}
              onChange={(e) => setFilterSearch(e.target.value)}
              className="w-full sm:w-48 pl-8 pr-3 py-1.5 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-800 dark:text-stone-200 focus:outline-none focus:border-teal-600"
            />
          </div>

          {/* Filtro por Etapa + Atalho Gerenciar Etapas */}
          <div className="flex items-center gap-1 w-full sm:w-auto min-w-0">
            <select
              value={filterMilestone}
              onChange={(e) => setFilterMilestone(e.target.value)}
              className="flex-1 sm:flex-initial min-w-0 max-w-full px-2.5 py-1.5 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-700 dark:text-stone-300 focus:outline-none focus:border-teal-600"
            >
              <option value="all">Todas as Etapas ({milestones.length})</option>
              {milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setIsMilestonesManagerOpen(true)}
              title="Gerenciar / Editar Etapas"
              aria-label="Gerenciar ou editar etapas"
              className="p-1.5 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-stone-500 dark:text-stone-300 hover:text-teal-700 dark:hover:text-teal-300 hover:border-teal-600/50 transition shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Filtro por Responsável */}
          <select
            value={filterMember}
            onChange={(e) => setFilterMember(e.target.value)}
            className="w-full sm:w-auto min-w-0 max-w-full px-2.5 py-1.5 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-700 dark:text-stone-300 focus:outline-none focus:border-teal-600"
          >
            <option value="all">Todos os Responsáveis</option>
            {members.map((mem) => (
              <option key={mem.id} value={mem.id}>
                {mem.name} ({mem.role_title})
              </option>
            ))}
          </select>
        </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 1. VISÃO QUADRO KANBAN */}
      {/* ========================================================================= */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 items-start">
          {STATUS_COLUMNS.map((column) => {
            const colTasks = filteredTasks.filter((t) => t.status === column.id);

            return (
              <div
                key={column.id}
                className="bg-stone-100/60 dark:bg-slate-800/40 rounded-3xl p-2.5 sm:p-3 border border-stone-200/60 dark:border-slate-700/60 flex flex-col min-h-0 md:min-h-[420px] min-w-0 w-full max-w-full overflow-hidden"
              >
                {/* Cabeçalho da Coluna */}
                <div className="flex items-center justify-between px-3 py-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full border shrink-0 ${column.color.split(' ')[0]} bg-current`} />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-700 dark:text-stone-300 truncate">
                      {column.label}
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white dark:bg-slate-700 text-stone-600 dark:text-stone-300 shadow-2xs shrink-0">
                    {colTasks.length}
                  </span>
                </div>

                {/* Lista de Cards da Coluna */}
                <div className="space-y-3 flex-1 min-w-0">
                  {colTasks.map((task) => (
                    <div
                      key={task.id}
                      onClick={() => setViewingTaskId(task.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.target === e.currentTarget) {
                          setViewingTaskId(task.id);
                        }
                      }}
                      className="bg-white dark:bg-slate-800 p-3 sm:p-4 rounded-2xl border border-stone-200/80 dark:border-slate-700 hover:border-teal-600/50 dark:hover:border-teal-500/50 shadow-xs hover:shadow-md transition-all space-y-3 group cursor-pointer min-w-0 w-full max-w-full overflow-hidden"
                    >
                      {/* Topo do Card: Etapa e Prioridade */}
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        {task.milestone ? (
                          <span
                            className="px-2 py-0.5 rounded-md text-[10px] font-medium truncate min-w-0 max-w-[65%] sm:max-w-[140px]"
                            style={{
                              backgroundColor: `${task.milestone.color || '#0f766e'}18`,
                              color: task.milestone.color || '#0f766e',
                            }}
                          >
                            {task.milestone.title}
                          </span>
                        ) : (
                          <span className="text-[10px] text-stone-400 truncate">Sem etapa</span>
                        )}

                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium border shrink-0 ${
                            PRIORITY_BADGES[task.priority]?.bg || PRIORITY_BADGES.medium.bg
                          }`}
                        >
                          {PRIORITY_BADGES[task.priority]?.label || 'Média'}
                        </span>
                      </div>

                      {/* Título e Descrição */}
                      <div className="min-w-0 break-words">
                        <h4 className="text-xs sm:text-sm font-medium text-stone-900 dark:text-stone-100 leading-snug">
                          {task.title}
                        </h4>
                        {task.description && (
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-2 mt-1 leading-relaxed">
                            {task.description}
                          </p>
                        )}
                      </div>

                      {/* Responsável e Prazo */}
                      <div className="pt-2 border-t border-stone-100 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div className="w-5 h-5 rounded-full bg-teal-700/10 text-teal-800 dark:text-teal-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                            {task.member?.name ? task.member.name.charAt(0).toUpperCase() : '?'}
                          </div>
                          <span className="text-[11px] text-stone-700 dark:text-stone-300 font-medium truncate">
                            {task.member?.name || 'Não atribuído'}
                          </span>
                        </div>

                        {getDueDateBadge(task.due_date, task.status)}
                      </div>

                      {/* Rodapé de Ações do Card */}
                      <div
                        className="pt-2 border-t border-stone-100/80 dark:border-slate-700/40 flex flex-wrap items-center justify-between gap-2 min-w-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* Seletor Rápido de Status */}
                        <select
                          aria-label="Alterar status da atividade"
                          value={task.status}
                          onChange={(e) => handleUpdateTaskStatus(task.id, e.target.value)}
                          className="flex-1 min-w-[115px] max-w-full text-[11px] sm:text-[10px] bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-lg px-2 py-1.5 sm:py-1 text-stone-600 dark:text-stone-300 focus:outline-none truncate"
                        >
                          {STATUS_COLUMNS.map((col) => (
                            <option key={col.id} value={col.id}>
                              Mover: {col.label}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-1 shrink-0 ml-auto">
                          {/* Abrir Comentários Estruturados */}
                          {(() => {
                            const cCount = getTaskCommentsList(task).length;
                            return (
                              <button
                                type="button"
                                onClick={() => openTaskDetailsWithComments(task.id)}
                                title={
                                  cCount > 0
                                    ? `${cCount} comentário(s) — clique para visualizar ou adicionar`
                                    : 'Adicionar comentário na atividade'
                                }
                                className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition flex items-center gap-1 cursor-pointer shrink-0 ${
                                  cCount > 0
                                    ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 hover:bg-teal-100'
                                    : 'text-stone-500 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-stone-100 dark:hover:bg-slate-700'
                                }`}
                              >
                                <MessageSquare className="w-3 h-3 shrink-0" />
                                <span>{cCount > 0 ? cCount : '+'}</span>
                              </button>
                            );
                          })()}

                          {/* Botão de Cobrar por E-mail */}
                          {task.member?.email && task.status !== 'completed' && (
                            <button
                              onClick={() => handleTriggerReminder(task)}
                              disabled={sendingReminderId === task.id}
                              title={`Enviar cobrança por e-mail para ${task.member.name}`}
                              className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition disabled:opacity-50 shrink-0"
                            >
                              <Send className={`w-3 h-3 ${sendingReminderId === task.id ? 'animate-spin' : ''}`} />
                            </button>
                          )}

                          {/* Editar */}
                          <button
                            onClick={() => {
                              setEditingTask(task);
                              setIsTaskModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-slate-700 transition shrink-0"
                            title="Editar Atividade"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>

                          {/* Excluir */}
                          <button
                            onClick={() => handleDeleteTask(task.id, task.title)}
                            className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition shrink-0"
                            title="Excluir Atividade"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  {colTasks.length === 0 && (
                    <div className="py-8 text-center border-2 border-dashed border-stone-200 dark:border-slate-700/60 rounded-2xl">
                      <p className="text-[11px] text-stone-400">Nenhuma atividade</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. VISÃO CRONOGRAMA / LINHA DO TEMPO (ROADMAP) */}
      {/* ========================================================================= */}
      {viewMode === 'roadmap' && (
        <div className="space-y-6">
          {milestones.map((milestone) => {
            const milestoneTasks = filteredTasks.filter((t) => t.milestone_id === milestone.id);
            const mTotal = milestoneTasks.length;
            const mCompleted = milestoneTasks.filter((t) => t.status === 'completed').length;
            const mPercent = mTotal > 0 ? Math.round((mCompleted / mTotal) * 100) : 0;

            return (
              <div
                key={milestone.id}
                className="bg-white dark:bg-slate-800/90 rounded-3xl border border-stone-200/80 dark:border-slate-700 shadow-sm p-4 sm:p-6 space-y-4 min-w-0 overflow-hidden"
              >
                {/* Cabeçalho da Etapa / Marco */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-100 dark:border-slate-700/60">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="w-3.5 h-12 rounded-full shrink-0"
                      style={{ backgroundColor: milestone.color || '#0f766e' }}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                          {milestone.title}
                        </h3>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider shrink-0"
                          style={{
                            backgroundColor: `${milestone.color || '#0f766e'}15`,
                            color: milestone.color || '#0f766e',
                          }}
                        >
                          {milestone.status === 'completed' ? 'Concluída' : 'Em Andamento'}
                        </span>
                      </div>
                      {milestone.description && (
                        <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 max-w-2xl leading-relaxed">
                          {milestone.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Datas e Ações da Etapa */}
                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3">
                    <div className="text-right text-xs text-stone-500 dark:text-stone-400">
                      <div className="flex items-center gap-1 justify-end font-medium text-stone-700 dark:text-stone-300">
                        <Calendar className="w-3.5 h-3.5 text-teal-600" />
                        <span>
                          {milestone.target_date
                            ? `Entrega: ${new Date(milestone.target_date + 'T12:00:00Z').toLocaleDateString('pt-BR')}`
                            : 'Prazo não definido'}
                        </span>
                      </div>
                      <span className="text-[11px] text-stone-400">
                        {mCompleted} de {mTotal} tarefas ({mPercent}%)
                      </span>
                    </div>

                    <button
                      onClick={() => {
                        setEditingMilestone(milestone);
                        setIsMilestoneModalOpen(true);
                      }}
                      className="p-2 rounded-xl text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-slate-700 transition"
                      title="Editar Etapa"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => handleDeleteMilestone(milestone.id, milestone.title)}
                      className="p-2 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                      title="Excluir Etapa"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Barra de Progresso da Etapa */}
                <div className="w-full bg-stone-100 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${mPercent}%`,
                      backgroundColor: milestone.color || '#0f766e',
                    }}
                  />
                </div>

                {/* Lista de Atividades Vinculadas a este Marco */}
                <div className="space-y-2 pt-2">
                  {milestoneTasks.map((task) => (
                    <div
                      key={task.id}
                      onClick={() => setViewingTaskId(task.id)}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/60 dark:border-slate-700/60 hover:border-teal-600/40 transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUpdateTaskStatus(
                              task.id,
                              task.status === 'completed' ? 'in_progress' : 'completed'
                            );
                          }}
                          className={`w-5 h-5 rounded-md border flex items-center justify-center transition shrink-0 ${
                            task.status === 'completed'
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-stone-300 dark:border-slate-600 hover:border-teal-600'
                          }`}
                        >
                          {task.status === 'completed' && <CheckCircle2 className="w-3.5 h-3.5" />}
                        </button>

                        <div className="min-w-0">
                          <span
                            className={`text-xs sm:text-sm font-medium block truncate ${
                              task.status === 'completed'
                                ? 'line-through text-stone-400 dark:text-stone-500'
                                : 'text-stone-900 dark:text-stone-100'
                            }`}
                          >
                            {task.title}
                          </span>
                          <span className="text-[11px] text-stone-500 dark:text-stone-400">
                            Responsável: {task.member?.name || 'Não definido'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 justify-between sm:justify-end">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium border shrink-0 ${
                            PRIORITY_BADGES[task.priority]?.bg || PRIORITY_BADGES.medium.bg
                          }`}
                        >
                          {PRIORITY_BADGES[task.priority]?.label}
                        </span>

                        {getDueDateBadge(task.due_date, task.status)}

                        {task.member?.email && task.status !== 'completed' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTriggerReminder(task);
                            }}
                            disabled={sendingReminderId === task.id}
                            className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 text-[11px] font-medium transition flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" />
                            <span>Cobrar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {milestoneTasks.length === 0 && (
                    <p className="text-xs text-stone-400 text-center py-4">
                      Nenhuma atividade vinculada a esta etapa ainda.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. VISÃO LISTA DETALHADA */}
      {/* ========================================================================= */}
      {viewMode === 'list' && (
        <div className="bg-white dark:bg-slate-800 rounded-3xl border border-stone-200/80 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="overflow-auto max-h-[62dvh]">
            <table className="w-full text-left text-xs text-stone-600 dark:text-stone-300">
              <thead className="sticky top-0 z-10 bg-stone-50 dark:bg-slate-900 border-b border-stone-200 dark:border-slate-700 uppercase tracking-wider text-[10px] text-stone-500 dark:text-stone-400 font-semibold">
                <tr>
                  <th className="py-3.5 px-4">Atividade</th>
                  <th className="py-3.5 px-4">Etapa</th>
                  <th className="py-3.5 px-4">Responsável</th>
                  <th className="py-3.5 px-4">Prioridade</th>
                  <th className="py-3.5 px-4">Prazo</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-slate-700/60">
                {filteredTasks.map((task) => (
                  <tr
                    key={task.id}
                    onClick={() => setViewingTaskId(task.id)}
                    className="hover:bg-stone-50/80 dark:hover:bg-slate-700/30 transition cursor-pointer"
                  >
                    <td className="py-3.5 px-4 font-medium text-stone-900 dark:text-stone-100 max-w-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate">{task.title}</span>
                        {getTaskCommentsList(task).length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openTaskDetailsWithComments(task.id);
                            }}
                            title="Ver comentários desta atividade"
                            className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <MessageSquare className="w-2.5 h-2.5" />
                            <span>{getTaskCommentsList(task).length}</span>
                          </button>
                        )}
                      </div>
                      {task.description && (
                        <div className="text-[11px] text-stone-400 truncate">{task.description}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {task.milestone ? (
                        <span
                          className="px-2 py-0.5 rounded-md text-[10px] font-medium"
                          style={{
                            backgroundColor: `${task.milestone.color || '#0f766e'}15`,
                            color: task.milestone.color || '#0f766e',
                          }}
                        >
                          {task.milestone.title}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {task.member ? (
                        <div>
                          <span className="font-medium text-stone-800 dark:text-stone-200">{task.member.name}</span>
                          <span className="block text-[10px] text-stone-400">{task.member.email}</span>
                        </div>
                      ) : (
                        <span className="text-stone-400">Não definido</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                          PRIORITY_BADGES[task.priority]?.bg || PRIORITY_BADGES.medium.bg
                        }`}
                      >
                        {PRIORITY_BADGES[task.priority]?.label}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">{getDueDateBadge(task.due_date, task.status)}</td>
                    <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={task.status}
                        onChange={(e) => handleUpdateTaskStatus(task.id, e.target.value)}
                        className="text-[11px] bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-lg px-2 py-1 text-stone-700 dark:text-stone-300 focus:outline-none"
                      >
                        {STATUS_COLUMNS.map((col) => (
                          <option key={col.id} value={col.id}>
                            {col.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        {task.member?.email && task.status !== 'completed' && (
                          <button
                            onClick={() => handleTriggerReminder(task)}
                            disabled={sendingReminderId === task.id}
                            title="Disparar cobrança por e-mail"
                            className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 transition"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setEditingTask(task);
                            setIsTaskModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition"
                          title="Editar"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteTask(task.id, task.title)}
                          className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 transition"
                          title="Excluir"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. VISÃO SALA DA EQUIPE (CONVERSAS AUTORIZADAS ⇄ SÍNTESE BUILDER) */}
      {/* ========================================================================= */}
      {viewMode === 'discussions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Coluna Esquerda: Lista de Tópicos */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-800/90 rounded-3xl border border-stone-200/80 dark:border-slate-700 shadow-sm p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  Tópicos da Equipe ({discussions.length})
                </h3>
              </div>
              <button
                onClick={() => setIsNewDiscussionModalOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nova Conversa</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                placeholder="Buscar tópico ou autor..."
                value={discussionSearch}
                onChange={(e) => setDiscussionSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-800 dark:text-stone-200 focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {filteredDiscussions.map((disc) => {
                const isSelected = disc.id === selectedDiscussionId;
                const catMeta = DISCUSSION_CATEGORIES[disc.category] || DISCUSSION_CATEGORIES.adjustment;
                const isSummarized = disc.status === 'summarized';
                return (
                  <div
                    key={disc.id}
                    onClick={() => setSelectedDiscussionId(disc.id)}
                    className={`w-full text-left p-3.5 rounded-2xl border cursor-pointer transition space-y-2 ${
                      isSelected
                        ? 'bg-amber-500/10 border-amber-500/50 dark:bg-amber-500/15'
                        : 'bg-stone-50/70 dark:bg-slate-900/50 border-stone-200/70 dark:border-slate-700/70 hover:border-teal-600/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${catMeta.color}`}>
                        {catMeta.label}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            isSummarized
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                          }`}
                        >
                          {isSummarized ? 'Resumo na Fila' : 'Em Debate'}
                        </span>
                        {canDeleteDiscussion(disc) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteDiscussion(disc);
                            }}
                            title="Excluir Tópico"
                            className="p-1 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h4 className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100 leading-snug line-clamp-2">
                      {disc.title}
                    </h4>

                    <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                      <span className="truncate">Por {disc.created_by_name}</span>
                      <span className="shrink-0">
                        {disc.messages_count || 0} msg •{' '}
                        {new Date(disc.last_message_at || disc.created_at).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                  </div>
                );
              })}

              {filteredDiscussions.length === 0 && (
                <div className="py-10 text-center border-2 border-dashed border-stone-200 dark:border-slate-700 rounded-2xl px-4 space-y-2">
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Nenhum tópico de conversa encontrado.
                  </p>
                  <button
                    onClick={() => setIsNewDiscussionModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 transition"
                  >
                    + Iniciar Nova Conversa
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Coluna Direita: Mensagens & Botão de Resumo para o Builder */}
          <div className="lg:col-span-8 bg-white dark:bg-slate-800/90 rounded-3xl border border-stone-200/80 dark:border-slate-700 shadow-sm p-5 flex flex-col min-h-[560px]">
            {activeDiscussion ? (
              <>
                {/* Cabeçalho do Tópico Ativo */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-stone-100 dark:border-slate-700">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                          (DISCUSSION_CATEGORIES[activeDiscussion.category] || DISCUSSION_CATEGORIES.adjustment).color
                        }`}
                      >
                        {(DISCUSSION_CATEGORIES[activeDiscussion.category] || DISCUSSION_CATEGORIES.adjustment).label}
                      </span>
                      {activeDiscussion.milestone?.title && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-stone-100 dark:bg-slate-700 text-stone-700 dark:text-stone-300">
                          Etapa: {activeDiscussion.milestone.title}
                        </span>
                      )}
                      {activeDiscussion.task?.title && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-teal-500/10 text-teal-700 dark:text-teal-300">
                          Kanban: {activeDiscussion.task.title}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base sm:text-lg font-serif font-medium text-stone-900 dark:text-stone-100">
                      {activeDiscussion.title}
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Aberto por <strong className="text-stone-700 dark:text-stone-200">{activeDiscussion.created_by_name}</strong> •{' '}
                      As mensagens marcadas como <strong>Decisão da Equipe</strong> têm prioridade máxima na geração do resumo para o Builder.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeDiscussion.status === 'summarized' && (
                      <button
                        type="button"
                        onClick={() => setViewMode('builder_queue')}
                        className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-slate-700 hover:bg-stone-200 dark:hover:bg-slate-600 text-stone-700 dark:text-stone-200 text-xs font-medium transition flex items-center gap-1.5"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>Ver na Fila</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsGenerateDirectiveModalOpen(true)}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-semibold text-xs shadow-sm transition flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Gerar Resumo p/ Agente Builder</span>
                    </button>
                  </div>
                </div>

                {/* Lista Cronológica de Mensagens */}
                <div className="flex-1 py-4 space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {loadingMessages ? (
                    <div className="py-12 text-center text-xs text-stone-400">
                      Carregando histórico da equipe...
                    </div>
                  ) : discussionMessages.length === 0 ? (
                    <div className="py-12 text-center border-2 border-dashed border-stone-200 dark:border-slate-700/70 rounded-2xl">
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        Nenhuma mensagem ainda. Comece registrando o contexto ou a instrução de ajuste abaixo.
                      </p>
                    </div>
                  ) : (
                    discussionMessages.map((msg) => {
                      const isAgent = msg.message_type === 'agent_update' || msg.author_role === 'agent';
                      const isDecision = msg.message_type === 'decision_note';

                      return (
                        <div
                          key={msg.id}
                          className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                            isAgent
                              ? 'bg-indigo-500/10 border-indigo-500/30 text-stone-800 dark:text-stone-100'
                              : isDecision
                              ? 'bg-amber-500/10 border-amber-500/40 text-stone-900 dark:text-stone-100'
                              : 'bg-stone-50 dark:bg-slate-900/70 border-stone-200/80 dark:border-slate-700 text-stone-800 dark:text-stone-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {isAgent ? (
                                <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                  <Bot className="w-3.5 h-3.5" />
                                </span>
                              ) : (
                                <span className="w-6 h-6 rounded-full bg-teal-700/15 text-teal-800 dark:text-teal-300 font-bold text-[11px] flex items-center justify-center shrink-0">
                                  {(msg.author_name || 'A').charAt(0).toUpperCase()}
                                </span>
                              )}
                              <span className="font-semibold text-stone-900 dark:text-stone-100">
                                {msg.author_name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-stone-200/70 dark:bg-slate-800 text-stone-600 dark:text-stone-300">
                                {isAgent ? 'Sistema / Agente' : msg.author_role === 'master' ? 'Master' : 'Equipe Admin'}
                              </span>
                              {isDecision && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950 flex items-center gap-1">
                                  <Pin className="w-2.5 h-2.5" /> Decisão da Equipe
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-stone-400">
                              {new Date(msg.created_at).toLocaleString('pt-BR')}
                            </span>
                          </div>

                          <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap pl-8">
                            {msg.content}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Composer de Nova Mensagem */}
                <form onSubmit={handleSendMessage} className="pt-3 border-t border-stone-100 dark:border-slate-700 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setNewMessageType('comment')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                          newMessageType === 'comment'
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-stone-50 dark:bg-slate-900 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-slate-700'
                        }`}
                      >
                        Comentário da Equipe
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewMessageType('decision_note')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition flex items-center gap-1 ${
                          newMessageType === 'decision_note'
                            ? 'bg-amber-500 text-slate-950 border-amber-500 font-semibold'
                            : 'bg-stone-50 dark:bg-slate-900 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-slate-700'
                        }`}
                      >
                        <Pin className="w-3 h-3" />
                        <span>Marcar como Decisão Oficial</span>
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={3}
                    value={newMessageContent}
                    onChange={(e) => setNewMessageContent(e.target.value)}
                    placeholder="Escreva aqui ajustes, correções, regras de negócio ou decisões definidas pela equipe..."
                    className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-2xl text-xs sm:text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600 resize-y min-h-[78px]"
                  />

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={sendingMessage || !newMessageContent.trim()}
                      className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium shadow-sm transition flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sendingMessage ? 'Enviando...' : 'Enviar Mensagem'}</span>
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-16 px-6 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h3 className="text-base font-serif font-medium text-stone-900 dark:text-stone-100">
                  Sala de Conversa & Alinhamento da Equipe
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md leading-relaxed">
                  Crie um tópico para a equipe debater melhorias ou correções na Plataforma ISAAC. Depois de definido, gere um resumo oficial para que o Agente Builder do Antigravity estude, apresente prós/contras e peça sua aprovação.
                </p>
                <button
                  onClick={() => setIsNewDiscussionModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium shadow-sm transition flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Iniciar Primeira Conversa</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. VISÃO FILA DO BUILDER (ESTUDO TÉCNICO ANTIGRAVITY & HISTÓRICO) */}
      {/* ========================================================================= */}
      {viewMode === 'builder_queue' && (
        <div className="space-y-4">
          {/* Banner Explicativo do Fluxo */}
          <div className="bg-gradient-to-r from-indigo-950/90 via-slate-900 to-slate-900 border border-indigo-500/30 rounded-3xl p-5 text-stone-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm sm:text-base font-serif font-medium text-white">
                  Fila Oficial do Agente Builder (Antigravity)
                </h3>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed max-w-3xl">
                Fluxo governado: <strong>Conversa da Equipe</strong> → <strong>Resumo Oficial</strong> →{' '}
                <strong>Estudo Técnico no Antigravity</strong> (sempre apresentando <em>lados positivos, negativos e grau de dificuldade</em>) →{' '}
                <strong>Sua Aprovação</strong> → <strong>Implementação</strong>.
              </p>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-black/40 border border-slate-700 text-[11px] text-amber-300 font-mono">
                <Terminal className="w-3.5 h-3.5 shrink-0" />
                <span>node backend/scripts/builderBacklogCli.mjs list</span>
              </div>
            </div>

            <button
              onClick={openCreateDirectiveModal}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs shadow-sm transition flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Nova Instrução Direta</span>
            </button>
          </div>

          {/* Filtros de Status */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `Todas (${directives.length})` },
              { id: 'queued_for_agent', label: 'Na Fila do Agente' },
              { id: 'agent_studying', label: 'Em Estudo / Aprovação' },
              { id: 'implemented', label: 'Implementadas' },
              { id: 'draft_review', label: 'Rascunhos' },
            ].map((pill) => (
              <button
                key={pill.id}
                onClick={() => setDirectiveStatusFilter(pill.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                  directiveStatusFilter === pill.id
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-slate-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-slate-700 hover:border-indigo-500/40'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Cards das Diretivas */}
          <div className="space-y-4">
            {filteredDirectives.map((dir) => {
              const code = formatDirectiveCode(dir.directive_number);
              const statusMeta = DIRECTIVE_STATUS_META[dir.status] || DIRECTIVE_STATUS_META.queued_for_agent;
              const prioMeta = PRIORITY_BADGES[dir.priority] || PRIORITY_BADGES.medium;
              const catMeta = DISCUSSION_CATEGORIES[dir.category] || DISCUSSION_CATEGORIES.adjustment;
              const diffMeta = dir.difficulty_level ? DIFFICULTY_META[dir.difficulty_level] : null;
              const hasStudy =
                Boolean(dir.difficulty_level) ||
                Boolean(dir.implementation_study) ||
                (Array.isArray(dir.pros) && dir.pros.length > 0) ||
                (Array.isArray(dir.cons) && dir.cons.length > 0);
              const isCopied = copiedDirectiveId === dir.id;

              return (
                <div
                  key={dir.id}
                  className="bg-white dark:bg-slate-800/90 rounded-3xl border border-stone-200/80 dark:border-slate-700 shadow-sm p-5 space-y-4"
                >
                  {/* Cabeçalho do Card */}
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 pb-3 border-b border-stone-100 dark:border-slate-700/70">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-slate-900 text-amber-300 dark:bg-slate-950 border border-amber-500/30">
                          {code}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badge}`}>
                          {statusMeta.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${prioMeta.bg}`}>
                          Prioridade: {prioMeta.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${catMeta.color}`}>
                          {catMeta.label}
                        </span>
                      </div>

                      <h4 className="text-base font-serif font-medium text-stone-900 dark:text-stone-100">
                        {dir.title}
                      </h4>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Solicitado por <strong>{dir.created_by_name || 'Equipe'}</strong> em{' '}
                        {new Date(dir.created_at).toLocaleString('pt-BR')}
                        {dir.approved_by_name ? ` • Autorizado na fila por ${dir.approved_by_name}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyPromptForAntigravity(dir)}
                        className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-medium transition flex items-center gap-1.5"
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{isCopied ? 'Copiado!' : 'Copiar Prompt p/ Antigravity'}</span>
                      </button>

                      {dir.discussion_id && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDiscussionId(dir.discussion_id);
                            setViewMode('discussions');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-slate-700 hover:bg-stone-200 dark:hover:bg-slate-600 text-stone-700 dark:text-stone-200 text-xs font-medium transition flex items-center gap-1"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Ver Conversa</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditDirectiveModal(dir)}
                        className="p-2 rounded-xl bg-stone-100 dark:bg-slate-700 hover:bg-stone-200 dark:hover:bg-slate-600 text-stone-600 dark:text-stone-200 transition"
                        title="Editar / Alterar Status"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteDirective(dir)}
                        className="p-2 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        title="Excluir Diretiva"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Resumo e Instruções */}
                  <div className="space-y-3 text-xs">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 block mb-1">
                        Resumo Decidido pela Equipe
                      </span>
                      <p className="text-stone-800 dark:text-stone-200 leading-relaxed whitespace-pre-wrap">
                        {dir.team_summary}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {Array.isArray(dir.technical_instructions) && dir.technical_instructions.length > 0 && (
                        <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-700/70 space-y-1.5">
                          <span className="text-[11px] font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                            Instruções para o Builder
                          </span>
                          <ul className="list-disc pl-4 space-y-1 text-stone-600 dark:text-stone-300">
                            {dir.technical_instructions.map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {Array.isArray(dir.acceptance_criteria) && dir.acceptance_criteria.length > 0 && (
                        <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-700/70 space-y-1.5">
                          <span className="text-[11px] font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            Critérios de Aceite
                          </span>
                          <ul className="list-disc pl-4 space-y-1 text-stone-600 dark:text-stone-300">
                            {dir.acceptance_criteria.map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {Array.isArray(dir.affected_areas) && dir.affected_areas.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-stone-500 dark:text-stone-400 mr-1">Áreas impactadas:</span>
                        {dir.affected_areas.map((area, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-stone-100 dark:bg-slate-700 text-stone-700 dark:text-stone-200"
                          >
                            {area}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Box do Estudo Técnico do Agente Antigravity */}
                  {hasStudy ? (
                    <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5">
                          <Bot className="w-4 h-4" />
                          Estudo Técnico do Agente Builder (Antigravity)
                        </span>
                        {diffMeta && (
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${diffMeta.badge}`}>
                            Grau de Dificuldade: {diffMeta.label}
                          </span>
                        )}
                      </div>

                      {dir.implementation_study && (
                        <p className="text-stone-800 dark:text-stone-200 leading-relaxed whitespace-pre-wrap">
                          {dir.implementation_study}
                        </p>
                      )}

                      {((dir.pros || []).length > 0 || (dir.cons || []).length > 0) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {(dir.pros || []).length > 0 && (
                            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1">
                              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                <ThumbsUp className="w-3.5 h-3.5" /> Pontos Positivos
                              </span>
                              <ul className="list-disc pl-4 space-y-0.5 text-stone-700 dark:text-stone-200">
                                {dir.pros.map((p, idx) => (
                                  <li key={idx}>{p}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {(dir.cons || []).length > 0 && (
                            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-1">
                              <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1">
                                <ThumbsDown className="w-3.5 h-3.5" /> Pontos Negativos / Riscos
                              </span>
                              <ul className="list-disc pl-4 space-y-0.5 text-stone-700 dark:text-stone-200">
                                {dir.cons.map((c, idx) => (
                                  <li key={idx}>{c}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                      {dir.delivery_notes && (
                        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-900 dark:text-emerald-200">
                          <strong>Notas de Entrega:</strong> {dir.delivery_notes}
                        </div>
                      )}
                    </div>
                  ) : (
                    dir.status === 'queued_for_agent' && (
                      <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <Clock className="w-4 h-4 shrink-0" />
                          Aguardando leitura pelo Agente Builder no Antigravity para estudo de prós, contras, dificuldade e pedido de aprovação.
                        </span>
                      </div>
                    )
                  )}
                </div>
              );
            })}

            {filteredDirectives.length === 0 && (
              <div className="py-12 text-center bg-white dark:bg-slate-800/70 border-2 border-dashed border-stone-200 dark:border-slate-700 rounded-3xl space-y-2 px-4">
                <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
                  Nenhuma diretiva encontrada neste filtro da Fila do Builder.
                </p>
                <p className="text-[11px] text-stone-400">
                  Abra uma conversa na aba <strong>Sala da Equipe (Chat)</strong> e clique em{' '}
                  <strong>Gerar Resumo p/ Agente Builder</strong> ou crie uma instrução direta acima.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: DETALHES SIMPLES DA ATIVIDADE (AO CLICAR NO CARD) */}
      {/* ========================================================================= */}
      {viewingTask && (
        <div
          onClick={() => setViewingTaskId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-stone-900/60 backdrop-blur-xs animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-slate-800 rounded-3xl border border-stone-200 dark:border-slate-700 shadow-2xl p-4 sm:p-6 space-y-5 max-h-[92dvh] overflow-y-auto overflow-x-hidden"
          >
            {/* Topo: Etapa, Prioridade, Status e Fechar */}
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-stone-100 dark:border-slate-700">
              <div className="flex flex-wrap items-center gap-2">
                {viewingTask.milestone ? (
                  <span
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium"
                    style={{
                      backgroundColor: `${viewingTask.milestone.color || '#0f766e'}18`,
                      color: viewingTask.milestone.color || '#0f766e',
                    }}
                  >
                    {viewingTask.milestone.title}
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg text-[11px] bg-stone-100 dark:bg-slate-700 text-stone-500 dark:text-stone-300">
                    Sem etapa
                  </span>
                )}

                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                    PRIORITY_BADGES[viewingTask.priority]?.bg || PRIORITY_BADGES.medium.bg
                  }`}
                >
                  Prioridade: {PRIORITY_BADGES[viewingTask.priority]?.label || 'Média'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setViewingTaskId(null)}
                aria-label="Fechar detalhes"
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Título e Descrição Completa */}
            <div className="space-y-2.5">
              <h3 className="text-lg font-serif font-semibold text-stone-900 dark:text-stone-100 leading-snug">
                {viewingTask.title}
              </h3>

              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/70 dark:border-slate-700/70">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-400 mb-1.5">
                  Descrição do Escopo (Original)
                </span>
                <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-200 whitespace-pre-wrap leading-relaxed">
                  {viewingTask.description?.trim() || 'Sem descrição cadastrada.'}
                </p>
              </div>
            </div>

            {/* Informações Principais */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-stone-50/70 dark:bg-slate-900/40 border border-stone-200/60 dark:border-slate-700/60 space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 block">
                  Responsável
                </span>
                {viewingTask.member ? (
                  <div>
                    <p className="font-semibold text-stone-900 dark:text-stone-100">
                      {viewingTask.member.name}
                    </p>
                    {viewingTask.member.role_title && (
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        {viewingTask.member.role_title}
                      </p>
                    )}
                    {viewingTask.member.email && (
                      <p className="text-[11px] text-stone-400 truncate">{viewingTask.member.email}</p>
                    )}
                  </div>
                ) : (
                  <p className="text-stone-400">Não atribuído</p>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-stone-50/70 dark:bg-slate-900/40 border border-stone-200/60 dark:border-slate-700/60 space-y-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 block">
                  Prazo & Status
                </span>
                <div>{getDueDateBadge(viewingTask.due_date, viewingTask.status) || <span className="text-stone-400">Sem prazo definido</span>}</div>
                {viewingTask.start_date && (
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Início: {new Date(viewingTask.start_date + 'T12:00:00Z').toLocaleDateString('pt-BR')}
                  </p>
                )}
                {viewingTask.completed_at && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    Concluída em: {new Date(viewingTask.completed_at).toLocaleDateString('pt-BR')}
                  </p>
                )}
              </div>
            </div>

            {/* SEÇÃO ESTRUTURADA: COMENTÁRIOS & ATUALIZAÇÕES DA ATIVIDADE (INDEPENDENTE DA DESCRIÇÃO DO ESCOPO) */}
            {(() => {
              const allComments = getTaskCommentsList(viewingTask);
              const filteredComments =
                commentFilterCategory === 'all'
                  ? allComments
                  : allComments.filter((c) => c.category === commentFilterCategory);

              return (
                <div
                  ref={commentSectionRef}
                  className="p-4 rounded-2xl bg-stone-50/80 dark:bg-slate-900/50 border border-stone-200/80 dark:border-slate-700/80 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                      <h4 className="text-xs sm:text-sm font-serif font-semibold text-stone-900 dark:text-stone-100">
                        Comentários &amp; Atualizações da Atividade ({allComments.length})
                      </h4>
                    </div>
                    <span className="text-[10px] text-stone-400 dark:text-stone-500">
                      Preserva a Descrição do Escopo intacta
                    </span>
                  </div>

                  {/* Filtro rápido por categoria */}
                  {allComments.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCommentFilterCategory('all')}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border cursor-pointer transition ${
                          commentFilterCategory === 'all'
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white dark:bg-slate-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-slate-700 hover:bg-stone-100'
                        }`}
                      >
                        Todos ({allComments.length})
                      </button>
                      {Object.values(TASK_COMMENT_CATEGORIES).map((cat) => {
                        const countForCat = allComments.filter((c) => c.category === cat.id).length;
                        if (countForCat === 0) return null;
                        const active = commentFilterCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCommentFilterCategory(cat.id)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border cursor-pointer transition flex items-center gap-1.5 ${
                              active
                                ? 'bg-teal-700 text-white border-teal-700'
                                : 'bg-white dark:bg-slate-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-slate-700 hover:bg-stone-100'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white' : cat.dotCls}`} />
                            <span>{cat.label} ({countForCat})</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Lista cronológica estruturada */}
                  {filteredComments.length === 0 ? (
                    <div className="py-5 text-center rounded-2xl border border-dashed border-stone-200 dark:border-slate-700 bg-white/60 dark:bg-slate-800/40 text-[11px] text-stone-400">
                      {allComments.length === 0
                        ? 'Nenhum comentário registrado ainda. Adicione anotações, decisões ou dúvidas abaixo.'
                        : 'Nenhum comentário nesta categoria.'}
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                      {filteredComments.map((comment) => {
                        const catMeta = TASK_COMMENT_CATEGORIES[comment.category] || TASK_COMMENT_CATEGORIES.atualizacao;
                        const isEditingThis = editingCommentId === comment.id;
                        const authorInitial = String(comment.author_name || 'S').trim().charAt(0).toUpperCase();
                        const createdFmt = comment.created_at
                          ? new Date(comment.created_at).toLocaleString('pt-BR', {
                              timeZone: 'America/Sao_Paulo',
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '';

                        return (
                          <div
                            key={comment.id}
                            className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-stone-200/90 dark:border-slate-700 shadow-2xs space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-6 h-6 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                                  {authorInitial}
                                </div>
                                <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                                  {comment.author_name || 'SuperAdmin'}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${catMeta.badgeCls}`}>
                                  {catMeta.label}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
                                <span>{createdFmt}</span>
                                {comment.updated_at && <span className="italic">(editado)</span>}
                                {!isEditingThis && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingCommentId(comment.id);
                                        setEditingCommentText(comment.content || '');
                                        setEditingCommentCategory(comment.category || 'atualizacao');
                                      }}
                                      title="Editar comentário"
                                      className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deletingCommentId === comment.id}
                                      onClick={() => handleDeleteTaskComment(comment.id)}
                                      title="Excluir comentário"
                                      className="p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-stone-400 hover:text-rose-600 cursor-pointer disabled:opacity-50"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            {isEditingThis ? (
                              <div className="space-y-2 pt-1">
                                <div className="flex flex-wrap gap-1">
                                  {Object.values(TASK_COMMENT_CATEGORIES).map((cat) => (
                                    <button
                                      key={cat.id}
                                      type="button"
                                      onClick={() => setEditingCommentCategory(cat.id)}
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                                        editingCommentCategory === cat.id
                                          ? 'bg-teal-700 text-white border-teal-700'
                                          : 'bg-stone-50 dark:bg-slate-900 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-slate-700'
                                      }`}
                                    >
                                      {cat.label}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={2}
                                  value={editingCommentText}
                                  onChange={(e) => setEditingCommentText(e.target.value)}
                                  className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-teal-600"
                                />
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCommentId(null);
                                      setEditingCommentText('');
                                    }}
                                    className="px-2.5 py-1 rounded-lg text-[11px] text-stone-500 hover:bg-stone-100 dark:hover:bg-slate-700 cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={updatingComment || !editingCommentText.trim()}
                                    onClick={() => handleSaveEditedComment(comment.id)}
                                    className="px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                                  >
                                    {updatingComment ? 'Salvando...' : 'Salvar'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-stone-700 dark:text-stone-200 whitespace-pre-wrap break-words leading-relaxed pl-0 sm:pl-8">
                                {renderCommentWithClickableLinks(comment.content)}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Formulário para adicionar novo comentário estruturado */}
                  <form onSubmit={handleAddTaskComment} className="pt-2 border-t border-stone-200/70 dark:border-slate-700/70 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 mr-1">
                        Tipo:
                      </span>
                      {Object.values(TASK_COMMENT_CATEGORIES).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setNewCommentCategory(cat.id)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border cursor-pointer transition flex items-center gap-1 ${
                            newCommentCategory === cat.id
                              ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                              : 'bg-white dark:bg-slate-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-slate-700 hover:bg-stone-100'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${newCommentCategory === cat.id ? 'bg-white' : cat.dotCls}`} />
                          <span>{cat.label}</span>
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
                      <textarea
                        ref={commentInputRef}
                        rows={2}
                        data-resize-key="project-task-comment-input"
                        value={newCommentText}
                        onChange={(e) => setNewCommentText(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTaskComment(e);
                          }
                        }}
                        placeholder="Escreva um comentário, atualização, decisão ou dúvida (Ctrl+Enter envia)..."
                        className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 placeholder-stone-400 outline-none focus:border-teal-600"
                      />
                      <button
                        type="submit"
                        disabled={savingComment || !newCommentText.trim()}
                        className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-xs transition flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{savingComment ? 'Salvando...' : 'Adicionar Comentário'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              );
            })()}

            {/* Rodapé: Status rápido + Ações */}
            <div className="pt-3 border-t border-stone-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
              <select
                value={viewingTask.status}
                onChange={(e) => handleUpdateTaskStatus(viewingTask.id, e.target.value)}
                className="text-xs bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl px-3 py-2 text-stone-700 dark:text-stone-200 focus:outline-none focus:border-teal-600"
              >
                {STATUS_COLUMNS.map((col) => (
                  <option key={col.id} value={col.id}>
                    Status: {col.label}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap items-center gap-2">
                {viewingTask.member?.email && viewingTask.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => handleTriggerReminder(viewingTask)}
                    disabled={sendingReminderId === viewingTask.id}
                    className="px-3.5 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 hover:bg-teal-100 text-xs font-medium transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className={`w-3.5 h-3.5 ${sendingReminderId === viewingTask.id ? 'animate-spin' : ''}`} />
                    <span>Cobrar por E-mail</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const target = viewingTask;
                    setViewingTaskId(null);
                    setEditingTask(target);
                    setIsTaskModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium shadow-sm transition flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar Atividade</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CRIAR / EDITAR ATIVIDADE */}
      {/* ========================================================================= */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-lg bg-white dark:bg-slate-800 rounded-3xl border border-stone-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-slate-700">
              <h3 className="text-base font-serif font-medium text-stone-900 dark:text-stone-100">
                {editingTask ? 'Editar Atividade' : 'Nova Atividade do Projeto'}
              </h3>
              <button
                onClick={() => setIsTaskModalOpen(false)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              key={editingTask?.id || 'new-task'}
              onSubmit={handleSaveTask}
              className="space-y-4 text-xs sm:text-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Título da Atividade *
                </label>
                <input
                  type="text"
                  name="title"
                  required
                  defaultValue={editingTask?.title || ''}
                  placeholder="Ex: Desenvolver nova interface da área de reflexão"
                  className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Descrição e Escopo
                </label>
                <textarea
                  name="description"
                  rows={3}
                  defaultValue={editingTask?.description || ''}
                  placeholder="Detalhes sobre o que deve ser entregue..."
                  className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Etapa / Marco
                  </label>
                  <select
                    name="milestone_id"
                    defaultValue={editingTask?.milestone_id || ''}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                  >
                    <option value="">Sem Etapa</option>
                    {milestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Responsável (Equipe)
                  </label>
                  <select
                    name="assigned_member_id"
                    defaultValue={editingTask?.assigned_member_id || ''}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                  >
                    <option value="">Não atribuído</option>
                    {members.map((mem) => (
                      <option key={mem.id} value={mem.id}>
                        {mem.name} ({mem.email})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Status
                  </label>
                  <select
                    name="status"
                    defaultValue={editingTask?.status || 'pending'}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                  >
                    {STATUS_COLUMNS.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Prioridade
                  </label>
                  <select
                    name="priority"
                    defaultValue={editingTask?.priority || 'medium'}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                  >
                    <option value="low">Baixa</option>
                    <option value="medium">Média</option>
                    <option value="high">Alta</option>
                    <option value="critical">Crítica</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Data de Início
                  </label>
                  <input
                    type="date"
                    name="start_date"
                    defaultValue={editingTask?.start_date || ''}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Prazo Limite (Vencimento) *
                  </label>
                  <input
                    type="date"
                    name="due_date"
                    defaultValue={editingTask?.due_date || ''}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-2 border-t border-stone-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-slate-700 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium shadow-sm transition"
                >
                  Salvar Atividade
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}

      {/* MODAL: GERENCIAR ETAPAS DEFINIDAS */}
      {/* ========================================================================= */}
      {isMilestonesManagerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-800 rounded-3xl border border-stone-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-stone-100 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                <h3 className="text-base font-serif font-medium text-stone-900 dark:text-stone-100">
                  Gerenciar Etapas do Cronograma ({milestones.length})
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingMilestone(null);
                    setIsMilestoneModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium shadow-xs transition flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Etapa</span>
                </button>
                <button
                  onClick={() => setIsMilestonesManagerOpen(false)}
                  className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-stone-100 dark:divide-slate-700/60 border border-stone-200 dark:border-slate-700 rounded-2xl overflow-hidden bg-white dark:bg-slate-800">
              {[...milestones]
                .sort((a, b) => (Number(a.order_index) || 0) - (Number(b.order_index) || 0))
                .map((m) => {
                  const mTasksCount = tasks.filter((t) => t.milestone_id === m.id).length;
                  const statusLabel =
                    m.status === 'completed'
                      ? 'Concluída'
                      : m.status === 'planned'
                      ? 'Planejada'
                      : 'Em Andamento';
                  const statusClass =
                    m.status === 'completed'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : m.status === 'planned'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-teal-500/15 text-teal-700 dark:text-teal-300';

                  return (
                    <div
                      key={m.id}
                      className="p-3.5 sm:px-4 flex items-center justify-between gap-3 hover:bg-stone-50/80 dark:hover:bg-slate-700/30 transition text-xs"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className="w-3 h-9 rounded-full shrink-0 mt-0.5"
                          style={{ backgroundColor: m.color || '#0f766e' }}
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-mono text-stone-400">
                              #{Number(m.order_index) || 0}
                            </span>
                            <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                              {m.title}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusClass}`}>
                              {statusLabel}
                            </span>
                          </div>
                          {m.description && (
                            <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1">
                              {m.description}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-400">
                            <span>
                              Entrega:{' '}
                              {m.target_date
                                ? new Date(m.target_date + 'T12:00:00Z').toLocaleDateString('pt-BR')
                                : 'Sem prazo'}
                            </span>
                            <span>• {mTasksCount} atividade(s)</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMilestone(m);
                            setIsMilestoneModalOpen(true);
                          }}
                          title="Editar Etapa"
                          className="p-2 rounded-lg text-stone-500 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-stone-100 dark:hover:bg-slate-700 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMilestone(m.id, m.title)}
                          title="Excluir Etapa"
                          className="p-2 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}

              {milestones.length === 0 && (
                <p className="py-8 text-center text-xs text-stone-400">
                  Nenhuma etapa definida ainda. Clique em "+ Nova Etapa" acima para criar.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}

      {/* MODAL: CRIAR / EDITAR ETAPA (MILESTONE) */}
      {/* ========================================================================= */}
      {isMilestoneModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl border border-stone-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-slate-700">
              <h3 className="text-base font-serif font-medium text-stone-900 dark:text-stone-100">
                {editingMilestone ? 'Editar Etapa / Marco' : 'Nova Etapa do Cronograma'}
              </h3>
              <button
                onClick={() => setIsMilestoneModalOpen(false)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              key={editingMilestone?.id || 'new-milestone'}
              onSubmit={handleSaveMilestone}
              className="space-y-4 text-xs sm:text-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Nome da Etapa *
                </label>
                <input
                  type="text"
                  name="title"
                  required
                  defaultValue={editingMilestone?.title || ''}
                  placeholder="Ex: Fase 1: Revisão Thiago & Novas Telas"
                  className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Objetivo / Descrição
                </label>
                <textarea
                  name="description"
                  rows={2}
                  defaultValue={editingMilestone?.description || ''}
                  placeholder="Resumo do escopo desta etapa..."
                  className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Status
                  </label>
                  <select
                    name="status"
                    defaultValue={editingMilestone?.status || 'in_progress'}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                  >
                    <option value="planned">Planejada</option>
                    <option value="in_progress">Em Andamento</option>
                    <option value="completed">Concluída</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Ordem de Exibição
                  </label>
                  <input
                    type="number"
                    name="order_index"
                    min={0}
                    defaultValue={editingMilestone?.order_index ?? milestones.length}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Previsão de Término
                  </label>
                  <input
                    type="date"
                    name="target_date"
                    defaultValue={editingMilestone?.target_date || ''}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Cor de Identificação
                  </label>
                  <input
                    type="color"
                    name="color"
                    defaultValue={editingMilestone?.color || '#0f766e'}
                    className="w-full h-10 p-1 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl cursor-pointer"
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-2 border-t border-stone-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsMilestoneModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-slate-700 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium shadow-sm transition"
                >
                  Salvar Etapa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}

      {/* MODAL: GESTÃO DE MEMBROS DA EQUIPE */}
      {/* ========================================================================= */}
      {isMembersModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-800 rounded-3xl border border-stone-200 dark:border-slate-700 shadow-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                <h3 className="text-base font-serif font-medium text-stone-900 dark:text-stone-100">
                  Equipe de Execução do Projeto
                </h3>
              </div>
              <button
                onClick={() => setIsMembersModalOpen(false)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-stone-500 dark:text-stone-400">
              Cadastre aqui os membros e colaboradores responsáveis pelas atividades. Eles receberão as notificações e cobranças automáticas de prazos nos e-mails indicados.
            </p>

            {/* Formulário de Adicionar / Editar Membro */}
            <form onSubmit={handleSaveMember} className="bg-stone-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-stone-200/80 dark:border-slate-700 space-y-3">
              <span className="text-xs font-semibold text-stone-800 dark:text-stone-200 block">
                {editingMember ? 'Editar Colaborador' : '+ Adicionar Novo Membro'}
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Nome (ex: Thiago)"
                  value={memberForm.name}
                  onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
                  className="px-3 py-2 bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none"
                  required
                />
                <input
                  type="email"
                  placeholder="E-mail para notificações"
                  value={memberForm.email}
                  onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                  className="px-3 py-2 bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none"
                  required
                />
                <input
                  type="text"
                  placeholder="Cargo / Especialidade"
                  value={memberForm.role_title}
                  onChange={(e) => setMemberForm({ ...memberForm, role_title: e.target.value })}
                  className="px-3 py-2 bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                {editingMember && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMember(null);
                      setMemberForm({ name: '', email: '', role_title: '', phone: '', is_active: true });
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs text-stone-500 hover:bg-stone-200 transition"
                  >
                    Cancelar Edição
                  </button>
                )}
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition shadow-xs"
                >
                  {editingMember ? 'Atualizar Membro' : 'Salvar Membro'}
                </button>
              </div>
            </form>

            {/* Lista de Membros Cadastrados */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Membros Cadastrados ({members.length})
              </h4>
              <div className="divide-y divide-stone-100 dark:divide-slate-700/60 border border-stone-200 dark:border-slate-700 rounded-2xl overflow-hidden bg-white dark:bg-slate-800">
                {members.map((mem) => (
                  <div
                    key={mem.id}
                    className="p-3 sm:px-4 flex items-center justify-between hover:bg-stone-50/80 dark:hover:bg-slate-700/30 transition text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-teal-700/10 text-teal-800 dark:text-teal-300 font-bold flex items-center justify-center">
                        {mem.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <span className="font-semibold text-stone-900 dark:text-stone-100">{mem.name}</span>
                        <span className="block text-[11px] text-stone-500 dark:text-stone-400">
                          {mem.email} • {mem.role_title}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditingMember(mem);
                          setMemberForm({
                            name: mem.name,
                            email: mem.email,
                            role_title: mem.role_title || '',
                            phone: mem.phone || '',
                            is_active: mem.is_active,
                          });
                        }}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 transition"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteMember(mem.id, mem.name)}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}

      {/* MODAL: HISTÓRICO DE DISPAROS DE E-MAILS (LOG) */}
      {/* ========================================================================= */}
      {isNotifLogModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-3xl bg-white dark:bg-slate-800 rounded-3xl border border-stone-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                <h3 className="text-base font-serif font-medium text-stone-900 dark:text-stone-100">
                  Histórico de E-mails & Cobranças Enviadas
                </h3>
              </div>
              <button
                onClick={() => setIsNotifLogModalOpen(false)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-stone-500 dark:text-stone-400">
              Registro das últimas notificações automáticas e manuais disparadas via SMTP pelo sistema.
            </p>

            <div className="overflow-auto max-h-[55dvh] border border-stone-200 dark:border-slate-700 rounded-2xl">
              <table className="w-full text-left text-xs text-stone-600 dark:text-stone-300">
                <thead className="sticky top-0 z-10 bg-stone-50 dark:bg-slate-900 uppercase tracking-wider text-[10px] text-stone-500 font-semibold border-b border-stone-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3">Data / Hora</th>
                    <th className="py-2.5 px-3">Destinatário</th>
                    <th className="py-2.5 px-3">Atividade</th>
                    <th className="py-2.5 px-3">Tipo</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-slate-700/60">
                  {notificationsLog.map((log) => (
                    <tr key={log.id} className="hover:bg-stone-50/60 dark:hover:bg-slate-700/30">
                      <td className="py-2.5 px-3 whitespace-nowrap text-stone-500">
                        {new Date(log.sent_at).toLocaleString('pt-BR')}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-medium text-stone-800 dark:text-stone-200">{log.recipient_email}</span>
                        {log.member?.name && (
                          <span className="block text-[10px] text-stone-400">{log.member.name}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-stone-900 dark:text-stone-100 max-w-[200px] truncate">
                        {log.task?.title || log.subject}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-stone-100 dark:bg-slate-700 text-stone-600 dark:text-stone-300">
                          {log.type === 'reminder_due'
                            ? 'Dia da Entrega (D-0)'
                            : log.type === 'reminder_pre'
                            ? 'Aviso Prévio'
                            : log.type === 'task_completed'
                            ? 'Conclusão'
                            : 'Aviso Manual'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          Enviado
                        </span>
                      </td>
                    </tr>
                  ))}
                  {notificationsLog.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-stone-400">
                        Nenhum registro de e-mail disparado até o momento.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: NOVA CONVERSA / TÓPICO DA EQUIPE */}
      {/* ========================================================================= */}
      {isNewDiscussionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-lg bg-white dark:bg-slate-800 rounded-3xl border border-stone-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <h3 className="text-base font-serif font-medium text-stone-900 dark:text-stone-100">
                  Nova Conversa da Equipe
                </h3>
              </div>
              <button
                onClick={() => setIsNewDiscussionModalOpen(false)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateDiscussion} className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Título do Tópico *
                </label>
                <input
                  type="text"
                  required
                  value={newDiscussionForm.title}
                  onChange={(e) => setNewDiscussionForm({ ...newDiscussionForm, title: e.target.value })}
                  placeholder="Ex: Melhorar fluxo de boas-vindas no WhatsApp e Web"
                  className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Categoria
                </label>
                <select
                  value={newDiscussionForm.category}
                  onChange={(e) => setNewDiscussionForm({ ...newDiscussionForm, category: e.target.value })}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                >
                  {Object.entries(DISCUSSION_CATEGORIES).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Vincular a Etapa (Opcional)
                  </label>
                  <select
                    value={newDiscussionForm.linked_milestone_id}
                    onChange={(e) =>
                      setNewDiscussionForm({ ...newDiscussionForm, linked_milestone_id: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                  >
                    <option value="">Sem Etapa</option>
                    {milestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Vincular a Atividade (Opcional)
                  </label>
                  <select
                    value={newDiscussionForm.linked_task_id}
                    onChange={(e) =>
                      setNewDiscussionForm({ ...newDiscussionForm, linked_task_id: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                  >
                    <option value="">Sem Atividade Kanban</option>
                    {tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Mensagem Inicial (Opcional)
                </label>
                <textarea
                  rows={3}
                  value={newDiscussionForm.initial_message}
                  onChange={(e) =>
                    setNewDiscussionForm({ ...newDiscussionForm, initial_message: e.target.value })
                  }
                  placeholder="Descreva o contexto inicial, problema observado ou ideia de melhoria..."
                  className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600 resize-y"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-stone-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsNewDiscussionModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-slate-700 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingDiscussion}
                  className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium shadow-sm transition disabled:opacity-50"
                >
                  {creatingDiscussion ? 'Criando...' : 'Abrir Tópico'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: GERAR RESUMO OFICIAL PARA O AGENTE BUILDER (SÍNTESE IA) */}
      {/* ========================================================================= */}
      {isGenerateDirectiveModalOpen && activeDiscussion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-lg bg-white dark:bg-slate-800 rounded-3xl border border-stone-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-serif font-medium text-stone-900 dark:text-stone-100">
                  Gerar Resumo p/ Agente Builder
                </h3>
              </div>
              <button
                onClick={() => setIsGenerateDirectiveModalOpen(false)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-stone-700 dark:text-stone-200 space-y-1">
              <p className="font-semibold">Tópico: {activeDiscussion.title}</p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                A IA vai ler as {discussionMessages.length} mensagem(ns) da equipe e gerar uma Especificação Técnica estruturada. O Agente no Antigravity estudará prós, contras e dificuldade e pedirá aprovação antes de alterar o código.
              </p>
            </div>

            <form onSubmit={handleGenerateDirective} className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Prioridade para o Desenvolvimento
                </label>
                <select
                  value={generateDirectiveForm.priority}
                  onChange={(e) =>
                    setGenerateDirectiveForm({ ...generateDirectiveForm, priority: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                >
                  <option value="low">Baixa</option>
                  <option value="medium">Média</option>
                  <option value="high">Alta</option>
                  <option value="critical">Crítica (Urgente)</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2.5 text-xs text-stone-700 dark:text-stone-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generateDirectiveForm.autoQueue}
                    onChange={(e) =>
                      setGenerateDirectiveForm({ ...generateDirectiveForm, autoQueue: e.target.checked })
                    }
                    className="rounded border-stone-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>Enviar imediatamente para a Fila Oficial do Agente Builder (desmarque para salvar como rascunho)</span>
                </label>

                {!activeDiscussion.linked_task_id && (
                  <label className="flex items-center gap-2.5 text-xs text-stone-700 dark:text-stone-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={generateDirectiveForm.createKanbanTask}
                      onChange={(e) =>
                        setGenerateDirectiveForm({
                          ...generateDirectiveForm,
                          createKanbanTask: e.target.checked,
                        })
                      }
                      className="rounded border-stone-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>Criar e vincular também uma atividade automática no Quadro Kanban</span>
                  </label>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Observações Finais / Diretriz Adicional (Opcional)
                </label>
                <textarea
                  rows={3}
                  value={generateDirectiveForm.customNotes}
                  onChange={(e) =>
                    setGenerateDirectiveForm({ ...generateDirectiveForm, customNotes: e.target.value })
                  }
                  placeholder="Algo específico que o agente deva observar ao estudar esta mudança..."
                  className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600 resize-y"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-stone-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsGenerateDirectiveModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-slate-700 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={generatingDirective}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold shadow-sm transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{generatingDirective ? 'Sintetizando com IA...' : 'Gerar Resumo Oficial'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CRIAR / EDITAR DIRETIVA DIRETA NA FILA DO BUILDER */}
      {/* ========================================================================= */}
      {isDirectiveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-xl bg-white dark:bg-slate-800 rounded-3xl border border-stone-200 dark:border-slate-700 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-serif font-medium text-stone-900 dark:text-stone-100">
                  {editingDirective
                    ? `Editar Diretiva ${formatDirectiveCode(editingDirective.directive_number)}`
                    : 'Nova Instrução Direta p/ Agente Builder'}
                </h3>
              </div>
              <button
                onClick={() => setIsDirectiveModalOpen(false)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDirectiveModal} className="space-y-3.5 text-xs sm:text-sm">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Título da Demanda *
                </label>
                <input
                  type="text"
                  required
                  value={directiveForm.title}
                  onChange={(e) => setDirectiveForm({ ...directiveForm, title: e.target.value })}
                  placeholder="Ex: Ajustar relatório financeiro Asaas"
                  className="w-full px-3.5 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Categoria
                  </label>
                  <select
                    value={directiveForm.category}
                    onChange={(e) => setDirectiveForm({ ...directiveForm, category: e.target.value })}
                    className="w-full px-2.5 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none"
                  >
                    <option value="adjustment">Ajuste no ISAAC</option>
                    <option value="bugfix">Correção de Bug</option>
                    <option value="new_feature">Nova Funcionalidade</option>
                    <option value="ux_design">UX / Layout</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Prioridade
                  </label>
                  <select
                    value={directiveForm.priority}
                    onChange={(e) => setDirectiveForm({ ...directiveForm, priority: e.target.value })}
                    className="w-full px-2.5 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none"
                  >
                    <option value="low">Baixa</option>
                    <option value="medium">Média</option>
                    <option value="high">Alta</option>
                    <option value="critical">Crítica</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Status na Fila
                  </label>
                  <select
                    value={directiveForm.status}
                    onChange={(e) => setDirectiveForm({ ...directiveForm, status: e.target.value })}
                    className="w-full px-2.5 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none"
                  >
                    {Object.entries(DIRECTIVE_STATUS_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Resumo Definido pela Equipe *
                </label>
                <textarea
                  rows={3}
                  required
                  value={directiveForm.team_summary}
                  onChange={(e) => setDirectiveForm({ ...directiveForm, team_summary: e.target.value })}
                  placeholder="Explique objetivamente o que precisa ser ajustado ou construído na Plataforma ISAAC..."
                  className="w-full px-3.5 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Instruções Técnicas (1 por linha)
                  </label>
                  <textarea
                    rows={3}
                    value={directiveForm.technical_instructions}
                    onChange={(e) =>
                      setDirectiveForm({ ...directiveForm, technical_instructions: e.target.value })
                    }
                    placeholder="Ex: Adicionar coluna X&#10;Validar no mobile"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none resize-y"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Critérios de Aceite (1 por linha)
                  </label>
                  <textarea
                    rows={3}
                    value={directiveForm.acceptance_criteria}
                    onChange={(e) =>
                      setDirectiveForm({ ...directiveForm, acceptance_criteria: e.target.value })
                    }
                    placeholder="Ex: Funcionar em 360px sem rolagem horizontal"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none resize-y"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Áreas Impactadas (separadas por vírgula)
                </label>
                <input
                  type="text"
                  value={directiveForm.affected_areas}
                  onChange={(e) => setDirectiveForm({ ...directiveForm, affected_areas: e.target.value })}
                  placeholder="Ex: Super Admin, Chat Isaac, Banco Supabase"
                  className="w-full px-3.5 py-2 bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-stone-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsDirectiveModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-slate-700 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingDirective}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-sm transition disabled:opacity-50"
                >
                  {savingDirective ? 'Salvando...' : editingDirective ? 'Salvar Alterações' : 'Enviar para Fila'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
