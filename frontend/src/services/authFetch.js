import { supabase } from './supabase';

let inFlightRefreshPromise = null;

function isExplicitInvalidRefreshError(err) {
  if (!err) return false;
  const status = Number(err.status || err.statusCode || 0);
  if (status === 400 || status === 403) return true;
  const msg = String(err.message || err.code || err.error_description || '').toLowerCase();
  return (
    msg.includes('invalid_grant') ||
    msg.includes('refresh_token_not_found') ||
    msg.includes('session_not_found') ||
    msg.includes('invalid refresh token') ||
    msg.includes('refresh token already used')
  );
}

async function refreshSessionSingleflight(failedToken) {
  try {
    const { data: currentData } = await supabase.auth.getSession();
    const currentToken = currentData?.session?.access_token;
    if (currentToken && currentToken !== failedToken) {
      return currentToken;
    }
  } catch {
    // segue para tentativa única de refresh
  }

  if (!inFlightRefreshPromise) {
    inFlightRefreshPromise = (async () => {
      try {
        const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
        const freshToken = refreshed?.session?.access_token;
        if (!refreshErr && freshToken) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('isaac-auth-session-refreshed'));
          }
          return freshToken;
        }

        if (isExplicitInvalidRefreshError(refreshErr)) {
          const { data: recheckData } = await supabase.auth.getSession().catch(() => ({ data: null }));
          const recheckToken = recheckData?.session?.access_token;
          if (recheckToken && recheckToken !== failedToken) {
            return recheckToken;
          }
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        }
        return null;
      } catch (err) {
        if (isExplicitInvalidRefreshError(err)) {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        }
        return null;
      } finally {
        inFlightRefreshPromise = null;
      }
    })();
  }

  return inFlightRefreshPromise;
}

/**
 * Resolve a URL base do Backend ISAAC (relativa em monólito Docker/proxy Vite, ou explícita via env).
 */
export function resolveBackendUrl() {
  if (import.meta.env.VITE_BACKEND_URL && import.meta.env.VITE_BACKEND_URL.trim() !== '') {
    return import.meta.env.VITE_BACKEND_URL.replace(/\/$/, '');
  }

  if (typeof window !== 'undefined' && window.location) {
    const { hostname, port } = window.location;
    const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
    if (isLocal && port && port !== '5173' && port !== '4173' && port !== '3001') {
      return 'http://localhost:3001';
    }
  }

  return '';
}

export const BACKEND_URL = resolveBackendUrl();

/**
 * Wrapper seguro sobre window.fetch que anexa automaticamente o JWT da sessão ativa do Supabase
 * no header Authorization: Bearer <access_token>.
 */
export async function authFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  let attachedSessionToken = false;
  let sentToken = null;

  if (!headers.has('Authorization')) {
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data?.session?.access_token;
      if (accessToken) {
        headers.set('Authorization', `Bearer ${accessToken}`);
        attachedSessionToken = true;
        sentToken = accessToken;
      }
    } catch {
      // Prossegue sem token (ex: rotas públicas ou visitante deslogado)
    }
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const isAuditVaultEndpoint = String(url || '').includes('/api/superadmin/audit-logs');

  // Se o token em cache era inválido/revogado (ex: sessão expirada),
  // tenta renovar via singleflight compartilhado; nunca faz signOut em erro transitório de rede.
  if (response.status === 401 && attachedSessionToken && !isAuditVaultEndpoint) {
    const freshToken = await refreshSessionSingleflight(sentToken);
    if (freshToken) {
      const retryHeaders = new Headers(options.headers || {});
      retryHeaders.set('Authorization', `Bearer ${freshToken}`);
      return fetch(url, { ...options, headers: retryHeaders });
    }
  }

  return response;
}

