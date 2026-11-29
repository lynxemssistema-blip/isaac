import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Save,
  Check,
  Edit3,
  HelpCircle,
  BookOpen,
  Sliders,
  ChevronUp,
  ChevronDown,
  Loader2,
  Sparkles,
  ListPlus,
  X,
  Power,
  Bot,
  ChevronsUpDown,
} from 'lucide-react';
import { updateAgent, deleteAgent, fetchAdminAgentStyles } from '../services/adminApi';
import AgentKnowledgeManager from './AgentKnowledgeManager';
import AgentStyleSelector, {
  readCachedAgentStyles,
  writeCachedAgentStyles,
} from './AgentStyleSelector';

const SPECIALTY_SUGGESTIONS = [
  'Mentalidade',
  'Financeiro',
  'Liderança',
  'Espiritualidade',
  'Foco',
  'Vendas',
  'Resiliência',
  'Sobriedade',
];

const PROMPT_HELPER_CHIPS = [
  {
    label: '+ Tom acolhedor',
    snippet: 'Use voz calma, acolhedora e humana, sem julgamentos.',
  },
  {
    label: '+ Fazer perguntas reflexivas',
    snippet: 'Conduza com perguntas curtas e profundas que levem o usuário à própria clareza.',
  },
  {
    label: '+ Sem listas/emojis',
    snippet:
      'Nunca use listas com marcadores, numeração ou emojis; fale em parágrafos fluidos com reticências (...) para pausas naturais.',
  },
];

