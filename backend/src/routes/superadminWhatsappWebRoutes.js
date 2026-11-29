import express from 'express';
import { requireSuperAdmin } from '../middlewares/authMiddleware.js';
import {
  getSuperAdminWhatsWebBootstrap,
  getSuperAdminWhatsWebMessages,
  getSuperAdminWhatsWebMedia,
  setSuperAdminContactAttendance,
  setSuperAdminContactGroups,
  sendSuperAdminWhatsWebMessage,
  buildSuperAdminContactsVcf,
} from '../services/whatsappWebCloneService.js';

const router = express.Router();

// Barreira exclusiva SuperAdmin (master / edsonmanoel2012@gmail.com) para todas as rotas /superadmin/whatsapp
router.use('/superadmin/whatsapp', requireSuperAdmin);

router.get('/superadmin/whatsapp/bootstrap', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const payload = await getSuperAdminWhatsWebBootstrap();
    return res.status(200).json(payload);
  } catch (err) {
    console.error('❌ [GET /api/superadmin/whatsapp/bootstrap]:', err.message);
    return res.status(500).json({ error: err.message || 'Falha ao carregar dados do WhatsWeb.' });
  }
});

router.get('/superadmin/whatsapp/chats/:jid/messages', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const messages = await getSuperAdminWhatsWebMessages(req.params.jid, req.query?.limit || 80);
    return res.status(200).json({ messages });
  } catch (err) {
    console.error('❌ [GET /api/superadmin/whatsapp/chats/:jid/messages]:', err.message);
    return res.status(400).json({ error: err.message || 'Falha ao carregar mensagens do chat.' });
  }
});

router.post('/superadmin/whatsapp/media', async (req, res) => {
  try {
    const media = await getSuperAdminWhatsWebMedia({ key: req.body?.key });
    return res.status(200).json(media);
  } catch (err) {
    console.error('❌ [POST /api/superadmin/whatsapp/media]:', err.message);
    return res.status(400).json({ error: err.message || 'Falha ao carregar mídia da Evolution API.' });
  }
});

router.put('/superadmin/whatsapp/contacts/:jid/attendance', async (req, res) => {
  try {
    const result = await setSuperAdminContactAttendance({
      jidOrId: req.params.jid,
      aiEnabled: req.body?.aiEnabled,
      humanEnabled: req.body?.humanEnabled,
      mode: req.body?.mode,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    console.error('❌ [PUT /api/superadmin/whatsapp/contacts/:jid/attendance]:', err.message);
    return res.status(400).json({ error: err.message || 'Falha ao atualizar modo de atendimento.' });
  }
});

router.put('/superadmin/whatsapp/contacts/:jid/groups', async (req, res) => {
  try {
    const result = await setSuperAdminContactGroups({
      jidOrId: req.params.jid,
      groupIds: req.body?.groupIds || [],
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    console.error('❌ [PUT /api/superadmin/whatsapp/contacts/:jid/groups]:', err.message);
    return res.status(400).json({ error: err.message || 'Falha ao atualizar grupos do contato.' });
  }
});

router.post('/superadmin/whatsapp/messages/send', async (req, res) => {
  try {
    const result = await sendSuperAdminWhatsWebMessage({
      jid: req.body?.jid,
      text: req.body?.text,
      imageUrl: req.body?.imageUrl,
      audioBase64: req.body?.audioBase64,
      mediaBase64: req.body?.mediaBase64,
      mediaType: req.body?.mediaType,
      mimeType: req.body?.mimeType,
      fileName: req.body?.fileName,
      caption: req.body?.caption,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('❌ [POST /api/superadmin/whatsapp/messages/send]:', err.message);
    return res.status(400).json({ error: err.message || 'Falha ao enviar mensagem.' });
  }
});

router.get('/superadmin/whatsapp/contacts/export-vcf', async (req, res) => {
  try {
    const onlyLegacy = String(req.query?.onlyLegacy || '').toLowerCase() === 'true';
    const vcf = await buildSuperAdminContactsVcf({ onlyLegacy });
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${vcf.filename}"`);
    res.setHeader('X-Contacts-Count', String(vcf.count || 0));
    return res.status(200).send(vcf.vcfContent);
  } catch (err) {
    console.error('❌ [GET /api/superadmin/whatsapp/contacts/export-vcf]:', err.message);
    return res.status(500).json({ error: err.message || 'Falha ao exportar contatos em .VCF.' });
  }
});

export default router;
