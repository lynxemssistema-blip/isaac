import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  Feather,
  Shield,
  Search,
  Save,
  RefreshCw,
  Sliders,
  CheckCircle,
  AlertCircle,
  Bookmark,
  Plus,
  Trash2,
  Compass,
  Heart,
  BookOpen,
  HelpCircle,
  UserCheck,
  UserX,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Send,
  Lightbulb,
  Award,
  Globe,
  Upload,
  Camera,
  Loader2,
  Edit3,
  Mail,
  Calendar,
  SlidersHorizontal,
  FileText,
  Copy,
  Check,
  ExternalLink,
  Link2,
  Phone,
  CreditCard,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  ChevronDown,
  MessageCircle,
} from 'lucide-react';
import {
  fetchAdminMetrics,
  fetchAdminUsers,
  updateRole,
  fetchAdminMemories,
  fetchAdminAgents,
  updateAgent,
  deleteAgent,
  updateUserStatus,
  updateUserWhatsappAccess,
  deleteAdminUserApi,
  fetchAdminFeedbacks,
  fetchAdminCreator,
  updateAdminCreator,
  uploadCreatorPhoto,
  updateAdminInscriptionApi,
  deleteAdminInscriptionApi,
} from '../services/adminApi';
import { formatPhoneMask } from './DirectSignupPage';
import CreateAgentModal from './CreateAgentModal';
import AgentKnowledgeManager from './AgentKnowledgeManager';
import AdminHelpGuide from './AdminHelpGuide';
import AdminBroadcastEmail from './AdminBroadcastEmail';
import AdminGuidedConversations from './AdminGuidedConversations';
import AdminUserGroups from './AdminUserGroups';
import AdminProjectPlanning from './AdminProjectPlanning';
import AdminCreativeTroubles from './AdminCreativeTroubles';
import AdminSystemSettings from './AdminSystemSettings';
import AdminPdfCampaigns from './AdminPdfCampaigns';
import AdminAsaasPanel from './AdminAsaasPanel';
import AdminEvolutionContacts from './AdminEvolutionContacts';
import { formatBrazilDate, formatBrazilDateTime } from '../utils/dateTimeBrazil';

