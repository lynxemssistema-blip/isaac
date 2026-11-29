import { authFetch, BACKEND_URL } from './authFetch';

let lastTelemetryKey = '';
let lastTelemetryAt = 0;

/**
 * Envia telemetria silenciosa de telas e acoes UI de usuarios admin/master.
 * Nunca exibe erro nem bloqueia navegacao.
 */
export function sendAdminAuditTelemetry({
  screenModule,
  screenName,
  actionType = 'NAVIGATION',
  actionSummary,
  routePath,
  metadata = {},
}) {
  try {
    const key = `${actionType}|${screenModule}|${screenName}|${routePath || ''}|${actionSummary || ''}`;
    const now = Date.now();
    if (key === lastTelemetryKey && now - lastTelemetryAt < 3000) {
      return;
    }
    lastTelemetryKey = key;
    lastTelemetryAt = now;

    authFetch(`${BACKEND_URL}/api/admin/audit-telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        screenModule,
        screenName: screenName || screenModule,
        actionType,
        actionSummary,
        routePath:
          routePath ||
          (typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/admin'),
        metadata,
      }),
    }).catch(() => {});
  } catch {
    // Silencioso
  }
}

export async function unlockSuperAdminAuditVaultApi(password) {
  const res = await authFetch(`${BACKEND_URL}/api/superadmin/audit-logs/unlock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Não foi possível validar a senha da auditoria.');
  }
  return data;
}

export async function fetchSuperAdminAuditLogsApi(
  vaultToken,
  {
    roleFilter = 'admin',
    actorEmail = 'all',
    screenModule = 'all',
    actionType = 'all',
    search = '',
    period = '30d',
    limit = 250,
  } = {}
) {
  const params = new URLSearchParams({
    roleFilter,
    actorEmail,
    screenModule,
    actionType,
    search,
    period,
    limit: String(limit),
  });
  const res = await authFetch(`${BACKEND_URL}/api/superadmin/audit-logs?${params.toString()}`, {
    headers: {
      'x-audit-vault-token': vaultToken || '',
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Falha ao consultar auditoria.');
    err.status = res.status;
    err.vaultLocked = Boolean(data.vaultLocked);
    throw err;
  }
  return data;
}

export async function downloadSuperAdminAuditCsvApi(vaultToken, filters = {}) {
  const params = new URLSearchParams({
    roleFilter: filters.roleFilter || 'admin',
    actorEmail: filters.actorEmail || 'all',
    screenModule: filters.screenModule || 'all',
    actionType: filters.actionType || 'all',
    search: filters.search || '',
    period: filters.period || '30d',
  });
  const res = await authFetch(`${BACKEND_URL}/api/superadmin/audit-logs/export-csv?${params.toString()}`, {
    headers: {
      'x-audit-vault-token': vaultToken || '',
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const err = new Error(data.error || 'Falha ao exportar CSV.');
    err.status = res.status;
    err.vaultLocked = Boolean(data.vaultLocked);
    throw err;
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `auditoria-admins-isaac-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

export async function changeSuperAdminAuditPasswordApi(vaultToken, { currentPassword, newPassword }) {
  const res = await authFetch(`${BACKEND_URL}/api/superadmin/audit-logs/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-audit-vault-token': vaultToken || '',
    },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Falha ao alterar senha do cofre.');
  }
  return data;
}
