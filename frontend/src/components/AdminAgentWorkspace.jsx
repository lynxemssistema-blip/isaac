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
} from 'lucide-react';
import { updateAgent, deleteAgent } from '../services/adminApi';
import AgentKnowledgeManager from './AgentKnowledgeManager';

const STYLE_PRESETS = [
  { id: 'objetivo', label: 'Objetivo', value: 0.3, desc: 'Direto e prático' },
  { id: 'equilibrado', label: 'Equilibrado', value: 0.6, desc: 'Natural e claro' },
  { id: 'criativo', label: 'Criativo', value: 0.85, desc: 'Mais reflexivo' },
];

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
    snippet: 'Nunca use listas com marcadores, numeração ou emojis; fale em parágrafos fluidos com reticências (...) para pausas naturais.',
  },
];

function nearestStylePreset(temp) {
  const num = Number(temp ?? 0.6);
  return STYLE_PRESETS.reduce((best, curr) =>
    Math.abs(curr.value - num) < Math.abs(best.value - num) ? curr : best
  ).value;
}

export default function AdminAgentWorkspace({
  agents = [],
  selectedAgent,
  onSelectAgent,
  onOpenCreateModal,
  onRefresh,
  onShowFeedback,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [subTab, setSubTab] = useState('profile'); // 'profile' | 'questions' | 'files'
  const [docsCount, setDocsCount] = useState(0);

  // Estado da aba Perfil & Instruções
  const [nameDraft, setNameDraft] = useState('');
  const [typeDraft, setTypeDraft] = useState('');
  const [promptDraft, setPromptDraft] = useState('');
  const [tempDraft, setTempDraft] = useState(0.6);
  const [savingProfile, setSavingProfile] = useState(false);
  const [togglingActive, setTogglingActive] = useState(false);

  // Estado da aba Perguntas Prontas (auto-save imediato)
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

  // Mantém perguntas atualizadas se a lista externa atualizar sem perder estado
  useEffect(() => {
    if (selectedAgent && Array.isArray(selectedAgent.starter_questions)) {
      setQuestions(selectedAgent.starter_questions);
    }
  }, [selectedAgent?.starter_questions]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const activePresetValue = nearestStylePreset(tempDraft);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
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

        <div className="space-y-2 max-h-[680px] overflow-y-auto pr-0.5">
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

      {/* COLUNA DIREITA: WORKSPACE SIMPLIFICADO EM 3 SUB-ABAS */}
      <div className="lg:col-span-8">
        {!selectedAgent ? (
          <div className="p-10 rounded-3xl bg-white dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 text-center text-xs text-stone-500">
            Selecione um agente ao lado ou clique em <strong>+ Novo Agente</strong>.
          </div>
        ) : (
          <div className="rounded-3xl bg-white dark:bg-slate-800/85 border border-stone-200/80 dark:border-slate-700 shadow-sm overflow-hidden">
            {/* CABEÇALHO DO AGENTE + INTERRUPTOR ATIVO + SUB-ABAS */}
            <div className="p-5 sm:p-6 border-b border-stone-200 dark:border-slate-700/80 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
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
              </div>

              {/* 3 SUB-ABAS LIMPAS */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-stone-100 dark:bg-slate-900 border border-stone-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setSubTab('profile')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    subTab === 'profile'
                      ? 'bg-white dark:bg-slate-800 text-teal-800 dark:text-teal-300 shadow-xs'
                      : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Perfil &amp; Instruções</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubTab('questions')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    subTab === 'questions'
                      ? 'bg-white dark:bg-slate-800 text-teal-800 dark:text-teal-300 shadow-xs'
                      : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Perguntas ({questions.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubTab('files')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    subTab === 'files'
                      ? 'bg-white dark:bg-slate-800 text-teal-800 dark:text-teal-300 shadow-xs'
                      : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    Arquivos {docsCount > 0 ? `(${docsCount})` : ''}
                  </span>
                </button>
              </div>
            </div>

            {/* CONTEÚDO DA SUB-ABA SELECIONADA */}
            <div className="p-5 sm:p-6">
              {/* SUB-ABA 1: PERFIL & INSTRUÇÕES */}
              {subTab === 'profile' && (
                <form onSubmit={handleSaveProfile} className="space-y-4">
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
                      rows={6}
                      required
                      value={promptDraft}
                      onChange={(e) => setPromptDraft(e.target.value)}
                      placeholder="Descreva em linguagem simples quem é este agente, seu tom de voz e como ele ajuda o usuário..."
                      className="w-full p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm text-stone-800 dark:text-stone-100 leading-relaxed outline-none focus:border-teal-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-slate-200 mb-2">
                      <span>Estilo das respostas</span>
                      <span className="text-[11px] font-mono opacity-65">
                        Nível: {Number(tempDraft).toFixed(2)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {STYLE_PRESETS.map((preset) => {
                        const isSelected = activePresetValue === preset.value;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setTempDraft(preset.value)}
                            className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                              isSelected
                                ? 'bg-teal-600/15 border-teal-500 text-teal-800 dark:text-teal-200'
                                : 'bg-stone-50 dark:bg-slate-900 border-stone-200 dark:border-slate-700 text-stone-600 dark:text-slate-300 hover:border-teal-500/40'
                            }`}
                          >
                            <div className="text-xs font-bold">{preset.label}</div>
                            <div className="text-[10.5px] opacity-75">{preset.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-stone-400">
                      {isProfileDirty ? 'Há alterações não salvas.' : 'Tudo salvo.'}
                    </span>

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

              {/* SUB-ABA 2: PERGUNTAS PRONTAS (AUTO-SAVE INSTANTÂNEO) */}
              {subTab === 'questions' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-stone-600 dark:text-slate-300">
                      Adicione, edite ou reordene perguntas. <strong>Salva automaticamente</strong> a cada ação.
                    </div>
                    <div className="flex items-center gap-2">
                      {questionSaveStatus === 'saving' && (
                        <span className="text-[11px] text-amber-400 flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" /> Salvando...
                        </span>
                      )}
                      {questionSaveStatus === 'saved' && (
                        <span className="text-[11px] text-emerald-400 flex items-center gap-1 font-semibold">
                          <Check className="w-3.5 h-3.5" /> Salvo automaticamente
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowBulkPaste((p) => !p)}
                        className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-slate-900 hover:bg-stone-200 dark:hover:bg-slate-700 border border-stone-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ListPlus className="w-3.5 h-3.5 text-teal-500" />
                        <span>Colar várias de uma vez</span>
                      </button>
                    </div>
                  </div>

                  {/* ADIÇÃO RÁPIDA EM 1 LINHA */}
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

                  {/* COLAR VÁRIAS PERGUNTAS DE UMA VEZ */}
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
                        placeholder={'Ex:\nQual medo tem travado seu próximo passo?\nO que você faria se não tivesse receio de errar?\nQual decisão você está adiando esta semana?'}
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

                  {/* LISTA LIMPA DE PERGUNTAS */}
                  <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {questions.length === 0 ? (
                      <div className="py-8 text-center text-xs text-stone-400">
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

              {/* SUB-ABA 3: ARQUIVOS & ESTUDOS */}
              {subTab === 'files' && (
                <AgentKnowledgeManager
                  agent={selectedAgent}
                  onUpdated={onRefresh}
                  onCountChange={setDocsCount}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
