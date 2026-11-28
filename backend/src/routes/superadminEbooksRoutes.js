import express from 'express';
import { requireSuperAdmin } from '../middlewares/authMiddleware.js';
import {
  getDynamicEbooksCatalog,
  createSuperAdminEbook,
  updateSuperAdminEbook,
  deleteSuperAdminEbook,
  uploadSuperAdminEbookPdf,
  removeSuperAdminEbookPdf,
  uploadSuperAdminEbookCover,
  resolveOfficialEbookPdf,
} from '../services/ebookCatalogService.js';
import { listSuperAdminEbookOrders } from '../services/ebookStoreService.js';

const router = express.Router();

// Permite download autenticado via header Authorization: Bearer OU query ?access_token= (ex: download direto em aba)
router.use('/superadmin', (req, res, next) => {
  if (!req.headers.authorization && req.query?.access_token) {
    req.headers.authorization = `Bearer ${String(req.query.access_token).trim()}`;
  }
  return requireSuperAdmin(req, res, next);
});

router.get('/superadmin/ebooks', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const catalog = await getDynamicEbooksCatalog({
      includeInactive: true,
      forceRefresh: req.query?.refresh === '1',
    });
    return res.status(200).json({
      collection: catalog.collection,
      pricing: catalog.pricing,
      bundle: catalog.bundle,
      ebooks: catalog.ebooks,
    });
  } catch (err) {
    console.error('❌ [GET /api/superadmin/ebooks]:', err.message);
    return res.status(500).json({ error: err.message || 'Falha ao carregar acervo de eBooks.' });
  }
});

router.post('/superadmin/ebooks', async (req, res) => {
  try {
    const created = await createSuperAdminEbook(req.body || {});
    return res.status(201).json({
      success: true,
      ebook: created,
    });
  } catch (err) {
    console.error('❌ [POST /api/superadmin/ebooks]:', err.message);
    return res.status(400).json({ error: err.message || 'Não foi possível criar o eBook.' });
  }
});

router.put('/superadmin/ebooks/:id', async (req, res) => {
  try {
    const updated = await updateSuperAdminEbook(req.params.id, req.body || {});
    return res.status(200).json({
      success: true,
      ebook: updated,
    });
  } catch (err) {
    console.error('❌ [PUT /api/superadmin/ebooks/:id]:', err.message);
    return res.status(400).json({ error: err.message || 'Não foi possível atualizar o eBook.' });
  }
});

router.delete('/superadmin/ebooks/:id', async (req, res) => {
  try {
    const result = await deleteSuperAdminEbook(req.params.id);
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error('❌ [DELETE /api/superadmin/ebooks/:id]:', err.message);
    return res.status(400).json({ error: err.message || 'Não foi possível excluir o eBook.' });
  }
});

router.post('/superadmin/ebooks/:id/pdf', async (req, res) => {
  try {
    const { fileName, base64Data } = req.body || {};
    const updated = await uploadSuperAdminEbookPdf(req.params.id, { fileName, base64Data });
    return res.status(200).json({
      success: true,
      ebook: updated,
    });
  } catch (err) {
    console.error('❌ [POST /api/superadmin/ebooks/:id/pdf]:', err.message);
    return res.status(400).json({ error: err.message || 'Falha ao enviar PDF do eBook.' });
  }
});

router.delete('/superadmin/ebooks/:id/pdf', async (req, res) => {
  try {
    const updated = await removeSuperAdminEbookPdf(req.params.id);
    return res.status(200).json({
      success: true,
      ebook: updated,
    });
  } catch (err) {
    console.error('❌ [DELETE /api/superadmin/ebooks/:id/pdf]:', err.message);
    return res.status(400).json({ error: err.message || 'Falha ao restaurar PDF automático.' });
  }
});

router.post('/superadmin/ebooks/:id/cover', async (req, res) => {
  try {
    const { fileName, mimeType, base64Data } = req.body || {};
    const result = await uploadSuperAdminEbookCover(req.params.id, {
      fileName,
      mimeType,
      base64Data,
    });
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error('❌ [POST /api/superadmin/ebooks/:id/cover]:', err.message);
    return res.status(400).json({ error: err.message || 'Falha ao enviar capa do eBook.' });
  }
});

// Download direto individual de cada eBook OU do Pacote Completo (colecao-completa) pelo Superadmin
// Serve o PDF personalizado enviado pelo Superadmin se existir, ou gera o PDF Bilíngue dinâmico automaticamente.
router.get('/superadmin/ebooks/pdf/:slug', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');

    const slug = String(req.params.slug || '').trim();
    const dedicationName = String(req.query?.dedicationName || '').trim();
    const todayStr = new Date().toLocaleDateString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

    const { pdfBuffer, fileName, isCustomPdf } = await resolveOfficialEbookPdf({
      slugOrId: slug,
      buyerName: dedicationName,
      purchaseDateStr: todayStr,
      includeInactive: true,
    });

    res.setHeader('X-Ebook-Pdf-Source', isCustomPdf ? 'custom-upload' : 'auto-bilingual');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.status(200).send(pdfBuffer);
  } catch (err) {
    console.error('❌ [GET /api/superadmin/ebooks/pdf/:slug]:', err.message);
    return res.status(400).json({
      error: err.message || 'Não foi possível gerar ou baixar o PDF solicitado.',
    });
  }
});

// Listagem de pedidos Asaas de eBooks para auditoria no Estúdio Superadmin
router.get('/superadmin/ebooks/orders', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const orders = await listSuperAdminEbookOrders(100);
    return res.status(200).json({
      success: true,
      orders,
    });
  } catch (err) {
    console.error('❌ [GET /api/superadmin/ebooks/orders]:', err.message);
    return res.status(500).json({ error: 'Falha ao carregar pedidos de eBooks.' });
  }
});

export default router;
