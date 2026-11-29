import React, { useState } from 'react';
import {
  User,
  Shield,
  ShieldCheck,
  ArrowRight,
  ArrowDown,
  GitBranch,
  Sparkles,
  CheckCircle2,
  Compass,
  MessageSquare,
  Flame,
  CreditCard,
  Sliders,
  Phone,
  Lock,
  Cpu,
  Layers,
  BookOpen,
} from 'lucide-react';

const FLOWCHART_LEVELS = [
  {
    id: 'user',
    badge: 'Nível 1 • user',
    label: 'Usuário Final',
    title: 'Fluxograma Completo da Jornada do Usuário',
    subtitle: 'Desde o primeiro acesso na Landing Page até conversas contínuas no App e WhatsApp',
    icon: User,
    accentCls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    steps: [
      {
        num: '01',
        stage: 'Entrada & Cadastro',
        node: 'Landing (/) ou Link (/cadastro/:slug)',
        details: 'Visitante conhece a Plataforma ISAAC, cria conta gratuita (AuthModal) ou preenche ficha (/inscricao).',
        decision: 'Se veio por campanha PDF -> recebe o eBook/PDF automático no e-mail + entra no Grupo.',
      },
      {
        num: '02',
        stage: 'Conformidade & Boas-vindas',
        node: 'Termos de Uso + WelcomeOnboarding',
        details: 'Aceita o termo LGPD/sigilo (obrigatório na 1ª entrada) e passa pelos 3 cartões de apresentação.',
        decision: 'Sem aceitar termos não abre o chat de reflexão.',
      },
      {
        num: '03',
        stage: 'Personalização (Perfil + Ajustes)',
        node: 'Meu Perfil & 5 Estilos Visuais',
        details: 'Cadastra Telefone WhatsApp no Perfil, escolhe Nome do Guia, Tema Visual, Som 432 Hz e Voz Imersiva.',
        decision: 'Telefone salvo no Perfil habilita reconhecimento automático no WhatsApp.',
      },
      {
        num: '04',
        stage: 'Escolha da Jornada Diária',
        node: 'Sessão com ISAAC | Direcionadas | Incômodo Criativo',
        details: 'Usa Orquestrador Hermes (auto) ou escolhe mentor; abre sessões por tópico com memória psicológica contínua ou estrutura fatos na Escala de Hawkins.',
        decision: 'Decisão: App Web (100% Gratuito) ou WhatsApp Texto/Áudio (Plano R$ 14,99/mês)?',
      },
      {
        num: '05',
        stage: 'Evolução & Conteúdo Extra',
        node: 'Planos Asaas, eBooks (/biblioteca) & Suporte',
        details: 'Assina WhatsApp (ou envia "parar" p/ opt-out), adquire eBooks bilíngues com dedicatória em PDF ou abre chamado no botão Suporte.',
        decision: 'Conversas no WhatsApp e no App gravam na mesma sessão de izaque_messages.',
      },
    ],
  },
  {
    id: 'admin',
    badge: 'Nível 2 • admin',
    label: 'Administrador',
    title: 'Fluxograma Operacional do Administrador',
    subtitle: 'Fluxo de trabalho diário em /admin com auditoria automática de telas e alterações',
    icon: Shield,
    accentCls: 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300',
    steps: [
      {
        num: '01',
        stage: 'Acesso Monitorado (/admin)',
        node: 'Login Admin + Telemetria Automática',
        details: 'Middleware requireAdmin libera acesso às abas operacionais e registra telas, consultas e alterações (Antes → Depois) para governança Master.',
        decision: 'Abas exclusivas Master (Parâmetros Avançados, /whatsapp, /ebooks, Auditoria) ficam ocultas.',
      },
      {
        num: '02',
        stage: 'Pessoas & Captação',
        node: 'Usuários, Chamados & Campanhas PDF',
        details: 'Acompanha base de usuários/inscritos, responde chamados de suporte e cria links /cadastro/:slug com envio automático de PDF.',
        decision: 'Pode editar fichas e organizar vínculos sem apagar conta Master.',
      },
      {
        num: '03',
        stage: 'Inteligência & Metodologia',
        node: 'Mentores 5 Seções + RAG + Direcionadas',
        details: 'Cria/ajusta mentores no formulário estruturado, sobe PDFs/TXTs para base vetorial (RAG) e ordena perguntas das Conversas Direcionadas.',
        decision: 'Ajusta Temperatura (0.40 rigor vs 0.65 humano) e palavras-chave de ativação.',
      },
      {
        num: '04',
        stage: 'Comunicação Multi-Canal',
        node: 'WhatsApp Envios • Grupos N:N • E-mails',
        details: 'Sincroniza agenda, valida modelos com Spintax e trava Anti-Ban, envia comunicados em áudio nos Grupos e e-mails segmentados com rascunho IA.',
        decision: 'Em modo restrito, testa primeiro apenas com telefones da whitelist.',
      },
      {
        num: '05',
        stage: 'Acompanhamento de Efeitos',
        node: 'Memórias RAG, Incômodo Criativo & Projeto',
        details: 'Revisa memórias extraídas (bloqueio, crença, padrão, meta), evoluções do Incômodo Criativo e tarefas/marcos em Gestão do Projeto.',
        decision: 'Demandas de código entram na Fila do Builder para aprovação antes de editar código.',
      },
    ],
  },
  {
    id: 'master',
    badge: 'Nível 3 • master',
    label: 'Superadmin Master',
    title: 'Fluxograma de Governança Total do SuperAdmin',
    subtitle: 'Controle integral sobre IA Híbrida, WhatsWeb, eBooks, Asaas, Auditoria com Senha e Produção',
    icon: ShieldCheck,
    accentCls: 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    steps: [
      {
        num: '01',
        stage: 'Padrão Global Mestre',
        node: 'Parâmetros Avançados -> Conta Master',
        details: 'Define Estilo Visual oficial, Voz Neural Gemini, taxa/tom acústico e visibilidade dos 6 blocos da Landing + botões de sessão para todo o app.',
        decision: 'Mudanças refletem em tempo real sem precisar reiniciar servidor.',
      },
      {
        num: '02',
        stage: 'Chave Mestra de IA & Evolução',
        node: 'Gemini Cloud ⇄ Híbrido ⇄ VPS Ollama',
        details: 'Escolhe motor ativo, configura Transbordo anti-fila VPS→Gemini e Contingência Gemini→VPS, executa Teste Live e liga/desliga Evolution API (09:50 BRT).',
        decision: 'Garante disponibilidade 24h mesmo em pico ou oscilação de cota 429.',
      },
      {
        num: '03',
        stage: 'Canais Restritos Master',
        node: 'WhatsWeb (/whatsapp) & Estúdio (/ebooks)',
        details: 'Opera atendimento híbrido humano/ISAAC com trava Takeover de 6h, exporta .VCF dos contatos anteriores e gerencia catálogo/PDFs/dedicatórias de eBooks.',
        decision: 'Controle fino por contato: Ambos | Só ISAAC | Só Humano | Pausar Tudo.',
      },
      {
        num: '04',
        stage: 'Financeiro & Auditoria Privada',
        node: 'Asaas Grupo "Isaac" + Cofre Auditoria',
        details: 'Audita assinaturas, libera/revoga acesso manual WhatsApp sem cobrança e desbloqueia o Cofre de Auditoria com senha criptografada (scrypt).',
        decision: 'Inspeciona tela por tela e valor Antes → Depois de cada admin, com exportação CSV.',
      },
      {
        num: '05',
        stage: 'Governança & Deploy Seguro',
        node: 'Fila do Builder + Easypanel (izaque/issac)',
        details: 'Estuda diretivas antes de aprovar código, publica apenas o serviço issac (nunca supabaseisaac) e valida saúde/webhooks ao vivo.',
        decision: 'Proteção absoluta da conta Master, .env* e integridade dos dados.',
      },
    ],
  },
];

