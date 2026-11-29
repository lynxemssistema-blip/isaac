import { Router } from 'express';
import {
  getAdminMetrics,
  getAdminUsers,
  syncAdminUsersAvatars,
  updateUserRole,
  getAdminMemories,
  getAdminAgents,
  updateAdminAgent,
  createAdminAgent,
  deleteAdminAgent,
  uploadAgentDocument,
  getAgentDocuments,
  deleteAgentDocument,
  getAgentDocumentChunks,
  getAdminPlans,
  updateAdminPlan,
  updateUserStatus,
  updateUserPlan,
  updateUserWhatsappAccess,
  deleteAdminUser,
  getAdminSubscriptions,
  approveSubscription,
  getAdminFeedbacks,
  getAdminCreator,
  updateAdminCreator,
  generateBroadcastDraftController,
  getBroadcastStatsController,
  sendBroadcastMessageController,
  getPublicGuidedConversations,
  getAdminGuidedConversations,
  createAdminGuidedConversation,
  updateAdminGuidedConversation,
  deleteAdminGuidedConversation,
  getAdminUserGroups,
  createAdminUserGroup,
  updateAdminUserGroup,
  deleteAdminUserGroup,
  getAdminGroupMembers,
  getUserAssignedGroups,
  setUserAssignedGroups,
  sendGroupBroadcast,
  getAdminGroupBroadcasts,
  getUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getProjectMembers,
  createProjectMember,
  updateProjectMember,
  deleteProjectMember,
  getProjectMilestones,
  createProjectMilestone,
  updateProjectMilestone,
  deleteProjectMilestone,
  getProjectTasks,
  createProjectTask,
  updateProjectTask,
  deleteProjectTask,
  getProjectTaskComments,
  createProjectTaskComment,
  updateProjectTaskComment,
  deleteProjectTaskComment,
  notifyTaskReminder,
  runProjectRemindersCheck,
  getProjectNotificationsLog,
  getSystemSettings,
  getAdminSystemSettings,
  updateSystemSettings,
  acceptTermsOfUse,
  getTermsAcceptanceLogs,
  getAdminAiEngineStatus,
  updateAdminAiEngineConfig,
  testAdminAiEngine,
  getAdminAgentStyles,
  updateAdminAgentStyles,
  getAdminAgentTaxonomies,
  updateAdminAgentTaxonomies,
} from '../controllers/adminController.js';
import {
  getProjectDiscussions,
  createProjectDiscussion,
  deleteProjectDiscussion,
  getProjectDiscussionMessages,
  createProjectDiscussionMessage,
  generateDirectiveFromDiscussion,
  getProjectBuilderDirectives,
  createProjectBuilderDirective,
  updateProjectBuilderDirective,
  deleteProjectBuilderDirective,
} from '../services/projectBuilderBridgeService.js';
import { requireAuth, requireAdmin, requireSelfOrAdmin } from '../middlewares/authMiddleware.js';

const router = Router();

// Barreira explícita RBAC para qualquer sub-rota /admin/* neste router
router.use('/admin', requireAdmin);

// Conversas Direcionadas Públicas (para todos os usuários)
router.get('/guided-conversations', getPublicGuidedConversations);

router.get('/admin/metrics', getAdminMetrics);
router.get('/admin/users', getAdminUsers);
router.post('/admin/users/sync-avatars', syncAdminUsersAvatars);
router.post('/admin/users/role', updateUserRole);
router.post('/admin/users/status', updateUserStatus);
router.post('/admin/users/plan', updateUserPlan);
router.post('/admin/users/whatsapp-access', updateUserWhatsappAccess);
router.delete('/admin/users/:id', deleteAdminUser);
router.get('/admin/memories', getAdminMemories);
router.get('/admin/agents', getAdminAgents);
router.post('/admin/agents', createAdminAgent);
router.put('/admin/agents/:id', updateAdminAgent);
router.delete('/admin/agents/:id', deleteAdminAgent);

// Documentos e Base de Conhecimento dos Agentes (Estudo)
router.get('/admin/agents/:id/documents', getAgentDocuments);
router.post('/admin/agents/:id/documents', uploadAgentDocument);
router.delete('/admin/agents/:id/documents/:docId', deleteAgentDocument);
router.get('/admin/agents/:id/documents/:docId/chunks', getAgentDocumentChunks);

// Gestão de Planos e Assinaturas (Superadmin)
router.get('/admin/plans', getAdminPlans);
router.put('/admin/plans/:id', updateAdminPlan);
router.get('/admin/subscriptions', getAdminSubscriptions);
router.post('/admin/subscriptions/:id/approve', approveSubscription);
router.get('/admin/feedbacks', getAdminFeedbacks);

// Gestão do Perfil do Idealizador (Superadmin)
router.get('/admin/creator', getAdminCreator);
router.put('/admin/creator', updateAdminCreator);

// Comunicação & E-mails em Massa (Superadmin)
router.post('/admin/broadcast/draft', generateBroadcastDraftController);
router.get('/admin/broadcast/stats', getBroadcastStatsController);
router.post('/admin/broadcast/send', sendBroadcastMessageController);