export default function AdminDashboard({ currentUser }) {
  const isSuperAdmin = currentUser?.role === 'master' || currentUser?.email === 'edsonmanoel2012@gmail.com';
  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'feedbacks' | 'memories' | 'agents' | 'help' | 'broadcast'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isCreateAgentOpen, setIsCreateAgentOpen] = useState(false);

  // Dados do Sistema
  const [metrics, setMetrics] = useState(null);
  const [users, setUsers] = useState([]);
  const [memories, setMemories] = useState([]);
  const [agents, setAgents] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);

  // Filtros e busca
  const [userSearch, setUserSearch] = useState('');
  const [userSourceFilter, setUserSourceFilter] = useState('all'); // 'all' | 'app' | 'whatsapp_active' | 'inscricao'
  const [copiedInscricaoLink, setCopiedInscricaoLink] = useState(false);
  const [editingInscription, setEditingInscription] = useState(null);
  const [savingInscription, setSavingInscription] = useState(false);
  const [whatsappAccessModalUser, setWhatsappAccessModalUser] = useState(null);
  const [savingWhatsappAccess, setSavingWhatsappAccess] = useState(false);
  const [deletingUserTarget, setDeletingUserTarget] = useState(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('isaac_admin_sidebar_collapsed') === 'true';
  });
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [memoryFilter, setMemoryFilter] = useState('all');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // Agente em edição
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [agentPrompt, setAgentPrompt] = useState('');
  const [agentTemp, setAgentTemp] = useState(0.7);
  const [agentQuestions, setAgentQuestions] = useState([]);
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newQuestionCategory, setNewQuestionCategory] = useState('');
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [editingQuestionText, setEditingQuestionText] = useState('');
  const [editingQuestionCategory, setEditingQuestionCategory] = useState('');
  const [savingQuestions, setSavingQuestions] = useState(false);

  // Perfil do Idealizador do Isaac
  const [creatorData, setCreatorData] = useState({
    name: 'Thiago Prata',
    title: 'Idealizador & Criador do ISAAC',
    bio: '',
    story: '',
    quote: '',
    image_url: '',
    social_instagram: '',
    social_linkedin: '',
    social_whatsapp: '',
    is_visible: true,
  });
  const [savingCreator, setSavingCreator] = useState(false);
  const [uploadingCreatorPhoto, setUploadingCreatorPhoto] = useState(false);
  const fileInputRef = useRef(null);

  const loadAllData = async () => {
    try {
      setRefreshing(true);
      const [m, u, mem, ag, f, cr] = await Promise.all([
        fetchAdminMetrics().catch(() => null),
        fetchAdminUsers().catch(() => []),
        fetchAdminMemories().catch(() => []),
        fetchAdminAgents().catch(() => []),
        fetchAdminFeedbacks().catch(() => []),
        fetchAdminCreator().catch(() => null),
      ]);

      setMetrics(m);
      setUsers(u);
      setMemories(mem);
      setAgents(ag);
      setFeedbacks(f);
      if (cr && cr.name) {
        setCreatorData(cr);
      }

      if (ag.length > 0) {
        const targetAgent = selectedAgent
          ? ag.find((a) => a.id === selectedAgent.id) || ag[0]
          : ag[0];
        setSelectedAgent(targetAgent);
        setAgentPrompt(targetAgent.system_prompt);
        setAgentTemp(Number(targetAgent.temperature) || 0.7);
        setAgentQuestions(Array.isArray(targetAgent.starter_questions) ? [...targetAgent.starter_questions] : []);
      }
    } catch (err) {
      console.error('Erro ao carregar dados do admin:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  // Bloquear ou desbloquear acesso geral de um cliente
  const handleToggleUserStatus = async (userId, currentStatus) => {
    const newStatus = currentStatus === false ? true : false;
    try {
      await updateUserStatus(userId, newStatus);
      setFeedbackMsg(`Acesso do usuário ${newStatus ? 'liberado/ativado' : 'bloqueado/desativado'} com sucesso!`);
      setTimeout(() => setFeedbackMsg(''), 3000);
      loadAllData();
    } catch (err) {
      alert('Erro ao alterar status de acesso: ' + err.message);
    }
  };

  // Upload de foto do Idealizador a partir do computador ou celular
  const handlePhotoFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      alert('A imagem deve ter no máximo 8MB.');
      return;
    }

    try {
      setUploadingCreatorPhoto(true);

      // Preview local imediato
      const localPreview = URL.createObjectURL(file);
      setCreatorData((prev) => ({ ...prev, image_url: localPreview }));

      // Upload para o Supabase Storage (bucket avatars)
      const publicUrl = await uploadCreatorPhoto(file);
      setCreatorData((prev) => ({ ...prev, image_url: publicUrl }));
      setFeedbackMsg('Foto carregada com sucesso! Clique em "Salvar Apresentação do Idealizador" para confirmar.');
      setTimeout(() => setFeedbackMsg(''), 4000);
    } catch (err) {
      console.warn('Fallback para Base64 devido a erro no Storage:', err);
      const reader = new FileReader();
      reader.onload = (loadEvt) => {
        setCreatorData((prev) => ({ ...prev, image_url: loadEvt.target.result }));
        setFeedbackMsg('Foto convertida e pronta para salvar!');
        setTimeout(() => setFeedbackMsg(''), 4000);
      };
      reader.readAsDataURL(file);
    } finally {
      setUploadingCreatorPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Salvar apresentação do Idealizador
  const handleSaveCreator = async (e) => {
    e?.preventDefault();
    setSavingCreator(true);
    try {
      await updateAdminCreator(creatorData);
      setFeedbackMsg('Apresentação do Idealizador salva com sucesso!');
      setTimeout(() => setFeedbackMsg(''), 3500);
      loadAllData();
    } catch (err) {
      alert('Erro ao salvar dados do idealizador: ' + err.message);
    } finally {
      setSavingCreator(false);
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      await updateRole(userId, newRole);
      setFeedbackMsg('Papel do usuário atualizado com sucesso!');
      setTimeout(() => setFeedbackMsg(''), 3000);
      loadAllData();
    } catch (err) {
      alert('Erro ao alterar role: ' + err.message);
    }
  };

  const handleSaveAgent = async (e) => {
    e?.preventDefault();
    if (!selectedAgent) return;
    try {
      await updateAgent(selectedAgent.id, {
        system_prompt: agentPrompt,
        temperature: agentTemp,
        starter_questions: agentQuestions,
      });
      setFeedbackMsg('Diretrizes e Perguntas do Mentor atualizadas com sucesso!');
      setTimeout(() => setFeedbackMsg(''), 3000);
      loadAllData();
    } catch (err) {
      alert('Erro ao atualizar mentor: ' + err.message);
    }
  };

  const handleSaveQuestionsOnly = async () => {
    if (!selectedAgent) return;
    setSavingQuestions(true);
    try {
      await updateAgent(selectedAgent.id, {
        starter_questions: agentQuestions,
      });
      setFeedbackMsg(`Perguntas de condução salvas com sucesso para "${selectedAgent.name}"!`);
      setTimeout(() => setFeedbackMsg(''), 3500);
      setAgents((prev) =>
        prev.map((a) => (a.id === selectedAgent.id ? { ...a, starter_questions: agentQuestions } : a))
      );
      setSelectedAgent((prev) => (prev ? { ...prev, starter_questions: agentQuestions } : prev));
    } catch (err) {
      alert('Erro ao salvar perguntas: ' + err.message);
    } finally {
      setSavingQuestions(false);
    }
  };

  const handleAddQuestion = (e) => {
    e?.preventDefault();
    if (!newQuestionText.trim()) return;
    const newQ = {
      id: 'q_' + Date.now(),
      text: newQuestionText.trim(),
      category: newQuestionCategory.trim() || 'Geral',
    };
    setAgentQuestions((prev) => [...prev, newQ]);
    setNewQuestionText('');
    setNewQuestionCategory('');
  };

  const handleRemoveQuestion = (qId) => {
    setAgentQuestions((prev) => prev.filter((q) => q.id !== qId));
    if (editingQuestionId === qId) {
      setEditingQuestionId(null);
      setEditingQuestionText('');
      setEditingQuestionCategory('');
    }
  };

  const handleStartEditQuestion = (q) => {
    setEditingQuestionId(q.id);
    setEditingQuestionText(q.text);
    setEditingQuestionCategory(q.category || '');
  };

  const handleSaveEditQuestion = () => {
    if (!editingQuestionText.trim()) return;
    setAgentQuestions((prev) =>
      prev.map((q) =>
        q.id === editingQuestionId
          ? { ...q, text: editingQuestionText.trim(), category: editingQuestionCategory.trim() || 'Geral' }
          : q
      )
    );
    setEditingQuestionId(null);
    setEditingQuestionText('');
    setEditingQuestionCategory('');
  };

  const handleCancelEditQuestion = () => {
    setEditingQuestionId(null);
    setEditingQuestionText('');
    setEditingQuestionCategory('');
  };

  const inscricaoPublicUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/inscricao` : '/inscricao';

  const handleCopyInscricaoLink = async () => {
    try {
      await navigator.clipboard.writeText(inscricaoPublicUrl);
      setCopiedInscricaoLink(true);
      setFeedbackMsg('Link da Ficha de Inscrição (/inscricao) copiado!');
      setTimeout(() => {
        setCopiedInscricaoLink(false);
        setFeedbackMsg('');
      }, 3000);
    } catch {
      alert('Copie o link: ' + inscricaoPublicUrl);
    }
  };

  const handleOpenEditInscription = (u) => {
    setEditingInscription({
      id: u.id,
      fullName: u.full_name || '',
      email: u.email || '',
      phone: u.phone || '',
      notes: u.notes || '',
    });
  };

  const handleSaveInscription = async (e) => {
    e?.preventDefault();
    if (!editingInscription) return;
    setSavingInscription(true);
    try {
      await updateAdminInscriptionApi(editingInscription.id, {
        fullName: editingInscription.fullName,
        email: editingInscription.email,
        phone: editingInscription.phone,
        notes: editingInscription.notes,
      });
      setEditingInscription(null);
      setFeedbackMsg('Ficha de inscrição atualizada com sucesso!');
      setTimeout(() => setFeedbackMsg(''), 3000);
      loadAllData();
    } catch (err) {
      alert('Erro ao salvar ficha de inscrição: ' + err.message);
    } finally {
      setSavingInscription(false);
    }
  };

  const handleDeleteInscription = async (u) => {
    if (!window.confirm(`Deseja realmente remover a ficha de inscrição de "${u.full_name || u.email || u.phone}"?`)) {
      return;
    }
    try {
      await deleteAdminInscriptionApi(u.id);
      setFeedbackMsg('Ficha de inscrição removida com sucesso!');
      setTimeout(() => setFeedbackMsg(''), 3000);
      loadAllData();
    } catch (err) {
      alert('Erro ao remover ficha de inscrição: ' + err.message);
    }
  };

  const getUserWhatsappAccessMeta = (u) => {
    if (u?.is_inscription) {
      return {
        hasAccess: false,
        source: 'inscription',
        label: 'Apenas Ficha',
        sublabel: 'Sem conta no App',
      };
    }

    const prefs = u?.preferences && typeof u.preferences === 'object' ? u.preferences : {};
    const adminOverride = prefs.whatsapp_admin_override || null;
    const isSuperMaster =
      u?.role === 'master' ||
      String(u?.email || '').trim().toLowerCase() === 'edsonmanoel2012@gmail.com';
    const notExpired = !u?.plan_expires_at || new Date(u.plan_expires_at).getTime() > Date.now();
    const hasWhatsappPlan =
      adminOverride !== 'revoked' &&
      u?.plan_id === 'whatsapp_monthly' &&
      u?.plan_status === 'active' &&
      notExpired;

    if (isSuperMaster && adminOverride !== 'revoked') {
      return {
        hasAccess: true,
        source: 'master',
        label: 'Vitalício SuperAdmin',
        sublabel: 'Acesso permanente',
      };
    }

    if (hasWhatsappPlan && adminOverride === 'granted') {
      return {
        hasAccess: true,
        source: 'manual',
        label: 'Liberado pelo Admin',
        sublabel: u.plan_expires_at ? `Até ${formatBrazilDate(u.plan_expires_at)}` : 'Vitalício (Sem vencimento)',
      };
    }

    if (hasWhatsappPlan) {
      return {
        hasAccess: true,
        source: 'asaas',
        label: 'Ativo via Asaas',
        sublabel: u.plan_expires_at ? `Vence ${formatBrazilDate(u.plan_expires_at)}` : 'Assinatura ativa',
      };
    }

    if (adminOverride === 'revoked') {
      return {
        hasAccess: false,
        source: 'revoked',
        label: 'Revogado pelo Admin',
        sublabel: 'Plano Gratuito (Sem WhatsApp)',
      };
    }

    return {
      hasAccess: false,
      source: 'free',
      label: 'Sem Acesso WhatsApp',
      sublabel: 'Plano Gratuito (App Web)',
    };
  };

  const handleOpenWhatsappAccessModal = (u) => {
    const meta = getUserWhatsappAccessMeta(u);
    setWhatsappAccessModalUser({
      id: u.id,
      fullName: u.full_name || u.email || 'Usuário',
      email: u.email || '',
      phone: u.phone ? formatPhoneMask(u.phone) : '',
      hasAccess: meta.hasAccess,
      source: meta.source,
      label: meta.label,
      sublabel: meta.sublabel,
      durationMode: u.plan_expires_at && meta.source === 'manual' ? '30d' : 'lifetime',
    });
  };

  const handleSaveWhatsappAccess = async (enabled) => {
    if (!whatsappAccessModalUser) return;
    setSavingWhatsappAccess(true);
    try {
      const resp = await updateUserWhatsappAccess({
        userId: whatsappAccessModalUser.id,
        enabled,
        durationMode: whatsappAccessModalUser.durationMode || 'lifetime',
        phone: whatsappAccessModalUser.phone,
      });
      setWhatsappAccessModalUser(null);
      setFeedbackMsg(
        resp?.message ||
          (enabled
            ? 'Acesso à função do WhatsApp liberado com sucesso!'
            : 'Acesso à função do WhatsApp removido (usuário retornou ao Plano Gratuito).')
      );
      setTimeout(() => setFeedbackMsg(''), 4000);
      loadAllData();
    } catch (err) {
      alert('Erro ao atualizar acesso ao WhatsApp: ' + err.message);
    } finally {
      setSavingWhatsappAccess(false);
    }
  };

  const appUsersTotal = users.filter((u) => !u.is_inscription).length;
  const inscriptionsTotal = users.filter((u) => u.is_inscription).length;
  const whatsappEnabledTotal = users.filter((u) => !u.is_inscription && getUserWhatsappAccessMeta(u).hasAccess).length;

  const filteredUsers = users.filter((u) => {
    if (userSourceFilter === 'app' && u.is_inscription) return false;
    if (userSourceFilter === 'inscricao' && !u.is_inscription) return false;
    if (userSourceFilter === 'whatsapp_active' && (u.is_inscription || !getUserWhatsappAccessMeta(u).hasAccess)) {
      return false;
    }
    if (!userSearch.trim()) return true;
    const q = userSearch.toLowerCase();
    return (
      u.email?.toLowerCase().includes(q) ||
      u.full_name?.toLowerCase().includes(q) ||
      u.phone?.toLowerCase().includes(q)
    );
  });

  const filteredMemories = memories.filter((m) => {
    if (memoryFilter === 'all') return true;
    return m.category === memoryFilter;
  });

  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('isaac_admin_sidebar_collapsed', String(next));
      } catch {
        // ignora erro de storage
      }
      return next;
    });
  };

  const canDeleteUserRow = (u) => {
    if (!u) return false;
    if (u.is_inscription) return true;
    const normalizedEmail = String(u.email || '').trim().toLowerCase();
    if (normalizedEmail === 'edsonmanoel2012@gmail.com') return false;
    if (currentUser?.id && String(u.id) === String(currentUser.id)) return false;
    if (u.role === 'master' && !isSuperAdmin) return false;
    return true;
  };

  const handleOpenDeleteUserModal = (u) => {
    if (!canDeleteUserRow(u)) return;
    setDeletingUserTarget(u);
  };

  const handleConfirmDeleteUser = async () => {
    if (!deletingUserTarget) return;
    setIsDeletingUser(true);
    try {
      const target = deletingUserTarget;
      if (target.is_inscription) {
        await deleteAdminInscriptionApi(target.id);
        setFeedbackMsg(`Ficha de "${target.full_name || target.email || target.phone}" excluída com sucesso!`);
      } else {
        const res = await deleteAdminUserApi(target.id);
        setFeedbackMsg(
          res?.message || `Usuário "${target.full_name || target.email}" excluído permanentemente!`
        );
      }
      setDeletingUserTarget(null);
      setTimeout(() => setFeedbackMsg(''), 4000);
      loadAllData();
    } catch (err) {
      alert('Erro ao excluir cadastro: ' + (err.message || 'Falha inesperada.'));
    } finally {
      setIsDeletingUser(false);
    }
  };

  const adminMenuSections = [
    {
      id: 'people',
      title: 'Pessoas & Atendimento',
      items: [
        {
          id: 'users',
          label: 'Usuários & Acessos',
          icon: Users,
          badge: users.length,
        },
        {
          id: 'feedbacks',
          label: 'Chamados & Suporte',
          icon: MessageSquare,
          badge: feedbacks.length,
        },
        {
          id: 'pdf_campaigns',
          label: 'Links & PDFs de Cadastro',
          icon: FileText,
        },
      ],
    },
    {
      id: 'whatsapp_comm',
      title: 'WhatsApp & Comunicação',
      items: [
        ...(isSuperAdmin
          ? [
              {
                id: 'whatsweb_clone',
                label: 'WhatsWeb Clone (SuperAdmin)',
                icon: MessageCircle,
                tone: 'emerald',
                href: '/whatsapp',
              },
            ]
          : []),
        {
          id: 'whatsapp_contacts',
          label: 'Contatos WhatsApp & Envios',
          icon: Phone,
          tone: 'emerald',
        },
        {
          id: 'groups',
          label: 'Grupos & Disparos',
          icon: Users,
        },
        {
          id: 'broadcast',
          label: 'Comunicação & E-mails',
          icon: Mail,
        },
      ],
    },
    {
      id: 'intelligence',
      title: 'Inteligência & Conteúdo',
      items: [
        {
          id: 'agents',
          label: 'Mentores & Estudos',
          icon: Sliders,
          badge: agents.length,
        },
        {
          id: 'guided',
          label: 'Conversas Direcionadas',
          icon: Compass,
        },
        {
          id: 'memories',
          label: 'Lembranças RAG',
          icon: Bookmark,
          badge: memories.length,
        },
        {
          id: 'creative_troubles',
          label: 'Incômodo Criativo',
          icon: Lightbulb,
        },
      ],
    },
    {
      id: 'finance_ops',
      title: 'Financeiro & Operação',
      items: [
        {
          id: 'asaas_billing',
          label: 'Planos & Pagamentos Asaas',
          icon: CreditCard,
          tone: 'emerald',
        },
        ...(isSuperAdmin
          ? [
              {
                id: 'ebooks_studio',
                label: 'eBooks & PDFs (SuperAdmin)',
                icon: BookOpen,
                tone: 'amber',
                href: '/ebooks',
              },
            ]
          : []),
        {
          id: 'project',
          label: 'Gestão do Projeto',
          icon: Calendar,
        },
        {
          id: 'creator',
          label: 'Idealizador do ISAAC',
          icon: Award,
        },
      ],
    },
    {
      id: 'system_help',
      title: 'Sistema & Ajuda',
      items: [
        ...(isSuperAdmin
          ? [
              {
                id: 'advanced_params',
                label: 'Parâmetros Avançados',
                icon: SlidersHorizontal,
                tone: 'amber',
              },
            ]
          : []),
        {
          id: 'help',
          label: 'Manual do Admin',
          icon: HelpCircle,
        },
      ],
    },
  ];

  const filteredMenuSections = adminMenuSections
    .map((section) => {
      if (!sidebarSearch.trim()) return section;
      const q = sidebarSearch.trim().toLowerCase();
      return {
        ...section,
        items: section.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            section.title.toLowerCase().includes(q)
        ),
      };
    })
    .filter((section) => section.items.length > 0);

  const allMenuItems = adminMenuSections.flatMap((s) => s.items);
  const activeMenuItem = allMenuItems.find((i) => i.id === activeTab) || allMenuItems[0];

  const handleSelectMenuTab = (tabId) => {
    const targetItem = allMenuItems.find((i) => i.id === tabId);
    if (targetItem?.href) {
      setIsMobileMenuOpen(false);
      window.location.href = targetItem.href;
      return;
    }
    setActiveTab(tabId);
    setIsMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-slate-900 text-stone-800 dark:text-stone-100 p-3.5 sm:p-6 lg:p-8 font-sans transition-colors duration-300">
      <div className="max-w-[1520px] mx-auto space-y-5 sm:space-y-6">
        {/* CABEÇALHO DO PAINEL */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 sm:pb-6 border-b border-stone-200/80 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-teal-700/10 dark:bg-teal-500/15 border border-teal-700/20 dark:border-teal-500/30 flex items-center justify-center text-teal-800 dark:text-teal-400 shrink-0">
                <Shield className="w-4 h-4 sm:w-5 sm:h-5 stroke-[1.75]" />
              </div>
              <h1 className="text-xl sm:text-3xl font-serif font-medium text-stone-900 dark:text-stone-50 tracking-tight">
                Painel de Gestão
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-serif bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/40">
                SUPER ADMIN
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-stone-500 dark:text-stone-400 mt-1 font-serif">
              Controle total de usuários, mentores especialistas, conversas direcionadas e suporte Lynx
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSuperAdmin && (
              <>
                <a
                  href="/whatsapp"
                  className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-semibold transition flex items-center gap-1.5 shadow-sm active:scale-95"
                  title="WhatsWeb ISAAC exclusivo SuperAdmin (Atendimento Híbrido Humano/Agente + Grupos)"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsWeb (SuperAdmin)</span>
                </a>
                <a
                  href="/ebooks"
                  className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white text-xs font-semibold transition flex items-center gap-1.5 shadow-sm active:scale-95"
                  title="Página restrita de eBooks exclusiva para o Superadmin"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Página dos eBooks (SuperAdmin)</span>
                </a>
                <a
                  href="/loja/ebooks"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 text-xs font-semibold transition flex items-center gap-1.5 shadow-sm"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Vitrine Pública eBooks</span>
                </a>
              </>
            )}

            <button
              onClick={() => setActiveTab('help')}
              className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl border text-xs font-medium transition flex items-center gap-1.5 sm:gap-2 shadow-sm active:scale-95 ${
                activeTab === 'help'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border-amber-200/80 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Manual do Admin</span>
            </button>

            <button
              onClick={loadAllData}
              disabled={refreshing}
              className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-2xl bg-white dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 border border-stone-200 dark:border-slate-700 text-xs font-medium text-stone-700 dark:text-stone-300 transition flex items-center gap-1.5 sm:gap-2 shadow-sm active:scale-95"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-teal-700' : ''}`} />
              <span>Atualizar</span>
            </button>
          </div>
        </div>

        {feedbackMsg && (
          <div className="p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
        )}

        {/* ESTRUTURA PRINCIPAL: MENU VERTICAL LATERAL INTELIGENTE + ÁREA DE CONTEÚDO */}
        <div className="flex flex-col lg:flex-row items-start gap-5 lg:gap-6">
          {/* SELETOR VERTICAL COMPACTO PARA CELULAR E TABLET (< lg) */}
          <div className="w-full lg:hidden space-y-2.5">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              className="w-full px-4 py-3 rounded-2xl bg-white dark:bg-slate-800/90 border border-stone-200/80 dark:border-slate-700 shadow-sm flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-teal-700/15 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300 flex items-center justify-center shrink-0">
                  {activeMenuItem?.icon ? (
                    <activeMenuItem.icon className="w-4 h-4" />
                  ) : (
                    <Menu className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                    Módulo Selecionado
                  </span>
                  <span className="block text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                    {activeMenuItem?.label || 'Usuários & Acessos'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 shrink-0">
                <span>Menu</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${
                    isMobileMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>

            {isMobileMenuOpen && (
              <div className="p-3 rounded-3xl bg-white dark:bg-slate-800/95 border border-stone-200/80 dark:border-slate-700 shadow-xl space-y-3.5 animate-fadeIn">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-stone-400" />
                  <input
                    type="text"
                    value={sidebarSearch}
                    onChange={(e) => setSidebarSearch(e.target.value)}
                    placeholder="Buscar módulo..."
                    className="w-full pl-8.5 pr-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 placeholder-stone-400 outline-none focus:border-teal-700"
                  />
                </div>

                <div className="space-y-3 max-h-[62dvh] overflow-y-auto pr-1">
                  {filteredMenuSections.map((section) => (
                    <div key={section.id} className="space-y-1">
                      <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                        {section.title}
                      </div>
                      {section.items.map((item) => {
                        const IconComp = item.icon;
                        const isItemActive = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectMenuTab(item.id)}
                            className={`w-full px-3 py-2.5 rounded-xl text-xs font-medium transition flex items-center justify-between gap-2 text-left ${
                              isItemActive
                                ? item.tone === 'emerald'
                                  ? 'bg-emerald-600 text-white shadow-sm'
                                  : item.tone === 'amber'
                                  ? 'bg-amber-600 text-white shadow-sm'
                                  : 'bg-teal-700 text-white shadow-sm'
                                : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-slate-700/70'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <IconComp
                                className={`w-4 h-4 shrink-0 ${
                                  isItemActive
                                    ? 'text-current'
                                    : item.tone === 'emerald'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : item.tone === 'amber'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-stone-400 dark:text-stone-400'
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.badge !== undefined && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                  isItemActive
                                    ? 'bg-black/20 text-current'
                                    : 'bg-stone-100 dark:bg-slate-900 text-stone-600 dark:text-stone-300'
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* MENU VERTICAL LATERAL INTELIGENTE (DESKTOP) */}
          <aside
            aria-label="Menu lateral do Painel Administrativo"
            className={`hidden lg:flex flex-col shrink-0 sticky top-24 transition-all duration-200 rounded-3xl bg-white dark:bg-slate-800/85 border border-stone-200/80 dark:border-slate-700/80 shadow-sm ${
              isSidebarCollapsed ? 'w-[74px] p-2.5' : 'w-[272px] p-3.5'
            }`}
          >
            {/* Topo do Menu: Busca rápida + Botão Recolher/Expandir */}
            <div className={`flex items-center ${isSidebarCollapsed ? 'justify-center' : 'justify-between gap-2'} mb-3`}>
              {!isSidebarCollapsed && (
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-stone-400 pointer-events-none" />
                  <input
                    type="text"
                    value={sidebarSearch}
                    onChange={(e) => setSidebarSearch(e.target.value)}
                    placeholder="Filtrar módulos..."
                    aria-label="Filtrar módulos do menu administrativo"
                    className="w-full pl-8.5 pr-7 py-1.5 rounded-xl bg-stone-50 dark:bg-slate-900/90 border border-stone-200/80 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 placeholder-stone-400 outline-none focus:border-teal-700"
                  />
                  {sidebarSearch && (
                    <button
                      type="button"
                      onClick={() => setSidebarSearch('')}
                      title="Limpar filtro"
                      className="absolute right-2 top-2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                title={isSidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
                aria-label={isSidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
                className="p-2 rounded-xl bg-stone-100/80 dark:bg-slate-900/80 hover:bg-stone-200/80 dark:hover:bg-slate-700 text-stone-600 dark:text-stone-300 transition shrink-0 cursor-pointer"
              >
                {isSidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Grupos Organizados do Menu Vertical */}
            <nav className="space-y-4 max-h-[calc(100dvh-165px)] overflow-y-auto no-scrollbar pr-0.5">
              {filteredMenuSections.map((section, idx) => (
                <div
                  key={section.id}
                  className={`${idx > 0 ? 'pt-3 border-t border-stone-200/60 dark:border-slate-700/60' : ''} space-y-1`}
                >
                  {!isSidebarCollapsed && (
                    <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500 select-none">
                      {section.title}
                    </div>
                  )}

                  {section.items.map((item) => {
                    const IconComp = item.icon;
                    const isItemActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectMenuTab(item.id)}
                        title={
                          isSidebarCollapsed
                            ? `${item.label}${item.badge !== undefined ? ` (${item.badge})` : ''}`
                            : undefined
                        }
                        className={`w-full rounded-xl text-xs transition flex items-center cursor-pointer ${
                          isSidebarCollapsed ? 'justify-center p-2.5 relative' : 'justify-between gap-2 px-3 py-2.5 text-left'
                        } ${
                          isItemActive
                            ? item.tone === 'emerald'
                              ? 'bg-emerald-600 text-white font-semibold shadow-sm'
                              : item.tone === 'amber'
                              ? 'bg-amber-600 text-white font-semibold shadow-sm'
                              : 'bg-teal-700 text-white font-semibold shadow-sm'
                            : item.tone === 'emerald'
                            ? 'text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/15 font-medium'
                            : item.tone === 'amber'
                            ? 'text-amber-800 dark:text-amber-300 hover:bg-amber-500/15 font-medium'
                            : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-slate-700/65 hover:text-stone-900 dark:hover:text-white font-medium'
                        }`}
                      >
                        <span className={`flex items-center ${isSidebarCollapsed ? '' : 'gap-2.5 min-w-0'}`}>
                          <IconComp
                            className={`w-4 h-4 shrink-0 ${
                              isItemActive
                                ? 'text-current'
                                : item.tone === 'emerald'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : item.tone === 'amber'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-stone-400 dark:text-stone-400'
                            }`}
                          />
                          {!isSidebarCollapsed && <span className="truncate">{item.label}</span>}
                        </span>

                        {!isSidebarCollapsed && item.badge !== undefined && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              isItemActive
                                ? 'bg-black/20 text-current'
                                : 'bg-stone-100 dark:bg-slate-900 text-stone-600 dark:text-stone-300 border border-stone-200/70 dark:border-slate-700'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}

              {filteredMenuSections.length === 0 && !isSidebarCollapsed && (
                <div className="py-6 text-center text-xs text-stone-400">
                  Nenhum módulo encontrado para &ldquo;{sidebarSearch}&rdquo;.
                </div>
              )}
            </nav>
          </aside>

          {/* ÁREA PRINCIPAL DE CONTEÚDO DO MÓDULO ATIVO */}
          <div className="flex-1 min-w-0 w-full space-y-5">

        {/* ABA 1: GERENCIAR USUÁRIOS E CONTROLE DE ACESSO */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            {/* Atalho rápido do Link da Ficha de Inscrição Simples (/inscricao) */}
            <div className="p-4 rounded-3xl bg-white dark:bg-slate-800/90 border border-stone-200/80 dark:border-slate-700 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Link2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                      Link da Ficha de Inscrição Simples (sem senha e sem envio de e-mail):
                    </span>
                    <code className="px-2 py-0.5 rounded-lg bg-stone-100 dark:bg-slate-900 text-[11px] text-teal-800 dark:text-teal-300 border border-stone-200 dark:border-slate-700 truncate max-w-full">
                      {inscricaoPublicUrl}
                    </code>
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    Quem preenche esta ficha aparece automaticamente na lista abaixo junto com os demais usuários.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyInscricaoLink}
                  className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition flex items-center gap-1.5 shadow-sm active:scale-95"
                >
                  {copiedInscricaoLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedInscricaoLink ? 'Copiado!' : 'Copiar Link /inscricao'}</span>
                </button>
                <a
                  href="/inscricao"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-slate-700 hover:bg-stone-200 dark:hover:bg-slate-600 text-stone-700 dark:text-stone-200 text-xs font-medium transition flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir Ficha</span>
                </a>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-between gap-3 items-stretch sm:items-center">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-stone-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Buscar por nome, e-mail ou celular..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 placeholder-stone-400 outline-none focus:border-teal-700"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setUserSourceFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    userSourceFilter === 'all'
                      ? 'bg-teal-700 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-slate-700 hover:bg-stone-100'
                  }`}
                >
                  Todos ({users.length})
                </button>
                <button
                  type="button"
                  onClick={() => setUserSourceFilter('app')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    userSourceFilter === 'app'
                      ? 'bg-teal-700 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-slate-700 hover:bg-stone-100'
                  }`}
                >
                  Contas do App ({appUsersTotal})
                </button>
                <button
                  type="button"
                  onClick={() => setUserSourceFilter('whatsapp_active')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1 ${
                    userSourceFilter === 'whatsapp_active'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100/80'
                  }`}
                >
                  <Phone className="w-3 h-3" />
                  <span>WhatsApp Liberado ({whatsappEnabledTotal})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUserSourceFilter('inscricao')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    userSourceFilter === 'inscricao'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-slate-700 hover:bg-stone-100'
                  }`}
                >
                  Fichas /inscricao ({inscriptionsTotal})
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-3xl border border-stone-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm">
              <table className="w-full text-left text-xs text-stone-700 dark:text-stone-300">
                <thead className="bg-stone-100/70 dark:bg-slate-850 uppercase font-semibold text-[11px] text-stone-500 border-b border-stone-200/80 dark:border-slate-700">
                  <tr>
                    <th className="p-4">Cliente / Contato</th>
                    <th className="p-4">Papel / Origem</th>
                    <th className="p-4">Função WhatsApp</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Data de Cadastro</th>
                    <th className="p-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/60 dark:divide-slate-700/60">
                  {filteredUsers.map((u) => {
                    const isActive = u.is_active !== false;
                    const isInscription = Boolean(u.is_inscription);
                    const waMeta = getUserWhatsappAccessMeta(u);

                    return (
                      <tr key={`${isInscription ? 'insc' : 'app'}_${u.id}`} className="hover:bg-stone-50/70 dark:hover:bg-slate-750 transition">
                        <td className="p-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-serif font-medium text-stone-900 dark:text-stone-100 text-sm">
                              {u.full_name || 'Sem nome'}
                            </span>
                            {isInscription ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                Ficha /inscricao
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60">
                                Conta do App
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-stone-400">
                            {u.email || 'Sem e-mail (contato por celular)'}
                          </div>
                          {(u.phone || u.city || u.occupation || u.main_goal || u.notes) && (
                            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-stone-500 dark:text-stone-400">
                              {u.phone && <span>📱 {u.phone}</span>}
                              {u.city && (
                                <span>
                                  📍 {u.city}
                                  {u.state ? `/${u.state}` : ''}
                                </span>
                              )}
                              {u.occupation && <span>💼 {u.occupation}</span>}
                              {u.main_goal && <span>🎯 {u.main_goal}</span>}
                              {u.notes && <span>📝 {u.notes}</span>}
                            </div>
                          )}
                        </td>

                        <td className="p-4">
                          {isInscription ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-xl text-[11px] font-medium bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50">
                              Ficha de Contato
                            </span>
                          ) : (
                            <select
                              value={u.role}
                              onChange={(e) => handleRoleChange(u.id, e.target.value)}
                              className="bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs rounded-xl px-2.5 py-1 text-stone-800 dark:text-stone-200 outline-none focus:border-teal-700"
                            >
                              <option value="user">user</option>
                              <option value="admin">admin</option>
                              <option value="master">master</option>
                            </select>
                          )}
                        </td>

                        {/* AUTORIZAÇÃO DA FUNÇÃO DO WHATSAPP (COMO SE FOSSE ASAAS) */}
                        <td className="p-4">
                          {isInscription ? (
                            <span className="text-[11px] text-stone-400 italic">Ficha sem login</span>
                          ) : (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                    waMeta.hasAccess
                                      ? waMeta.source === 'manual'
                                        ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                                        : waMeta.source === 'master'
                                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                                        : 'bg-teal-500/15 text-teal-800 dark:text-teal-300 border-teal-500/30'
                                      : 'bg-stone-100 dark:bg-slate-900 text-stone-600 dark:text-stone-400 border-stone-200 dark:border-slate-700'
                                  }`}
                                >
                                  <Phone className="w-3 h-3" />
                                  <span>{waMeta.label}</span>
                                </span>
                              </div>
                              <div className="text-[10px] text-stone-400 dark:text-stone-500 flex flex-wrap items-center gap-1.5">
                                <span>{waMeta.sublabel}</span>
                                {waMeta.hasAccess && !u.phone && (
                                  <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                    • ⚠️ Cadastre o celular
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleOpenWhatsappAccessModal(u)}
                                className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition flex items-center gap-1 cursor-pointer ${
                                  waMeta.hasAccess
                                    ? 'bg-stone-100 dark:bg-slate-700 hover:bg-stone-200 dark:hover:bg-slate-600 text-stone-700 dark:text-stone-200 border border-stone-200 dark:border-slate-600'
                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                }`}
                              >
                                <Phone className="w-3 h-3" />
                                <span>{waMeta.hasAccess ? 'Gerenciar / Revogar' : 'Liberar WhatsApp'}</span>
                              </button>
                            </div>
                          )}
                        </td>

                        {/* STATUS DE ACESSO */}
                        <td className="p-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              isActive
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                            {isActive ? 'Ativo' : isInscription ? 'Inativo' : 'Bloqueado'}
                          </span>
                        </td>

                        <td className="p-4 text-stone-400">
                          {formatBrazilDate(u.created_at)}
                        </td>

                        {/* BOTÕES DE AÇÃO */}
                        <td className="p-4 text-right">
                          {isInscription ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEditInscription(u)}
                                title="Editar dados da ficha"
                                className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-stone-100 dark:bg-slate-700 hover:bg-stone-200 dark:hover:bg-slate-600 text-stone-700 dark:text-stone-200 transition flex items-center gap-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleUserStatus(u.id, isActive)}
                                className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition flex items-center gap-1 ${
                                  isActive
                                    ? 'bg-amber-100 dark:bg-amber-950/50 hover:bg-amber-200 text-amber-800 dark:text-amber-300'
                                    : 'bg-emerald-100 dark:bg-emerald-950/50 hover:bg-emerald-200 text-emerald-800 dark:text-emerald-300'
                                }`}
                              >
                                {isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                                <span>{isActive ? 'Inativar' : 'Ativar'}</span>
                              </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDeleteUserModal(u)}
                                  title="Excluir ficha de inscrição"
                                  className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-rose-100 dark:bg-rose-950/50 hover:bg-rose-200 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 transition flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Excluir</span>
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserStatus(u.id, isActive)}
                                  className={`px-3 py-1 rounded-xl text-xs font-semibold transition active:scale-95 flex items-center gap-1.5 cursor-pointer ${
                                    isActive
                                      ? 'bg-amber-100 dark:bg-amber-950/50 hover:bg-amber-200 text-amber-800 dark:text-amber-300'
                                      : 'bg-emerald-100 dark:bg-emerald-950/50 hover:bg-emerald-200 text-emerald-800 dark:text-emerald-300'
                                  }`}
                                >
                                  {isActive ? (
                                    <>
                                      <UserX className="w-3.5 h-3.5" />
                                      <span>Bloquear Acesso</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="w-3.5 h-3.5" />
                                      <span>Liberar Acesso</span>
                                    </>
                                  )}
                                </button>

                                {canDeleteUserRow(u) && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDeleteUserModal(u)}
                                    title="Excluir usuário permanentemente"
                                    className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-rose-100 dark:bg-rose-950/50 hover:bg-rose-200 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 transition active:scale-95 flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Excluir</span>
                                  </button>
                                )}
                              </div>
                            )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ABA 4: CHAMADOS E MENSAGENS DE SUPORTE */}
        {activeTab === 'feedbacks' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-stone-500">
                Mensagens e Sugestões Enviadas por Assinantes
              </h3>
              <span className="text-xs text-stone-400 font-serif">
                Total recebido: {feedbacks.length}
              </span>
            </div>

            <div className="space-y-3">
              {feedbacks.length === 0 ? (
                <div className="p-8 text-center text-stone-400 text-xs rounded-3xl bg-white dark:bg-slate-800 border border-stone-200/80 dark:border-slate-700">
                  Nenhuma mensagem de suporte recebida ainda.
                </div>
              ) : (
                feedbacks.map((fb) => {
                  const typeBadgeMap = {
                    suggestion: 'bg-teal-50 text-teal-800 border-teal-200',
                    complaint: 'bg-rose-50 text-rose-800 border-rose-200',
                    support: 'bg-blue-50 text-blue-800 border-blue-200',
                    praise: 'bg-amber-50 text-amber-800 border-amber-200',
                  };

                  return (
                    <div
                      key={fb.id}
                      className="p-5 rounded-3xl bg-white dark:bg-slate-800 border border-stone-200/80 dark:border-slate-700 shadow-sm space-y-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border ${
                              typeBadgeMap[fb.type] || 'bg-stone-100 text-stone-700 border-stone-200'
                            }`}
                          >
                            {fb.type}
                          </span>
                          <h4 className="font-serif font-medium text-sm text-stone-900 dark:text-stone-100">
                            {fb.subject}
                          </h4>
                        </div>
                        <span className="text-[11px] text-stone-400">
                          {formatBrazilDateTime(fb.created_at)}
                        </span>
                      </div>

                      <div className="text-xs text-stone-500 dark:text-stone-400">
                        De: <strong>{fb.user_name}</strong> ({fb.user_email}) • Plano: <strong>{fb.user_plan || 'free'}</strong>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-900 text-xs text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-wrap">
                        {fb.message}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ABA: IDEALIZADOR DO ISAAC (CONFIGURAÇÃO & APRESENTAÇÃO) */}
        {activeTab === 'creator' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* FORMULÁRIO DE EDIÇÃO */}
            <div className="lg:col-span-7 p-5 sm:p-8 rounded-3xl bg-white dark:bg-slate-800/80 border border-stone-200/80 dark:border-slate-700 shadow-sm space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-stone-100 dark:border-slate-700/60">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-teal-700/10 dark:bg-teal-500/15 flex items-center justify-center text-teal-800 dark:text-teal-400">
                    <Award className="w-5 h-5 stroke-[1.75]" />
                  </div>
                  <div>
                    <h3 className="text-base font-serif font-medium text-stone-900 dark:text-stone-100">
                      Apresentação do Idealizador
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      Configure os dados exibidos no início da página principal
                    </p>
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={creatorData.is_visible !== false}
                    onChange={(e) => setCreatorData({ ...creatorData, is_visible: e.target.checked })}
                    className="w-4 h-4 text-teal-700 rounded focus:ring-teal-500"
                  />
                  <span className="text-xs font-medium text-stone-700 dark:text-stone-300">
                    Visível no site
                  </span>
                </label>
              </div>

              <form onSubmit={handleSaveCreator} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                      Nome do Idealizador
                    </label>
                    <input
                      type="text"
                      value={creatorData.name || ''}
                      onChange={(e) => setCreatorData({ ...creatorData, name: e.target.value })}
                      placeholder="Ex: Edson Manoel"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                      Título / Cargo
                    </label>
                    <input
                      type="text"
                      value={creatorData.title || ''}
                      onChange={(e) => setCreatorData({ ...creatorData, title: e.target.value })}
                      placeholder="Ex: Idealizador & Criador do ISAAC"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                    Foto do Idealizador (Upload ou Link)
                  </label>

                  {/* Input Invisível para Upload de Imagem */}
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handlePhotoFileSelected}
                    accept="image/*"
                    className="hidden"
                  />

                  {/* Botão de Upload Direto do Dispositivo */}
                  <div className="flex flex-wrap items-center gap-2.5 mb-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingCreatorPhoto}
                      className="px-4 py-2.5 rounded-xl bg-teal-700/15 hover:bg-teal-700/25 border border-teal-700/30 dark:border-teal-500/30 text-teal-900 dark:text-teal-200 text-xs font-medium transition flex items-center gap-2 shrink-0 active:scale-95 disabled:opacity-50"
                    >
                      {uploadingCreatorPhoto ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
                          <span>Enviando foto...</span>
                        </>
                      ) : (
                        <>
                          <Camera className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                          <span>Fazer Upload do Celular / PC</span>
                        </>
                      )}
                    </button>

                    <span className="text-[11px] text-stone-400 font-serif">
                      ou insira a URL direta da imagem:
                    </span>
                  </div>

                  <div className="flex gap-3 items-center">
                    <input
                      type="url"
                      value={creatorData.image_url || ''}
                      onChange={(e) => setCreatorData({ ...creatorData, image_url: e.target.value })}
                      placeholder="https://exemplo.com/sua-foto.jpg"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <div className="w-12 h-12 rounded-2xl overflow-hidden bg-stone-200 dark:bg-slate-700 shrink-0 border-2 border-teal-700/20 dark:border-teal-500/30 flex items-center justify-center shadow-sm text-xs font-serif font-semibold text-teal-800 dark:text-teal-300">
                      {creatorData.image_url ? (
                        <img
                          src={creatorData.image_url}
                          alt="Preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>TP</span>
                      )}
                    </div>
                  </div>
                  <p className="text-[10px] text-stone-400 mt-1">
                    Você pode escolher uma foto salva no celular/computador ou digitar a URL direta.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                    Apresentação Resumida (Bio)
                  </label>
                  <textarea
                    rows={3}
                    value={creatorData.bio || ''}
                    onChange={(e) => setCreatorData({ ...creatorData, bio: e.target.value })}
                    placeholder="Quem é o idealizador e qual a sua paixão/trajetória..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                    Por que criei o ISAAC (Propósito & Trajetória)
                  </label>
                  <textarea
                    rows={4}
                    value={creatorData.story || ''}
                    onChange={(e) => setCreatorData({ ...creatorData, story: e.target.value })}
                    placeholder="Conte o motivo que fez você conceber este espaço de escuta e desenvolvimento..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                    Frase de Inspiração / Citação Pessoal
                  </label>
                  <textarea
                    rows={2}
                    value={creatorData.quote || ''}
                    onChange={(e) => setCreatorData({ ...creatorData, quote: e.target.value })}
                    placeholder='"O verdadeiro crescimento não começa quando..."'
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                      Instagram (opcional)
                    </label>
                    <input
                      type="text"
                      value={creatorData.social_instagram || ''}
                      onChange={(e) => setCreatorData({ ...creatorData, social_instagram: e.target.value })}
                      placeholder="@edsonmanoel"
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs text-stone-800 dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                      LinkedIn (opcional)
                    </label>
                    <input
                      type="text"
                      value={creatorData.social_linkedin || ''}
                      onChange={(e) => setCreatorData({ ...creatorData, social_linkedin: e.target.value })}
                      placeholder="edson-manoel"
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs text-stone-800 dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                      WhatsApp (opcional)
                    </label>
                    <input
                      type="text"
                      value={creatorData.social_whatsapp || ''}
                      onChange={(e) => setCreatorData({ ...creatorData, social_whatsapp: e.target.value })}
                      placeholder="(11) 99999-9999"
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs text-stone-800 dark:text-stone-100"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-stone-100 dark:border-slate-700/60 flex items-center justify-end gap-3">
                  <button
                    type="submit"
                    disabled={savingCreator}
                    className="px-6 py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium shadow-md shadow-teal-700/20 transition flex items-center gap-2 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{savingCreator ? 'Salvando...' : 'Salvar Apresentação do Idealizador'}</span>
                  </button>
                </div>
              </form>
            </div>

            {/* PRÉ-VISUALIZAÇÃO EM TEMPO REAL */}
            <div className="lg:col-span-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Prévia ao Vivo na Página Principal
              </h3>

              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-800/80 border border-stone-200/80 dark:border-slate-700 shadow-sm space-y-4">
                <div className="flex flex-col items-center text-center">
                  <div className="relative mb-3">
                    <div className="w-28 h-28 rounded-3xl overflow-hidden border-2 border-teal-700/30 dark:border-teal-500/30 shadow-md bg-stone-100 dark:bg-slate-700 flex items-center justify-center text-xl font-serif font-semibold text-teal-800 dark:text-teal-300">
                      {creatorData.image_url ? (
                        <img
                          src={creatorData.image_url}
                          alt={creatorData.name || 'Idealizador'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>TP</span>
                      )}
                    </div>
                    <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-teal-700 text-white shadow-sm whitespace-nowrap">
                      Idealizador
                    </span>
                  </div>

                  <h4 className="text-lg font-serif font-medium text-stone-900 dark:text-stone-50">
                    {creatorData.name || 'Thiago Prata'}
                  </h4>
                  <p className="text-[11px] text-teal-800 dark:text-teal-400 font-serif">
                    {creatorData.title || 'Idealizador & Criador do ISAAC'}
                  </p>
                </div>

                <div className="space-y-2 text-xs text-stone-600 dark:text-stone-300 font-serif leading-relaxed">
                  <p>{creatorData.bio || 'Apresentação do idealizador...'}</p>
                  {creatorData.story && (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 pt-1 border-t border-stone-100 dark:border-slate-700/60">
                      {creatorData.story}
                    </p>
                  )}
                </div>

                {creatorData.quote && (
                  <div className="p-3 rounded-2xl bg-teal-50 dark:bg-teal-950/30 border-l-3 border-teal-700 text-teal-900 dark:text-teal-200 text-xs italic font-serif leading-relaxed">
                    {creatorData.quote}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ABA 5: LEMBRANÇAS DE SESSÕES */}
        {activeTab === 'memories' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {['all', 'blocker', 'belief', 'pattern', 'goal', 'trauma'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setMemoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs capitalize transition ${
                    memoryFilter === cat
                      ? 'bg-teal-700 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-600 dark:text-stone-400 hover:text-stone-900'
                  }`}
                >
                  {cat === 'all' ? 'Todas' : cat}
                </button>
              ))}
            </div>

            <div className="grid gap-3">
              {filteredMemories.length === 0 ? (
                <div className="p-8 text-center text-stone-400 text-xs rounded-3xl bg-white dark:bg-slate-800 border border-stone-200/80 dark:border-slate-700">
                  Nenhuma lembrança registrada nesta categoria ainda.
                </div>
              ) : (
                filteredMemories.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-800/80 border border-stone-200/80 dark:border-slate-700 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-stone-400">
                      <span className="capitalize text-teal-800 dark:text-teal-400 font-medium">
                        {m.category}
                      </span>
                      <span>{formatBrazilDate(m.created_at)}</span>
                    </div>
                    <p className="text-stone-700 dark:text-stone-200 font-serif leading-relaxed">
                      {m.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ABA 6: GESTÃO DE MENTORES E ESTUDOS */}
        {activeTab === 'agents' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Mentores Ativos
                </span>
                <button
                  onClick={() => setIsCreateAgentOpen(true)}
                  className="px-2.5 py-1 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition flex items-center gap-1 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo Mentor</span>
                </button>
              </div>

              {agents.map((ag) => (
                <div
                  key={ag.id}
                  onClick={() => {
                    setSelectedAgent(ag);
                    setAgentPrompt(ag.system_prompt);
                    setAgentTemp(Number(ag.temperature) || 0.7);
                    setAgentQuestions(Array.isArray(ag.starter_questions) ? [...ag.starter_questions] : []);
                    setEditingQuestionId(null);
                  }}
                  className={`p-4 rounded-3xl border transition cursor-pointer flex items-center justify-between ${
                    selectedAgent?.id === ag.id
                      ? 'bg-white dark:bg-slate-800 border-teal-700 shadow-md ring-2 ring-teal-700/20'
                      : 'bg-stone-100/70 dark:bg-slate-800/50 border-stone-200 dark:border-slate-700 hover:border-teal-500/40'
                  }`}
                >
                  <div>
                    <div className="font-serif font-medium text-stone-900 dark:text-stone-100">
                      {ag.name}
                    </div>
                    <div className="text-xs text-stone-400 mt-0.5">Identificador: {ag.slug}</div>
                  </div>

                  {ag.slug !== 'izaque-master' && ag.slug !== 'isaac-master' && (
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (confirm(`Deseja remover o mentor "${ag.name}"?`)) {
                          try {
                            await deleteAgent(ag.id);
                            loadAllData();
                          } catch (err) {
                            alert(err.message);
                          }
                        }
                      }}
                      title="Excluir Especialista"
                      className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-stone-100 dark:hover:bg-slate-700 rounded-xl transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="md:col-span-2 p-6 sm:p-8 rounded-4xl bg-white dark:bg-slate-800/80 border border-stone-200/80 dark:border-slate-700 space-y-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-serif font-medium text-stone-900 dark:text-stone-50">
                    Diretrizes do Mentor: {selectedAgent?.name}
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Instruções de tom de voz mansa, reticências para pausas e postura de escuta atenta.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveAgent} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                    Instrução de Persona & Fala
                  </label>
                  <textarea
                    rows={8}
                    value={agentPrompt}
                    onChange={(e) => setAgentPrompt(e.target.value)}
                    className="w-full p-4 rounded-2xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs font-mono text-stone-800 dark:text-stone-200 leading-relaxed outline-none focus:border-teal-700 transition"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-stone-600 dark:text-stone-400 mb-1.5">
                    <span>Serenidade vs Criatividade: {agentTemp}</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1.0"
                    step="0.05"
                    value={agentTemp}
                    onChange={(e) => setAgentTemp(parseFloat(e.target.value))}
                    className="w-full accent-teal-700 cursor-pointer"
                  />
                </div>

                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-medium text-xs shadow-md shadow-teal-700/20 transition flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar Diretrizes</span>
                </button>
              </form>

              {/* SEÇÃO DE PERGUNTAS PRONTAS DE CONDUÇÃO (STARTER QUESTIONS) */}
              <div className="p-5 sm:p-6 rounded-3xl bg-stone-50/90 dark:bg-slate-900/90 border border-stone-200 dark:border-slate-700 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-teal-700/10 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300 flex items-center justify-center shrink-0">
                      <HelpCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-serif font-medium text-stone-900 dark:text-stone-100 flex items-center gap-2">
                        Perguntas Prontas de Condução
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/40">
                          {agentQuestions.length} cadastradas
                        </span>
                      </h4>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Perguntas de referência pré-configuradas para conduzir a conversa com o usuário. As respostas são salvas na memória permanente.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveQuestionsOnly}
                    disabled={savingQuestions}
                    className="self-start sm:self-auto px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-medium text-xs shadow-sm transition flex items-center gap-1.5 shrink-0 active:scale-95 disabled:opacity-50"
                  >
                    {savingQuestions ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Salvar Perguntas</span>
                  </button>
                </div>

                {/* FORMULÁRIO DE NOVA PERGUNTA */}
                <form onSubmit={handleAddQuestion} className="space-y-2.5 p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700">
                  <span className="text-xs font-serif font-medium text-stone-700 dark:text-stone-300 block">
                    Nova Pergunta para {selectedAgent?.name || 'este mentor'}
                  </span>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newQuestionText}
                      onChange={(e) => setNewQuestionText(e.target.value)}
                      placeholder="Ex: Como identificar e desarmar a fissura quando a vontade vier hoje?"
                      className="flex-1 px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none focus:border-teal-700"
                    />
                    <input
                      type="text"
                      value={newQuestionCategory}
                      onChange={(e) => setNewQuestionCategory(e.target.value)}
                      placeholder="Categoria (ex: Manejo de Fissura)"
                      className="w-full sm:w-56 px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none focus:border-teal-700"
                    />
                    <button
                      type="submit"
                      disabled={!newQuestionText.trim()}
                      className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-black dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium transition disabled:opacity-40 flex items-center justify-center gap-1 shrink-0 active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar</span>
                    </button>
                  </div>

                  {/* CHIPS DE SUGESTÃO RÁPIDA DE CATEGORIA */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-stone-400 font-serif">Sugestões de temas:</span>
                    {[
                      'Manejo de Fissura',
                      'Prevenção de Recaída',
                      'Gatilhos Emocionais',
                      'Rede de Apoio',
                      'Autossabotagem',
                      'Crenças Limitantes',
                      'Ansiedade & Paz',
                      'Fé & Oração',
                      'Crença de Escassez',
                      'Delegação',
                    ].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setNewQuestionCategory(cat)}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-stone-100 dark:bg-slate-700/60 hover:bg-teal-50 dark:hover:bg-teal-950 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-slate-600 hover:border-teal-400 transition"
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </form>

                {/* LISTA DE PERGUNTAS ATUAIS */}
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {agentQuestions.length === 0 ? (
                    <div className="py-6 text-center text-xs text-stone-400 font-serif">
                      Nenhuma pergunta pronta cadastrada para este mentor. Adicione uma acima para guiar as conversas dos usuários.
                    </div>
                  ) : (
                    agentQuestions.map((q, idx) => (
                      <div
                        key={q.id || idx}
                        className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition hover:border-stone-300 dark:hover:border-slate-600 shadow-2xs"
                      >
                        {editingQuestionId === q.id ? (
                          <div className="flex-1 flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={editingQuestionText}
                              onChange={(e) => setEditingQuestionText(e.target.value)}
                              className="flex-1 px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none"
                            />
                            <input
                              type="text"
                              value={editingQuestionCategory}
                              onChange={(e) => setEditingQuestionCategory(e.target.value)}
                              className="w-full sm:w-44 px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none"
                            />
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={handleSaveEditQuestion}
                                className="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-medium"
                              >
                                Salvar
                              </button>
                              <button
                                type="button"
                                onClick={handleCancelEditQuestion}
                                className="px-3 py-1.5 rounded-xl bg-stone-200 dark:bg-slate-700 text-stone-700 dark:text-stone-300 text-xs"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/40 shrink-0 uppercase font-semibold">
                                {q.category || 'Geral'}
                              </span>
                              <p className="text-xs text-stone-800 dark:text-stone-100 font-serif leading-relaxed">
                                {q.text}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0 self-end sm:self-auto">
                              <button
                                type="button"
                                onClick={() => handleStartEditQuestion(q)}
                                title="Editar pergunta"
                                className="p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-lg hover:bg-stone-100 dark:hover:bg-slate-700 transition"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveQuestion(q.id)}
                                title="Excluir pergunta"
                                className="p-1.5 text-stone-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* BASE DE ESTUDOS DO AGENTE */}
              {selectedAgent && (
                <AgentKnowledgeManager agent={selectedAgent} onUpdated={loadAllData} />
              )}
            </div>
          </div>
        )}

        {/* ABA 7: GUIA E MANUAL DO ADMINISTRADOR */}
        {activeTab === 'help' && (
          <AdminHelpGuide />
        )}

        {/* ABA 8: COMUNICAÇÃO & E-MAILS EM MASSA */}
        {activeTab === 'broadcast' && (
          <AdminBroadcastEmail currentUser={currentUser} />
        )}

        {/* ABA 9: CONVERSAS DIRECIONADAS DO SISTEMA */}
        {activeTab === 'guided' && (
          <AdminGuidedConversations agents={agents} />
        )}

        {/* ABA 10: GRUPOS DE USUÁRIOS & DISPAROS */}
        {activeTab === 'groups' && (
          <AdminUserGroups allUsers={users} currentUser={currentUser} />
        )}

        {/* ABA 10.5: CONTATOS WHATSAPP (EVOLUTION) & ENVIOS PROGRAMADOS ANTI-BAN */}
        {activeTab === 'whatsapp_contacts' && (
          <AdminEvolutionContacts currentUser={currentUser} />
        )}

        {/* ABA 11: GESTÃO E CRONOGRAMA DO PROJETO */}
        {activeTab === 'project' && (
          <AdminProjectPlanning currentUser={currentUser} />
        )}

        {/* ABA 12: PRONTUÁRIOS E DIAGNÓSTICOS DO INCÔMODO CRIATIVO */}
        {activeTab === 'creative_troubles' && (
          <AdminCreativeTroubles currentUser={currentUser} />
        )}

        {/* ABA 13: PARÂMETROS AVANÇADOS DO SISTEMA (EXCLUSIVO SUPERADMIN) */}
        {activeTab === 'advanced_params' && isSuperAdmin && (
          <AdminSystemSettings currentUser={currentUser} />
        )}

        {/* ABA 15: PLANOS & PAINEL DE PAGAMENTOS ASAAS */}
        {activeTab === 'asaas_billing' && (
          <AdminAsaasPanel currentUser={currentUser} />
        )}

        {/* ABA 14: LINKS DE CADASTRO DIRETO & ENVIO AUTOMÁTICO DE PDFS */}
        {activeTab === 'pdf_campaigns' && (
          <AdminPdfCampaigns currentUser={currentUser} />
        )}
          </div>
        </div>

        {/* MODAL DE CONFIRMAÇÃO SEGURA PARA EXCLUIR USUÁRIO OU FICHA */}
        {deletingUserTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-3xl shadow-2xl p-6 space-y-4">
              <div className="flex items-start justify-between border-b border-stone-100 dark:border-slate-800 pb-3 gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-serif font-bold text-base text-stone-900 dark:text-stone-50">
                      {deletingUserTarget.is_inscription ? 'Excluir Ficha de Inscrição' : 'Excluir Conta de Usuário'}
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                      Confirme os dados antes de remover permanentemente este cadastro.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isDeletingUser}
                  onClick={() => setDeletingUserTarget(null)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-800/70 border border-stone-200/80 dark:border-slate-700 text-xs space-y-1">
                <div className="font-semibold text-stone-900 dark:text-stone-100">
                  {deletingUserTarget.full_name || 'Sem nome'}
                </div>
                {deletingUserTarget.email && (
                  <div className="text-stone-500 dark:text-stone-400 truncate">
                    {deletingUserTarget.email}
                  </div>
                )}
                {deletingUserTarget.phone && (
                  <div className="text-stone-500 dark:text-stone-400">
                    📱 {deletingUserTarget.phone}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200/80 dark:border-rose-800/60 text-[11px] text-rose-800 dark:text-rose-300 leading-relaxed">
                <strong>Atenção:</strong> esta ação é definitiva e removerá o acesso, sessões e dados vinculados a este usuário na Plataforma ISAAC.
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isDeletingUser}
                  onClick={() => setDeletingUserTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-slate-800 transition disabled:opacity-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isDeletingUser}
                  onClick={handleConfirmDeleteUser}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition disabled:opacity-50 cursor-pointer"
                >
                  {isDeletingUser ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isDeletingUser ? 'Excluindo...' : 'Excluir Permanentemente'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL PARA EDITAR FICHA DE INSCRIÇÃO (/inscricao) */}
        {editingInscription && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-3xl shadow-2xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-stone-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="font-serif font-bold text-base text-stone-900 dark:text-stone-50">
                    Editar Ficha de Inscrição
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Atualize os dados de contato e observações internas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingInscription(null)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveInscription} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                    Nome Completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingInscription.fullName}
                    onChange={(e) =>
                      setEditingInscription((prev) => ({ ...prev, fullName: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                    E-mail
                  </label>
                  <input
                    type="email"
                    value={editingInscription.email}
                    onChange={(e) =>
                      setEditingInscription((prev) => ({ ...prev, email: e.target.value }))
                    }
                    placeholder="email@exemplo.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                    Celular / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={editingInscription.phone}
                    onChange={(e) =>
                      setEditingInscription((prev) => ({
                        ...prev,
                        phone: formatPhoneMask(e.target.value),
                      }))
                    }
                    placeholder="(11) 99999-9999"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-teal-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                    Observações Internas (visível apenas no Admin)
                  </label>
                  <textarea
                    rows={2}
                    value={editingInscription.notes}
                    onChange={(e) =>
                      setEditingInscription((prev) => ({ ...prev, notes: e.target.value }))
                    }
                    placeholder="Ex: Veio pelo evento / prefere contato via WhatsApp..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-teal-700"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingInscription(null)}
                    className="px-4 py-2 rounded-xl text-xs text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingInscription}
                    className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                  >
                    {savingInscription ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>Salvar Alterações</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL PARA AUTORIZAR OU REVOGAR FUNÇÃO DO WHATSAPP (COMO SE FOSSE ASAAS) */}
        {whatsappAccessModalUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-3xl shadow-2xl p-6 space-y-4">
              <div className="flex items-start justify-between border-b border-stone-100 dark:border-slate-800 pb-3 gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider mb-1">
                    <Phone className="w-3 h-3" />
                    <span>Autorização Manual do Super Admin</span>
                  </div>
                  <h3 className="font-serif font-bold text-base text-stone-900 dark:text-stone-50">
                    Função ISAAC no WhatsApp (Igual Asaas)
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    Defina se <strong>{whatsappAccessModalUser.fullName}</strong> terá ou não acesso completo em texto e voz pelo WhatsApp, sem gerar cobrança no Asaas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWhatsappAccessModalUser(null)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-2xl bg-stone-50 dark:bg-slate-800/70 border border-stone-200/80 dark:border-slate-700 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-stone-500 dark:text-stone-400">Situação Atual:</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      whatsappAccessModalUser.hasAccess
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-stone-200 dark:bg-slate-700 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    {whatsappAccessModalUser.label}
                  </span>
                </div>
                {whatsappAccessModalUser.email && (
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                    Conta: {whatsappAccessModalUser.email}
                  </div>
                )}
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                    Número de Celular / WhatsApp vinculado à conta
                  </label>
                  <input
                    type="tel"
                    value={whatsappAccessModalUser.phone}
                    onChange={(e) =>
                      setWhatsappAccessModalUser((prev) => ({
                        ...prev,
                        phone: formatPhoneMask(e.target.value),
                      }))
                    }
                    placeholder="(31) 99999-9999"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-emerald-600"
                  />
                  <p className="text-[10px] text-stone-400 mt-1">
                    O ISAAC reconhece o usuário automaticamente no WhatsApp por este número.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                    Prazo da Liberação no WhatsApp
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setWhatsappAccessModalUser((prev) => ({ ...prev, durationMode: 'lifetime' }))
                      }
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        whatsappAccessModalUser.durationMode === 'lifetime'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                          : 'bg-stone-50 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      <div className="text-xs font-bold">Vitalício</div>
                      <div className="text-[10px] opacity-80">Sem data de vencimento</div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setWhatsappAccessModalUser((prev) => ({ ...prev, durationMode: '30d' }))
                      }
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                        whatsappAccessModalUser.durationMode === '30d'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                          : 'bg-stone-50 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      <div className="text-xs font-bold">Por 30 Dias</div>
                      <div className="text-[10px] opacity-80">Igual ciclo mensal Asaas</div>
                    </button>
                  </div>
                </div>

                <div className="pt-2 space-y-2">
                  <button
                    type="button"
                    disabled={savingWhatsappAccess}
                    onClick={() => handleSaveWhatsappAccess(true)}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50 cursor-pointer"
                  >
                    {savingWhatsappAccess ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>
                      {whatsappAccessModalUser.hasAccess
                        ? 'Salvar / Renovar Liberação do WhatsApp'
                        : 'Autorizar Acesso ao WhatsApp Agora'}
                    </span>
                  </button>

                  {whatsappAccessModalUser.hasAccess && (
                    <button
                      type="button"
                      disabled={savingWhatsappAccess}
                      onClick={() => handleSaveWhatsappAccess(false)}
                      className="w-full py-2.5 px-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
                    >
                      <UserX className="w-4 h-4" />
                      <span>Revogar Acesso ao WhatsApp (Voltar ao Plano Gratuito)</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODAL PARA CRIAR AGENTE */}
        <CreateAgentModal
          isOpen={isCreateAgentOpen}
          onClose={() => setIsCreateAgentOpen(false)}
          onSuccess={loadAllData}
        />
      </div>
    </div>
  );
}
