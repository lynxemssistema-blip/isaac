import React, { useState, useMemo } from 'react';
import {
  Users,
  Compass,
  BookOpen,
  Sliders,
  Terminal,
  ShieldCheck,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Feather,
  Layers,
  Radio,
  MessageSquare,
  Search,
  Phone,
  CreditCard,
  SlidersHorizontal,
  Palette,
  Flame,
  Monitor,
  AlertTriangle,
  GitBranch,
  Network,
} from 'lucide-react';
import { UserLevelFlowcharts, UsageTipsMindMaps } from './ManualVisualMaps';

function ScreenBlueprint({ route, title, subtitle, zones = [], notes = [] }) {
  return (
    <div className="rounded-2xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900/90 overflow-hidden shadow-xs">
      <div className="px-3.5 py-2 bg-stone-200/70 dark:bg-slate-800 border-b border-stone-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1 shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
          </div>
          <span className="text-[11px] font-mono text-stone-600 dark:text-slate-300 truncate">
            {route}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-[10px] font-semibold text-stone-700 dark:text-slate-200">
          <Monitor className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
          Mapa Visual da Tela
        </span>
      </div>

      <div className="p-4 space-y-3">
        <div>
          <div className="text-xs font-bold text-stone-900 dark:text-stone-100">{title}</div>
          {subtitle && (
            <div className="text-[11px] text-stone-500 dark:text-slate-400">{subtitle}</div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {zones.map((z, idx) => (
            <div
              key={idx}
              className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-stone-200/90 dark:border-slate-700 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  {z.badge}
                </span>
                {z.where && (
                  <span className="text-[10px] text-stone-400 dark:text-slate-400 truncate">
                    {z.where}
                  </span>
                )}
              </div>
              <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                {z.name}
              </div>
              <p className="text-[11px] text-stone-600 dark:text-slate-300 leading-relaxed">
                {z.desc}
              </p>
            </div>
          ))}
        </div>

        {notes.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {notes.map((n, i) => (
              <span
                key={i}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-[10.5px] text-stone-700 dark:text-slate-300"
              >
                {n}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ParamTable({ rows = [] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900/70">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="border-b border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/80 text-[10px] uppercase tracking-wider text-stone-500 dark:text-slate-400">
            <th className="py-2.5 px-3 font-bold">Parâmetro / Botão</th>
            <th className="py-2.5 px-3 font-bold">Regra / Valores</th>
            <th className="py-2.5 px-3 font-bold">Impacto Prático no App</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
          {rows.map((r, i) => (
            <tr key={i} className="align-top hover:bg-stone-50/70 dark:hover:bg-slate-800/40">
              <td className="py-2.5 px-3 font-semibold text-stone-900 dark:text-stone-100 whitespace-nowrap sm:whitespace-normal">
                {r.param}
              </td>
              <td className="py-2.5 px-3 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                {r.values}
              </td>
              <td className="py-2.5 px-3 text-stone-600 dark:text-slate-300 leading-relaxed">
                {r.effect}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InfoBox({ tone = 'emerald', title, children }) {
  const tones = {
    emerald:
      'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-950 dark:text-emerald-200',
    amber:
      'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800/60 text-amber-950 dark:text-amber-200',
    indigo:
      'bg-indigo-50/80 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/60 text-indigo-950 dark:text-indigo-200',
    rose: 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800/60 text-rose-950 dark:text-rose-200',
  };
  return (
    <div className={`p-4 rounded-2xl border text-xs leading-relaxed space-y-1 ${tones[tone] || tones.emerald}`}>
      {title && <div className="font-bold">{title}</div>}
      <div>{children}</div>
    </div>
  );
}

const SECTION_META = [
  // PARTE VISUAL — FLUXOGRAMAS & MAPAS MENTAIS (V1 - V2)
  {
    id: 'v1-flowcharts',
    group: 'visual',
    code: 'V1',
    title: 'Fluxogramas de Processo por Nível de Usuário',
    subtitle: 'Fluxo visual ponta a ponta dos 3 perfis: Usuário Final (user), Administrador (admin) e Superadmin Master (master)',
    icon: GitBranch,
    iconBg: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
    indexColor: 'text-emerald-700 dark:text-emerald-400',
    keywords: 'fluxograma processo fluxo usuario final administrador superadmin master etapas decisoes',
  },
  {
    id: 'v2-mindmaps',
    group: 'visual',
    code: 'V2',
    title: 'Mapas Mentais de Dicas de Uso',
    subtitle: 'Mapas mentais práticos por perfil com atalhos de produtividade, anti-ban, IA híbrida, ergonomia e boas práticas',
    icon: Network,
    iconBg: 'bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300',
    indexColor: 'text-amber-700 dark:text-amber-400',
    keywords: 'mapa mental dicas boas praticas produtividade atalhos ergonomia anti-ban auditoria superadmin',
  },
  // PARTE I — MANUAL DO USUÁRIO FINAL (U1 - U5)
  {
    id: 'u1-access',
    group: 'user',
    code: 'U1',
    title: 'Acesso, Tela Inicial, Cadastros & Termos de Uso',
    subtitle: 'Landing Page, criação de conta gratuita, links /cadastro/:slug, /inscricao e onboarding inicial',
    icon: Sparkles,
    iconBg: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
    indexColor: 'text-emerald-700 dark:text-emerald-400',
    keywords: 'landing login cadastro direto slug inscricao termos aceite onboarding senha',
  },
  {
    id: 'u2-chat',
    group: 'user',
    code: 'U2',
    title: 'Espaço de Reflexão — Chat, Voz, Sessões & Roteiros',
    subtitle: 'Orquestrador automático vs mentores especialistas, áudio, múltiplas sessões, memória contínua e sino',
    icon: MessageSquare,
    iconBg: 'bg-sky-500/15 border-sky-500/30 text-sky-700 dark:text-sky-300',
    indexColor: 'text-sky-700 dark:text-sky-400',
    keywords: 'reflexao chat hermes auto renato joao marcus isaac microfone voz imersiva sessoes drawer sino',
  },
  {
    id: 'u3-profile-themes',
    group: 'user',
    code: 'U3',
    title: 'Meu Perfil, Ajustes, 5 Estilos Visuais & Som Ambiente',
    subtitle: 'Vinculação de WhatsApp no perfil, Nome do Guia, 5 temas visuais, 432 Hz, Áudio Ducking e Voz Imersiva',
    icon: Palette,
    iconBg: 'bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300',
    indexColor: 'text-amber-700 dark:text-amber-400',
    keywords: 'perfil telefone ajustes preferencias temas ouro indigo esmeralda terracota verde isaac classico 432hz ducking',
  },
  {
    id: 'u4-creative-troubles',
    group: 'user',
    code: 'U4',
    title: 'Laboratório do Incômodo Criativo (Método Completo)',
    subtitle: '3 modos de uso, Análise Socrática, 10 Níveis de Postura, Escala de Hawkins, 4 Sliders e Micro-ação 24h',
    icon: Flame,
    iconBg: 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300',
    indexColor: 'text-rose-700 dark:text-rose-400',
    keywords: 'incomodo criativo hawkins coragem postura reclamar consolidar sliders socratica diagnostico micro acao',
  },
  {
    id: 'u5-plans-ebooks',
    group: 'user',
    code: 'U5',
    title: 'Planos (Gratuito vs WhatsApp R$ 14,99), eBooks & Suporte',
    subtitle: 'Diferença exata entre App Gratuito e WhatsApp Pago, integração wa.me, opt-out, Acervo eBooks e Chamados',
    icon: CreditCard,
    iconBg: 'bg-violet-500/15 border-violet-500/30 text-violet-700 dark:text-violet-300',
    indexColor: 'text-violet-700 dark:text-violet-400',
    keywords: 'plano gratuito whatsapp 14.99 asaas pix cartao boleto parar opt-out biblioteca acervo ebooks download suporte',
  },
  // PARTE II — MANUAL DO ADMINISTRADOR & SUPERADMIN (A1 - A9)
  {
    id: 'a1-users-support-pdfs',
    group: 'admin',
    code: 'A1',
    title: 'Usuários & Acessos, Chamados & Links/PDFs de Cadastro',
    subtitle: 'Papéis RBAC (user/admin/master), RLS no Supabase, fichas /inscricao, suporte e campanhas de PDF',
    icon: Users,
    iconBg: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
    indexColor: 'text-emerald-700 dark:text-emerald-400',
    keywords: 'rbac user admin master rls usuarios excluir editar papel chamados feedbacks pdf campanhas slug',
  },
  {
    id: 'a2-agents-rag',
    group: 'admin',
    code: 'A2',
    title: 'Mentores & Estudos — Formulário 5 Seções & Base RAG',
    subtitle: 'Cadastro estruturado unificado, taxonomias dinâmicas, temperatura, palavras-chave e upload PDF/TXT RAG',
    icon: Sliders,
    iconBg: 'bg-teal-500/15 border-teal-500/30 text-teal-700 dark:text-teal-300',
    indexColor: 'text-teal-700 dark:text-teal-400',
    keywords: 'mentores agentes formulario estruturado 5 secoes taxonomias temperatura enviar arquivos colar texto rag pgvector',
  },
  {
    id: 'a3-whatsapp-outreach',
    group: 'admin',
    code: 'A3',
    title: 'Contatos WhatsApp & Envios — Campanhas, Artes & Anti-Ban',
    subtitle: 'Tabela vs Cards, Upload de Artes Oficiais, 4 Modelos + Personalizadas, Spintax e Blindagem Anti-Ban',
    icon: Phone,
    iconBg: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
    indexColor: 'text-emerald-700 dark:text-emerald-400',
    keywords: 'contatos whatsapp envios tabela cards artes convite upload modelos spintax cooldown limite diario coffee break anti-ban',
  },
  {
    id: 'a4-whatsweb-clone',
    group: 'admin',
    code: 'A4',
    title: 'WhatsWeb SuperAdmin (/whatsapp) & Instância Plataforma Isaac',
    subtitle: 'Nova instância 553171094030, preservação dos contatos anteriores, Exportar .VCF, IA/Humano e Takeover 6h',
    icon: Radio,
    iconBg: 'bg-green-500/15 border-green-500/30 text-green-700 dark:text-green-300',
    indexColor: 'text-green-700 dark:text-green-400',
    keywords: 'whatsweb clone whatsapp plataforma isaac suporte lynx 553171094030 exportar vcf takeover 6h atendimento hibrido tema',
  },
  {
    id: 'a5-groups-emails',
    group: 'admin',
    code: 'A5',
    title: 'Grupos & Disparos (N:N) + Comunicação & E-mails',
    subtitle: 'Segmentação N:N, deduplicação DISTINCT, gravação de áudio no navegador e campanhas de e-mail com IA',
    icon: Layers,
    iconBg: 'bg-indigo-500/15 border-indigo-500/30 text-indigo-700 dark:text-indigo-300',
    indexColor: 'text-indigo-700 dark:text-indigo-400',
    keywords: 'grupos n:n membros broadcasts audio microfone distinct deduplicacao emails broadcast gemini rascunho',
  },
  {
    id: 'a6-guided-memories-lab',
    group: 'admin',
    code: 'A6',
    title: 'Conversas Direcionadas, Memórias RAG & Incômodo Criativo',
    subtitle: 'Roteiros prioritários com Ponte Empática, monitoramento das 4 categorias vetoriais e registros do Laboratório',
    icon: Compass,
    iconBg: 'bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300',
    indexColor: 'text-amber-700 dark:text-amber-400',
    keywords: 'conversas direcionadas roteiro ponte empatica memorias bloqueio crenca padrao meta pgvector 768d laboratorio admin',
  },
  {
    id: 'a7-asaas-ebooks-project',
    group: 'admin',
    code: 'A7',
    title: 'Financeiro Asaas, Estúdio eBooks, Projeto & Idealizador',
    subtitle: 'Assinaturas/PIX Asaas, criação editorial em /ebooks, Fila do Builder e perfil público do Idealizador',
    icon: BookOpen,
    iconBg: 'bg-purple-500/15 border-purple-500/30 text-purple-700 dark:text-purple-300',
    indexColor: 'text-purple-700 dark:text-purple-400',
    keywords: 'asaas financeiro grupo isaac override manual ebooks studio dedicacao pdf gestao projeto fila builder idealizador thiago prata',
  },
  {
    id: 'a8-advanced-params',
    group: 'admin',
    code: 'A8',
    title: 'Parâmetros Avançados do Sistema (Painel Vertical Recolhível)',
    subtitle: 'Padrão Global Master, Chave Mestra de IA (Gemini/Híbrido/VPS), Evolution API e Controles de Visibilidade',
    icon: SlidersHorizontal,
    iconBg: 'bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300',
    indexColor: 'text-amber-700 dark:text-amber-400',
    keywords: 'parametros avancados edson padrao global motor ia gemini hibrido vps ollama transbordo contingencia evolution landing toggles',
  },
  {
    id: 'a9-voice-infra-security',
    group: 'admin',
    code: 'A9',
    title: 'Voz Neural, Infraestrutura Docker/Easypanel & Segurança Crítica',
    subtitle: 'Reticências respiratórias, cache SHA-256, monólito porta 3001, comandos e regras de proteção de produção',
    icon: Terminal,
    iconBg: 'bg-slate-500/15 border-slate-500/30 text-stone-800 dark:text-slate-200',
    indexColor: 'text-stone-700 dark:text-stone-300',
    keywords: 'voz neural reticencias audio_cache ducking dockerfile porta 3001 easypanel supabaseisaac seguranca git higiene',
  },
];

export default function AdminHelpGuide() {
  const [copiedCmd, setCopiedCmd] = useState('');
  const [pillarFilter, setPillarFilter] = useState('all'); // 'all' | 'user' | 'admin'
  const [searchQuery, setSearchQuery] = useState('');
  const [openSections, setOpenSections] = useState(() =>
    SECTION_META.reduce((acc, s, idx) => {
      acc[s.id] = idx < 5;
      return acc;
    }, {})
  );

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllOpen = (openVal) => {
    setOpenSections(
      SECTION_META.reduce((acc, s) => {
        acc[s.id] = openVal;
        return acc;
      }, {})
    );
  };

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedCmd(id);
    setTimeout(() => setCopiedCmd(''), 2000);
  };

  const visibleSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SECTION_META.filter((s) => {
      if (pillarFilter !== 'all' && s.group !== pillarFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.keywords.toLowerCase().includes(q)
      );
    });
  }, [pillarFilter, searchQuery]);

  const visualIndex = visibleSections.filter((s) => s.group === 'visual');
  const userIndex = visibleSections.filter((s) => s.group === 'user');
  const adminIndex = visibleSections.filter((s) => s.group === 'admin');
  const isVisible = (id) => visibleSections.some((s) => s.id === id);

  const renderSectionWrapper = (meta, content) => {
    if (!isVisible(meta.id)) return null;
    const Icon = meta.icon;
    const isOpen = Boolean(openSections[meta.id]) || Boolean(searchQuery.trim());

    return (
      <div
        key={meta.id}
        id={`section-${meta.id}`}
        className="rounded-3xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 overflow-hidden shadow-sm"
      >
        <button
          type="button"
          onClick={() => toggleSection(meta.id)}
          className="w-full p-5 sm:p-6 flex items-center justify-between gap-3 text-left hover:bg-stone-50 dark:hover:bg-slate-700/40 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${meta.iconBg}`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-stone-100 dark:bg-slate-900 text-stone-700 dark:text-slate-300 border border-stone-200 dark:border-slate-700">
                  {meta.group === 'user' ? `Usuário • ${meta.code}` : `Admin • ${meta.code}`}
                </span>
                <h3 className="text-base font-serif font-semibold text-stone-900 dark:text-stone-50">
                  {meta.title}
                </h3>
              </div>
              <p className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">{meta.subtitle}</p>
            </div>
          </div>
          {isOpen ? (
            <ChevronUp className="w-5 h-5 text-stone-400 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-stone-400 shrink-0" />
          )}
        </button>

        {isOpen && (
          <div className="p-5 sm:p-6 pt-4 space-y-5 border-t border-stone-100 dark:border-slate-700/70 text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
            {content}
          </div>
        )}
      </div>
    );
  };

  const sectionMap = Object.fromEntries(SECTION_META.map((s) => [s.id, s]));

  return (
    <div className="space-y-6 animate-fadeIn pb-14">
      {/* CABEÇALHO DO GUIA */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-stone-900 via-slate-900 to-stone-900 text-white shadow-xl relative overflow-hidden border border-slate-700/70">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-serif">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Painel de Governança &amp; Manual Operacional do Administrador</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-serif font-medium text-stone-100">
              Manual Completo — Usuário Final &amp; Superadmin
            </h2>
            <p className="text-xs sm:text-sm text-stone-300 max-w-3xl leading-relaxed">
              Documentação integral e detalhada de cada funcionalidade, botão, mapa visual de tela e parâmetro técnico da <strong>Plataforma ISAAC</strong>: desde o cadastro, conversas com mentores, 5 estilos visuais e Laboratório do Incômodo Criativo até a operação completa de Mentores/RAG, WhatsApp (<em>Plataforma Isaac</em>), Asaas, eBooks, Parâmetros Avançados e Deploy.
            </p>
          </div>
          <div className="w-16 h-16 rounded-3xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
            <Feather className="w-8 h-8 text-emerald-300 stroke-[1.5]" />
          </div>
        </div>
      </div>

      {/* BARRA DE FILTROS, BUSCA E EXPANSÃO */}
      <div className="p-4 rounded-3xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `Manual Completo (${SECTION_META.length})` },
              { id: 'visual', label: 'Fluxogramas & Mapas Mentais (2)' },
              { id: 'user', label: 'Manual do Usuário Final (5)' },
              { id: 'admin', label: 'Manual do Administrador (9)' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPillarFilter(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                  pillarFilter === tab.id
                    ? 'bg-teal-700 text-white'
                    : 'bg-stone-100 dark:bg-slate-900 text-stone-700 dark:text-slate-300 border border-stone-200 dark:border-slate-700 hover:bg-stone-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar função, parâmetro, tabela ou rota..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setAllOpen(true)}
              className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              Expandir Tudo
            </button>
            <button
              type="button"
              onClick={() => setAllOpen(false)}
              className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              Recolher Tudo
            </button>
          </div>
        </div>
      </div>

      {/* ÍNDICES RÁPIDOS SEPARADOS POR PÚBLICO */}
      {visualIndex.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 px-1">
            <span className="px-2.5 py-0.5 rounded-full bg-teal-700 text-white text-[10px] font-bold uppercase tracking-wider">
              Visão Geral Visual — Fluxogramas &amp; Mapas Mentais
            </span>
            <span className="text-xs text-stone-500 dark:text-slate-400">
              Fluxos de processo por papel (user / admin / master) e mapas mentais de dicas rápidas
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {visualIndex.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setOpenSections((prev) => ({ ...prev, [item.id]: true }));
                    document.getElementById(`section-${item.id}`)?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-left hover:border-emerald-500 transition shadow-xs flex items-center gap-3 cursor-pointer"
                >
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${item.iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono font-bold text-stone-400">{item.code}</div>
                    <div className="text-xs font-serif font-semibold text-stone-800 dark:text-stone-100 truncate">
                      {item.title}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {userIndex.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 px-1">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
              Parte I — Manual do Usuário Final
            </span>
            <span className="text-xs text-stone-500 dark:text-slate-400">
              Experiência completa de ponta a ponta para alunos, assinantes e visitantes
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {userIndex.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setOpenSections((prev) => ({ ...prev, [item.id]: true }));
                    document.getElementById(`section-${item.id}`)?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-left hover:border-emerald-500 transition shadow-xs flex flex-col gap-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Icon className={`w-4 h-4 ${item.indexColor}`} />
                    <span className="text-[10px] font-mono font-bold text-stone-400">{item.code}</span>
                  </div>
                  <span className="text-xs font-serif font-semibold text-stone-800 dark:text-stone-100 line-clamp-2">
                    {item.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {adminIndex.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 px-1">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wider">
              Parte II — Manual Operacional do Administrador &amp; Superadmin
            </span>
            <span className="text-xs text-stone-500 dark:text-slate-400">
              Todas as abas de gestão, parâmetros do motor de IA, WhatsApp, financeiro e infraestrutura
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {adminIndex.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setOpenSections((prev) => ({ ...prev, [item.id]: true }));
                    document.getElementById(`section-${item.id}`)?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-left hover:border-amber-500 transition shadow-xs flex flex-col gap-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Icon className={`w-4 h-4 ${item.indexColor}`} />
                    <span className="text-[10px] font-mono font-bold text-stone-400">{item.code}</span>
                  </div>
                  <span className="text-xs font-serif font-semibold text-stone-800 dark:text-stone-100 line-clamp-2">
                    {item.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {visibleSections.length === 0 && (
        <div className="p-8 rounded-3xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-center text-xs text-stone-500 dark:text-slate-400">
          Nenhum módulo encontrado para &ldquo;{searchQuery}&rdquo;. Limpe a busca para visualizar todo o manual.
        </div>
      )}

      {/* =================================================================== */}
      {/* VISÃO GERAL VISUAL — FLUXOGRAMAS & MAPAS MENTAIS (V1 - V2)          */}
      {/* =================================================================== */}

      {renderSectionWrapper(
        sectionMap['v1-flowcharts'],
        <>
          <p>
            Selecione o nível de usuário abaixo para visualizar o <strong>fluxograma operacional completo</strong> — da entrada no sistema às decisões e integrações de cada perfil.
          </p>
          <UserLevelFlowcharts />
        </>
      )}

      {renderSectionWrapper(
        sectionMap['v2-mindmaps'],
        <>
          <p>
            Explore os <strong>mapas mentais interativos</strong> divididos por perfil para aplicar rapidamente as melhores práticas, atalhos de produtividade e regras de proteção da Plataforma ISAAC.
          </p>
          <UsageTipsMindMaps />
        </>
      )}

      {/* =================================================================== */}
      {/* PARTE I — MANUAL DO USUÁRIO FINAL (U1 - U5)                         */}
      {/* =================================================================== */}

      {renderSectionWrapper(
        sectionMap['u1-access'],
        <>
          <p>
            A <strong>Plataforma ISAAC</strong> oferece uma entrada acolhedora, segura e 100% gratuita no App Web. O visitante pode explorar a Landing Page, cadastrar-se por conta própria, utilizar um link exclusivo de material PDF ou preencher a ficha simplificada.
          </p>

          <ScreenBlueprint
            route="https://isaac.lynxems.com.br/ (e /cadastro, /cadastro/:slug, /inscricao)"
            title="Jornada de Entrada, Cadastro & Primeiros Passos do Usuário"
            subtitle="Fluxo sequencial desde o primeiro acesso até a tela inicial do Espaço de Reflexão"
            zones={[
              {
                badge: '1. Barra Superior',
                where: 'Navbar',
                name: 'Navegação & Acesso Rápido',
                desc: 'Botões de Início, Sessão com Isaac, Incômodo Criativo, Planos & WhatsApp, Acervo eBooks, sino de notificações, Preferências e Perfil.',
              },
              {
                badge: '2. Landing Page',
                where: 'Rota /',
                name: '6 Blocos Configuráveis',
                desc: 'Idealizador (Thiago Prata), Cartões de Sensações, Proposta & 3 Pilares, Sigilo Absoluto, Passo a Passo, Vitrine de eBooks e Convite Final.',
              },
              {
                badge: '3. Autenticação',
                where: 'AuthModal / Cadastro',
                name: 'Login, Cadastro & Termos',
                desc: 'Entrada via e-mail/senha, recuperação de senha, aceite obrigatório dos Termos de Uso (TERMS_VERSION) e tela WelcomeOnboarding.',
              },
            ]}
            notes={[
              'Rota rápida de PDF/Cadastro: /cadastro/:slug ou ?cadastro=slug',
              'Ficha simplificada sem senha: /inscricao ou ?inscricao=1',
              'Páginas temáticas SEO: /temas/:slug',
            ]}
          />

          <ParamTable
            rows={[
              {
                param: 'Botão "Começar Agora / Entrar"',
                values: 'AuthModal (login / signup / recovery)',
                effect: 'Abre o modal de criação de conta gratuita, login ou redefinição de senha via Supabase Auth.',
              },
              {
                param: 'Cadastro Direto (/cadastro/:slug)',
                values: 'Nome, E-mail, Telefone, Cidade/UF, Objetivo',
                effect: 'Cria conta automaticamente vinculada a um Grupo (se configurado na campanha) e envia o PDF oficial da campanha por e-mail.',
              },
              {
                param: 'Aceite de Termos de Uso',
                values: 'TermsOfUseModal (TERMS_VERSION)',
                effect: 'Obrigatório na primeira entrada autenticada para registrar concordância LGPD/sigilo em izaque_terms_acceptances.',
              },
              {
                param: 'WelcomeOnboarding',
                values: 'Exibido após primeiro login',
                effect: 'Apresenta em 3 passos simples como conversar por texto/voz, escolher mentores e personalizar o refúgio visual.',
              },
            ]}
          />
        </>
      )}

      {renderSectionWrapper(
        sectionMap['u2-chat'],
        <>
          <p>
            No centro da plataforma está o <strong>Espaço de Reflexão</strong> (<code>ReflectionSpace</code>). O usuário pode conversar por texto ou por voz com o <strong>Orquestrador Hermes</strong> (modo automático) ou fixar diretamente um mentor especialista.
          </p>

          <ScreenBlueprint
            route="Aba: Sessão com Isaac (Espaço de Reflexão)"
            title="Layout da Sessão Terapêutica & Controles do Usuário"
            subtitle="Conversa fluida por texto/áudio com histórico organizado por sessões e memória psicológica única"
            zones={[
              {
                badge: '1. Gaveta Lateral',
                where: 'Botão Histórico / Bússola',
                name: 'Múltiplas Sessões & Direcionadas',
                desc: 'Lista todas as conversas do usuário ("Nova Reflexão" gera auto-título com 32 caracteres), renomeação/exclusão e trilhas de Conversas Direcionadas.',
              },
              {
                badge: '2. Seletor de Mentor',
                where: 'Barra do Chat',
                name: 'Automático (auto) ou Especialista',
                desc: 'Em "auto", Hermes detecta o contexto e encaminha para Isaac Master, Renato (Sobriedade), Pastor João (Bíblico), Dr. Marcus (Financeiro) ou mentores customizados.',
              },
              {
                badge: '3. Entrada Multimodal',
                where: 'Rodapé do Chat',
                name: 'Texto, Microfone, Voz & Sino',
                desc: 'Campo de mensagem + gravação de áudio transcrita via Gemini + leitura em voz neural por bolha + Modo Voz Imersiva + Player de comunicados no Sino.',
              },
            ]}
            notes={[
              'Memória Global Unificada: mudar de sessão organiza a tela, mas o mentor lembra de tudo em todas as sessões.',
              'Perguntas Direcionadas aparecem como botões clicáveis acima do campo de envio.',
            ]}
          />

          <InfoBox tone="emerald" title="Princípio Fundamental: Múltiplas Sessões × Memória Global Única">
            A separação de conversas na gaveta lateral (<code>izaque_chat_sessions</code> e coluna <code>session_id</code> em <code>izaque_messages</code>) existe apenas para organização visual do usuário. Já as lembranças psicológicas em <code>izaque_user_memories</code> são indexadas por <code>user_id</code> — portanto, qualquer bloqueio, crença ou meta revelada em uma sessão fica instantaneamente disponível para os mentores nas próximas sessões (e também quando o usuário conversa pelo WhatsApp!).
          </InfoBox>
        </>
      )}

      {renderSectionWrapper(
        sectionMap['u3-profile-themes'],
        <>
          <p>
            O usuário controla tanto sua identidade cadastral (<strong>Meu Perfil</strong>) quanto a atmosfera visual e acústica da plataforma (<strong>Ajustes &amp; Preferências</strong>).
          </p>

          <ScreenBlueprint
            route="Barra Superior -> Avatar / Nome (Meu Perfil) e Engrenagem (Ajustes)"
            title="Personalização Completa de Conta, 5 Temas & Acústica"
            subtitle="Herdam inicialmente o padrão global do Edson Manoel, permitindo ajuste individual quando liberado"
            zones={[
              {
                badge: 'Meu Perfil',
                where: 'UserProfileModal',
                name: 'Dados Pessoais & Telefone WhatsApp',
                desc: 'Edita Foto (avatar), Nome Completo, Telefone WhatsApp (chave para reconhecimento no canal WhatsApp), Data de Nascimento, Cidade/UF, Profissão, Objetivo Principal e Opt-in de lembretes.',
              },
              {
                badge: '5 Estilos Visuais',
                where: 'UserSettingsModal',
                name: 'Temas & Tipografia Dinâmica',
                desc: '1. Refúgio Ouro & Obsidiana (padrão) • 2. Brisa Índigo & Oceano • 3. Santuário Esmeralda • 4. Areia de Seda & Terracota • 5. Verde ISAAC Clássico (editorial claro #F7F9F7).',
              },
              {
                badge: 'Voz & Som',
                where: 'UserSettingsModal',
                name: 'Nome do Guia, 432 Hz & Voz Imersiva',
                desc: 'Define como o mentor se apresenta (Isaac, Mentor, Guia, Hermes, Sophia, Conselheiro), liga música ambiente (432 Hz, chuva) com Áudio Ducking e ativa leitura automática.',
              },
            ]}
          />

          <ParamTable
            rows={[
              {
                param: 'Telefone WhatsApp (Meu Perfil)',
                values: 'DDI + DDD + Número',
                effect: 'É o identificador exato usado pelo webhook da Evolution API para reconhecer o usuário quando ele manda mensagem no WhatsApp.',
              },
              {
                param: 'Lembretes no WhatsApp',
                values: 'Ativo / Opt-out',
                effect: 'Permite ativar ou silenciar lembretes diários diretamente pelo perfil ou respondendo "parar" no WhatsApp.',
              },
              {
                param: 'Voz Imersiva (Mãos Livres)',
                values: 'Ligado / Desligado',
                effect: 'Reproduz automaticamente em voz neural cada nova resposta do mentor enquanto você conversa.',
              },
              {
                param: 'Som Ambiente & Áudio Ducking',
                values: 'Trilha + Volume 0% a 100%',
                effect: 'Quando a voz do mentor começa a falar, a trilha de fundo cai suavemente para ~4% e retorna ao volume normal ao terminar.',
              },
            ]}
          />
        </>
      )}

      {renderSectionWrapper(
        sectionMap['u4-creative-troubles'],
        <>
          <p>
            O <strong>Laboratório do Incômodo Criativo</strong> (<code>CreativeTroubleLab</code>) transforma frustrações, travas emocionais e problemas recorrentes em clareza objetiva e ação prática mensurável em 24 horas.
          </p>

          <ScreenBlueprint
            route="Aba: Incômodo Criativo"
            title="As 3 Visões do Laboratório do Incômodo Criativo"
            subtitle="Fluxo conversacional guiado, preenchimento estruturado com sliders e histórico com análise cruzada"
            zones={[
              {
                badge: 'Visão 1',
                where: 'Jornada Guiada por Conversa',
                name: 'Entrevista Reflexiva com IA',
                desc: 'Conduz o usuário pergunta a pergunta (texto ou ditado por voz no microfone em qualquer campo) e preenche a estrutura do incômodo automaticamente.',
              },
              {
                badge: 'Visão 2',
                where: 'Painel & Sliders',
                name: 'Análise Socrática, Postura & Hawkins',
                desc: 'Classifica o fato, separa causa/efeito, mede os 10 Níveis de Postura, posiciona na Escala de Hawkins e calibra os 4 sliders de 1 a 5.',
              },
              {
                badge: 'Visão 3',
                where: 'Meus Registros',
                name: 'Histórico & Análise Cruzada',
                desc: 'Lista todos os incômodos salvos, gera Diagnóstico IA com Micro-ação de 24h e identifica padrões cruzados entre vários registros.',
              },
            ]}
          />

          <ParamTable
            rows={[
              {
                param: '10 Níveis de Postura',
                values: '1. Reclamar → 10. Consolidar',
                effect: '1 Reclamar, 2 Justificar, 3 Reconhecer, 4 Investigar, 5 Analisar, 6 Decidir, 7 Propor, 8 Experimentar, 9 Adaptar, 10 Consolidar.',
              },
              {
                param: 'Escala de Hawkins (4 Zonas)',
                values: 'Reativos | Coragem | Construtivos | Maestria',
                effect: 'Mapeia desde estados reativos (vergonha, culpa, apatia, medo, raiva, tristeza) até o Portal ⚡ Coragem e estados construtivos (neutralidade → iluminação).',
              },
              {
                param: '4 Sliders (1 a 5 + Notas)',
                values: 'Intensidade • Relevância • Responsabilidade • Influência',
                effect: 'Mede quanto o fato pesa, o quanto realmente importa, qual é a parcela própria do usuário e quanto poder de ação ele possui agora.',
              },
              {
                param: 'Diagnóstico IA & Micro-Ação 24h',
                values: 'Gerado via /api/creative-troubles/diagnose',
                effect: 'Resume a raiz do bloqueio e entrega um passo prático realizável nas próximas 24 horas.',
              },
            ]}
          />
        </>
      )}

      {renderSectionWrapper(
        sectionMap['u5-plans-ebooks'],
        <>
          <p>
            A plataforma possui <strong>2 planos transparentes</strong> integrados ao Asaas e um <strong>Acervo de eBooks Bilíngues</strong> assinado por Thiago Prata.
          </p>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-700 space-y-1.5">
              <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                Plano Gratuito — R$ 0,00 (Sempre Livre)
              </div>
              <ul className="list-disc pl-4 text-xs space-y-1">
                <li>Acesso 100% liberado no App Web em texto e voz.</li>
                <li>Agente Orquestrador ISAAC + todos os Mentores Especialistas.</li>
                <li>Memória evolutiva contínua e Laboratório do Incômodo Criativo.</li>
                <li>Sem cartão de crédito e sem cobrança oculta.</li>
              </ul>
            </div>

            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-900/70 border border-emerald-500/40 space-y-1.5">
              <div className="text-xs font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider">
                Plano ISAAC no WhatsApp — R$ 14,99 / mês
              </div>
              <ul className="list-disc pl-4 text-xs space-y-1">
                <li>Tudo do Plano Gratuito no App Web + conversa direta no WhatsApp oficial (<code>553171094030</code> / instância <em>Plataforma Isaac</em>).</li>
                <li>Responde em <strong>Texto ou Áudio Neural</strong> automaticamente na mesma sessão do App.</li>
                <li>Assinatura mensal via Asaas (PIX QR Code, Cartão ou Boleto) com cancelamento dentro do modal <em>Planos &amp; WhatsApp</em>.</li>
                <li>Responder <code>&quot;parar&quot;</code> no WhatsApp aplica opt-out imediato.</li>
              </ul>
            </div>
          </div>

          <InfoBox tone="indigo" title="Acervo de eBooks Bilíngues & Suporte ao Assinante">
            O usuário navega pela loja editorial nas rotas <code>/biblioteca</code>, <code>/leituras</code> ou <code>/acervo</code> (<code>EbookSalesPage</code>), escolhe volumes avulsos ou a Coleção Completa (8 em 1), preenche o nome para <strong>dedicatória nominal personalizada nas páginas</strong>, finaliza via carrinho (<code>EbookCartDrawer</code> / Asaas PIX) e baixa o PDF imediatamente em <code>/meus-ebooks/:token</code>, além de receber o link por e-mail e WhatsApp. Em caso de dúvidas, o ícone de <strong>Chamados &amp; Suporte</strong> abre o modal <code>SubscriberFeedbackModal</code>.
          </InfoBox>
        </>
      )}

      {/* =================================================================== */}
      {/* PARTE II — MANUAL DO ADMINISTRADOR & SUPERADMIN (A1 - A9)           */}
      {/* =================================================================== */}

      {renderSectionWrapper(
        sectionMap['a1-users-support-pdfs'],
        <>
          <p>
            A categoria <strong>Pessoas &amp; Atendimento</strong> do Painel Admin (<code>/admin</code>) concentra a governança de contas, atendimento de chamados e campanhas de captação com entrega automática de PDFs.
          </p>

          <ScreenBlueprint
            route="/admin -> Pessoas & Atendimento"
            title="Usuários & Acessos, Chamados & Links/PDFs de Cadastro"
            subtitle="Controle RBAC com isolamento RLS em todas as tabelas izaque_* do Supabase"
            zones={[
              {
                badge: 'Aba 1',
                where: 'Usuários & Acessos',
                name: 'RBAC, Planos & Inscritos',
                desc: 'Lista usuários do App (izaque_profiles) + fichas simplificadas (/inscricao). Altera papel (user/admin/master), edita perfil, concede/revoga acesso WhatsApp ou exclui cadastro com segurança.',
              },
              {
                badge: 'Aba 2',
                where: 'Chamados & Suporte',
                name: 'Central de Feedbacks',
                desc: 'Visualiza relatos, dúvidas e solicitações enviadas pelos usuários no app, permitindo acompanhamento rápido pela equipe.',
              },
              {
                badge: 'Aba 3',
                where: 'Links & PDFs de Cadastro',
                name: 'Campanhas com Entrega PDF',
                desc: 'Cria links personalizados /cadastro/:slug vinculados a um Grupo de destino, envia e-mail automático com {{nome}}/{{titulo}} + PDF e audita todas as entregas.',
              },
            ]}
          />

          <ParamTable
            rows={[
              {
                param: 'Papel: user',
                values: 'Padrão (Usuário Final)',
                effect: 'Acessa apenas o app e suas próprias sessões, memórias, incômodos e notificações (RLS estrito).',
              },
              {
                param: 'Papel: admin',
                values: 'Gerente / Equipe',
                effect: 'Acessa /admin para acompanhar usuários, memórias, agentes e campanhas operacionais. Todas as telas acessadas e edições são registradas no Cofre de Auditoria do Superadmin.',
              },
              {
                param: 'Papel: master (Superadmin)',
                values: 'edsonmanoel2012@gmail.com',
                effect: 'Controle irrevogável sobre Parâmetros Avançados, WhatsWeb (/whatsapp), eBooks (/ebooks), Grupos, Asaas, papéis de admin e o Cofre Auditoria de Admins (protegido por senha).',
              },
            ]}
          />
        </>
      )}

      {renderSectionWrapper(
        sectionMap['a2-agents-rag'],
        <>
          <p>
            Na aba <strong>Mentores &amp; Estudos</strong>, a criação e a edição de mentores utilizam o mesmo formulário unificado e estruturado (<code>AgentStructuredForm</code>), dividido em <strong>5 seções recolhíveis</strong>, com suporte completo a taxonomias dinâmicas e Base de Conhecimento vetorial (RAG).
          </p>

          <ScreenBlueprint
            route="/admin -> Inteligência & Conteúdo -> Mentores & Estudos"
            title="Formulário Estruturado Unificado (5 Seções) & Base RAG"
            subtitle="Templates rápidos na criação (Pilar ISAAC, Alinhamento, Externo, Em branco) e gestão completa por agente"
            zones={[
              {
                badge: 'Seção 1',
                where: 'Diretrizes Gerais',
                name: '1. Prompt, Temperatura & Identidade',
                desc: 'Nome, Categoria (Pilar/Alinhamento/Externo/Personalizado), Pilar de Referência, Peso, Temperatura (0.40 a 0.90) e Prompt Principal (até 4.000 caracteres).',
              },
              {
                badge: 'Seção 2',
                where: 'Base de Conhecimento',
                name: '2.2 Textos • 2.4 Arquivos • 2.5 Perguntas',
                desc: 'Textos rápidos (até 30× 500c), botão único "Enviar Arquivos" (PDF/TXT/MD/DOCX) + "Colar Texto" para vetorização RAG (pgvector 768d) e até 20 perguntas iniciais clicáveis.',
              },
              {
                badge: 'Seções 3, 4 e 5',
                where: 'Acionamento & Acesso',
                name: 'Gatilhos, Funcionalidades & Escopo',
                desc: '3.1 Palavras-chave (até 20× 50c) + 3.2 Limites/Restrições; 4. Checkboxes (Memória Cruzada, RAG, eBooks, Direcionadas); 5. Disponibilidade por plano ou papel.',
              },
            ]}
          />

          <ParamTable
            rows={[
              {
                param: 'Temperatura 0.40 – 0.50',
                values: 'Rigor Máximo',
                effect: 'Ideal para Pastor João (Bíblico), Finanças, protocolos técnicos de sobriedade e respostas literais.',
              },
              {
                param: 'Temperatura 0.60 – 0.70',
                values: 'Equilíbrio Humanizado',
                effect: 'Recomendada para Isaac Master e mentores de clareza: acolhimento natural com profundidade.',
              },
              {
                param: 'Botão "Enviar Arquivos" / "Colar Texto"',
                values: '.pdf, .txt, .md, .doc, .docx',
                effect: 'Fatia o material em trechos com sobreposição semântica e indexa vetores 768d consultados por izaque_match_agent_knowledge.',
              },
              {
                param: 'Gerenciar Categorias (Taxonomias)',
                values: 'AgentTaxonomyModal',
                effect: 'Permite criar, renomear em cascata ou remover categorias de Textos, Perguntas Iniciais e Restrições em tempo real.',
              },
            ]}
          />
        </>
      )}

      {renderSectionWrapper(
        sectionMap['a3-whatsapp-outreach'],
        <>
          <p>
            A aba <strong>Contatos WhatsApp &amp; Envios</strong> gerencia a agenda sincronizada da Evolution API, o construtor visual de mensagens (com prévia ao vivo em tela de celular), upload dinâmico de Artes Oficiais de Convite e a fila automática de disparos com proteção <strong>Anti-Ban</strong>.
          </p>

          <ScreenBlueprint
            route="/admin -> WhatsApp & Comunicação -> Contatos WhatsApp & Envios"
            title="Painel de Campanhas, Modelos Dinâmicos & Proteção Anti-Ban"
            subtitle="Todas as seções são recolhíveis e suportam alternância entre visualização em Tabela ou Cards"
            zones={[
              {
                badge: 'Modelos & Mídia',
                where: 'Seção de Modelos',
                name: '4 Modelos Padrão + Artes + eBooks',
                desc: 'BR/Internacional (Não Cadastrados × Já Cadastrados), Mensagens Personalizadas, Upload/exclusão de Artes Oficiais (bucket izaque-invite-images) e simulador de celular.',
              },
              {
                badge: 'Blindagem Anti-Ban',
                where: 'Segurança & Cadência',
                name: 'Limites, Cooldown & Coffee-Break',
                desc: 'Modo Restrito (whitelist de números de teste), Limite Diário global/campanha, Teto de 10/hora, Cooldown em horas, atraso aleatório e pausa Coffee-Break.',
              },
              {
                badge: 'Lista Tabela/Cards',
                where: 'Agenda de Contatos',
                name: 'Edição Inline & Filtros Universais',
                desc: 'Alternância entre Tabela (padrão, com edição direta na linha) e Cards; cruza telefone E.164 com izaque_profiles identificando quem já é do App.',
              },
            ]}
          />

          <ParamTable
            rows={[
              {
                param: 'Variáveis & Spintax',
                values: '{saudacao} • {nome} • {contexto} • {A|B}',
                effect: 'Personaliza saudação por horário, usa apenas o 1º nome e sorteia variações de texto por destinatário para evitar hash repetido na Meta.',
              },
              {
                param: 'Modo Blindado 2 Etapas (eBooks)',
                values: 'Etapa 1 Pergunta → Etapa 2 Link + Capa',
                effect: 'Na divulgação de eBooks, envia primeiro convite leve; quando o contato responde ("sim" ou 👍), abre janela bidirecional e entrega capa + link protegido.',
              },
              {
                param: 'Modo Restrito & Whitelist',
                values: 'ON/OFF + telefones liberados',
                effect: 'Quando ligado, bloqueia qualquer envio em massa fora dos números autorizados (ideal para validar modelos antes da abertura geral).',
              },
            ]}
          />
        </>
      )}

      {renderSectionWrapper(
        sectionMap['a4-whatsweb-clone'],
        <>
          <p>
            A página isolada <strong>WhatsWeb ISAAC</strong> (<code>/whatsapp</code> ou botão <em>WhatsWeb Clone SuperAdmin</em>) funciona em tela cheia sincronizada em tempo real com os <strong>5 estilos visuais da plataforma</strong> e conectada à nova instância <strong>Plataforma Isaac</strong> (<code>553171094030</code> / Evolution <code>Suporte Lynx</code>), preservando 100% dos contatos e históricos da instância anterior.
          </p>

          <ScreenBlueprint
            route="https://isaac.lynxems.com.br/whatsapp (Exclusivo Master)"
            title="Estação SuperAdmin WhatsWeb ISAAC (/whatsapp)"
            subtitle="Atendimento híbrido Humano + Orquestrador ISAAC, Grupos, Exportação .VCF e troca de tema sincronizada"
            zones={[
              {
                badge: 'Topbar Esquerda',
                where: 'Lista Lateral',
                name: 'Status, Sincronizar, Exportar .VCF & Temas',
                desc: 'Indica conexão da instância Plataforma Isaac, cria Mensagem Pronta, sincroniza contatos da Evolution, baixa arquivo .vcf dos contatos anteriores (Exportar .VCF) e alterna os 5 temas.',
              },
              {
                badge: '3 Abas & Filtros',
                where: 'Barra de Busca',
                name: 'Conversas • Grupos • Contatos',
                desc: 'Filtra por Todos, Ambos, Humano, ISAAC ou Pausado e por Grupo; preserva conversas ao vivo + conversas históricas gravadas no banco.',
              },
              {
                badge: 'Atendimento Híbrido',
                where: 'Painel Direito',
                name: 'Toggles + Takeover 6h + Mídia',
                desc: 'Liga/desliga Orquestrador ISAAC e Humano por contato; aceita arrastar/soltar Foto, Vídeo, Áudio, Documento/PDF, Nota de Voz e Mensagens Prontas.',
              },
            ]}
          />

          <InfoBox tone="amber" title="Regra Soberana de Atendimento Humano (Silêncio de 6 Horas)">
            Sempre que um operador humano envia mensagem manualmente pelo celular ou pelo WhatsApp Web para um contato (evento <code>fromMe: true</code> sem assinatura de disparo do bot), o Orquestrador ISAAC ativa automaticamente uma trava de silêncio de <strong>6 horas</strong> para aquele contato — não interrompe a conversa, não transcreve áudios nem envia avisos automáticos nesse período (renovando +6h a cada nova mensagem humana), salvo se você ajustar os botões no topo da conversa em <code>/whatsapp</code>.
          </InfoBox>
        </>
      )}

      {renderSectionWrapper(
        sectionMap['a5-groups-emails'],
        <>
          <p>
            Além dos contatos WhatsApp, o Superadmin possui dois módulos de comunicação direta na Plataforma: <strong>Grupos &amp; Disparos</strong> (segmentação N:N) e <strong>Comunicação &amp; E-mails</strong> (campanhas SMTP).
          </p>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-700 space-y-2">
              <strong className="text-xs font-bold text-stone-900 dark:text-stone-100 block">
                1. Grupos &amp; Disparos (Relação N:N + Deduplicação DISTINCT)
              </strong>
              <p className="text-xs text-stone-600 dark:text-slate-300">
                Um usuário pode pertencer a vários grupos simultaneamente (<code>izaque_user_group_members</code>). Ao disparar um comunicado (texto + áudio gravado direto do microfone ou upload <code>.mp3/.wav/.webm</code> salvo no bucket <code>broadcasts</code>), o backend aplica deduplicação <code>DISTINCT</code> para que ninguém receba duas vezes, entregando no Sino In-App e opcionalmente via WhatsApp.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-700 space-y-2">
              <strong className="text-xs font-bold text-stone-900 dark:text-stone-100 block">
                2. Comunicação &amp; E-mails (Broadcast Inteligente)
              </strong>
              <p className="text-xs text-stone-600 dark:text-slate-300">
                Segmenta por <strong>Todos os Usuários</strong>, <strong>Somente Assinantes</strong> ou <strong>Plano Gratuito</strong>. Permite pedir ao Gemini que redija um rascunho humanizado sobre um tema, carregar modelos prontos dos eBooks ISAAC® com capa/CTA, validar com envio de teste e visualizar a prévia HTML antes do disparo real.
              </p>
            </div>
          </div>
        </>
      )}

      {renderSectionWrapper(
        sectionMap['a6-guided-memories-lab'],
        <>
          <p>
            A governança de <strong>Inteligência &amp; Conteúdo</strong> cobre os roteiros guiados pelo administrador, o monitoramento da memória psicológica em <code>pgvector</code> (768 dimensões) e os registros gerenciais do Laboratório do Incômodo Criativo.
          </p>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-700 space-y-2">
              <strong className="text-xs font-bold text-stone-900 dark:text-stone-100 block">
                Conversas Direcionadas Oficiais (Prioridade Máxima)
              </strong>
              <p className="text-xs text-stone-600 dark:text-slate-300">
                Crie jornadas temáticas com título, categoria, mentor recomendado e ordem exata das perguntas (subir/descer). No chat, o agente segue o protocolo de <strong>Ponte Empática</strong>: acolhe a fala do usuário e reconduz com firmeza gentil para a próxima pergunta pendente do roteiro, fechando com um compromisso prático de 24h.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-700 space-y-2">
              <strong className="text-xs font-bold text-stone-900 dark:text-stone-100 block">
                Lembranças RAG (pgvector 768d) &amp; Incômodo Criativo (Admin)
              </strong>
              <p className="text-xs text-stone-600 dark:text-slate-300">
                A aba <em>Lembranças RAG</em> exibe os registros extraídos automaticamente em background nas 4 categorias (<code>bloqueio</code>, <code>crença</code>, <code>padrão</code>, <code>meta</code>) com busca por cosseno via <code>izaque_match_memories</code>. A aba <em>Incômodo Criativo</em> consolida registros e níveis de evolução da base.
              </p>
            </div>
          </div>
        </>
      )}

      {renderSectionWrapper(
        sectionMap['a7-asaas-ebooks-project'],
        <>
          <p>
            As abas de <strong>Financeiro &amp; Operação</strong> dão visão completa sobre assinaturas Asaas, catálogo editorial de eBooks, planejamento da equipe e página institucional do Idealizador.
          </p>

          <ParamTable
            rows={[
              {
                param: 'Planos & Pagamentos Asaas',
                values: 'Grupo isolado "Isaac" • Asaas v3',
                effect: 'Exibe clientes do grupo Isaac (isolado de outros sistemas), receita separada de eBooks vs Plano WhatsApp, cobranças PIX/Cartão/Boleto, status de assinaturas e liberação/revogação manual de WhatsApp no perfil.',
              },
              {
                param: 'eBooks & PDFs (/ebooks)',
                values: 'SuperAdminEbooksPage',
                effect: 'Cadastra e edita livros digitais bilíngues, sobe capa + PDF oficial (até 40 MB), gera versão imprimível com dedicatória nominal dinâmica na margem e audita todos os pedidos pagos.',
              },
              {
                param: 'Gestão do Projeto & Fila Builder',
                values: 'Discussões • Marcos • Diretivas',
                effect: 'Gerencia membros da equipe, metas, tarefas com lembretes e a Fila do Builder (diretivas técnicas com estudo prévio antes de qualquer código).',
              },
              {
                param: 'Idealizador do ISAAC',
                values: 'Thiago Prata (izaque_creator)',
                effect: 'Edita biografia, foto, redes sociais e bloco institucional exibido na Landing Page e páginas públicas.',
              },
            ]}
          />
        </>
      )}

      {renderSectionWrapper(
        sectionMap['a8-advanced-params'],
        <>
          <p>
            A aba <strong>Parâmetros Avançados</strong> (exclusiva Superadmin) está organizada em <strong>layout vertical único com todas as 6 seções recolhíveis e expansíveis</strong>, controlando o comportamento global da plataforma sem necessidade de redeploy.
          </p>

          <ScreenBlueprint
            route="/admin -> Sistema & Ajuda -> Parâmetros Avançados"
            title="As 6 Seções Recolhíveis de Parâmetros Avançados"
            subtitle="Organização vertical limpa com feedback instantâneo de salvamento"
            zones={[
              {
                badge: '1. Padrão Global',
                where: 'Herdado da Conta Master',
                name: 'Estilo Visual + Voz Neural + Acústica',
                desc: 'Sincroniza bidirecionalmente com as preferências da conta Master (edsonmanoel2012@gmail.com): Tema padrão, Motor Gemini/Navegador, Voz Aoede/Charon/etc., Trilha 432Hz e Botão "Ouvir Demonstração".',
              },
              {
                badge: '2. Motor de IA',
                where: 'Gemini ⇄ VPS LynxHub',
                name: 'Chave Mestra + Transbordo + Teste Live',
                desc: 'Alterna entre Google Gemini Cloud, Híbrido Inteligente ou VPS LynxHub (Ollama KVM 8); seleciona modelo ativo, limite simultâneo (até 30), Transbordo anti-fila VPS→Gemini, Contingência Gemini→VPS e testes ao vivo.',
              },
              {
                badge: '3. Evolution API',
                where: 'Instância Plataforma Isaac',
                name: 'Chave Geral WhatsApp + Teste Rápido',
                desc: 'Liga/desliga instantaneamente atendimento WhatsApp + lembrete diário das 09:50 BRT (mantendo sempre respeito ao "parar"/opt-out), mostra status da instância e envia mensagem de teste.',
              },
              {
                badge: '4. Landing Page',
                where: '6 Chaves de Exibição',
                name: 'Ocultar / Exibir Seções da Home',
                desc: 'Controla individualmente: Apresentação do Idealizador, Cartões de Sensações, Proposta & Pilares, Espaço de Confiança, Passo a Passo e Card de Convite Final.',
              },
              {
                badge: '5. Incômodo Criativo',
                where: 'Visibilidade Global',
                name: 'Acesso ao Laboratório na Navbar',
                desc: 'Mostra ou oculta o botão de acesso direto ao Laboratório do Incômodo Criativo na barra superior e menu mobile.',
              },
              {
                badge: '6. Sessão / Cabeçalho',
                where: 'Botões no Chat',
                name: 'Botão Ajustes & Som Ambiente',
                desc: 'Define se os usuários veem o botão de Preferências e o ícone rápido de frequência sonora terapêutica no topo da conversa.',
              },
            ]}
          />
        </>
      )}

      {renderSectionWrapper(
        sectionMap['a9-voice-infra-security'],
        <>
          <p>
            Mecanismos internos de qualidade de voz, arquitetura de produção em Docker monólito na Easypanel e protocolos obrigatórios de segurança operacional.
          </p>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-700 space-y-1.5">
              <strong className="text-xs font-bold text-stone-900 dark:text-stone-100 block">
                1. Voz Natural, Cache SHA-256 &amp; Ducking
              </strong>
              <p className="text-xs text-stone-600 dark:text-slate-300">
                Reticências estratégicas criam pausas respiratórias (~1s). Áudios sintetizados ganham assinatura SHA-256 no bucket público <code>audio_cache</code> para reuso instantâneo com custo zero. Ao falar, a trilha de fundo cai para ~4% (Áudio Ducking).
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-700 space-y-1.5">
              <strong className="text-xs font-bold text-stone-900 dark:text-stone-100 block">
                2. Monólito Docker (Porta 3001)
              </strong>
              <p className="text-xs text-stone-600 dark:text-slate-300">
                <code>Dockerfile</code> multi-estágio compila o frontend React/Vite em <code>dist/</code> e serve frontend + API Node.js unificados na porta <code>3001</code> sob SSL no serviço <code>issac</code> (projeto <code>izaque</code>).
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800/60 space-y-1.5">
              <strong className="text-xs font-bold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>3. Regras Críticas de Segurança</span>
              </strong>
              <ul className="list-disc pl-4 text-xs text-rose-900 dark:text-rose-200 space-y-1">
                <li><strong>NUNCA</strong> reiniciar, editar ou alterar o serviço <code>supabaseisaac</code> na Easypanel.</li>
                <li>Deploys web afetam exclusivamente o serviço <code>issac</code> no projeto <code>izaque</code>.</li>
                <li>Cofre <strong>Auditoria de Admins</strong> (exclusivo Master): trancado por senha criptografada (<code>scrypt</code>), registra telas, funções e diff campo a campo (Antes → Depois).</li>
                <li>Nunca excluir a conta Superadmin <code>edsonmanoel2012@gmail.com</code> nem commitar arquivos <code>.env*</code> ou a pasta de modelos criativos.</li>
              </ul>
            </div>
          </div>

          <div className="space-y-2.5 font-mono text-xs pt-1">
            {[
              { id: 'url-prod', label: '# URL Oficial de Produção', cmd: 'https://isaac.lynxems.com.br' },
              { id: 'url-whatsweb', label: '# WhatsWeb SuperAdmin (/whatsapp)', cmd: 'https://isaac.lynxems.com.br/whatsapp' },
              { id: 'url-ebooks', label: '# Estúdio & Acervo de eBooks', cmd: 'https://isaac.lynxems.com.br/ebooks' },
              { id: 'repo', label: '# Repositório Git (Branch main / revisao-thiago)', cmd: 'https://github.com/lynxemssistema-blip/isaac.git' },
              { id: 'health', label: '# Verificação de Saúde da API em Produção', cmd: 'curl -s https://isaac.lynxems.com.br/api/health' },
            ].map((row) => (
              <div
                key={row.id}
                className="p-3.5 rounded-2xl bg-stone-900 text-stone-100 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="text-stone-400 block text-[10px]">{row.label}</span>
                  <code className="break-all">{row.cmd}</code>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(row.cmd, row.id)}
                  className="p-2 text-stone-400 hover:text-white cursor-pointer shrink-0"
                  title="Copiar comando/URL"
                >
                  {copiedCmd === row.id ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
