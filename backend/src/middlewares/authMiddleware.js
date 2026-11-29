import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { getCached, setCached, getOrFetchCached, invalidateCachePrefix } from '../utils/memoryCache.js';

const AUTH_CACHE_TTL_MS = 45_000; // 45s para evitar chamadas repetidas ao Supabase Auth a cada request
const LAST_ACCESS_TOUCH_INTERVAL_MS = 5 * 60 * 1000; // 5 min throttle por usuário
const lastAccessTouchMap = new Map();

async function touchUserLastAccess(userId) {
  if (!userId) return;
  const now = Date.now();
  const prev = lastAccessTouchMap.get(userId) || 0;
  if (now - prev < LAST_ACCESS_TOUCH_INTERVAL_MS) return;
  lastAccessTouchMap.set(userId, now);
  try {
    const { data: prof } = await supabaseAdmin
      .from('izaque_profiles')
      .select('preferences')
      .eq('id', userId)
      .maybeSingle();
    if (!prof) return;
    const prevPrefs = prof.preferences && typeof prof.preferences === 'object' ? prof.preferences : {};
    const nextPrefs = {
      ...prevPrefs,
      last_app_access_at: new Date(now).toISOString(),
    };
    await supabaseAdmin
      .from('izaque_profiles')
      .update({ preferences: nextPrefs })
      .eq('id', userId);
  } catch {
    // Nunca interrompe autenticação
  }
}

/**
 * Extrai o token JWT do header Authorization: Bearer <token>
 */
export function extractBearerToken(req) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  const parts = authHeader.trim().split(/\s+/);
  if (parts.length === 2 && /^Bearer$/i.test(parts[0]) && parts[1]) {
    return parts[1];
  }
  return null;
}

/**
 * Invalida o cache de autenticação (ex: ao alterar role ou bloquear usuário no Admin)
 */
export function invalidateAuthCache() {
  invalidateCachePrefix('auth:jwt:');
}

/**
 * Valida criptograficamente o JWT no Supabase com Coalescência Anti-Stampede (1 única chamada p/ 6 abas/requests simultâneas)
 */
export async function verifySupabaseJwt(token) {
  if (!token) return null;

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const cacheKey = `auth:jwt:${tokenHash}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  return getOrFetchCached(
    cacheKey,
    async () => {
      const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(token);
      if (authErr || !authData?.user) {
        return null;
      }

      const authUser = authData.user;
      void touchUserLastAccess(authUser.id);
      const { data: profile } = await supabaseAdmin
        .from('izaque_profiles')
        .select('id, email, full_name, role, is_active')
        .eq('id', authUser.id)
        .maybeSingle();

      const superAdminEmail = (process.env.SUPERADMIN_EMAIL || 'edsonmanoel2012@gmail.com').trim().toLowerCase();
      const isFallbackMaster = (authUser.email || '').trim().toLowerCase() === superAdminEmail;

      return {
        id: authUser.id,
        email: authUser.email || profile?.email || '',
        fullName: profile?.full_name || authUser.user_metadata?.full_name || '',
        role: profile?.role || (isFallbackMaster ? 'master' : 'user'),
        isActive: profile ? profile.is_active !== false : true,
      };
    },
    AUTH_CACHE_TTL_MS
  );
}

/**
 * Exige usuário autenticado com sessão JWT válida e conta ativa.
 */
export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Não autenticado. Faça login para continuar.' });
    }

    const user = await verifySupabaseJwt(token);
    if (!user) {
      return res.status(401).json({ error: 'Sessão expirada ou inválida. Faça login novamente.' });
    }

    if (!user.isActive && user.role !== 'master') {
      return res.status(403).json({ error: 'Sua conta encontra-se temporariamente desativada.' });
    }

    req.user = user;
    return next();
  } catch (err) {
    console.error('❌ [Auth Middleware] Erro na verificação JWT:', err.message);
    return res.status(401).json({ error: 'Falha ao validar credenciais de acesso.' });
  }
}

/**
 * Exige perfil administrativo ('admin' ou 'master').
 */
export async function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user?.role !== 'master' && req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Acesso restrito aos administradores do sistema.' });
    }
    return next();
  });
}

/**
 * Exige perfil estritamente Superadmin ('master' ou e-mail superadmin oficial).
 */
export async function requireSuperAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    const superAdminEmail = (process.env.SUPERADMIN_EMAIL || 'edsonmanoel2012@gmail.com').trim().toLowerCase();
    const isSuper =
      req.user?.role === 'master' ||
      String(req.user?.email || '').trim().toLowerCase() === superAdminEmail;

    if (!isSuper) {
      return res.status(403).json({ error: 'Acesso exclusivo do usuário Superadmin.' });
    }
    return next();
  });
}

/**
 * Previne BOLA / IDOR: garante que o usuário autenticado acesse apenas seus próprios recursos,
 * exceto quando possuir perfil 'admin' ou 'master'.
 */
export function requireSelfOrAdmin(fieldName = 'userId') {
  return (req, res, next) => {
    return requireAuth(req, res, () => {
      const isAdmin = req.user?.role === 'master' || req.user?.role === 'admin';
      const targetId =
        req.params?.[fieldName] ||
        req.body?.[fieldName] ||
        req.body?.user_id ||
        req.query?.[fieldName] ||
        req.query?.user_id ||
        req.query?.userId;

      if (!isAdmin && targetId && String(targetId) !== String(req.user.id)) {
        return res.status(403).json({
          error: 'Acesso negado: você não tem permissão para acessar dados de outro usuário.',
        });
      }

      // Garante que controllers que leem userId recebam o ID autenticado caso omitido
      if (!targetId && req.body && typeof req.body === 'object') {
        req.body[fieldName] = req.user.id;
      }

      return next();
    });
  };
}

