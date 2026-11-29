import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  X,
  ArrowUp,
  ArrowDown,
  UploadCloud,
  FileText,
  Loader2,
  AlertCircle,
  Save,
  Sliders,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import {
  createAgent,
  updateAgent,
  uploadAgentDocument,
  saveAdminAgentTaxonomies,
} from '../services/adminApi';
import AgentStyleSelector from './AgentStyleSelector';
import AgentKnowledgeManager from './AgentKnowledgeManager';
import SearchableCategoryCombobox from './SearchableCategoryCombobox';
import AgentTaxonomyModal from './AgentTaxonomyModal';

const CATEGORY_OPTIONS = ['Pilar', 'Alinhamento', 'Externo', 'Personalizado'];
const PILLAR_OPTIONS = [
  'Inovação',
  'Sustentabilidade',
  'Amor',
  'Atitude',
  'Competências',
  'Geral',
];
const PRIORITY_OPTIONS = ['Essencial', 'Complementar', 'Contextual'];

const DEFAULT_TAXONOMIES = {
  text: ['Conceitos & Glossário', 'Metodologia & Processos', 'Referências Oficiais', 'Casos Práticos'],
  question: ['Diagnóstico Inicial', 'Aprofundamento', 'Clareza & Decisão', 'Ação Prática'],
  restriction: ['Tom & Postura', 'Limites Éticos', 'Escopo de Conteúdo', 'Segurança'],
};

const CREATE_PRESETS = [
  {
    label: 'Pilar ISAAC',
    name: 'Mentor do Pilar Atitude',
    category: 'Pilar',
    pillarRef: 'Atitude',
    priorityWeight: 'Essencial',
    type: 'mindset',
    temperature: 0.6,
    description:
      'Conduz o usuário da reflexão passiva para micro-ações responsáveis alinhadas ao Pilar Atitude.',
    system_prompt:
      'Você é um especialista da Plataforma ISAAC dedicado ao pilar Atitude. Acolha com serenidade e ajude o usuário a transformar indecisão em passos práticos e conscientes nas próximas 24 horas.',
    activationKeywords: ['atitude', 'procrastinação', 'travado', 'adiando', 'decisão'],
  },
  {
    label: 'Alinhamento',
    name: 'Mentor de Clareza Emocional',
    category: 'Alinhamento',
    pillarRef: 'Amor',
    priorityWeight: 'Essencial',
    type: 'mentalidade',
    temperature: 0.6,
    description:
      'Promove alinhamento interno, calma e reconexão com valores centrais em momentos de turbulência.',
    system_prompt:
      'Você é um mentor focado em alinhamento emocional na Plataforma ISAAC. Ouça sem julgamentos, ajude a nomear o que está pesando e proponha uma reflexão restauradora.',
    activationKeywords: ['alinhamento', 'equilíbrio', 'ansiedade', 'propósito', 'valores'],
  },
  {
    label: 'Externo',
    name: 'Especialista Temático',
    category: 'Externo',
    pillarRef: 'Competências',
    priorityWeight: 'Complementar',
    type: 'lideranca',
    temperature: 0.5,
    description:
      'Apoia temas específicos de gestão, liderança ou tomada de decisão com foco em execução ética.',
    system_prompt:
      'Você é um especialista temático da Plataforma ISAAC voltado ao desenvolvimento de competências práticas, postura e tomada de decisão clara.',
    activationKeywords: ['liderança', 'gestão', 'equipe', 'negócio', 'carreira'],
  },
  {
    label: 'Em branco',
    name: '',
    category: 'Personalizado',
    pillarRef: 'Geral',
    priorityWeight: 'Complementar',
    type: 'mindset',
    temperature: 0.6,
    description: '',
    system_prompt: '',
    activationKeywords: [],
  },
];

const FEATURE_CHECKBOXES = [
  {
    key: 'allowCrossContext',
    label:
      'Cruzamento com Memória Evolutiva e Laboratório do Incômodo Criativo (considera contexto histórico e incômodos ativos do usuário).',
  },
  {
    key: 'enableRagSearch',
    label: 'Habilitar busca na Base de Arquivos / Estudos RAG anexados a este agente.',
  },
  {
    key: 'enableEbooksSearch',
    label: 'Habilitar consulta e referência ao Acervo de eBooks da Plataforma ISAAC.',
  },
  {
    key: 'enableGuidedSearch',
    label: 'Habilitar condução em Conversas Direcionadas e roteiros temáticos.',
  },
];

const ROLE_OPTIONS = [
  { id: 'user', label: 'Usuário' },
  { id: 'admin', label: 'Admin' },
  { id: 'master', label: 'Master' },
];

const PLAN_OPTIONS = [
  { id: 'gratuito', label: 'Conta Gratuita' },
  { id: 'pago', label: 'Conta Paga' },
  { id: 'corporativo', label: 'Conta Corporativa' },
];

