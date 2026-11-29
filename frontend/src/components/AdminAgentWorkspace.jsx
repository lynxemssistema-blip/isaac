import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Bot,
  Loader2,
} from 'lucide-react';
import {
  updateAgent,
  deleteAgent,
  fetchAdminAgentStyles,
  fetchAdminAgentTaxonomies,
} from '../services/adminApi';
import {
  readCachedAgentStyles,
  writeCachedAgentStyles,
} from './AgentStyleSelector';
import AgentStructuredForm from './AgentStructuredForm';

const DEFAULT_TAXONOMIES = {
  text: ['Conceitos & Glossário', 'Metodologia & Processos', 'Referências Oficiais', 'Casos Práticos'],
  question: ['Diagnóstico Inicial', 'Aprofundamento', 'Clareza & Decisão', 'Ação Prática'],
  restriction: ['Tom & Postura', 'Limites Éticos', 'Escopo de Conteúdo', 'Segurança'],
};

const CATEGORY_FILTER_OPTIONS = ['Todos', 'Pilar', 'Alinhamento', 'Externo', 'Personalizado'];

export default function AdminAgentWorkspace({
  agents = [],
  selectedAgent,
  onSelectAgent,
  onRefresh,
  onShowFeedback,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todos');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [editorMode, setEditorMode] = useState('edit'); // 'edit' | 'create'

  const [agentStyles, setAgentStyles] = useState(() => readCachedAgentStyles());
  const [taxonomies, setTaxonomies] = useState(DEFAULT_TAXONOMIES);

  const [togglingId, setTogglingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    fetchAdminAgentStyles()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setAgentStyles(list);
          writeCachedAgentStyles(list);
        }
      })
      .catch(() => {});

    fetchAdminAgentTaxonomies()
      .then((tax) => {
        if (tax && typeof tax === 'object') {
          setTaxonomies({
            text: Array.isArray(tax.text) && tax.text.length ? tax.text : DEFAULT_TAXONOMIES.text,
            question:
              Array.isArray(tax.question) && tax.question.length
                ? tax.question
                : DEFAULT_TAXONOMIES.question,
            restriction:
              Array.isArray(tax.restriction) && tax.restriction.length
                ? tax.restriction
                : DEFAULT_TAXONOMIES.restriction,
          });
        }
      })
      .catch(() => {});
  }, []);

  const { activeCount, inactiveCount } = useMemo(() => {
    let act = 0;
    let inact = 0;
    for (const ag of agents) {
      if (ag.is_active !== false) act += 1;
      else inact += 1;
    }
    return { activeCount: act, inactiveCount: inact };
  }, [agents]);

  const filteredAgents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return agents.filter((ag) => {
      const cfg = ag.agent_config || {};
      const agCat = cfg.category || 'Personalizado';
      if (categoryFilter !== 'Todos' && agCat !== categoryFilter) return false;
      if (statusFilter === 'active' && ag.is_active === false) return false;
      if (statusFilter === 'inactive' && ag.is_active !== false) return false;

      if (!q) return true;
      const keywordsText = Array.isArray(cfg.activationKeywords)
        ? cfg.activationKeywords.join(' ')
        : '';
      return (
        String(ag.name || '').toLowerCase().includes(q) ||
        String(ag.type || '').toLowerCase().includes(q) ||
        String(ag.slug || '').toLowerCase().includes(q) ||
        String(cfg.pillarRef || '').toLowerCase().includes(q) ||
        String(cfg.description || '').toLowerCase().includes(q) ||
        keywordsText.toLowerCase().includes(q)
      );
    });
  }, [agents, searchTerm, categoryFilter, statusFilter]);

  const handleOpenCreateInline = () => {
    setEditorMode('create');
    setConfirmDeleteId(null);
    setTimeout(() => {
      document.getElementById('editor-subagent')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleSelectDirectoryAgent = (ag) => {
    setEditorMode('edit');
    setConfirmDeleteId(null);
    onSelectAgent?.(ag);
  };

  const handleToggleAgentLoad = async (e, ag) => {
    e.stopPropagation();
    const isMaster = ag.slug === 'izaque-master' || ag.slug === 'isaac-master';
    if (isMaster || togglingId === ag.id) return;
    const nextActive = ag.is_active === false;
    setTogglingId(ag.id);
    try {
      const updated = await updateAgent(ag.id, { is_active: nextActive });
      if (selectedAgent?.id === ag.id && updated?.id) {
        onSelectAgent?.(updated);
      }
      onShowFeedback?.(
        `Agente "${ag.name}" ${nextActive ? 'ativado no roteador automático' : 'pausado (preservado)'}.`
      );
      await onRefresh?.();
    } catch (err) {
      alert('Erro ao alternar status de carga: ' + err.message);
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async (e, ag) => {
    e.stopPropagation();
    if (deletingId === ag.id) return;
    setDeletingId(ag.id);
    try {
      await deleteAgent(ag.id);
      setConfirmDeleteId(null);
      onShowFeedback?.(`Agente "${ag.name}" removido.`);
      await onRefresh?.();
    } catch (err) {
      alert(err.message || 'Erro ao excluir agente.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* COLUNA ESQUERDA: DIRETÓRIO E FILTROS DOS AGENTES */}
      <div className="lg:col-span-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400 font-mono tabular-nums">
            Agentes ({agents.length})
          </span>
          <button
            type="button"
            onClick={handleOpenCreateInline}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Agente</span>
          </button>
        </div>

        {/* BUSCA + FILTROS */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar nome, pilar ou palavra-chave..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_FILTER_OPTIONS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition ${
                  categoryFilter === cat
                    ? 'bg-emerald-600 text-white'
                    : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 border border-stone-200 dark:border-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `Carga: Todos (${agents.length})` },
              { id: 'active', label: `Ativos (${activeCount})` },
              { id: 'inactive', label: `Inativos (${inactiveCount})` },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer transition ${
                  statusFilter === st.id
                    ? 'bg-amber-600 text-white font-semibold'
                    : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 border border-stone-200 dark:border-slate-700'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* LISTA DE CARTÕES DO DIRETÓRIO */}
        <div className="space-y-2.5 max-h-[820px] overflow-y-auto pr-0.5">
          {filteredAgents.map((ag) => {
            const isSel = editorMode === 'edit' && selectedAgent?.id === ag.id;
            const isActive = ag.is_active !== false;
            const cfg = ag.agent_config || {};
            const qCount = Array.isArray(ag.starter_questions) ? ag.starter_questions.length : 0;
            const kwCount = Array.isArray(cfg.activationKeywords)
              ? cfg.activationKeywords.length
              : 0;
            const isMaster = ag.slug === 'izaque-master' || ag.slug === 'isaac-master';
            const isConfirmingDel = confirmDeleteId === ag.id;

            return (
              <div
                key={ag.id}
                onClick={() => handleSelectDirectoryAgent(ag)}
                className={`p-3.5 rounded-2xl border transition cursor-pointer space-y-2 ${
                  isSel
                    ? 'bg-white dark:bg-slate-800 border-emerald-500 shadow-md ring-2 ring-emerald-500/20'
                    : isActive
                    ? 'bg-stone-50/90 dark:bg-slate-800/60 border-stone-200 dark:border-slate-700 hover:border-emerald-500/40'
                    : 'bg-stone-100/50 dark:bg-slate-900/50 border-stone-200/70 dark:border-slate-800 opacity-80 hover:opacity-100'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[10.5px] text-stone-500 dark:text-slate-400 truncate">
                      {cfg.category || 'Personalizado'} · Pilar {cfg.pillarRef || 'Geral'} ·{' '}
                      {cfg.priorityWeight || 'Complementar'}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isActive ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      <span className="font-serif font-semibold text-xs sm:text-sm text-stone-900 dark:text-stone-100 truncate">
                        {ag.name}
                      </span>
                    </div>
                  </div>

                  {/* SWITCH INLINE DE CARGA */}
                  {!isMaster && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isActive}
                      disabled={togglingId === ag.id}
                      onClick={(e) => handleToggleAgentLoad(e, ag)}
                      title={isActive ? 'Carga Ativa — clique para pausar' : 'Pausado — clique para ativar'}
                      className="flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <div
                        className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                          isActive ? 'bg-emerald-600 justify-end' : 'bg-stone-300 dark:bg-slate-700 justify-start'
                        }`}
                      >
                        <div className="w-4 h-4 rounded-full bg-white shadow-xs" />
                      </div>
                    </button>
                  )}
                </div>

                {cfg.description && (
                  <p className="text-[11px] text-stone-600 dark:text-slate-300 line-clamp-2 leading-snug">
                    {cfg.description}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-stone-200/70 dark:border-slate-700/70">
                  <span className="font-mono tabular-nums text-[10px] text-stone-500 dark:text-slate-400 truncate">
                    {kwCount} ativação · {qCount} perg ·{' '}
                    {cfg.accessScope === 'restrito' ? 'Restrito' : 'Todos'}
                  </span>

                  {!isMaster &&
                    (isConfirmingDel ? (
                      <div
                        className="flex items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={deletingId === ag.id}
                          onClick={(e) => handleConfirmDelete(e, ag)}
                          className="px-2 py-1 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[10px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          {deletingId === ag.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            'Confirmar'
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 rounded-lg bg-[#DC2626]/90 hover:bg-[#B91C1C] text-white text-[10px] font-bold whitespace-nowrap cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(ag.id);
                        }}
                        title="Excluir Agente"
                        className="p-1 text-stone-400 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ))}
                </div>
              </div>
            );
          })}

          {filteredAgents.length === 0 && (
            <div className="py-8 text-center text-xs text-stone-400">
              Nenhum agente encontrado com os filtros atuais.
            </div>
          )}
        </div>
      </div>

      {/* COLUNA DIREITA: FORMULÁRIO UNIFICADO DO PRD (#editor-subagent) */}
      <div className="lg:col-span-8">
        {editorMode === 'create' || selectedAgent ? (
          <AgentStructuredForm
            mode={editorMode}
            agent={editorMode === 'create' ? null : selectedAgent}
            agentStyles={agentStyles}
            onAgentStylesChange={setAgentStyles}
            taxonomies={taxonomies}
            onTaxonomiesChange={setTaxonomies}
            onKnowledgeUpdated={onRefresh}
            onCancel={
              editorMode === 'create' && selectedAgent
                ? () => setEditorMode('edit')
                : undefined
            }
            onSaved={async (savedAgent, wasCreate) => {
              setEditorMode('edit');
              if (savedAgent?.id) {
                onSelectAgent?.(savedAgent);
              }
              onShowFeedback?.(
                wasCreate
                  ? `Agente Especialista "${savedAgent?.name}" criado com sucesso!`
                  : `Alterações em "${savedAgent?.name}" salvas com sucesso!`
              );
              await onRefresh?.();
            }}
          />
        ) : (
          <div className="p-10 rounded-3xl bg-white dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 text-center space-y-3">
            <Bot className="w-8 h-8 text-emerald-500 mx-auto" />
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Selecione um agente especialista ao lado ou clique em <strong>+ Novo Agente</strong>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
