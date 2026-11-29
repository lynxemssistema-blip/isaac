import express from 'express';
import { requireAdmin, requireSuperAdmin } from '../middlewares/authMiddleware.js';
import {
  recordAdminAuditEvent,
  sanitizeAuditData,
  verifyVaultPasswordAndIssueToken,
  verifyAuditVaultToken,
  queryAdminAuditLogs,
  buildAuditLogsCsv,
  updateAuditVaultPassword,
} from '../services/adminAuditService.js';

const router = express.Router();

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || '';
}

function requireAuditVaultToken(req, res, next) {
  const vaultToken = req.headers['x-audit-vault-token'];
  const decoded = verifyAuditVaultToken(vaultToken, req.user?.id);
  if (!decoded) {
    return res.status(401).json({
      error: 'Cofre de auditoria bloqueado ou sessão expirada. Informe a senha de acesso.',
      vaultLocked: true,
    });
  }
  req.auditVault = decoded;
  return next();
}

// 1. Telemetria silenciosa de telas e acoes UI de administradores (/admin e rotas gerais do app)
router.post('/admin/audit-telemetry', requireAdmin, async (req, res) => {
  const actor = req.user || {};
  const screenModule = String(req.body?.screenModule || 'Plataforma ISAAC').slice(0, 120);
  const screenName = String(req.body?.screenName || screenModule).slice(0, 140);
  const actionType = req.body?.actionType === 'UI_ACTION' ? 'UI_ACTION' : 'NAVIGATION';
  const actionSummary = String(
    req.body?.actionSummary || `Acessou a tela "${screenName}"`
  ).slice(0, 400);
  const routePath = String(req.body?.routePath || '/').slice(0, 200);

  await recordAdminAuditEvent({
    actorUserId: actor.id || null,
    actorEmail: actor.email || '',
    actorName: actor.fullName || actor.email || '',
    actorRole: actor.role || 'admin',
    screenModule,
    screenName,
    actionType,
    actionSummary,
    httpMethod: 'UI',
    httpPath: routePath,
    statusCode: 200,
    resourceType: 'screen_navigation',
    metadata: sanitizeAuditData(req.body?.metadata || {}),
    ipAddress: getClientIp(req),
    userAgent: req.headers['user-agent'] || '',
  });

  return res.status(200).json({ recorded: true });
});

// 2. Desbloqueio do Cofre de Auditoria (Exclusivo SuperAdmin + Senha validada via scrypt no banco)
router.post('/superadmin/audit-logs/unlock', requireSuperAdmin, async (req, res) => {
  try {
    const result = await verifyVaultPasswordAndIssueToken({
      user: req.user,
      password: req.body?.password,
      ip: getClientIp(req),
    });
    return res.status(200).json(result);
  } catch (err) {
    return res.status(err.status || 401).json({
      error: err.message || 'Não foi possível desbloquear a auditoria.',
    });
  }
});

// 3. Listagem detalhada e filtrada de auditoria (Exclusivo SuperAdmin + Token do Cofre)
router.get(
  '/superadmin/audit-logs',
  requireSuperAdmin,
  requireAuditVaultToken,
  async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'private, no-store, max-age=0');
      const data = await queryAdminAuditLogs({
        roleFilter: req.query?.roleFilter || 'admin',
        actorEmail: req.query?.actorEmail || 'all',
        screenModule: req.query?.screenModule || 'all',
        actionType: req.query?.actionType || 'all',
        search: req.query?.search || '',
        period: req.query?.period || '30d',
        limit: req.query?.limit || 250,
      });
      return res.status(200).json(data);
    } catch (err) {
      console.error('❌ [GET /api/superadmin/audit-logs]:', err.message);
      return res.status(500).json({ error: 'Falha ao consultar logs de auditoria.' });
    }
  }
);

// 4. Exportação em CSV (Exclusivo SuperAdmin + Token do Cofre)
router.get(
  '/superadmin/audit-logs/export-csv',
  requireSuperAdmin,
  requireAuditVaultToken,
  async (req, res) => {
    try {
      const data = await queryAdminAuditLogs({
        roleFilter: req.query?.roleFilter || 'admin',
        actorEmail: req.query?.actorEmail || 'all',
        screenModule: req.query?.screenModule || 'all',
        actionType: req.query?.actionType || 'all',
        search: req.query?.search || '',
        period: req.query?.period || '30d',
        limit: 500,
      });
      const csv = buildAuditLogsCsv(data.logs || []);
      res.setHeader('Cache-Control', 'private, no-store, max-age=0');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="auditoria-admins-isaac-${new Date().toISOString().slice(0, 10)}.csv"`
      );
      return res.status(200).send(csv);
    } catch (err) {
      console.error('❌ [GET /api/superadmin/audit-logs/export-csv]:', err.message);
      return res.status(500).json({ error: 'Falha ao exportar auditoria em CSV.' });
    }
  }
);

// 5. Troca de senha do Cofre de Auditoria (Exclusivo SuperAdmin + Token do Cofre)
router.post(
  '/superadmin/audit-logs/change-password',
  requireSuperAdmin,
  requireAuditVaultToken,
  async (req, res) => {
    try {
      const resPwd = await updateAuditVaultPassword({
        currentPassword: req.body?.currentPassword,
        newPassword: req.body?.newPassword,
        actor: req.user,
        ip: getClientIp(req),
      });
      return res.status(200).json(resPwd);
    } catch (err) {
      return res.status(err.status || 400).json({
        error: err.message || 'Falha ao atualizar a senha do cofre.',
      });
    }
  }
);

export default router;