const MINDMAP_PROFILES = [
  {
    id: 'user_tips',
    tabLabel: 'Dicas para Usuários',
    centerTitle: 'Experiência Máxima do Usuário',
    centerSub: 'Como extrair 100% da escuta, voz, laboratório e organização',
    icon: Sparkles,
    branches: [
      {
        title: 'Conversas & Memória',
        icon: MessageSquare,
        color: 'border-emerald-500/40 bg-emerald-500/10',
        badgeCls: 'text-emerald-700 dark:text-emerald-300',
        tips: [
          'Crie uma sessão por assunto na gaveta lateral (ex.: "Decisão Profissional", "Ansiedade"): os mentores mantêm a memória unificada entre todas.',
          'Deixe o modo Automático (auto) para que Hermes roteie ao especialista certo, ou fixe Renato/Pastor João/Dr. Marcus quando quiser foco específico.',
          'Em temas estruturados, abra Conversas Direcionadas e toque nos botões de perguntas acima do campo.',
        ],
      },
      {
        title: 'Voz, Foco & Ergonomia',
        icon: Compass,
        color: 'border-sky-500/40 bg-sky-500/10',
        badgeCls: 'text-sky-700 dark:text-sky-300',
        tips: [
          'Arraste a alça ou a borda inferior das caixas de texto: o app memoriza o tamanho escolhido para quando você voltar.',
          'Ligue 432 Hz + Voz Imersiva nos Ajustes para sessões guiadas de olhos fechados (Áudio Ducking baixa a música ao falar).',
          'Troque entre os 5 Estilos Visuais (incluindo o tema claro Verde ISAAC Clássico) conforme sua preferência de leitura.',
        ],
      },
      {
        title: 'Incômodo Criativo',
        icon: Flame,
        color: 'border-rose-500/40 bg-rose-500/10',
        badgeCls: 'text-rose-700 dark:text-rose-300',
        tips: [
          'Se estiver difícil estruturar escrevendo, comece pela "Jornada Guiada por Conversa" usando o microfone.',
          'Diferencie Fato (o que aconteceu de concreto) de Interpretação usando o botão de Análise Socrática.',
          'Sempre finalize com uma Micro-ação realizável em 24 horas para sair dos níveis reativos rumo ao Portal da Coragem.',
        ],
      },
      {
        title: 'WhatsApp & eBooks',
        icon: CreditCard,
        color: 'border-amber-500/40 bg-amber-500/10',
        badgeCls: 'text-amber-800 dark:text-amber-300',
        tips: [
          'Cadastre seu telefone com DDI + DDD em "Meu Perfil" para ser reconhecido no WhatsApp oficial (553171094030).',
          'No Plano Pago WhatsApp, mande áudio no WhatsApp que o ISAAC responde com voz neural na mesma conversa do App.',
          'Ao adquirir eBooks em /biblioteca, preencha o nome desejado para imprimir a dedicatória nominal nas páginas do PDF.',
        ],
      },
    ],
  },
  {
    id: 'admin_tips',
    tabLabel: 'Dicas para Admins',
    centerTitle: 'Operação Eficiente do Admin',
    centerSub: 'Boas práticas em Mentores, WhatsApp Anti-Ban, Grupos e Campanhas',
    icon: Sliders,
    branches: [
      {
        title: 'Mentores & RAG de Alta Precisão',
        icon: BookOpen,
        color: 'border-teal-500/40 bg-teal-500/10',
        badgeCls: 'text-teal-700 dark:text-teal-300',
        tips: [
          'Use temperatura 0.40–0.50 em agentes doutrinários/técnicos e 0.60–0.70 em mentores de acolhimento.',
          'Coloque termos essenciais curtos na seção "2.2 Textos" e livros/apostilas completos em "2.1 Enviar Arquivos".',
          'Defina "3.2 Limites e Restrições" claros (ex.: nunca dar diagnóstico médico) e palavras-chave reais em 3.1.',
        ],
      },
      {
        title: 'Campanhas WhatsApp Anti-Ban',
        icon: Phone,
        color: 'border-emerald-500/40 bg-emerald-500/10',
        badgeCls: 'text-emerald-700 dark:text-emerald-300',
        tips: [
          'Antes de abrir disparo geral, teste sempre com "Modo Restrito" ligado enviando para seu próprio número.',
          'Use variáveis {saudacao}, {nome} e Spintax {opção A|opção B} para cada contato receber redação única.',
          'Para divulgação de eBooks pagos, prefira o Modo Blindado 2 Etapas (envia capa+link só após resposta).',
        ],
      },
      {
        title: 'Grupos, E-mails & Roteiros',
        icon: Layers,
        color: 'border-indigo-500/40 bg-indigo-500/10',
        badgeCls: 'text-indigo-700 dark:text-indigo-300',
        tips: [
          'Um mesmo usuário pode estar em vários grupos sem risco: os disparos fazem deduplicação DISTINCT automática.',
          'Em E-mails em Massa, gere rascunho com IA, use os presets com capa do acervo e envie um e-mail teste antes.',
          'Nas Conversas Direcionadas, ordene 4 a 7 perguntas progressivas — nunca despeje questionários longos.',
        ],
      },
      {
        title: 'Ergonomia & Organização',
        icon: CheckCircle2,
        color: 'border-violet-500/40 bg-violet-500/10',
        badgeCls: 'text-violet-700 dark:text-violet-300',
        tips: [
          'Alterne entre Tabela (edição inline rápida) e Cards conforme a tarefa na aba Contatos WhatsApp.',
          'Redimensione caixas de Prompt, Modelos ou E-mails pelo canto inferior direito: o tamanho fica salvo.',
          'Recolha o menu lateral esquerdo pelo ícone de painel quando precisar de tela larga no editor de agentes.',
        ],
      },
    ],
  },
  {
    id: 'master_tips',
    tabLabel: 'Dicas SuperAdmin',
    centerTitle: 'Governança & Segurança Master',
    centerSub: 'Motor de IA, WhatsWeb, Auditoria Forense e Proteção de Infraestrutura',
    icon: ShieldCheck,
    branches: [
      {
        title: 'Motor de IA & Economia',
        icon: Cpu,
        color: 'border-amber-500/40 bg-amber-500/10',
        badgeCls: 'text-amber-800 dark:text-amber-300',
        tips: [
          'Use "Híbrido Inteligente" com Transbordo VPS→Gemini e Contingência Gemini→VPS para ter baixo custo sem fila.',
          'Após trocar modelo na VPS Ollama (KVM 8), rode "Testar VPS" e "Testar Gemini" em tempo real antes de sair.',
          'O Padrão Global na aba Parâmetros Avançados reflete sua conta Master para todos os novos usuários.',
        ],
      },
      {
        title: 'WhatsWeb (/whatsapp) & Instância',
        icon: Phone,
        color: 'border-green-500/40 bg-green-500/10',
        badgeCls: 'text-green-700 dark:text-green-300',
        tips: [
          'Na nova instância Plataforma Isaac (553171094030), use "Exportar .VCF" para importar contatos antigos no aparelho.',
          'Precisa assumir uma conversa delicada? Desligue "Orquestrador ISAAC" no topo do chat ou mande msg pelo celular (pausa 6h).',
          'Use o ícone de Paleta no topo do WhatsWeb para testar rapidamente o visual em todos os 5 temas.',
        ],
      },
      {
        title: 'Auditoria Forense de Admins',
        icon: Lock,
        color: 'border-rose-500/40 bg-rose-500/10',
        badgeCls: 'text-rose-700 dark:text-rose-300',
        tips: [
          'Use a aba exclusiva "Auditoria de Admins" (protegida por senha no cofre) para checar exatamente o que admins viram e alteraram.',
          'Expanda qualquer evento de criação/edição/exclusão para inspecionar a tabela "Antes → Depois" campo a campo.',
          'Exporte relatórios CSV filtrados por administrador, tela ou período e clique em "Trancar Cofre" ao terminar.',
        ],
      },
      {
        title: 'Regras de Ouro de Produção',
        icon: Shield,
        color: 'border-slate-500/40 bg-slate-500/10',
        badgeCls: 'text-stone-700 dark:text-slate-300',
        tips: [
          'Nunca edite, altere ou reinicie o serviço supabaseisaac na Easypanel; deploys afetam apenas izaque/issac.',
          'Mantenha a conta edsonmanoel2012@gmail.com intocada e nunca versione .env* ou pastas de criativos no Git.',
          'Use a Fila do Builder (/admin -> Gestão do Projeto) para estudar prós, contras e dificuldade antes de aprovar mudanças.',
        ],
      },
    ],
  },
];

