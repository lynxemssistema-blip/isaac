import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  Unlock,
  ShieldCheck,
  Eye,
  EyeOff,
  Search,
  RefreshCw,
  Download,
  KeyRound,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Users,
  Activity,
  Monitor,
  Edit3,
  Clock,
  Globe,
  X,
} from 'lucide-react';
import {
  unlockSuperAdminAuditVaultApi,
  fetchSuperAdminAuditLogsApi,
  downloadSuperAdminAuditCsvApi,
  changeSuperAdminAuditPasswordApi,
} from '../services/adminAuditApi';
import { formatBrazilDateTime } from '../utils/dateTimeBrazil';

const VAULT_STORAGE_KEY = '__isaac_audit_vault_token';

const ACTION_BADGE_MAP = {
  CREATE: { label: 'CRIAR', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  UPDATE: { label: 'EDITAR', cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30' },
  DELETE: { label: 'EXCLUIR', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' },
  SEND: { label: 'ENVIAR', cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30' },
  UPLOAD: { label: 'UPLOAD', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
  NAVIGATION: { label: 'TELA', cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30' },
  UI_ACTION: { label: 'AÇÃO UI', cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30' },
  READ: { label: 'CONSULTA', cls: 'bg-stone-500/15 text-stone-700 dark:text-slate-300 border-stone-500/30' },
};

function formatAuditValue(val) {
  if (val === null || val === undefined) return '— (vazio)';
  if (typeof val === 'boolean') return val ? 'Sim (true)' : 'Não (false)';
  if (typeof val === 'string') return val === '' ? '"" (vazio)' : val;
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

export default function SuperAdminAuditLogs() {
  const [vaultToken, setVaultToken] = useState(() => {
    try {
      return sessionStorage.getItem(VAULT_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  // Dados carregados quando desbloqueado
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({ total: 0, mutations: 0, navigations: 0, reads: 0, uniqueAdmins: 0 });
  const [facets, setFacets] = useState({ admins: [], modules: [] });

  // Filtros
  const [roleFilter, setRoleFilter] = useState('admin'); // 'admin' | 'all' | 'master'
  const [actorEmail, setActorEmail] = useState('all');
  const [screenModule, setScreenModule] = useState('all');
  const [actionType, setActionType] = useState('all');
  const [period, setPeriod] = useState('30d');
  const [search, setSearch] = useState('');

  const [expandedRowId, setExpandedRowId] = useState(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Modal trocar senha
  const [showChangePwdModal, setShowChangePwdModal] = useState(false);
  const [curPwd, setCurPwd] = useState('');
  const [nextPwd, setNextPwd] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdFeedback, setPwdFeedback] = useState('');

  const lockVault = useCallback((reasonMsg = '') => {
    try {
      sessionStorage.removeItem(VAULT_STORAGE_KEY);
    } catch {}
    setVaultToken('');
    setLogs([]);
    if (reasonMsg) setUnlockError(reasonMsg);
  }, []);

  const loadLogs = useCallback(async () => {
    if (!vaultToken) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await fetchSuperAdminAuditLogsApi(vaultToken, {
        roleFilter,
        actorEmail,
        screenModule,
        actionType,
        search,
        period,
        limit: 250,
      });
      setLogs(data.logs || []);
      setSummary(data.summary || { total: 0, mutations: 0, navigations: 0, reads: 0, uniqueAdmins: 0 });
      setFacets(data.filters || { admins: [], modules: [] });
    } catch (err) {
      if (err.status === 401 || err.status === 403 || err.vaultLocked) {
        lockVault(err.message || 'Sessão do cofre expirada. Informe a senha novamente.');
      } else {
        setErrorMsg(err.message || 'Erro ao carregar registros.');
      }
    } finally {
      setLoading(false);
    }
  }, [vaultToken, roleFilter, actorEmail, screenModule, actionType, search, period, lockVault]);

  useEffect(() => {
    if (vaultToken) {
      loadLogs();
    }
  }, [vaultToken, loadLogs]);

  const handleUnlock = async (e) => {
    e.preventDefault();
    if (!passwordInput.trim() || unlocking) return;
    setUnlocking(true);
    setUnlockError('');
    try {
      const res = await unlockSuperAdminAuditVaultApi(passwordInput);
      try {
        sessionStorage.setItem(VAULT_STORAGE_KEY, res.token);
      } catch {}
      setVaultToken(res.token);
      setPasswordInput('');
    } catch (err) {
      setUnlockError(err.message || 'Senha incorreta.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleExportCsv = async () => {
    if (!vaultToken || exportingCsv) return;
    setExportingCsv(true);
    try {
      await downloadSuperAdminAuditCsvApi(vaultToken, {
        roleFilter,
        actorEmail,
        screenModule,
        actionType,
        search,
        period,
      });
    } catch (err) {
      if (err.vaultLocked || err.status === 401) {
        lockVault(err.message);
      } else {
        setErrorMsg(err.message || 'Falha ao baixar CSV.');
      }
    } finally {
      setExportingCsv(false);
    }
  };

  const handleChangeVaultPassword = async (e) => {
    e.preventDefault();
    if (savingPwd) return;
    setSavingPwd(true);
    setPwdFeedback('');
    try {
      await changeSuperAdminAuditPasswordApi(vaultToken, {
        currentPassword: curPwd,
        newPassword: nextPwd,
      });
      setPwdFeedback('Senha do cofre atualizada com sucesso!');
      setCurPwd('');
      setNextPwd('');
      setTimeout(() => {
        setShowChangePwdModal(false);
        setPwdFeedback('');
      }, 1500);
    } catch (err) {
      setPwdFeedback(err.message || 'Erro ao alterar senha.');
    } finally {
      setSavingPwd(false);
    }
  };

  // =========================================================================
  // TELA DE COFRE TRANCADO (SENHA OBRIGATORIA PARA O SUPERADMIN)
  // =========================================================================
  if (!vaultToken) {
    return (
      <div className="py-10 flex items-center justify-center animate-fadeIn">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-md p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 shadow-xl space-y-5"
        >
          <div className="text-center space-y-2.5">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wider">
              <ShieldCheck className="w-3 h-3" />
              <span>Cofre Restrito SuperAdmin</span>
            </div>
            <h2 className="text-xl font-serif font-semibold text-stone-900 dark:text-stone-50">
              Auditoria Completa de Administradores
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400 leading-relaxed">
              Registra telas visitadas, funções acionadas e detalhes campo a campo (Antes → Depois) de tudo o que administradores fazem na plataforma. Digite a senha do cofre para visualizar.
            </p>
          </div>

          {unlockError && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{unlockError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-stone-700 dark:text-slate-300">
              Senha de Acesso ao Cofre
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoFocus
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Digite a senha do cofre..."
                className="w-full pl-10 pr-10 py-3 rounded-2xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-sm text-stone-900 dark:text-stone-100 outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={unlocking || !passwordInput.trim()}
            className="w-full py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 transition"
          >
            {unlocking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
            <span>{unlocking ? 'Verificando...' : 'Desbloquear Cofre de Auditoria'}</span>
          </button>
        </form>
      </div>
    );
  }

  // =========================================================================
  // PAINEL DESBLOQUEADO DE AUDITORIA FORENSE
  // =========================================================================
  return (
    <div className="space-y-5 animate-fadeIn pb-10">
      {/* CABEÇALHO DO COFRE */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
            <Unlock className="w-3 h-3" />
            <span>Cofre SuperAdmin Desbloqueado</span>
          </div>
          <h2 className="text-xl font-serif font-semibold text-stone-900 dark:text-stone-50">
            Registro Forense de Atividades dos Administradores
          </h2>
          <p className="text-xs text-stone-500 dark:text-slate-400">
            Histórico detalhado de telas abertas, funções utilizadas e valores alterados (Antes → Depois).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadLogs}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-200 dark:hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exportingCsv || logs.length === 0}
            className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-200 dark:hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowChangePwdModal(true)}
            className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:bg-stone-200 dark:hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Alterar Senha</span>
          </button>
          <button
            type="button"
            onClick={() => lockVault()}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Trancar Cofre</span>
          </button>
        </div>
      </div>

      {/* KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total de Eventos', value: summary.total, icon: Activity, cls: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Alterações & Envios', value: summary.mutations, icon: Edit3, cls: 'text-amber-600 dark:text-amber-400' },
          { label: 'Telas Visitadas', value: summary.navigations, icon: Monitor, cls: 'text-violet-600 dark:text-violet-400' },
          { label: 'Contas Monitoradas', value: summary.uniqueAdmins, icon: Users, cls: 'text-sky-600 dark:text-sky-400' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 flex items-center justify-between gap-2 shadow-xs"
            >
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  {kpi.label}
                </div>
                <div className="text-2xl font-serif font-bold text-stone-900 dark:text-stone-50 mt-0.5">
                  {kpi.value}
                </div>
              </div>
              <Icon className={`w-6 h-6 shrink-0 ${kpi.cls}`} />
            </div>
          );
        })}
      </div>

      {/* BARRA DE FILTROS */}
      <div className="p-4 rounded-3xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 space-y-3 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-800 dark:text-stone-100 outline-none"
          >
            <option value="admin">Somente Admins (role=admin)</option>
            <option value="all">Todos (Admins + Master)</option>
            <option value="master">Somente SuperAdmin (master)</option>
          </select>

          <select
            value={actorEmail}
            onChange={(e) => setActorEmail(e.target.value)}
            className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none"
          >
            <option value="all">Todos os E-mails</option>
            {facets.admins.map((em) => (
              <option key={em} value={em}>
                {em}
              </option>
            ))}
          </select>

          <select
            value={screenModule}
            onChange={(e) => setScreenModule(e.target.value)}
            className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none"
          >
            <option value="all">Todas as Telas / Módulos</option>
            {facets.modules.map((mod) => (
              <option key={mod} value={mod}>
                {mod}
              </option>
            ))}
          </select>

          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value)}
            className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none"
          >
            <option value="all">Todas as Ações</option>
            <option value="MUTATIONS">Alterações, Envios &amp; Uploads</option>
            <option value="NAVIGATIONS">Telas Visitadas (Navegação)</option>
            <option value="CREATE">Criar</option>
            <option value="UPDATE">Editar</option>
            <option value="DELETE">Excluir</option>
            <option value="SEND">Enviar / Disparar</option>
            <option value="READ">Consultas (GET)</option>
          </select>

          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none"
          >
            <option value="today">Últimas 24 horas</option>
            <option value="7d">Últimos 7 dias</option>
            <option value="30d">Últimos 30 dias</option>
            <option value="all">Todo o Histórico</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar resumo, campo, rota..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* LISTA FORENSE DE EVENTOS */}
      <div className="space-y-2.5">
        {loading && logs.length === 0 ? (
          <div className="p-10 rounded-3xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-center text-xs text-stone-500">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
            Carregando trilha de auditoria...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-10 rounded-3xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-center text-xs text-stone-500 dark:text-slate-400 space-y-1">
            <div className="font-semibold text-stone-700 dark:text-stone-200">
              Nenhum evento encontrado neste filtro.
            </div>
            <div>
              Assim que um usuário com papel <code>admin</code> navegar ou alterar qualquer tela, cada ação aparecerá aqui. Você também pode alternar o filtro para &ldquo;Todos (Admins + Master)&rdquo; para ver os testes recentes.
            </div>
          </div>
        ) : (
          logs.map((row) => {
            const isExpanded = expandedRowId === row.id;
            const badge = ACTION_BADGE_MAP[row.actionType] || ACTION_BADGE_MAP.READ;
            const hasDiff = Array.isArray(row.changes) && row.changes.length > 0;

            return (
              <div
                key={row.id || `${row.createdAt}-${row.httpPath}`}
                className="rounded-2xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 overflow-hidden shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => setExpandedRowId(isExpanded ? null : row.id)}
                  className="w-full p-4 text-left hover:bg-stone-50 dark:hover:bg-slate-700/40 transition flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-stone-100 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200">
                        {row.screenModule}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          row.actorRole === 'master'
                            ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                            : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        {row.actorRole}
                      </span>
                      {hasDiff && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          {row.changes.length} campo(s) alterado(s)
                        </span>
                      )}
                    </div>

                    <div className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100">
                      {row.actionSummary}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500 dark:text-slate-400">
                      <span>
                        <strong>{row.actorName || row.actorEmail || 'Admin'}</strong> ({row.actorEmail})
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {row.createdAt ? formatBrazilDateTime(row.createdAt) : '—'}
                      </span>
                      {row.httpPath && (
                        <code className="text-[10.5px] font-mono opacity-85">
                          {row.httpMethod} {row.httpPath}
                        </code>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                    {row.statusCode && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          row.statusCode < 400
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        HTTP {row.statusCode}
                      </span>
                    )}
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-stone-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-stone-400" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="p-4 pt-3 border-t border-stone-100 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-900/60 space-y-3 text-xs">
                    {/* METADADOS TECNICOS */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700">
                        <span className="text-stone-400 block text-[10px]">Recurso / ID</span>
                        <span className="font-mono font-semibold text-stone-800 dark:text-stone-200">
                          {row.resourceType || '—'} {row.resourceId ? `(${row.resourceId})` : ''}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700">
                        <span className="text-stone-400 block text-[10px]">Endereço IP</span>
                        <span className="font-mono font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1">
                          <Globe className="w-3 h-3 opacity-60" />
                          {row.ipAddress || '—'}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700">
                        <span className="text-stone-400 block text-[10px]">Duração</span>
                        <span className="font-mono font-semibold text-stone-800 dark:text-stone-200">
                          {row.durationMs !== null && row.durationMs !== undefined ? `${row.durationMs} ms` : 'UI'}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700">
                        <span className="text-stone-400 block text-[10px]">Navegador / Dispositivo</span>
                        <span className="truncate block font-medium text-stone-700 dark:text-slate-300" title={row.userAgent}>
                          {row.userAgent || '—'}
                        </span>
                      </div>
                    </div>

                    {/* TABELA CAMPO A CAMPO (ANTES -> DEPOIS) */}
                    {hasDiff && (
                      <div className="overflow-x-auto rounded-2xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="border-b border-stone-200 dark:border-slate-700 bg-stone-100/70 dark:bg-slate-900/80 text-[10px] uppercase tracking-wider text-stone-500 dark:text-slate-400">
                              <th className="py-2 px-3">Campo Alterado</th>
                              <th className="py-2 px-3">Valor Anterior (Antes)</th>
                              <th className="py-2 px-3">Novo Valor (Depois)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-100 dark:divide-slate-700">
                            {row.changes.map((ch, idx) => (
                              <tr key={idx} className="align-top">
                                <td className="py-2 px-3 font-mono font-bold text-stone-900 dark:text-stone-100 whitespace-nowrap">
                                  {ch.field}
                                </td>
                                <td className="py-2 px-3 font-mono text-rose-700 dark:text-rose-300 whitespace-pre-wrap break-all max-w-xs">
                                  {formatAuditValue(ch.before)}
                                </td>
                                <td className="py-2 px-3 font-mono text-emerald-700 dark:text-emerald-300 whitespace-pre-wrap break-all max-w-xs">
                                  {formatAuditValue(ch.after)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* PAYLOAD / METADADOS */}
                    {(row.afterPayload || Object.keys(row.metadata || {}).length > 0) && (
                      <details className="rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3">
                        <summary className="cursor-pointer font-semibold text-stone-700 dark:text-slate-200">
                          Ver JSON completo sanitizado (Payload / Metadados)
                        </summary>
                        <pre className="mt-2 p-2.5 rounded-lg bg-stone-900 text-stone-100 text-[10.5px] overflow-x-auto max-h-60">
                          {JSON.stringify(
                            {
                              payloadEnviado: row.afterPayload,
                              metadata: row.metadata,
                              snapshotAnterior: row.beforeSnapshot,
                            },
                            null,
                            2
                          )}
                        </pre>
                      </details>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* MODAL ALTERAR SENHA DO COFRE */}
      {showChangePwdModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleChangeVaultPassword}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-serif font-bold text-stone-900 dark:text-stone-50">
                Alterar Senha do Cofre de Auditoria
              </h3>
              <button type="button" onClick={() => setShowChangePwdModal(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-stone-400" />
              </button>
            </div>
            {pwdFeedback && (
              <div className="p-2.5 rounded-xl bg-stone-100 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs flex items-center gap-2 text-stone-800 dark:text-stone-100">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>{pwdFeedback}</span>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1 text-stone-700 dark:text-slate-300">
                Senha Atual
              </label>
              <input
                type="password"
                required
                value={curPwd}
                onChange={(e) => setCurPwd(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1 text-stone-700 dark:text-slate-300">
                Nova Senha (mínimo 8 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={nextPwd}
                onChange={(e) => setNextPwd(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowChangePwdModal(false)}
                className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-slate-700 text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingPwd}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
              >
                {savingPwd ? 'Salvando...' : 'Salvar Nova Senha'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
