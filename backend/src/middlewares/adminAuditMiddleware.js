import {
  classifyAdminRequest,
  fetchBeforeSnapshot,
  sanitizeAuditData,
  computeFieldChanges,
  recordAdminAuditEvent,
} from '../services/adminAuditService.js';

const RECENT_READ_CACHE = new Map();
const READ_DEDUPE_WINDOW_MS = 15_000;

function extractClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || '';
}

function shouldDedupeRead(actorKey, path) {
  const now = Date.now();
  const key = `${actorKey}:${path}`;
  const lastAt = RECENT_READ_CACHE.get(key) || 0;
  if (now - lastAt < READ_DEDUPE_WINDOW_MS) {
    return true;
  }
  if (RECENT_READ_CACHE.size > 400) {
    const oldest = RECENT_READ_CACHE.keys().next().value;
    if (oldest) RECENT_READ_CACHE.delete(oldest);
  }
  RECENT_READ_CACHE.set(key, now);
  return false;
}

/**
 * Middleware automatico de auditoria para todas as rotas /api/admin/*.
 * Registra navegações, leituras, mutações e diff detalhado (Antes -> Depois) de forma não-bloqueante.
 */
export async function adminAuditMiddleware(req, res, next) {
  const fullPath = String(req.originalUrl || req.url || '').split('?')[0];
  if (fullPath.startsWith('/api/admin/audit-telemetry')) {
    return next();
  }

  const method = String(req.method || 'GET').toUpperCase();
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  const actor = req.user || {};

  if (!isMutation && shouldDedupeRead(actor.id || actor.email || 'anon', fullPath)) {
    return next();
  }

  const startedAt = Date.now();
  const bodySnapshot = sanitizeAuditData(req.body || {});
  const classification = classifyAdminRequest(method, fullPath, req.body || {});

  let beforeSnapshot = null;
  if (isMutation) {
    beforeSnapshot = await Promise.race([
      fetchBeforeSnapshot(method, fullPath, req.body || {}).catch(() => null),
      new Promise((resolve) => setTimeout(() => resolve(null), 1200)),
    ]);
  }

  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    const sanitizedBefore = beforeSnapshot ? sanitizeAuditData(beforeSnapshot) : null;
    const diff = isMutation
      ? computeFieldChanges(sanitizedBefore, bodySnapshot)
      : { changedFields: [], changes: [] };

    recordAdminAuditEvent({
      actorUserId: actor.id || null,
      actorEmail: actor.email || '',
      actorName: actor.fullName || actor.email || '',
      actorRole: actor.role || 'admin',
      screenModule: classification.screenModule,
      screenName: classification.screenName,
      actionType: classification.actionType,
      actionSummary: classification.actionSummary,
      httpMethod: method,
      httpPath: fullPath,
      statusCode: res.statusCode,
      durationMs,
      resourceType: classification.resourceType,
      resourceId: classification.resourceId,
      changedFields: diff.changedFields,
      changes: diff.changes,
      beforeSnapshot: sanitizedBefore,
      afterPayload: isMutation ? bodySnapshot : null,
      metadata: {
        query: sanitizeAuditData(req.query || {}),
      },
      ipAddress: extractClientIp(req),
      userAgent: req.headers['user-agent'] || '',
    });
  });

  return next();
}