export function UserLevelFlowcharts() {
  const [activeLevel, setActiveLevel] = useState('user');
  const current = FLOWCHART_LEVELS.find((l) => l.id === activeLevel) || FLOWCHART_LEVELS[0];
  const HeaderIcon = current.icon;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {FLOWCHART_LEVELS.map((lvl) => {
          const Icon = lvl.icon;
          const active = lvl.id === activeLevel;
          return (
            <button
              key={lvl.id}
              type="button"
              onClick={() => setActiveLevel(lvl.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition border ${
                active
                  ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                  : 'bg-stone-50 dark:bg-slate-900 text-stone-700 dark:text-slate-300 border-stone-200 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>
                {lvl.label} ({lvl.id})
              </span>
            </button>
          );
        })}
      </div>

      <div className="p-4 sm:p-5 rounded-2xl bg-stone-50 dark:bg-slate-900/80 border border-stone-200 dark:border-slate-700 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${current.accentCls}`}>
              <HeaderIcon className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-serif font-bold text-stone-900 dark:text-stone-50">
                {current.title}
              </div>
              <div className="text-[11px] text-stone-500 dark:text-slate-400">{current.subtitle}</div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200">
            {current.badge}
          </span>
        </div>

        {/* FLUXO SEQUENCIAL COM CONECTORES VISUAIS */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 items-stretch">
          {current.steps.map((st, idx) => (
            <div key={st.num} className="flex flex-col lg:flex-row items-stretch gap-2">
              <div className="flex-1 p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 flex flex-col justify-between gap-2.5 shadow-xs">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-teal-700 text-white text-[10px] font-mono font-bold">
                      ETAPA {st.num}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 truncate">
                      {st.stage}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-stone-900 dark:text-stone-50 leading-snug">
                    {st.node}
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-slate-300 leading-relaxed">
                    {st.details}
                  </p>
                </div>

                <div className="p-2 rounded-xl bg-stone-50 dark:bg-slate-900/90 border border-dashed border-stone-300 dark:border-slate-600 text-[10.5px] text-stone-700 dark:text-slate-300 flex items-start gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>{st.decision}</span>
                </div>
              </div>

              {idx < current.steps.length - 1 && (
                <div className="flex items-center justify-center text-stone-400 dark:text-slate-500 py-1 lg:py-0 shrink-0">
                  <ArrowDown className="w-4 h-4 lg:hidden" />
                  <ArrowRight className="w-4 h-4 hidden lg:block" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function UsageTipsMindMaps() {
  const [activeMap, setActiveMap] = useState('user_tips');
  const current = MINDMAP_PROFILES.find((m) => m.id === activeMap) || MINDMAP_PROFILES[0];
  const CenterIcon = current.icon;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {MINDMAP_PROFILES.map((m) => {
          const Icon = m.icon;
          const active = m.id === activeMap;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveMap(m.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition border ${
                active
                  ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                  : 'bg-stone-50 dark:bg-slate-900 text-stone-700 dark:text-slate-300 border-stone-200 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{m.tabLabel}</span>
            </button>
          );
        })}
      </div>

      <div className="p-4 sm:p-5 rounded-2xl bg-stone-50 dark:bg-slate-900/80 border border-stone-200 dark:border-slate-700 space-y-4">
        {/* NO CENTRAL DO MAPA MENTAL */}
        <div className="flex justify-center">
          <div className="px-6 py-4 rounded-3xl bg-white dark:bg-slate-800 border-2 border-emerald-500/60 shadow-sm text-center max-w-md space-y-1">
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
              <CenterIcon className="w-5 h-5" />
            </div>
            <div className="text-sm font-serif font-bold text-stone-900 dark:text-stone-50">
              {current.centerTitle}
            </div>
            <div className="text-[11px] text-stone-500 dark:text-slate-400">{current.centerSub}</div>
          </div>
        </div>

        {/* CONECTOR RADIAL */}
        <div className="hidden sm:flex justify-center">
          <div className="w-3/4 h-4 border-t-2 border-x-2 border-stone-300 dark:border-slate-600 rounded-t-xl" />
        </div>

        {/* 4 RAMOS DO MAPA MENTAL */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {current.branches.map((branch, bIdx) => {
            const BranchIcon = branch.icon;
            return (
              <div
                key={branch.title}
                className={`p-4 rounded-2xl border space-y-2.5 bg-white dark:bg-slate-800 ${branch.color.split(' ')[0]}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className={`w-7 h-7 rounded-xl flex items-center justify-center ${branch.color}`}>
                      <BranchIcon className={`w-4 h-4 ${branch.badgeCls}`} />
                    </div>
                    <h4 className="text-xs sm:text-sm font-serif font-bold text-stone-900 dark:text-stone-50">
                      Ramo {bIdx + 1}: {branch.title}
                    </h4>
                  </div>
                </div>

                <ul className="space-y-1.5">
                  {branch.tips.map((tip, tIdx) => (
                    <li
                      key={tIdx}
                      className="p-2.5 rounded-xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200/80 dark:border-slate-700 text-[11.5px] text-stone-700 dark:text-slate-300 leading-relaxed flex items-start gap-2"
                    >
                      <span className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0">
                        •
                      </span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