export default function AdminAgentWorkspace({
  agents = [],
  selectedAgent,
  onSelectAgent,
  onOpenCreateModal,
  onRefresh,
  onShowFeedback,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [agentStyles, setAgentStyles] = useState(() => readCachedAgentStyles());
  const [openSections, setOpenSections] = useState({
    profile: true,
    questions: true,
    files: true,
  });
  const [docsCount, setDocsCount] = useState(0);

  useEffect(() => {
    fetchAdminAgentStyles()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setAgentStyles(list);
          writeCachedAgentStyles(list);
        }
      })
      .catch(() => {});
  }, []);

  // Estado da seção Perfil & Instruções
  const [nameDraft, setNameDraft] = useState('');
  const [typeDraft, setTypeDraft] = useState('');
  const [promptDraft, setPromptDraft] = useState('');
  const [tempDraft, setTempDraft] = useState(0.6);
  const [savingProfile, setSavingProfile] = useState(false);
  const [togglingActive, setTogglingActive] = useState(false);

  // Estado da seção Perguntas Prontas (auto-save imediato)
  const [questions, setQuestions] = useState([]);
  const [newQText, setNewQText] = useState('');
  const [newQCat, setNewQCat] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkLines, setBulkLines] = useState('');
  const [bulkCat, setBulkCat] = useState('');
  const [editingQId, setEditingQId] = useState(null);
  const [editingQText, setEditingQText] = useState('');
  const [editingQCat, setEditingQCat] = useState('');
  const [questionSaveStatus, setQuestionSaveStatus] = useState(''); // '' | 'saving' | 'saved'

  // Sincroniza rascunhos ao trocar de agente
  useEffect(() => {
    if (!selectedAgent) return;
    setNameDraft(selectedAgent.name || '');
    setTypeDraft(selectedAgent.type || '');
    setPromptDraft(selectedAgent.system_prompt || '');
    setTempDraft(Number(selectedAgent.temperature ?? 0.6));
    setQuestions(
      Array.isArray(selectedAgent.starter_questions) ? [...selectedAgent.starter_questions] : []
    );
    setEditingQId(null);
    setShowBulkPaste(false);
    setQuestionSaveStatus('');
    setDocsCount(0);
  }, [selectedAgent?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mantém perguntas atualizadas quando a lista externa recarregar
  useEffect(() => {
    if (selectedAgent && Array.isArray(selectedAgent.starter_questions)) {
      setQuestions(selectedAgent.starter_questions);
    }
  }, [selectedAgent?.starter_questions]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const allExpanded = openSections.profile && openSections.questions && openSections.files;
  const toggleAllSections = () => {
    const next = !allExpanded;
    setOpenSections({ profile: next, questions: next, files: next });
  };

  const filteredAgents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter(
      (ag) =>
        String(ag.name || '').toLowerCase().includes(q) ||
        String(ag.type || '').toLowerCase().includes(q) ||
        String(ag.slug || '').toLowerCase().includes(q)
    );
  }, [agents, searchTerm]);

  const isProfileDirty = useMemo(() => {
    if (!selectedAgent) return false;
    return (
      nameDraft.trim() !== String(selectedAgent.name || '').trim() ||
      typeDraft.trim().toLowerCase() !== String(selectedAgent.type || '').trim().toLowerCase() ||
      promptDraft.trim() !== String(selectedAgent.system_prompt || '').trim() ||
      Math.abs(Number(tempDraft) - Number(selectedAgent.temperature ?? 0.6)) > 0.001
    );
  }, [selectedAgent, nameDraft, typeDraft, promptDraft, tempDraft]);

  const handleSaveProfile = async (e) => {
    e?.preventDefault();
    if (!selectedAgent || savingProfile || !nameDraft.trim() || !promptDraft.trim()) return;
    setSavingProfile(true);
    try {
      const updated = await updateAgent(selectedAgent.id, {
        name: nameDraft.trim(),
        type: (typeDraft.trim() || 'mindset').toLowerCase(),
        system_prompt: promptDraft.trim(),
        temperature: Number(tempDraft),
      });
      if (updated?.id) {
        onSelectAgent?.(updated);
      }
      onShowFeedback?.(`Agente "${nameDraft.trim()}" salvo com sucesso!`);
      await onRefresh?.();
    } catch (err) {
      alert('Erro ao salvar agente: ' + err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleActive = async () => {
    if (!selectedAgent || togglingActive) return;
    const nextActive = selectedAgent.is_active === false;
    setTogglingActive(true);
    try {
      const updated = await updateAgent(selectedAgent.id, { is_active: nextActive });
      if (updated?.id) onSelectAgent?.(updated);
      onShowFeedback?.(
        `Agente "${selectedAgent.name}" ${nextActive ? 'ativado' : 'pausado'}.`
      );
      await onRefresh?.();
    } catch (err) {
      alert('Erro ao alterar status: ' + err.message);
    } finally {
      setTogglingActive(false);
    }
  };

  const handleDeleteAgent = async (e, ag) => {
    e.stopPropagation();
    if (!window.confirm(`Deseja remover o agente "${ag.name}"?`)) return;
    try {
      await deleteAgent(ag.id);
      onShowFeedback?.(`Agente "${ag.name}" removido.`);
      await onRefresh?.();
    } catch (err) {
      alert(err.message);
    }
  };

  const persistQuestionsList = async (nextList) => {
    if (!selectedAgent?.id) return;
    setQuestions(nextList);
    setQuestionSaveStatus('saving');
    try {
      const updated = await updateAgent(selectedAgent.id, { starter_questions: nextList });
      if (updated?.id) {
        onSelectAgent?.(updated);
      } else {
        onSelectAgent?.({ ...selectedAgent, starter_questions: nextList });
      }
      setQuestionSaveStatus('saved');
      setTimeout(() => setQuestionSaveStatus(''), 2500);
    } catch (err) {
      setQuestionSaveStatus('');
      alert('Erro ao salvar perguntas: ' + err.message);
    }
  };

  const handleAddSingleQuestion = async (e) => {
    e?.preventDefault();
    const txt = newQText.trim();
    if (!txt) return;
    const item = {
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: txt,
      category: newQCat.trim() || 'Geral',
    };
    setNewQText('');
    await persistQuestionsList([...questions, item]);
  };

  const handleBulkAddQuestions = async () => {
    const lines = bulkLines
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean);
    if (!lines.length) return;
    const cat = bulkCat.trim() || 'Geral';
    const items = lines.map((line, idx) => ({
      id: `q_${Date.now()}_${idx}`,
      text: line,
      category: cat,
    }));
    setBulkLines('');
    setShowBulkPaste(false);
    await persistQuestionsList([...questions, ...items]);
  };

  const handleSaveInlineEdit = async () => {
    const txt = editingQText.trim();
    if (!txt || !editingQId) return;
    const nextList = questions.map((q) =>
      q.id === editingQId
        ? { ...q, text: txt, category: editingQCat.trim() || 'Geral' }
        : q
    );
    setEditingQId(null);
    await persistQuestionsList(nextList);
  };

  const handleRemoveQuestion = async (qId) => {
    const nextList = questions.filter((q) => q.id !== qId);
    if (editingQId === qId) setEditingQId(null);
    await persistQuestionsList(nextList);
  };

  const handleMoveQuestion = async (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    const nextList = [...questions];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(target, 0, moved);
    await persistQuestionsList(nextList);
  };

  const handleAppendPromptSnippet = (snippet) => {
    setPromptDraft((prev) => {
      const clean = prev.trim();
      if (!clean) return snippet;
      if (clean.includes(snippet)) return clean;
      return `${clean}\n${snippet}`;
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* COLUNA ESQUERDA: LISTA SIMPLES DE AGENTES */}
      <div className="lg:col-span-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
            Agentes ({agents.length})
          </span>
          <button
            type="button"
            onClick={onOpenCreateModal}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Agente</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar agente por nome ou área..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none focus:border-teal-600"
          />
        </div>

        <div className="space-y-2 max-h-[760px] overflow-y-auto pr-0.5">
          {filteredAgents.map((ag) => {
            const isSel = selectedAgent?.id === ag.id;
            const isActive = ag.is_active !== false;
            const qCount = Array.isArray(ag.starter_questions) ? ag.starter_questions.length : 0;
            const isMaster = ag.slug === 'izaque-master' || ag.slug === 'isaac-master';

            return (
              <div
                key={ag.id}
                onClick={() => onSelectAgent?.(ag)}
                className={`p-3.5 rounded-2xl border transition cursor-pointer flex items-center justify-between gap-2.5 ${
                  isSel
                    ? 'bg-white dark:bg-slate-800 border-teal-600 shadow-md ring-2 ring-teal-600/20'
                    : 'bg-stone-100/70 dark:bg-slate-800/50 border-stone-200 dark:border-slate-700 hover:border-teal-500/40'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isActive ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                      title={isActive ? 'Ativo' : 'Pausado'}
                    />
                    <span className="font-serif font-semibold text-xs sm:text-sm text-stone-900 dark:text-stone-100 truncate">
                      {ag.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pl-4">
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-stone-200/70 dark:bg-slate-700 text-stone-700 dark:text-slate-300 capitalize">
                      {ag.type || ag.slug}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300 font-medium">
                      {qCount} pergunta(s)
                    </span>
                  </div>
                </div>

                {!isMaster && (
                  <button
                    type="button"
                    onClick={(e) => handleDeleteAgent(e, ag)}
                    title="Excluir Agente"
                    className="p-1.5 text-stone-400 hover:text-rose-500 hover:bg-rose-500/10 rounded-xl transition shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}

          {filteredAgents.length === 0 && (
            <div className="py-8 text-center text-xs text-stone-400">
              Nenhum agente encontrado.
            </div>
          )}
        </div>
      </div>

      {/* COLUNA DIREITA: UMA ÚNICA ABA COM 3 SEÇÕES SEPARADAS RECOLHÍVEIS */}
      <div className="lg:col-span-8 space-y-4">
        {!selectedAgent ? (
          <div className="p-10 rounded-3xl bg-white dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 text-center text-xs text-stone-500">
            Selecione um agente ao lado ou clique em <strong>+ Novo Agente</strong>.
          </div>
        ) : (
          <>
            {/* CARD TOPO DO AGENTE + CONTROLE RECOLHER/EXPANDIR TUDO */}
            <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-800/85 border border-stone-200/80 dark:border-slate-700 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-teal-700/10 dark:bg-teal-500/15 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-serif font-semibold text-stone-900 dark:text-stone-50 truncate">
                    {selectedAgent.name}
                  </h3>
                  <div className="text-[11px] text-stone-500 dark:text-slate-400">
                    Identificador: <span className="font-mono">{selectedAgent.slug}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedAgent.slug !== 'izaque-master' && selectedAgent.slug !== 'isaac-master' && (
                  <button
                    type="button"
                    disabled={togglingActive}
                    onClick={handleToggleActive}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition ${
                      selectedAgent.is_active !== false
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{selectedAgent.is_active !== false ? 'Agente Ativo' : 'Agente Pausado'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleAllSections}
                  className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-slate-900 hover:bg-stone-200 dark:hover:bg-slate-700 border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer transition"
                >
                  <ChevronsUpDown className="w-3.5 h-3.5 text-teal-500" />
                  <span>{allExpanded ? 'Recolher tudo' : 'Expandir tudo'}</span>
                </button>
              </div>
            </div>

            {/* SEÇÃO 1: PERFIL & INSTRUÇÕES (RECOLHÍVEL) */}
            <section className="rounded-3xl bg-white dark:bg-slate-800/85 border border-stone-200/80 dark:border-slate-700 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => toggleSection('profile')}
                aria-expanded={openSections.profile}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-stone-50/70 dark:hover:bg-slate-800/70 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-teal-700/10 dark:bg-teal-500/15 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <Sliders className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-serif font-semibold text-stone-900 dark:text-stone-50">
                      1. Perfil &amp; Instruções
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                      Nome, especialidade, personalidade e estilo das respostas
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full border ${
                      isProfileDirty
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/40'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                    }`}
                  >
                    {isProfileDirty ? 'Alterações pendentes' : 'Salvo'}
                  </span>
                  {openSections.profile ? (
                    <ChevronUp className="w-4 h-4 text-stone-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-400" />
                  )}
                </div>
              </button>

              {openSections.profile && (
                <form
                  onSubmit={handleSaveProfile}
                  className="p-5 sm:p-6 pt-4 border-t border-stone-200 dark:border-slate-700/70 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 dark:text-slate-200 mb-1">
                        Nome do Agente
                      </label>
                      <input
                        type="text"
                        required
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        placeholder="Ex: Dr. Marcus - Mentor Financeiro"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-teal-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-stone-700 dark:text-slate-200 mb-1">
                        Especialidade / Área
                      </label>
                      <input
                        type="text"
                        list="agent-specialty-options"
                        value={typeDraft}
                        onChange={(e) => setTypeDraft(e.target.value)}
                        placeholder="Ex: financeiro, liderança, espiritualidade..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-teal-600"
                      />
                      <datalist id="agent-specialty-options">
                        {SPECIALTY_SUGGESTIONS.map((sp) => (
                          <option key={sp} value={sp.toLowerCase()} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <label className="text-xs font-semibold text-stone-700 dark:text-slate-200">
                        Como o agente deve agir e responder
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {PROMPT_HELPER_CHIPS.map((chip) => (
                          <button
                            key={chip.label}
                            type="button"
                            onClick={() => handleAppendPromptSnippet(chip.snippet)}
                            className="text-[10.5px] px-2.5 py-0.5 rounded-full bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-500/30 cursor-pointer transition"
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <textarea
                      rows={5}
                      required
                      value={promptDraft}
                      onChange={(e) => setPromptDraft(e.target.value)}
                      placeholder="Descreva em linguagem simples quem é este agente, seu tom de voz e como ele ajuda o usuário..."
                      className="w-full p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm text-stone-800 dark:text-stone-100 leading-relaxed outline-none focus:border-teal-600"
                    />
                  </div>

                  <AgentStyleSelector
                    value={tempDraft}
                    onChange={(val) => setTempDraft(val)}
                    styles={agentStyles}
                    onStylesChange={setAgentStyles}
                  />

                  <div className="pt-1 flex items-center justify-end gap-3">
                    <button
                      type="submit"
                      disabled={savingProfile || !isProfileDirty}
                      className="px-6 py-2.5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-sm transition flex items-center gap-2 cursor-pointer disabled:opacity-45"
                    >
                      {savingProfile ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span>{savingProfile ? 'Salvando...' : 'Salvar Alterações'}</span>
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* SEÇÃO 2: PERGUNTAS PRONTAS (RECOLHÍVEL + AUTO-SAVE) */}
            <section className="rounded-3xl bg-white dark:bg-slate-800/85 border border-stone-200/80 dark:border-slate-700 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => toggleSection('questions')}
                aria-expanded={openSections.questions}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-stone-50/70 dark:hover:bg-slate-800/70 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-teal-700/10 dark:bg-teal-500/15 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <HelpCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-serif font-semibold text-stone-900 dark:text-stone-50">
                      2. Perguntas Prontas
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                      Perguntas de condução pré-configuradas (salva automaticamente)
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {questionSaveStatus === 'saving' && (
                    <span className="text-[10.5px] text-amber-400 flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" /> Salvando...
                    </span>
                  )}
                  {questionSaveStatus === 'saved' && (
                    <span className="text-[10.5px] text-emerald-400 flex items-center gap-1 font-semibold">
                      <Check className="w-3 h-3" /> Salvo
                    </span>
                  )}
                  <span className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                    {questions.length} cadastrada(s)
                  </span>
                  {openSections.questions ? (
                    <ChevronUp className="w-4 h-4 text-stone-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-400" />
                  )}
                </div>
              </button>

              {openSections.questions && (
                <div className="p-5 sm:p-6 pt-4 border-t border-stone-200 dark:border-slate-700/70 space-y-4">
                  {/* ADIÇÃO RÁPIDA EM 1 LINHA + COLAR VÁRIAS */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-stone-500 dark:text-slate-400">
                      Clique em qualquer pergunta da lista abaixo para editar.
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowBulkPaste((p) => !p)}
                      className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-slate-900 hover:bg-stone-200 dark:hover:bg-slate-700 border border-stone-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <ListPlus className="w-3.5 h-3.5 text-teal-500" />
                      <span>Colar várias de uma vez</span>
                    </button>
                  </div>

                  <form onSubmit={handleAddSingleQuestion} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newQText}
                      onChange={(e) => setNewQText(e.target.value)}
                      placeholder="Digite uma pergunta pronta e pressione Enter..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-teal-600"
                    />
                    <input
                      type="text"
                      value={newQCat}
                      onChange={(e) => setNewQCat(e.target.value)}
                      placeholder="Tema (opcional)"
                      className="w-full sm:w-40 px-3 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-teal-600"
                    />
                    <button
                      type="submit"
                      disabled={!newQText.trim()}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Adicionar</span>
                    </button>
                  </form>

                  {showBulkPaste && (
                    <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-900 border border-teal-500/40 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="flex items-center gap-1.5 text-teal-600 dark:text-teal-300">
                          <Sparkles className="w-3.5 h-3.5" />
                          Cole uma pergunta por linha
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowBulkPaste(false)}
                          className="cursor-pointer opacity-70 hover:opacity-100"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <textarea
                        rows={4}
                        value={bulkLines}
                        onChange={(e) => setBulkLines(e.target.value)}
                        placeholder={
                          'Ex:\nQual medo tem travado seu próximo passo?\nO que você faria se não tivesse receio de errar?\nQual decisão você está adiando esta semana?'
                        }
                        className="w-full p-3 rounded-xl bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          type="text"
                          value={bulkCat}
                          onChange={(e) => setBulkCat(e.target.value)}
                          placeholder="Tema para todas (opcional)"
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleBulkAddQuestions}
                          disabled={!bulkLines.trim()}
                          className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                        >
                          Adicionar Todas
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                    {questions.length === 0 ? (
                      <div className="py-6 text-center text-xs text-stone-400">
                        Nenhuma pergunta pronta cadastrada ainda. Digite uma acima e aperte Enter.
                      </div>
                    ) : (
                      questions.map((q, idx) => (
                        <div
                          key={q.id || idx}
                          className="p-3 rounded-2xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 flex items-center justify-between gap-2.5"
                        >
                          {editingQId === q.id ? (
                            <div className="flex-1 flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                autoFocus
                                value={editingQText}
                                onChange={(e) => setEditingQText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveInlineEdit();
                                  } else if (e.key === 'Escape') {
                                    setEditingQId(null);
                                  }
                                }}
                                className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-teal-500 text-xs text-stone-900 dark:text-stone-100 outline-none"
                              />
                              <input
                                type="text"
                                value={editingQCat}
                                onChange={(e) => setEditingQCat(e.target.value)}
                                placeholder="Tema"
                                className="w-full sm:w-36 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none"
                              />
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={handleSaveInlineEdit}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                                >
                                  Salvar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingQId(null)}
                                  className="px-2.5 py-1.5 rounded-xl bg-stone-200 dark:bg-slate-700 text-xs cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div
                                onClick={() => {
                                  setEditingQId(q.id);
                                  setEditingQText(q.text);
                                  setEditingQCat(q.category || '');
                                }}
                                className="flex-1 min-w-0 flex items-start sm:items-center gap-2 cursor-pointer group"
                                title="Clique para editar"
                              >
                                {q.category && q.category !== 'Geral' && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-teal-500/15 text-teal-700 dark:text-teal-300 font-semibold shrink-0">
                                    {q.category}
                                  </span>
                                )}
                                <p className="text-xs sm:text-[13px] text-stone-800 dark:text-stone-100 group-hover:text-teal-600 dark:group-hover:text-teal-300 transition">
                                  {q.text}
                                </p>
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveQuestion(idx, -1)}
                                  title="Mover para cima"
                                  className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-white disabled:opacity-25 cursor-pointer"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === questions.length - 1}
                                  onClick={() => handleMoveQuestion(idx, 1)}
                                  title="Mover para baixo"
                                  className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-white disabled:opacity-25 cursor-pointer"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingQId(q.id);
                                    setEditingQText(q.text);
                                    setEditingQCat(q.category || '');
                                  }}
                                  title="Editar pergunta"
                                  className="p-1.5 text-stone-400 hover:text-teal-500 rounded-lg cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveQuestion(q.id)}
                                  title="Excluir pergunta"
                                  className="p-1.5 text-stone-400 hover:text-rose-500 rounded-lg cursor-pointer"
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
              )}
            </section>

            {/* SEÇÃO 3: ARQUIVOS & ESTUDOS (RECOLHÍVEL) */}
            <section className="rounded-3xl bg-white dark:bg-slate-800/85 border border-stone-200/80 dark:border-slate-700 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => toggleSection('files')}
                aria-expanded={openSections.files}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-stone-50/70 dark:hover:bg-slate-800/70 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-teal-700/10 dark:bg-teal-500/15 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-serif font-semibold text-stone-900 dark:text-stone-50">
                      3. Arquivos &amp; Estudos
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                      Envie livros/PDFs ou cole textos para a base de conhecimento do agente
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                    {docsCount} arquivo(s)
                  </span>
                  {openSections.files ? (
                    <ChevronUp className="w-4 h-4 text-stone-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-400" />
                  )}
                </div>
              </button>

              <div
                className={
                  openSections.files
                    ? 'p-5 sm:p-6 pt-4 border-t border-stone-200 dark:border-slate-700/70'
                    : 'hidden'
                }
              >
                <AgentKnowledgeManager
                  agent={selectedAgent}
                  onUpdated={onRefresh}
                  onCountChange={setDocsCount}
                />
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