function readPendingStudyFile(file) {
  return new Promise((resolve, reject) => {
    const lowerName = String(file.name || '').toLowerCase();
    const isPdf = lowerName.endsWith('.pdf') || file.type === 'application/pdf';
    const isText =
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md') ||
      String(file.type || '').startsWith('text/');

    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Falha ao ler "${file.name}".`));

    if (isText) {
      reader.onload = (ev) =>
        resolve({
          fileName: file.name,
          size: file.size,
          payload: {
            title: file.name.replace(/\.[^/.]+$/, '').trim() || file.name,
            content: String(ev.target?.result || '').trim(),
            mimeType: file.type || 'text/plain',
            fileType: 'file',
          },
        });
      reader.readAsText(file);
    } else {
      reader.onload = (ev) => {
        const dataUrl = String(ev.target?.result || '');
        const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        resolve({
          fileName: file.name,
          size: file.size,
          payload: {
            title: file.name.replace(/\.[^/.]+$/, '').trim() || file.name,
            content: '',
            fileBase64: b64,
            mimeType: file.type || (isPdf ? 'application/pdf' : 'application/octet-stream'),
            fileType: isPdf ? 'pdf' : 'file',
          },
        });
      };
      reader.readAsDataURL(file);
    }
  });
}

function CollapsibleTopicHeader({
  open,
  onToggle,
  title,
  subtitle = '',
  rightSlot = null,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button
        type="button"
        onClick={onToggle}
        className="flex items-start gap-2 text-left group cursor-pointer flex-1 min-w-0"
      >
        <span className="mt-0.5 text-stone-500 dark:text-slate-400 group-hover:text-emerald-500 transition shrink-0">
          {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </span>
        <div className="min-w-0">
          <span className="block text-xs font-semibold text-stone-900 dark:text-stone-100">
            {title}
          </span>
          {subtitle && (
            <span className="block text-[11px] text-stone-500 dark:text-slate-400 mt-0.5 leading-snug">
              {subtitle}
            </span>
          )}
        </div>
      </button>

      {rightSlot && (
        <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>
      )}
    </div>
  );
}

function AutoGrowTextarea({
  value = '',
  onChange,
  maxLength,
  minRows = 3,
  expandedOverride = false,
  placeholder = '',
  required = false,
  className = '',
  resizeKey = '',
}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const userResized = Number(el.dataset?.userResizedHeight || 0);
    if (userResized >= 56 && !expandedOverride) {
      el.style.height = `${userResized}px`;
      return;
    }
    el.style.height = 'auto';
    const minPx = expandedOverride ? 190 : minRows * 22 + 18;
    el.style.height = `${Math.max(el.scrollHeight, minPx, userResized)}px`;
  }, [value, expandedOverride, minRows]);

  return (
    <textarea
      ref={ref}
      rows={minRows}
      required={required}
      maxLength={maxLength}
      data-resize-key={resizeKey || undefined}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`w-full p-3 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm text-stone-900 dark:text-stone-100 leading-relaxed outline-none focus:border-emerald-500 resize-y overflow-y-auto transition-colors ${className}`}
    />
  );
}

function deriveInitialFormState(mode, agent) {
  const cfg = agent?.agent_config || {};
  const isCreate = mode === 'create' || !agent;

  const starterQuestions = Array.isArray(agent?.starter_questions)
    ? agent.starter_questions
        .map((q, idx) =>
          typeof q === 'string'
            ? { id: `q_${idx}`, text: q.slice(0, 200), category: 'Diagnóstico Inicial' }
            : {
                id: q?.id || `q_${idx}`,
                text: String(q?.text || q?.question || '').slice(0, 200),
                category: String(q?.category || '').trim() || 'Diagnóstico Inicial',
              }
        )
        .filter((q) => q.text.trim())
    : [];

  return {
    name: isCreate ? '' : String(agent.name || ''),
    type: isCreate ? 'mindset' : String(agent.type || 'mindset'),
    category: cfg.category || 'Personalizado',
    pillarRef: cfg.pillarRef || 'Geral',
    priorityWeight: cfg.priorityWeight || 'Complementar',
    description: isCreate ? '' : String(cfg.description || ''),
    temperature: isCreate ? 0.6 : Number(agent.temperature ?? 0.6),
    system_prompt: isCreate ? '' : String(agent.system_prompt || ''),
    knowledgeTexts: Array.isArray(cfg.knowledgeTexts) ? cfg.knowledgeTexts : [],
    starterQuestions,
    activationKeywords: Array.isArray(cfg.activationKeywords) ? cfg.activationKeywords : [],
    restrictionCommands: Array.isArray(cfg.restrictionCommands) ? cfg.restrictionCommands : [],
    features: {
      allowCrossContext: cfg.features?.allowCrossContext !== undefined ? Boolean(cfg.features.allowCrossContext) : true,
      enableRagSearch: cfg.features?.enableRagSearch !== undefined ? Boolean(cfg.features.enableRagSearch) : true,
      enableEbooksSearch: cfg.features?.enableEbooksSearch !== undefined ? Boolean(cfg.features.enableEbooksSearch) : true,
      enableGuidedSearch: cfg.features?.enableGuidedSearch !== undefined ? Boolean(cfg.features.enableGuidedSearch) : true,
    },
    is_active: isCreate ? true : agent.is_active !== false,
    accessScope: cfg.accessScope === 'restrito' ? 'restrito' : 'todos',
    allowedRoles:
      Array.isArray(cfg.allowedRoles) && cfg.allowedRoles.length > 0
        ? cfg.allowedRoles
        : ['user', 'admin', 'master'],
    allowedPlans:
      Array.isArray(cfg.allowedPlans) && cfg.allowedPlans.length > 0
        ? cfg.allowedPlans
        : ['gratuito', 'pago', 'corporativo'],
  };
}

export default function AgentStructuredForm({
  mode = 'edit',
  agent = null,
  agentStyles = [],
  onAgentStylesChange,
  taxonomies = DEFAULT_TAXONOMIES,
  onTaxonomiesChange,
  onSaved,
  onCancel,
  onKnowledgeUpdated,
}) {
  const [form, setForm] = useState(() => deriveInitialFormState(mode, agent));
  const [docsCount, setDocsCount] = useState(0);
  const [queuedFiles, setQueuedFiles] = useState([]);
  const createFileInputRef = useRef(null);

  // Estado dos painéis recolhíveis ([1] a [5] + subpainéis)
  const [openTopics, setOpenTopics] = useState({
    s1: true,
    s2: true,
    s2_1: true,
    s2_2: true,
    s2_3: true,
    s3: true,
    s3_1: true,
    s3_2: true,
    s4: true,
    s5: true,
  });
  const [promptExpanded, setPromptExpanded] = useState(false);
  const [textDraftExpanded, setTextDraftExpanded] = useState(false);

  // Rascunhos dos subpainéis (iniciam desmarcados em "")
  const [textCatDraft, setTextCatDraft] = useState('');
  const [textDraft, setTextDraft] = useState('');

  const [questionCatDraft, setQuestionCatDraft] = useState('');
  const [questionDraft, setQuestionDraft] = useState('');

  const [keywordDraft, setKeywordDraft] = useState('');

  const [restrictionCatDraft, setRestrictionCatDraft] = useState('');
  const [restrictionDraft, setRestrictionDraft] = useState('');

  const [managingTaxonomy, setManagingTaxonomy] = useState(null); // 'text' | 'question' | 'restriction' | null
  const [saving, setSaving] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setForm(deriveInitialFormState(mode, agent));
    setQueuedFiles([]);
    setDocsCount(0);
    setTextCatDraft('');
    setTextDraft('');
    setQuestionCatDraft('');
    setQuestionDraft('');
    setKeywordDraft('');
    setRestrictionCatDraft('');
    setRestrictionDraft('');
    setErrorMsg('');
  }, [mode, agent?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const safeTaxonomies = {
    text: taxonomies?.text?.length ? taxonomies.text : DEFAULT_TAXONOMIES.text,
    question: taxonomies?.question?.length ? taxonomies.question : DEFAULT_TAXONOMIES.question,
    restriction: taxonomies?.restriction?.length
      ? taxonomies.restriction
      : DEFAULT_TAXONOMIES.restriction,
  };

  const toggleTopic = (key) =>
    setOpenTopics((prev) => ({ ...prev, [key]: !prev[key] }));

  const applyCreatePreset = (preset) => {
    setForm((prev) => ({
      ...prev,
      name: preset.name,
      category: preset.category,
      pillarRef: preset.pillarRef,
      priorityWeight: preset.priorityWeight,
      type: preset.type,
      temperature: preset.temperature,
      description: preset.description,
      system_prompt: preset.system_prompt,
      activationKeywords: [...(preset.activationKeywords || [])],
    }));
  };

  // 2.1 Arquivos no modo criação
  const handleQueueCreateFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    try {
      const prepared = await Promise.all(files.map((f) => readPendingStudyFile(f)));
      setQueuedFiles((prev) => [...prev, ...prepared]);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  // 2.2 Textos categorizados
  const handleAddText = () => {
    const clean = textDraft.trim().slice(0, 1000);
    if (!clean || !textCatDraft) return;
    setForm((prev) => ({
      ...prev,
      knowledgeTexts: [
        ...prev.knowledgeTexts,
        { id: `txt_${Date.now()}`, category: textCatDraft, text: clean },
      ],
    }));
    setTextDraft('');
  };

  // 2.3 Perguntas-chave de condução
  const handleAddQuestion = () => {
    const clean = questionDraft.trim().slice(0, 200);
    if (!clean || !questionCatDraft) return;
    setForm((prev) => ({
      ...prev,
      starterQuestions: [
        ...prev.starterQuestions,
        { id: `q_${Date.now()}`, category: questionCatDraft, text: clean },
      ],
    }));
    setQuestionDraft('');
  };

  const handleMoveQuestion = (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= form.starterQuestions.length) return;
    setForm((prev) => {
      const next = [...prev.starterQuestions];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, starterQuestions: next };
    });
  };

  // 3.1 Palavras-chave de Ativação
  const handleAddKeyword = () => {
    const clean = keywordDraft.trim().slice(0, 50);
    if (!clean || form.activationKeywords.length >= 20) return;
    if (form.activationKeywords.some((k) => k.toLowerCase() === clean.toLowerCase())) {
      setKeywordDraft('');
      return;
    }
    setForm((prev) => ({
      ...prev,
      activationKeywords: [...prev.activationKeywords, clean],
    }));
    setKeywordDraft('');
  };

  // 3.2 Limites e Restrições
  const handleAddRestriction = () => {
    const clean = restrictionDraft.trim().slice(0, 200);
    if (!clean || !restrictionCatDraft) return;
    setForm((prev) => ({
      ...prev,
      restrictionCommands: [
        ...prev.restrictionCommands,
        { id: `res_${Date.now()}`, category: restrictionCatDraft, text: clean },
      ],
    }));
    setRestrictionDraft('');
  };

  // Seção 5 Matriz Condicional (impede desmarcar o último item)
  const toggleRole = (roleId) => {
    setForm((prev) => {
      const exists = prev.allowedRoles.includes(roleId);
      if (exists && prev.allowedRoles.length <= 1) return prev;
      return {
        ...prev,
        allowedRoles: exists
          ? prev.allowedRoles.filter((r) => r !== roleId)
          : [...prev.allowedRoles, roleId],
      };
    });
  };

  const togglePlan = (planId) => {
    setForm((prev) => {
      const exists = prev.allowedPlans.includes(planId);
      if (exists && prev.allowedPlans.length <= 1) return prev;
      return {
        ...prev,
        allowedPlans: exists
          ? prev.allowedPlans.filter((p) => p !== planId)
          : [...prev.allowedPlans, planId],
      };
    });
  };

  const handleSaveCategoriesModal = async (nextCategoryList) => {
    if (!managingTaxonomy) return;
    const updatedTax = {
      ...safeTaxonomies,
      [managingTaxonomy]: nextCategoryList,
    };
    const saved = await saveAdminAgentTaxonomies(updatedTax);
    onTaxonomiesChange?.(saved);
  };

  const handleCategoryCreated = (newCatName) => {
    if (managingTaxonomy === 'text') setTextCatDraft(newCatName);
    if (managingTaxonomy === 'question') setQuestionCatDraft(newCatName);
    if (managingTaxonomy === 'restriction') setRestrictionCatDraft(newCatName);
  };

  const handleCategoryRenamed = (oldName, newName) => {
    if (managingTaxonomy === 'text') {
      if (textCatDraft === oldName) setTextCatDraft(newName);
      setForm((prev) => ({
        ...prev,
        knowledgeTexts: prev.knowledgeTexts.map((item) =>
          item.category === oldName ? { ...item, category: newName } : item
        ),
      }));
    } else if (managingTaxonomy === 'question') {
      if (questionCatDraft === oldName) setQuestionCatDraft(newName);
      setForm((prev) => ({
        ...prev,
        starterQuestions: prev.starterQuestions.map((item) =>
          item.category === oldName ? { ...item, category: newName } : item
        ),
      }));
    } else if (managingTaxonomy === 'restriction') {
      if (restrictionCatDraft === oldName) setRestrictionCatDraft(newName);
      setForm((prev) => ({
        ...prev,
        restrictionCommands: prev.restrictionCommands.map((item) =>
          item.category === oldName ? { ...item, category: newName } : item
        ),
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const cleanName = form.name.trim();
    const cleanPrompt = form.system_prompt.trim();
    if (cleanName.length < 2) {
      setErrorMsg('O Nome do Agente deve ter pelo menos 2 caracteres.');
      return;
    }
    if (!cleanPrompt) {
      setErrorMsg('As Diretrizes Gerais de Instrução (prompt) são obrigatórias.');
      return;
    }

    setErrorMsg('');
    setSaving(true);
    setProgressText(mode === 'create' ? 'Criando agente especialista...' : 'Salvando alterações...');

    const payload = {
      name: cleanName.slice(0, 100),
      type: (form.type.trim() || form.pillarRef || 'mindset').toLowerCase(),
      system_prompt: cleanPrompt.slice(0, 4000),
      temperature: Number(form.temperature) || 0.6,
      is_active: Boolean(form.is_active),
      starter_questions: form.starterQuestions,
      agent_config: {
        category: form.category,
        pillarRef: form.pillarRef,
        priorityWeight: form.priorityWeight,
        description: form.description.trim().slice(0, 200),
        knowledgeTexts: form.knowledgeTexts,
        activationKeywords: form.activationKeywords,
        restrictionCommands: form.restrictionCommands,
        features: form.features,
        accessScope: form.accessScope,
        allowedRoles: form.allowedRoles,
        allowedPlans: form.allowedPlans,
      },
    };

    try {
      let savedAgent;
      if (mode === 'create' || !agent?.id) {
        savedAgent = await createAgent(payload);
        if (savedAgent?.id && queuedFiles.length > 0) {
          for (let i = 0; i < queuedFiles.length; i++) {
            setProgressText(
              `Indexando arquivo ${i + 1} de ${queuedFiles.length}: ${queuedFiles[i].fileName}...`
            );
            await uploadAgentDocument(savedAgent.id, queuedFiles[i].payload);
          }
        }
      } else {
        savedAgent = await updateAgent(agent.id, payload);
      }
      await onSaved?.(savedAgent, mode === 'create');
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao salvar configurações do agente.');
    } finally {
      setSaving(false);
      setProgressText('');
    }
  };

  return (
    <form
      id="editor-subagent"
      onSubmit={handleSubmit}
      className="p-5 sm:p-6 rounded-2xl border-2 border-emerald-500/45 bg-white dark:bg-slate-900 shadow-lg space-y-5 text-stone-900 dark:text-stone-100"
    >
      {/* CABEÇALHO DO FORMULÁRIO */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-stone-200 dark:border-slate-800">
        <div>
          <h3 className="text-lg font-serif font-semibold text-stone-900 dark:text-white">
            {mode === 'create' ? 'Cadastrar Agente Especialista' : 'Editar Agente Especialista'}
          </h3>
          <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
            Configure diretrizes de instrução, base de estudos RAG, gatilhos de ativação, restrições e disponibilidade por usuário.
          </p>
        </div>

        {mode === 'create' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {CREATE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyCreatePreset(preset)}
                className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-slate-800 hover:border-emerald-500 border border-stone-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition"
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* BLOCO A — METADADOS PRINCIPAIS */}
      <div className="p-4 rounded-xl bg-stone-50 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
          <div className="md:col-span-5">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold">Nome do Agente *</label>
              <span className="font-mono tabular-nums text-[10.5px] text-stone-400">
                {form.name.length}/100
              </span>
            </div>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Ex: Dra. Sarah - Especialista em Clareza"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1">Categoria</label>
            <select
              value={form.category}
              onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm outline-none focus:border-emerald-500 cursor-pointer"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-semibold mb-1">Pilar Associado</label>
            <select
              value={form.pillarRef}
              onChange={(e) => setForm((prev) => ({ ...prev, pillarRef: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm outline-none focus:border-emerald-500 cursor-pointer"
            >
              {PILLAR_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p === 'Geral' ? 'Geral / Transversal' : p}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1">Prioridade</label>
            <select
              value={form.priorityWeight}
              onChange={(e) => setForm((prev) => ({ ...prev, priorityWeight: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm outline-none focus:border-emerald-500 cursor-pointer"
            >
              {PRIORITY_OPTIONS.map((pr) => (
                <option key={pr} value={pr}>
                  {pr}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold">Objetivo Resumido do Agente</label>
            <span className="font-mono tabular-nums text-[10.5px] text-stone-400">
              {form.description.length}/200
            </span>
          </div>
          <input
            type="text"
            maxLength={200}
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Descreva em 1 frase quando e para que este especialista existe na Plataforma ISAAC..."
            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm outline-none focus:border-emerald-500"
          />
        </div>

        <AgentStyleSelector
          value={form.temperature}
          onChange={(val) => setForm((prev) => ({ ...prev, temperature: val }))}
          styles={agentStyles}
          onStylesChange={onAgentStylesChange}
        />
      </div>

      {/* SEÇÃO [1] — DIRETRIZES GERAIS DE INSTRUÇÃO */}
      <div className="p-4 rounded-xl bg-stone-50 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-3">
        <CollapsibleTopicHeader
          open={openTopics.s1}
          onToggle={() => toggleTopic('s1')}
          title="1. Diretrizes Gerais de Instrução - Informações a Considerar no Prompt do Agente"
          rightSlot={
            <>
              <button
                type="button"
                onClick={() => setPromptExpanded((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-[11px] font-medium whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer hover:border-emerald-500"
              >
                {promptExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                <span>{promptExpanded ? 'Recolher caixa' : 'Expandir caixa'}</span>
              </button>
              <span className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-slate-400">
                {form.system_prompt.length}/4000
              </span>
            </>
          }
        />

        {openTopics.s1 && (
          <AutoGrowTextarea
            required
            minRows={4}
            maxLength={4000}
            resizeKey="agent-form:prompt"
            expandedOverride={promptExpanded}
            value={form.system_prompt}
            onChange={(e) => setForm((prev) => ({ ...prev, system_prompt: e.target.value }))}
            placeholder="Defina a identidade, postura terapêutica, linguagem, profundidade e diretrizes principais do prompt..."
          />
        )}
      </div>

      {/* SEÇÃO [2] — BASE DE CONHECIMENTO (3 SUBPAINÉIS RECOLHÍVEIS) */}
      <div className="p-4 rounded-xl bg-stone-50 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-4">
        <CollapsibleTopicHeader
          open={openTopics.s2}
          onToggle={() => toggleTopic('s2')}
          title="2. Base de Conhecimento"
          subtitle="Arquivos RAG vetoriais, textos categorizados e perguntas-chave de condução."
          rightSlot={
            <span className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-slate-400">
              {(mode === 'edit' ? docsCount : queuedFiles.length)} arq · {form.knowledgeTexts.length} txt ·{' '}
              {form.starterQuestions.length} perg
            </span>
          }
        />

        {openTopics.s2 && (
          <div className="space-y-3.5">
            {/* SUBPAINEL 2.1 — UPLOAD DE ARQUIVOS (RAG VETORIAL) */}
            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 space-y-3">
              <CollapsibleTopicHeader
                open={openTopics.s2_1}
                onToggle={() => toggleTopic('s2_1')}
                title="2.1 Upload de arquivos (PDF, DOC, TXT, MD)"
                rightSlot={
                  <span className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-slate-400">
                    {mode === 'edit' ? `${docsCount} arquivo(s)` : `${queuedFiles.length} arquivo(s)`}
                  </span>
                }
              />

              {openTopics.s2_1 &&
                (mode === 'edit' && agent?.id ? (
                  <AgentKnowledgeManager
                    agent={agent}
                    onUpdated={onKnowledgeUpdated}
                    onCountChange={setDocsCount}
                  />
                ) : (
                  <div className="space-y-2.5">
                    <input
                      ref={createFileInputRef}
                      type="file"
                      multiple
                      accept=".pdf,.txt,.md,.doc,.docx,.text"
                      className="hidden"
                      onChange={(e) => {
                        handleQueueCreateFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => createFileInputRef.current?.click()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          createFileInputRef.current?.click();
                        }
                      }}
                      className="border border-dashed border-stone-300 dark:border-slate-700 hover:border-emerald-500 rounded-xl px-4 py-3 cursor-pointer transition flex items-center gap-3 bg-stone-50/70 dark:bg-slate-950/50"
                    >
                      <UploadCloud className="w-5 h-5 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">
                          Clique para selecionar PDFs/TXTs/DOCs para indexar ao criar
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-slate-400">
                          Os arquivos serão vetorizados automaticamente no RAG após salvar o agente.
                        </div>
                      </div>
                    </div>

                    {queuedFiles.length > 0 && (
                      <div className="space-y-1.5">
                        {queuedFiles.map((qf, idx) => (
                          <div
                            key={`${qf.fileName}-${idx}`}
                            className="p-2.5 rounded-md bg-stone-50 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
                              <span className="truncate font-medium">{qf.fileName}</span>
                              <span className="font-mono text-[10.5px] text-stone-400 shrink-0">
                                {Math.max(1, Math.round(qf.size / 1024))} KB
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setQueuedFiles((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1 text-stone-400 hover:text-rose-500 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
            </div>

            {/* SUBPAINEL 2.2 — TEXTOS CATEGORIZADOS */}
            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 space-y-3">
              <CollapsibleTopicHeader
                open={openTopics.s2_2}
                onToggle={() => toggleTopic('s2_2')}
                title="2.2 Textos"
                subtitle="Textos objetivos (glossários, terminologias próprias e diretrizes conceituais)."
                rightSlot={
                  <span className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-slate-400">
                    {form.knowledgeTexts.length} texto(s)
                  </span>
                }
              />

              {openTopics.s2_2 && (
                <div className="space-y-3">
                  {form.knowledgeTexts.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="p-3 rounded-md bg-stone-50 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={item.category}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              knowledgeTexts: prev.knowledgeTexts.map((t, i) =>
                                i === idx ? { ...t, category: e.target.value } : t
                              ),
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-[11px] font-medium outline-none"
                        >
                          {!safeTaxonomies.text.includes(item.category) && (
                            <option value={item.category}>{item.category}</option>
                          )}
                          {safeTaxonomies.text.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-[10.5px] text-stone-400">
                            {item.text.length}/1000
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                knowledgeTexts: prev.knowledgeTexts.filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-1 text-stone-400 hover:text-rose-500 cursor-pointer"
                            title="Remover texto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <AutoGrowTextarea
                        minRows={2}
                        maxLength={1000}
                        resizeKey="agent-form:knowledge-text-edit"
                        value={item.text}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            knowledgeTexts: prev.knowledgeTexts.map((t, i) =>
                              i === idx ? { ...t, text: e.target.value } : t
                            ),
                          }))
                        }
                      />
                    </div>
                  ))}

                  {/* ÁREA DE ADIÇÃO DE TEXTO */}
                  <div className="p-3 rounded-md bg-stone-50 dark:bg-slate-950/60 border border-dashed border-stone-300 dark:border-slate-700 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={textCatDraft}
                          onChange={(e) => setTextCatDraft(e.target.value)}
                          className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-emerald-500"
                        >
                          <option value="">Selecione</option>
                          {safeTaxonomies.text.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setManagingTaxonomy('text')}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 hover:border-emerald-500 text-[11px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
                        >
                          <Sliders className="w-3 h-3 text-emerald-500" />
                          <span>Gerenciar categorias</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setTextDraftExpanded((prev) => !prev)}
                          className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {textDraftExpanded ? 'Recolher' : 'Expandir'}
                        </button>
                        <span className="font-mono tabular-nums text-[10.5px] text-stone-400">
                          {textDraft.length}/1000
                        </span>
                      </div>
                    </div>

                    <AutoGrowTextarea
                      minRows={2}
                      maxLength={1000}
                      resizeKey="agent-form:knowledge-text-draft"
                      expandedOverride={textDraftExpanded}
                      value={textDraft}
                      onChange={(e) => setTextDraft(e.target.value)}
                      placeholder="Escreva um conceito, glossário ou instrução textual complementar..."
                    />

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={!textDraft.trim() || !textCatDraft}
                        onClick={handleAddText}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adicionar Texto</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* SUBPAINEL 2.3 — PERGUNTAS-CHAVE DE CONDUÇÃO */}
            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 space-y-3">
              <CollapsibleTopicHeader
                open={openTopics.s2_3}
                onToggle={() => toggleTopic('s2_3')}
                title="2.3 Perguntas-chave de condução"
                subtitle="Perguntas estratégicas para o agente explorar em conversa e consolidar aprendizados na memória evolutiva."
                rightSlot={
                  <span className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-slate-400">
                    {form.starterQuestions.length} pergunta(s)
                  </span>
                }
              />

              {openTopics.s2_3 && (
                <div className="space-y-3">
                  {form.starterQuestions.map((q, idx) => (
                    <div
                      key={q.id || idx}
                      className="p-3 rounded-md bg-stone-50 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-[11px] font-bold text-stone-400">
                            #{idx + 1}
                          </span>
                          <SearchableCategoryCombobox
                            compact
                            value={q.category || ''}
                            onChange={(val) =>
                              setForm((prev) => ({
                                ...prev,
                                starterQuestions: prev.starterQuestions.map((item, i) =>
                                  i === idx ? { ...item, category: val || 'Geral' } : item
                                ),
                              }))
                            }
                            options={
                              q.category && !safeTaxonomies.question.includes(q.category)
                                ? [q.category, ...safeTaxonomies.question]
                                : safeTaxonomies.question
                            }
                          />
                        </div>

                        <div className="flex items-center gap-1">
                          <span className="font-mono tabular-nums text-[10.5px] text-stone-400 mr-1">
                            {String(q.text || '').length}/200
                          </span>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveQuestion(idx, -1)}
                            className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Subir"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === form.starterQuestions.length - 1}
                            onClick={() => handleMoveQuestion(idx, 1)}
                            className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Descer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                starterQuestions: prev.starterQuestions.filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-1 text-stone-400 hover:text-rose-500 cursor-pointer"
                            title="Remover pergunta"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <AutoGrowTextarea
                        minRows={2}
                        maxLength={200}
                        resizeKey="agent-form:question-edit"
                        value={q.text}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            starterQuestions: prev.starterQuestions.map((item, i) =>
                              i === idx ? { ...item, text: e.target.value } : item
                            ),
                          }))
                        }
                      />
                    </div>
                  ))}

                  {/* ÁREA DE ADIÇÃO DE PERGUNTA-CHAVE */}
                  <div className="p-3 rounded-md bg-stone-50 dark:bg-slate-950/60 border border-dashed border-stone-300 dark:border-slate-700 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <SearchableCategoryCombobox
                          value={questionCatDraft}
                          onChange={setQuestionCatDraft}
                          options={safeTaxonomies.question}
                          placeholder="Selecione"
                        />
                        <button
                          type="button"
                          onClick={() => setManagingTaxonomy('question')}
                          className="px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 hover:border-emerald-500 text-[11px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
                        >
                          <Sliders className="w-3 h-3 text-emerald-500" />
                          <span>Gerenciar categorias</span>
                        </button>
                      </div>

                      <span className="font-mono tabular-nums text-[10.5px] text-stone-400">
                        {questionDraft.length}/200
                      </span>
                    </div>

                    <AutoGrowTextarea
                      minRows={2}
                      maxLength={200}
                      resizeKey="agent-form:question-draft"
                      value={questionDraft}
                      onChange={(e) => setQuestionDraft(e.target.value)}
                      placeholder="Digite a pergunta-chave de condução..."
                    />

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={!questionDraft.trim() || !questionCatDraft}
                        onClick={handleAddQuestion}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adicionar Pergunta-chave</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* SEÇÃO [3] — GATILHOS DE ACIONAMENTO */}
      <div className="p-4 rounded-xl bg-stone-50 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-4">
        <CollapsibleTopicHeader
          open={openTopics.s3}
          onToggle={() => toggleTopic('s3')}
          title="3. Gatilhos de Acionamento"
          subtitle="Termos que acionam este agente no roteador automático e limites que ele nunca deve ultrapassar."
          rightSlot={
            <span className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-slate-400">
              {form.activationKeywords.length}/20 ativação · {form.restrictionCommands.length} rest
            </span>
          }
        />

        {openTopics.s3 && (
          <div className="space-y-3.5">
            {/* SUBPAINEL 3.1 — PALAVRAS-CHAVE DE ATIVAÇÃO */}
            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 space-y-3">
              <CollapsibleTopicHeader
                open={openTopics.s3_1}
                onToggle={() => toggleTopic('s3_1')}
                title="3.1 Palavras-chave de Ativação"
                subtitle="Quando o usuário citar qualquer termo abaixo, o orquestrador prioriza automaticamente este especialista."
                rightSlot={
                  <span className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-slate-400">
                    {form.activationKeywords.length}/20
                  </span>
                }
              />

              {openTopics.s3_1 && (
                <div className="space-y-3">
                  {form.activationKeywords.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {form.activationKeywords.map((kw, idx) => (
                        <div
                          key={`${idx}-${kw}`}
                          className="px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 flex items-center gap-2"
                        >
                          <input
                            type="text"
                            maxLength={50}
                            value={kw}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                activationKeywords: prev.activationKeywords.map((item, i) =>
                                  i === idx ? e.target.value : item
                                ),
                              }))
                            }
                            className="flex-1 min-w-0 bg-transparent text-xs outline-none"
                          />
                          <span className="font-mono tabular-nums text-[10px] text-stone-400 shrink-0">
                            {kw.length}/50
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                activationKeywords: prev.activationKeywords.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-stone-400 hover:text-rose-500 cursor-pointer shrink-0"
                            title="Remover palavra-chave"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-950/60 border border-stone-300 dark:border-slate-700">
                      <input
                        type="text"
                        maxLength={50}
                        disabled={form.activationKeywords.length >= 20}
                        value={keywordDraft}
                        onChange={(e) => setKeywordDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddKeyword();
                          }
                        }}
                        placeholder={
                          form.activationKeywords.length >= 20
                            ? 'Limite de 20 palavras-chave atingido'
                            : 'Digite uma palavra-chave e aperte Enter...'
                        }
                        className="flex-1 bg-transparent text-xs outline-none"
                      />
                      <span className="font-mono tabular-nums text-[10.5px] text-stone-400 shrink-0">
                        {keywordDraft.length}/50
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!keywordDraft.trim() || form.activationKeywords.length >= 20}
                      onClick={handleAddKeyword}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar Ativação</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* SUBPAINEL 3.2 — LIMITES E RESTRIÇÕES (O QUE NÃO FAZER) */}
            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 space-y-3">
              <CollapsibleTopicHeader
                open={openTopics.s3_2}
                onToggle={() => toggleTopic('s3_2')}
                title="3.2 Limites e Restrições (o que NÃO fazer)"
                subtitle="Regras rígidas injetadas no prompt que o especialista está proibido de violar."
                rightSlot={
                  <span className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-slate-400">
                    {form.restrictionCommands.length} comando(s)
                  </span>
                }
              />

              {openTopics.s3_2 && (
                <div className="space-y-3">
                  {form.restrictionCommands.map((cmd, idx) => (
                    <div
                      key={cmd.id || idx}
                      className="p-3 rounded-md bg-stone-50 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={cmd.category}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              restrictionCommands: prev.restrictionCommands.map((item, i) =>
                                i === idx ? { ...item, category: e.target.value } : item
                              ),
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-[11px] font-medium outline-none"
                        >
                          {!safeTaxonomies.restriction.includes(cmd.category) && (
                            <option value={cmd.category}>{cmd.category}</option>
                          )}
                          {safeTaxonomies.restriction.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-[10.5px] text-stone-400">
                            {cmd.text.length}/200
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                restrictionCommands: prev.restrictionCommands.filter(
                                  (_, i) => i !== idx
                                ),
                              }))
                            }
                            className="p-1 text-stone-400 hover:text-rose-500 cursor-pointer"
                            title="Remover restrição"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <AutoGrowTextarea
                        minRows={2}
                        maxLength={200}
                        resizeKey="agent-form:restriction-edit"
                        value={cmd.text}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            restrictionCommands: prev.restrictionCommands.map((item, i) =>
                              i === idx ? { ...item, text: e.target.value } : item
                            ),
                          }))
                        }
                      />
                    </div>
                  ))}

                  <div className="p-3 rounded-md bg-stone-50 dark:bg-slate-950/60 border border-dashed border-stone-300 dark:border-slate-700 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={restrictionCatDraft}
                          onChange={(e) => setRestrictionCatDraft(e.target.value)}
                          className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-emerald-500"
                        >
                          <option value="">Selecione</option>
                          {safeTaxonomies.restriction.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setManagingTaxonomy('restriction')}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 hover:border-emerald-500 text-[11px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
                        >
                          <Sliders className="w-3 h-3 text-emerald-500" />
                          <span>Gerenciar categorias</span>
                        </button>
                      </div>

                      <span className="font-mono tabular-nums text-[10.5px] text-stone-400">
                        {restrictionDraft.length}/200
                      </span>
                    </div>

                    <AutoGrowTextarea
                      minRows={2}
                      maxLength={200}
                      resizeKey="agent-form:restriction-draft"
                      value={restrictionDraft}
                      onChange={(e) => setRestrictionDraft(e.target.value)}
                      placeholder="Ex: Nunca diagnostique transtornos clínicos nem prescreva medicamentos..."
                    />

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={!restrictionDraft.trim() || !restrictionCatDraft}
                        onClick={handleAddRestriction}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adicionar Comando</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* SEÇÃO [4] — FUNCIONALIDADES LIBERADAS */}
      <div className="p-4 rounded-xl bg-stone-50 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-3">
        <CollapsibleTopicHeader
          open={openTopics.s4}
          onToggle={() => toggleTopic('s4')}
          title="4. Funcionalidades Liberadas"
          subtitle="Todas iniciam ativas por padrão e controlam quais módulos da Plataforma ISAAC este agente pode acessar."
        />

        {openTopics.s4 && (
          <div className="space-y-2">
            {FEATURE_CHECKBOXES.map((feat) => (
              <label
                key={feat.key}
                className="flex items-start gap-3 p-3 rounded-md bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 cursor-pointer hover:border-emerald-500/60 transition"
              >
                <input
                  type="checkbox"
                  checked={Boolean(form.features[feat.key])}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      features: { ...prev.features, [feat.key]: e.target.checked },
                    }))
                  }
                  className="mt-0.5 w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                />
                <span className="text-xs leading-relaxed text-stone-800 dark:text-stone-200">
                  {feat.label}
                </span>
              </label>
            ))}

            <label className="flex items-start gap-3 p-3 rounded-md bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 cursor-pointer hover:border-emerald-500/60 transition">
              <input
                type="checkbox"
                checked={Boolean(form.is_active)}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, is_active: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
              />
              <span className="text-xs leading-relaxed text-stone-800 dark:text-stone-200 font-medium">
                Status de Carga Ativo — habilitado no roteador automático (desmarque para inativar sem excluir).
              </span>
            </label>
          </div>
        )}
      </div>

      {/* SEÇÃO [5] — DISPONIBILIDADE POR USUÁRIO */}
      <div className="p-4 rounded-xl bg-stone-50 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-3.5">
        <CollapsibleTopicHeader
          open={openTopics.s5}
          onToggle={() => toggleTopic('s5')}
          title="5. Disponibilidade por Usuário"
          subtitle="Defina se o especialista aparece para todos ou somente para perfis e planos específicos."
        />

        {openTopics.s5 && (
          <div className="space-y-3">
            {/* 4 PRESETS RÁPIDOS */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    accessScope: 'todos',
                    allowedRoles: ['user', 'admin', 'master'],
                    allowedPlans: ['gratuito', 'pago', 'corporativo'],
                  }))
                }
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 hover:border-emerald-500 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Todos os perfis
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    accessScope: 'restrito',
                    allowedRoles: ['user', 'admin', 'master'],
                    allowedPlans: ['pago', 'corporativo'],
                  }))
                }
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 hover:border-emerald-500 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Somente Contas Pagas
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    accessScope: 'restrito',
                    allowedRoles: ['admin', 'master'],
                    allowedPlans: ['pago', 'corporativo'],
                  }))
                }
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 hover:border-emerald-500 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Pagas · Admin/Master
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    accessScope: 'restrito',
                    allowedRoles: ['admin', 'master'],
                    allowedPlans: ['corporativo'],
                  }))
                }
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 hover:border-emerald-500 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                Corp · Admin/Master
              </button>
            </div>

            {/* SELETOR DE ESCOPO */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, accessScope: 'todos' }))}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  form.accessScope === 'todos'
                    ? 'bg-emerald-500/15 border-emerald-500 ring-1 ring-emerald-500/30'
                    : 'bg-white dark:bg-slate-900 border-stone-300 dark:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">Disponível para Todos os Perfis e Contas</div>
                <div className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">
                  Usuários gratuitos, assinantes pagos e administradores têm acesso imediato.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, accessScope: 'restrito' }))}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  form.accessScope === 'restrito'
                    ? 'bg-amber-500/15 border-amber-500 ring-1 ring-amber-500/30'
                    : 'bg-white dark:bg-slate-900 border-stone-300 dark:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">Segmentado por Perfil e Tipo de Conta</div>
                <div className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">
                  Restringe a listagem e o acionamento automático somente aos grupos marcados abaixo.
                </div>
              </button>
            </div>

            {/* MATRIZ CONDICIONAL */}
            {form.accessScope === 'restrito' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800">
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Perfis de Usuário Permitidos
                  </div>
                  {ROLE_OPTIONS.map((r) => (
                    <label key={r.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.allowedRoles.includes(r.id)}
                        onChange={() => toggleRole(r.id)}
                        className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                      />
                      <span>{r.label}</span>
                    </label>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Tipos de Conta Permitidos
                  </div>
                  {PLAN_OPTIONS.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.allowedPlans.includes(p.id)}
                        onChange={() => togglePlan(p.id)}
                        className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                      />
                      <span>{p.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* RODAPÉ */}
      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-stone-200 dark:border-slate-800">
        {progressText && (
          <span className="text-xs text-emerald-500 flex items-center gap-1.5 mr-auto">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{progressText}</span>
          </span>
        )}

        {onCancel && (
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
        )}

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{mode === 'create' ? 'Criar Agente' : 'Salvar Alterações'}</span>
        </button>
      </div>

      {managingTaxonomy && (
        <AgentTaxonomyModal
          taxonomyType={managingTaxonomy}
          categories={safeTaxonomies[managingTaxonomy]}
          onSaveCategories={handleSaveCategoriesModal}
          onCategoryCreated={handleCategoryCreated}
          onCategoryRenamed={handleCategoryRenamed}
          onClose={() => setManagingTaxonomy(null)}
        />
      )}
    </form>
  );
}