// Gestão de Conversas Direcionadas & Roteiro de Perguntas (Superadmin)
router.get('/admin/guided-conversations', getAdminGuidedConversations);
router.post('/admin/guided-conversations', createAdminGuidedConversation);
router.put('/admin/guided-conversations/:id', updateAdminGuidedConversation);
router.delete('/admin/guided-conversations/:id', deleteAdminGuidedConversation);

// Gestão de Grupos de Usuários & Classificação N:N (Superadmin)
router.get('/admin/user-groups', getAdminUserGroups);
router.post('/admin/user-groups', createAdminUserGroup);
router.put('/admin/user-groups/:id', updateAdminUserGroup);
router.delete('/admin/user-groups/:id', deleteAdminUserGroup);
router.get('/admin/user-groups/:id/members', getAdminGroupMembers);
router.get('/admin/users/:userId/groups', getUserAssignedGroups);
router.post('/admin/users/:userId/groups', setUserAssignedGroups);

// Disparos de Texto e Áudio por Grupo (Superadmin)
router.post('/admin/group-broadcasts', sendGroupBroadcast);
router.get('/admin/group-broadcasts', getAdminGroupBroadcasts);

// Notificações / Comunicados In-App do Usuário (Protegidas por BOLA/IDOR)
router.get('/user/notifications/:userId', requireSelfOrAdmin('userId'), getUserNotifications);
router.patch('/user/notifications/:id/read', requireAuth, markNotificationAsRead);
router.patch('/user/notifications/read-all/:userId', requireSelfOrAdmin('userId'), markAllNotificationsAsRead);

// Gestão de Projetos, Membros, Cronograma e Cobranças por E-mail (Superadmin)
router.get('/admin/project/members', getProjectMembers);
router.post('/admin/project/members', createProjectMember);
router.put('/admin/project/members/:id', updateProjectMember);
router.delete('/admin/project/members/:id', deleteProjectMember);

router.get('/admin/project/milestones', getProjectMilestones);
router.post('/admin/project/milestones', createProjectMilestone);
router.put('/admin/project/milestones/:id', updateProjectMilestone);
router.delete('/admin/project/milestones/:id', deleteProjectMilestone);

router.get('/admin/project/tasks', getProjectTasks);
router.post('/admin/project/tasks', createProjectTask);
router.put('/admin/project/tasks/:id', updateProjectTask);
router.delete('/admin/project/tasks/:id', deleteProjectTask);
router.get('/admin/project/tasks/:id/comments', getProjectTaskComments);
router.post('/admin/project/tasks/:id/comments', createProjectTaskComment);
router.put('/admin/project/tasks/:id/comments/:commentId', updateProjectTaskComment);
router.delete('/admin/project/tasks/:id/comments/:commentId', deleteProjectTaskComment);

router.post('/admin/project/tasks/:id/notify', notifyTaskReminder);
router.post('/admin/project/check-reminders', runProjectRemindersCheck);
router.get('/admin/project/notifications-log', getProjectNotificationsLog);

// Discussões da Equipe & Fila Oficial do Agente Builder (Antigravity)
router.get('/admin/project/discussions', getProjectDiscussions);
router.post('/admin/project/discussions', createProjectDiscussion);
router.delete('/admin/project/discussions/:id', deleteProjectDiscussion);
router.get('/admin/project/discussions/:id/messages', getProjectDiscussionMessages);
router.post('/admin/project/discussions/:id/messages', createProjectDiscussionMessage);
router.post('/admin/project/discussions/:id/generate-directive', generateDirectiveFromDiscussion);

router.get('/admin/project/builder-directives', getProjectBuilderDirectives);
router.post('/admin/project/builder-directives', createProjectBuilderDirective);
router.put('/admin/project/builder-directives/:id', updateProjectBuilderDirective);
router.delete('/admin/project/builder-directives/:id', deleteProjectBuilderDirective);

// Parâmetros Globais e Avançados do Sistema (Superadmin)
router.get('/system/settings', getSystemSettings);
router.get('/admin/system/settings', getAdminSystemSettings);
router.put('/admin/system/settings', updateSystemSettings);

// Chave Mestra do Motor de IA: Gemini Cloud ⇄ Híbrido ⇄ VPS LynxHub (Superadmin)
router.get('/admin/ai-engine/status', getAdminAiEngineStatus);
router.put('/admin/ai-engine/config', updateAdminAiEngineConfig);
router.post('/admin/ai-engine/test', testAdminAiEngine);

// Estilos de resposta e categorias personalizáveis dos Agentes
router.get('/admin/agent-styles', getAdminAgentStyles);
router.put('/admin/agent-styles', updateAdminAgentStyles);
router.get('/admin/agent-taxonomies', getAdminAgentTaxonomies);
router.put('/admin/agent-taxonomies', updateAdminAgentTaxonomies);

// Termos e Condições de Uso (Clickwrap com validade jurídica)
router.post('/terms/accept', requireSelfOrAdmin('userId'), acceptTermsOfUse);
router.get('/admin/terms/logs', getTermsAcceptanceLogs);

export default router;



