import crypto from 'node:crypto';
import { supabaseAdmin } from '../config/supabase.js';
import {
  AUTHOR_PROFILE,
  EBOOK_COLLECTION_META,
  EBOOK_STORE_PRICING,
  ENRICHED_EBOOKS_CATALOG,
  COMPLETE_BUNDLE_PRODUCT,
  findEbookProductBySlug,
} from '../data/superadminEbooksCatalog.js';
import {
  generateEbookBilingualPdfBuffer,
  getEbookPdfFileName,
} from './ebookPdfService.js';

export const PRIVATE_PDF_BUCKET = 'izaque-ebooks-private';
export const PUBLIC_COVER_BUCKET = 'izaque-ebook-covers';
export const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

const CATALOG_CACHE_TTL_MS = 30_000;
let catalogCache = {
  fetchedAt: 0,
  rows: null,
};
let seedCheckCompleted = false;
const verifiedBuckets = new Set();

export function invalidateEbooksCatalogCache() {
  catalogCache = { fetchedAt: 0, rows: null };
}

export function formatBrlCurrency(amount) {
  const numeric = Number(amount);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return safe.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function slugifyText(input = '') {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function resolveAbsoluteMediaUrl(rawUrl = '', baseUrl = 'https://isaac.lynxems.com.br') {
  const cleanUrl = String(rawUrl || '').trim();
  if (!cleanUrl) return '';
  if (/^https?:\/\//i.test(cleanUrl)) return cleanUrl;
  const cleanBase = String(baseUrl || 'https://isaac.lynxems.com.br').replace(/\/$/, '');
  return `${cleanBase}${cleanUrl.startsWith('/') ? cleanUrl : `/${cleanUrl}`}`;
}

async function ensureStorageBucket(bucketName, opts) {
  if (verifiedBuckets.has(bucketName)) return;
  const { data: existing, error: getErr } = await supabaseAdmin.storage.getBucket(bucketName);
  if (existing && !getErr) {
    verifiedBuckets.add(bucketName);
    return;
  }
  const { error: createErr } = await supabaseAdmin.storage.createBucket(bucketName, opts);
  if (createErr && !String(createErr.message || '').toLowerCase().includes('already exists')) {
    throw new Error(`Falha ao preparar bucket "${bucketName}": ${createErr.message}`);
  }
  verifiedBuckets.add(bucketName);
}

function normalizeChapterItem(ch = {}, idx = 0) {
  const frameworkItems = Array.isArray(ch.frameworkItems)
    ? ch.frameworkItems.map((it) => String(it || '').trim()).filter(Boolean)
    : [];
  const rawDeepParagraphs = Array.isArray(ch.deepParagraphs)
    ? ch.deepParagraphs.map((p) => String(p || '').trim()).filter(Boolean)
    : [];
  const deepDiveStr =
    typeof ch.deepDive === 'string' && ch.deepDive.trim()
      ? ch.deepDive.trim()
      : rawDeepParagraphs.join('\n\n');
  const deepParagraphs =
    rawDeepParagraphs.length > 0
      ? rawDeepParagraphs
      : deepDiveStr
        ? deepDiveStr
            .split(/\n{2,}/)
            .map((p) => p.trim())
            .filter(Boolean)
        : [];

  return {
    number: Number(ch.number) || idx + 1,
    title: String(ch.title || '').trim() || `Capítulo ${idx + 1}`,
    coreExplanation: String(ch.coreExplanation || '').trim(),
    deepDive: deepDiveStr,
    deepParagraphs,
    caseStudy: String(ch.caseStudy || '').trim(),
    clarityKey: String(ch.clarityKey || '').trim(),
    frameworkTitle: String(ch.frameworkTitle || '').trim(),
    frameworkItems,
    practicalExercise: String(ch.practicalExercise || '').trim(),
  };
}

function buildSeedRowFromVolume(vol) {
  const vSpec = vol.visualSpec || {};
  return {
    id: vol.id,
    slug: vol.slug,
    is_bundle: false,
    is_active: true,
    volume_number: Number(vol.volumeNumber) || 1,
    segment_badge: vol.segmentBadge || '',
    accent_color: vol.accentColor || 'teal',
    title: vol.title,
    subtitle: vol.subtitle || '',
    en_title: vol.enGb?.title || '',
    en_subtitle: vol.enGb?.subtitle || '',
    price: Number(vol.price ?? EBOOK_STORE_PRICING.individualPrice),
    original_price: Number(vol.price ?? EBOOK_STORE_PRICING.individualPrice),
    discount_percent: 0,
    bilingual_badge: vol.bilingualBadge || 'Português + Inglês Britânico no mesmo PDF',
    author_name: vol.authorName || AUTHOR_PROFILE.name,
    author_role: vol.authorRole || AUTHOR_PROFILE.rolePt,
    reading_time_min: Number(vol.readingTimeMin) || 28,
    cover_url: vol.coverUrl || '',
    illustration_url: vol.illustrationUrl || '',
    illustration_caption_pt: vSpec.illustrationCaptionPt || '',
    illustration_caption_en: vSpec.illustrationCaptionEn || '',
    executive_summary: vol.executiveSummary || '',
    en_executive_summary: vol.enGb?.executiveSummary || '',
    trello_sources: Array.isArray(vol.trelloSources) ? vol.trelloSources : [],
    visual_spec: vSpec,
    sales_kit: vol.salesKit || {},
    en_sales_kit: vol.enGb?.salesKit || {},
    chapters: Array.isArray(vol.chapters) ? vol.chapters : [],
    en_chapters: Array.isArray(vol.enGb?.chapters) ? vol.enGb.chapters : [],
  };
}

function buildSeedRowFromBundle() {
  const b = COMPLETE_BUNDLE_PRODUCT;
  return {
    id: b.id,
    slug: b.slug,
    is_bundle: true,
    is_active: true,
    volume_number: 0,
    segment_badge: b.segmentBadge || 'Promoção Especial • 30% de Desconto',
    accent_color: b.accentColor || 'amber',
    title: b.title,
    subtitle: b.subtitle || '',
    en_title: b.enTitle || '',
    en_subtitle: b.enSubtitle || '',
    price: Number(b.price ?? EBOOK_STORE_PRICING.bundlePrice),
    original_price: Number(b.originalPrice ?? EBOOK_STORE_PRICING.fullRetailTotal),
    discount_percent: Number(b.discountPercent ?? EBOOK_STORE_PRICING.bundleDiscountPercent),
    bilingual_badge: b.bilingualBadge || 'Edição Completa Bilíngue (PT-BR + EN-GB) • Arquivo Único PDF',
    author_name: b.authorName || AUTHOR_PROFILE.name,
    author_role: b.authorRole || AUTHOR_PROFILE.rolePt,
    reading_time_min: Number(b.readingTimeMin) || 220,
    cover_url: b.coverUrl || '/ebooks/covers/colecao-completa.jpg',
    illustration_url: b.illustrationUrl || '/ebooks/illustrations/ilus-08.jpg',
    illustration_caption_pt: 'Edição Completa ISAAC® Essential em PDF Único Bilíngue.',
    illustration_caption_en: 'Complete ISAAC® Essential Bilingual Master Edition.',
    executive_summary: b.subtitle || '',
    en_executive_summary: b.enSubtitle || '',
    trello_sources: [],
    visual_spec: {
      coverFile: 'colecao-completa.jpg',
      illustrationFile: 'ilus-08.jpg',
    },
    sales_kit: b.salesKit || {},
    en_sales_kit: {
      whatsappCopy: b.salesKit?.enWhatsappCopy || '',
    },
    chapters: [],
    en_chapters: [],
  };
}

async function ensureSeededCatalog() {
  if (seedCheckCompleted) return;
  const { data: existing, error } = await supabaseAdmin
    .from('izaque_ebooks_catalog')
    .select('id')
    .limit(1);

  if (error) {
    throw error;
  }

  if (!existing || existing.length === 0) {
    const seedRows = [
      ...ENRICHED_EBOOKS_CATALOG.map(buildSeedRowFromVolume),
      buildSeedRowFromBundle(),
    ];
    const { error: upsertErr } = await supabaseAdmin
      .from('izaque_ebooks_catalog')
      .upsert(seedRows, { onConflict: 'id', ignoreDuplicates: true });
    if (upsertErr) {
      throw upsertErr;
    }
    invalidateEbooksCatalogCache();
  }
  seedCheckCompleted = true;
}

export function mapRowToEbook(row, { includeStoragePath = true } = {}) {
  if (!row) return null;
  const isBundle = Boolean(row.is_bundle);
  const price = Number(row.price ?? (isBundle ? EBOOK_STORE_PRICING.bundlePrice : EBOOK_STORE_PRICING.individualPrice));
  const originalPrice =
    row.original_price !== null && row.original_price !== undefined
      ? Number(row.original_price)
      : price;
  const discountPercent = Number(row.discount_percent || 0);
  const savingsAmount = originalPrice > price ? Number((originalPrice - price).toFixed(2)) : 0;

  const chaptersPt = Array.isArray(row.chapters)
    ? row.chapters.map((c, i) => normalizeChapterItem(c, i))
    : [];
  const chaptersEn = Array.isArray(row.en_chapters)
    ? row.en_chapters.map((c, i) => normalizeChapterItem(c, i))
    : [];

  const salesKitPt = row.sales_kit && typeof row.sales_kit === 'object' ? row.sales_kit : {};
  const salesKitEn = row.en_sales_kit && typeof row.en_sales_kit === 'object' ? row.en_sales_kit : {};
  const visualSpec = row.visual_spec && typeof row.visual_spec === 'object' ? row.visual_spec : {};

  const enBlock = {
    title: row.en_title || '',
    subtitle: row.en_subtitle || '',
    executiveSummary: row.en_executive_summary || '',
    chapters: chaptersEn,
    salesKit: salesKitEn,
  };

  const dto = {
    id: row.id,
    slug: row.slug,
    isBundle,
    isActive: row.is_active !== false,
    volumeNumber: isBundle ? 0 : Number(row.volume_number) || 1,
    segmentBadge: row.segment_badge || '',
    accentColor: row.accent_color || (isBundle ? 'amber' : 'teal'),
    title: row.title,
    subtitle: row.subtitle || '',
    enTitle: row.en_title || '',
    enSubtitle: row.en_subtitle || '',
    price,
    originalPrice,
    discountPercent,
    savingsAmount,
    suggestedPrice: formatBrlCurrency(price),
    formattedPrice: formatBrlCurrency(price),
    formattedOriginalPrice: formatBrlCurrency(originalPrice),
    bilingualBadge: row.bilingual_badge || 'Português + Inglês Britânico no mesmo PDF',
    authorName: row.author_name || AUTHOR_PROFILE.name,
    authorRole: row.author_role || AUTHOR_PROFILE.rolePt,
    readingTimeMin: Number(row.reading_time_min) || 28,
    coverUrl: row.cover_url || '',
    illustrationUrl: row.illustration_url || '',
    illustrationCaptionPt: row.illustration_caption_pt || visualSpec.illustrationCaptionPt || '',
    illustrationCaptionEn: row.illustration_caption_en || visualSpec.illustrationCaptionEn || '',
    salesPagePath: `/loja/ebooks/${row.slug}`,
    executiveSummary: row.executive_summary || '',
    enExecutiveSummary: row.en_executive_summary || '',
    trelloSources: Array.isArray(row.trello_sources) ? row.trello_sources : [],
    visualSpec,
    salesKit: {
      ...salesKitPt,
      enWhatsappCopy: salesKitPt.enWhatsappCopy || salesKitEn.whatsappCopy || '',
      enHeadline: salesKitPt.enHeadline || salesKitEn.headline || '',
    },
    chapters: chaptersPt,
    enGb: enBlock,
    en: enBlock,
    chapterCount: chaptersPt.length,
    hasCustomPdf: Boolean(row.custom_pdf_storage_path),
    customPdfFileName: row.custom_pdf_file_name || null,
    customPdfSizeBytes: row.custom_pdf_size_bytes ? Number(row.custom_pdf_size_bytes) : null,
    customPdfUpdatedAt: row.custom_pdf_updated_at || null,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };

  if (includeStoragePath) {
    dto.customPdfStoragePath = row.custom_pdf_storage_path || null;
  }
  return dto;
}

async function fetchAllCatalogRows({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && catalogCache.rows && now - catalogCache.fetchedAt < CATALOG_CACHE_TTL_MS) {
    return catalogCache.rows;
  }

  try {
    await ensureSeededCatalog();
    const { data, error } = await supabaseAdmin
      .from('izaque_ebooks_catalog')
      .select('*')
      .order('is_bundle', { ascending: true })
      .order('volume_number', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) throw error;
    catalogCache = {
      fetchedAt: now,
      rows: data || [],
    };
    return catalogCache.rows;
  } catch (err) {
    console.warn('⚠️ [ebookCatalogService] Fallback para catálogo estático:', err.message);
    return [
      ...ENRICHED_EBOOKS_CATALOG.map((v) => ({
        ...buildSeedRowFromVolume(v),
        created_at: null,
        updated_at: null,
      })),
      {
        ...buildSeedRowFromBundle(),
        created_at: null,
        updated_at: null,
      },
    ];
  }
}

export async function getDynamicEbooksCatalog({
  includeInactive = false,
  forceRefresh = false,
  includeStoragePath = true,
} = {}) {
  const rawRows = await fetchAllCatalogRows({ forceRefresh });
  const mappedAll = rawRows.map((r) => mapRowToEbook(r, { includeStoragePath }));

  const volumes = mappedAll
    .filter((item) => !item.isBundle && (includeInactive || item.isActive))
    .sort((a, b) => (a.volumeNumber - b.volumeNumber) || String(a.id).localeCompare(String(b.id)));

  const bundleRaw =
    mappedAll.find((item) => item.isBundle) ||
    mapRowToEbook(buildSeedRowFromBundle(), { includeStoragePath });

  const activeVolumesForPricing = mappedAll.filter((item) => !item.isBundle && item.isActive);
  const retailSum = Number(
    activeVolumesForPricing.reduce((acc, v) => acc + Number(v.price || 0), 0).toFixed(2)
  );
  const effectiveRetailTotal = retailSum > 0 ? retailSum : EBOOK_STORE_PRICING.fullRetailTotal;
  const bundlePrice = Number(bundleRaw.price ?? EBOOK_STORE_PRICING.bundlePrice);
  const bundleSavings =
    effectiveRetailTotal > bundlePrice
      ? Number((effectiveRetailTotal - bundlePrice).toFixed(2))
      : 0;
  const computedDiscountPct =
    effectiveRetailTotal > 0 && bundleSavings > 0
      ? Math.round((bundleSavings / effectiveRetailTotal) * 100)
      : Number(bundleRaw.discountPercent || 0);

  const bundle = {
    ...bundleRaw,
    originalPrice: effectiveRetailTotal,
    formattedOriginalPrice: formatBrlCurrency(effectiveRetailTotal),
    savingsAmount: bundleSavings,
    discountPercent: computedDiscountPct,
    readingTimeMin:
      bundleRaw.readingTimeMin ||
      activeVolumesForPricing.reduce((acc, v) => acc + (v.readingTimeMin || 28), 0),
  };

  const individualMinPrice =
    activeVolumesForPricing.length > 0
      ? Math.min(...activeVolumesForPricing.map((v) => Number(v.price || 19.9)))
      : EBOOK_STORE_PRICING.individualPrice;

  const dynamicPricing = {
    individualPrice: individualMinPrice,
    bundleDiscountPercent: computedDiscountPct,
    fullRetailTotal: effectiveRetailTotal,
    bundlePrice,
    bundleSavings,
    volumeCount: activeVolumesForPricing.length,
    currency: 'BRL',
  };

  const dynamicMeta = {
    ...EBOOK_COLLECTION_META,
    pricing: dynamicPricing,
    commercialStrategy: {
      ...EBOOK_COLLECTION_META.commercialStrategy,
      individualTicketRange: `${formatBrlCurrency(individualMinPrice)} por volume avulso (Edição Bilíngue PT-BR + EN-GB)`,
      fullPassTicketRange: `${formatBrlCurrency(bundlePrice)} com ${computedDiscountPct}% OFF (de ${formatBrlCurrency(effectiveRetailTotal)}) — Arquivo Único em PDF com todos os ${activeVolumesForPricing.length || 8} eBooks Bilíngues`,
    },
  };

  return {
    collection: dynamicMeta,
    pricing: dynamicPricing,
    bundle,
    ebooks: volumes,
    allRecords: includeInactive ? [bundle, ...volumes] : [bundle, ...volumes].filter((i) => i.isActive),
  };
}

export async function getDynamicPublicStorePayload(baseUrl = 'https://isaac.lynxems.com.br') {
  const cleanBase = String(baseUrl || 'https://isaac.lynxems.com.br').replace(/\/$/, '');
  const catalog = await getDynamicEbooksCatalog({
    includeInactive: false,
    includeStoragePath: false,
  });

  const bundlePublic = {
    ...catalog.bundle,
    fullCoverUrl: resolveAbsoluteMediaUrl(catalog.bundle.coverUrl, cleanBase),
    fullIllustrationUrl: resolveAbsoluteMediaUrl(catalog.bundle.illustrationUrl, cleanBase),
    fullSalesUrl: `${cleanBase}${catalog.bundle.salesPagePath}`,
  };

  const publicEbooks = catalog.ebooks.map((v) => ({
    id: v.id,
    volumeNumber: v.volumeNumber,
    slug: v.slug,
    segmentBadge: v.segmentBadge,
    accentColor: v.accentColor,
    title: v.title,
    subtitle: v.subtitle,
    enTitle: v.enTitle || v.enGb?.title || '',
    enSubtitle: v.enSubtitle || v.enGb?.subtitle || '',
    price: v.price,
    formattedPrice: v.formattedPrice,
    bilingualBadge: v.bilingualBadge,
    readingTimeMin: v.readingTimeMin,
    authorName: v.authorName,
    authorRole: v.authorRole,
    coverUrl: v.coverUrl,
    fullCoverUrl: resolveAbsoluteMediaUrl(v.coverUrl, cleanBase),
    illustrationUrl: v.illustrationUrl,
    fullIllustrationUrl: resolveAbsoluteMediaUrl(v.illustrationUrl, cleanBase),
    salesPagePath: v.salesPagePath,
    fullSalesUrl: `${cleanBase}${v.salesPagePath}`,
    executiveSummary: v.executiveSummary,
    enExecutiveSummary: v.enExecutiveSummary || v.enGb?.executiveSummary || '',
    hasCustomPdf: Boolean(v.hasCustomPdf),
    salesKit: v.salesKit,
    chaptersPreview: (v.chapters || []).map((c) => ({
      number: c.number,
      title: c.title,
      frameworkTitle: c.frameworkTitle,
    })),
    enChaptersPreview: (v.enGb?.chapters || []).map((c) => ({
      number: c.number,
      title: c.title,
      frameworkTitle: c.frameworkTitle,
    })),
    chapterCount: (v.chapters || []).length,
  }));

  return {
    meta: catalog.collection,
    author: {
      ...AUTHOR_PROFILE,
      photoUrl: `${cleanBase}/ebooks/thiago-prata.jpg`,
    },
    pricing: catalog.pricing,
    bundle: bundlePublic,
    completeBundle: bundlePublic,
    ebooks: publicEbooks,
  };
}

export async function findDynamicEbookProduct(slugOrId = '', { includeInactive = false } = {}) {
  const clean = String(slugOrId || '').trim().toLowerCase();
  if (!clean) return null;
  const catalog = await getDynamicEbooksCatalog({ includeInactive, includeStoragePath: true });

  if (clean === 'colecao-completa' || clean === 'bundle-all-8' || clean === 'todos') {
    if (!includeInactive && !catalog.bundle.isActive) return null;
    return catalog.bundle;
  }

  return (
    catalog.ebooks.find(
      (v) => v.slug.toLowerCase() === clean || v.id.toLowerCase() === clean
    ) ||
    findEbookProductBySlug(clean) ||
    null
  );
}

async function resolveRecordRowByIdOrSlug(idOrSlug) {
  await ensureSeededCatalog();
  const clean = String(idOrSlug || '').trim();
  if (!clean) throw new Error('Identificador do eBook não informado.');

  const { data: byId } = await supabaseAdmin
    .from('izaque_ebooks_catalog')
    .select('*')
    .eq('id', clean)
    .maybeSingle();
  if (byId) return byId;

  const { data: bySlug } = await supabaseAdmin
    .from('izaque_ebooks_catalog')
    .select('*')
    .eq('slug', clean.toLowerCase())
    .maybeSingle();
  if (bySlug) return bySlug;

  throw new Error(`eBook "${clean}" não encontrado.`);
}

function buildMutationFields(payload = {}, { isBundle = false, isCreate = false } = {}) {
  const fields = {};

  if (payload.title !== undefined) {
    const cleanTitle = String(payload.title || '').trim();
    if (!cleanTitle) throw new Error('O título do eBook é obrigatório.');
    fields.title = cleanTitle;
  } else if (isCreate) {
    throw new Error('O título do eBook é obrigatório.');
  }

  if (payload.subtitle !== undefined) fields.subtitle = String(payload.subtitle || '').trim();
  if (payload.enTitle !== undefined) fields.en_title = String(payload.enTitle || '').trim();
  if (payload.enSubtitle !== undefined) fields.en_subtitle = String(payload.enSubtitle || '').trim();
  if (payload.segmentBadge !== undefined) fields.segment_badge = String(payload.segmentBadge || '').trim();
  if (payload.accentColor !== undefined) {
    const allowedColors = ['teal', 'indigo', 'amber', 'emerald', 'rose', 'sky', 'violet', 'stone'];
    const c = String(payload.accentColor || 'teal').trim().toLowerCase();
    fields.accent_color = allowedColors.includes(c) ? c : 'teal';
  }
  if (payload.isActive !== undefined) fields.is_active = Boolean(payload.isActive);
  if (payload.volumeNumber !== undefined && !isBundle) {
    const vol = Number(payload.volumeNumber);
    if (Number.isFinite(vol) && vol >= 1 && vol <= 999) {
      fields.volume_number = Math.round(vol);
    }
  }
  if (payload.price !== undefined) {
    const p = Number(String(payload.price).replace(',', '.'));
    if (!Number.isFinite(p) || p < 0) {
      throw new Error('Informe um preço válido maior ou igual a zero.');
    }
    fields.price = Number(p.toFixed(2));
  }
  if (payload.originalPrice !== undefined && payload.originalPrice !== null && payload.originalPrice !== '') {
    const op = Number(String(payload.originalPrice).replace(',', '.'));
    if (Number.isFinite(op) && op >= 0) {
      fields.original_price = Number(op.toFixed(2));
    }
  }
  if (payload.discountPercent !== undefined) {
    const dp = Number(payload.discountPercent);
    if (Number.isFinite(dp) && dp >= 0 && dp <= 100) {
      fields.discount_percent = Math.round(dp);
    }
  }
  if (payload.bilingualBadge !== undefined) {
    fields.bilingual_badge = String(payload.bilingualBadge || '').trim();
  }
  if (payload.authorName !== undefined) {
    fields.author_name = String(payload.authorName || '').trim() || AUTHOR_PROFILE.name;
  }
  if (payload.authorRole !== undefined) {
    fields.author_role = String(payload.authorRole || '').trim();
  }
  if (payload.readingTimeMin !== undefined) {
    const mins = Number(payload.readingTimeMin);
    if (Number.isFinite(mins) && mins >= 1 && mins <= 2000) {
      fields.reading_time_min = Math.round(mins);
    }
  }
  if (payload.coverUrl !== undefined) fields.cover_url = String(payload.coverUrl || '').trim();
  if (payload.illustrationUrl !== undefined) {
    fields.illustration_url = String(payload.illustrationUrl || '').trim();
  }
  if (payload.illustrationCaptionPt !== undefined) {
    fields.illustration_caption_pt = String(payload.illustrationCaptionPt || '').trim();
  }
  if (payload.illustrationCaptionEn !== undefined) {
    fields.illustration_caption_en = String(payload.illustrationCaptionEn || '').trim();
  }
  if (payload.executiveSummary !== undefined) {
    fields.executive_summary = String(payload.executiveSummary || '').trim();
  }
  if (payload.enExecutiveSummary !== undefined) {
    fields.en_executive_summary = String(payload.enExecutiveSummary || '').trim();
  }
  if (Array.isArray(payload.trelloSources)) {
    fields.trello_sources = payload.trelloSources
      .map((s) => String(s || '').trim())
      .filter(Boolean);
  }
  if (payload.salesKit && typeof payload.salesKit === 'object') {
    fields.sales_kit = {
      targetAudience: String(payload.salesKit.targetAudience || '').trim(),
      corePain: String(payload.salesKit.corePain || '').trim(),
      transformationPromise: String(payload.salesKit.transformationPromise || '').trim(),
      headline: String(payload.salesKit.headline || '').trim(),
      whatsappCopy: String(payload.salesKit.whatsappCopy || '').trim(),
      enWhatsappCopy: String(payload.salesKit.enWhatsappCopy || '').trim(),
      enHeadline: String(payload.salesKit.enHeadline || '').trim(),
      deliverables: Array.isArray(payload.salesKit.deliverables)
        ? payload.salesKit.deliverables.map((d) => String(d || '').trim()).filter(Boolean)
        : [],
    };
  }
  if (payload.enSalesKit && typeof payload.enSalesKit === 'object') {
    fields.en_sales_kit = payload.enSalesKit;
  }
  if (Array.isArray(payload.chapters)) {
    fields.chapters = payload.chapters.map((ch, i) => normalizeChapterItem(ch, i));
  }
  if (Array.isArray(payload.enChapters)) {
    fields.en_chapters = payload.enChapters.map((ch, i) => normalizeChapterItem(ch, i));
  }
  if (payload.en && typeof payload.en === 'object') {
    if (payload.en.title !== undefined) fields.en_title = String(payload.en.title || '').trim();
    if (payload.en.subtitle !== undefined) fields.en_subtitle = String(payload.en.subtitle || '').trim();
    if (payload.en.executiveSummary !== undefined) {
      fields.en_executive_summary = String(payload.en.executiveSummary || '').trim();
    }
    if (Array.isArray(payload.en.chapters)) {
      fields.en_chapters = payload.en.chapters.map((ch, i) => normalizeChapterItem(ch, i));
    }
  }

  return fields;
}

export async function createSuperAdminEbook(payload = {}) {
  await ensureSeededCatalog();
  const baseFields = buildMutationFields(payload, { isBundle: false, isCreate: true });

  const cleanSlug = slugifyText(payload.slug || payload.title || '') || `ebook-${Date.now()}`;
  const { data: existingRows } = await supabaseAdmin
    .from('izaque_ebooks_catalog')
    .select('id, slug, volume_number, is_bundle');

  const usedSlugs = new Set((existingRows || []).map((r) => String(r.slug).toLowerCase()));
  const usedIds = new Set((existingRows || []).map((r) => String(r.id).toLowerCase()));

  let finalSlug = cleanSlug;
  let counter = 2;
  while (usedSlugs.has(finalSlug)) {
    finalSlug = `${cleanSlug}-${counter}`;
    counter += 1;
  }

  let newId = `vol-${String((existingRows || []).filter((r) => !r.is_bundle).length + 1).padStart(2, '0')}`;
  if (usedIds.has(newId.toLowerCase())) {
    newId = `ebook-${finalSlug.slice(0, 32)}-${crypto.randomBytes(2).toString('hex')}`;
  }

  const maxVol = (existingRows || [])
    .filter((r) => !r.is_bundle)
    .reduce((max, r) => Math.max(max, Number(r.volume_number) || 0), 0);

  const nowIso = new Date().toISOString();
  const insertRow = {
    id: newId,
    slug: finalSlug,
    is_bundle: false,
    is_active: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
    volume_number: baseFields.volume_number || maxVol + 1,
    segment_badge: baseFields.segment_badge || `Vol. ${String(maxVol + 1).padStart(2, '0')} • Novo`,
    accent_color: baseFields.accent_color || 'teal',
    price: baseFields.price ?? EBOOK_STORE_PRICING.individualPrice,
    original_price: baseFields.original_price ?? baseFields.price ?? EBOOK_STORE_PRICING.individualPrice,
    discount_percent: baseFields.discount_percent ?? 0,
    bilingual_badge: baseFields.bilingual_badge || 'Edição Oficial Plataforma ISAAC®',
    author_name: baseFields.author_name || AUTHOR_PROFILE.name,
    author_role: baseFields.author_role || AUTHOR_PROFILE.rolePt,
    reading_time_min: baseFields.reading_time_min || 25,
    cover_url: baseFields.cover_url || '/ebooks/covers/colecao-completa.jpg',
    illustration_url: baseFields.illustration_url || '',
    ...baseFields,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const { data: inserted, error } = await supabaseAdmin
    .from('izaque_ebooks_catalog')
    .insert(insertRow)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao criar eBook: ${error.message}`);
  }

  invalidateEbooksCatalogCache();
  return mapRowToEbook(inserted);
}

export async function updateSuperAdminEbook(idOrSlug, payload = {}) {
  const existing = await resolveRecordRowByIdOrSlug(idOrSlug);
  const isBundle = Boolean(existing.is_bundle);
  const fields = buildMutationFields(payload, { isBundle, isCreate: false });

  if (payload.slug !== undefined && !isBundle) {
    const candidateSlug = slugifyText(payload.slug);
    if (!candidateSlug) {
      throw new Error('Slug inválido para o eBook.');
    }
    if (candidateSlug !== existing.slug) {
      const { data: clash } = await supabaseAdmin
        .from('izaque_ebooks_catalog')
        .select('id')
        .eq('slug', candidateSlug)
        .neq('id', existing.id)
        .maybeSingle();
      if (clash) {
        throw new Error(`Já existe outro eBook usando o slug "${candidateSlug}".`);
      }
      fields.slug = candidateSlug;
    }
  }

  fields.updated_at = new Date().toISOString();

  const { data: updated, error } = await supabaseAdmin
    .from('izaque_ebooks_catalog')
    .update(fields)
    .eq('id', existing.id)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao atualizar eBook: ${error.message}`);
  }

  invalidateEbooksCatalogCache();
  return mapRowToEbook(updated);
}

export async function deleteSuperAdminEbook(idOrSlug) {
  const existing = await resolveRecordRowByIdOrSlug(idOrSlug);
  if (existing.is_bundle) {
    throw new Error('O Pacote Completo (Coleção) não pode ser excluído; você pode editá-lo ou ocultá-lo da loja.');
  }

  if (existing.custom_pdf_storage_path) {
    await supabaseAdmin.storage
      .from(PRIVATE_PDF_BUCKET)
      .remove([existing.custom_pdf_storage_path])
      .catch(() => {});
  }

  const { error } = await supabaseAdmin
    .from('izaque_ebooks_catalog')
    .delete()
    .eq('id', existing.id);

  if (error) {
    throw new Error(`Erro ao excluir eBook: ${error.message}`);
  }

  invalidateEbooksCatalogCache();
  return { deletedId: existing.id, slug: existing.slug };
}

export async function uploadSuperAdminEbookPdf(idOrSlug, { fileName = 'ebook.pdf', base64Data = '' } = {}) {
  const existing = await resolveRecordRowByIdOrSlug(idOrSlug);
  const rawBase64 = String(base64Data || '').replace(/^data:application\/pdf;base64,/i, '').trim();
  if (!rawBase64) {
    throw new Error('Nenhum conteúdo PDF recebido.');
  }

  const pdfBuffer = Buffer.from(rawBase64, 'base64');
  if (pdfBuffer.length < 16) {
    throw new Error('Arquivo PDF inválido ou vazio.');
  }
  if (pdfBuffer.length > MAX_PDF_BYTES) {
    throw new Error('O arquivo PDF excede o limite máximo de 25 MB.');
  }
  const magic = pdfBuffer.subarray(0, 5).toString('ascii');
  if (magic !== '%PDF-') {
    throw new Error('O arquivo enviado não possui assinatura PDF válida (%PDF-).');
  }

  await ensureStorageBucket(PRIVATE_PDF_BUCKET, {
    public: false,
    fileSizeLimit: MAX_PDF_BYTES + 1024 * 1024,
    allowedMimeTypes: ['application/pdf'],
  });

  const safeBaseName =
    String(fileName || `${existing.slug}.pdf`)
      .replace(/[^\w.\-() ]+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 90) || `${existing.slug}.pdf`;
  const finalName = safeBaseName.toLowerCase().endsWith('.pdf') ? safeBaseName : `${safeBaseName}.pdf`;
  const storagePath = `ebooks/${existing.id}/${Date.now()}-${finalName.replace(/\s+/g, '_')}`;

  const { error: uploadErr } = await supabaseAdmin.storage
    .from(PRIVATE_PDF_BUCKET)
    .upload(storagePath, pdfBuffer, {
      contentType: 'application/pdf',
      upsert: false,
    });

  if (uploadErr) {
    throw new Error(`Falha ao enviar PDF ao Storage: ${uploadErr.message}`);
  }

  if (existing.custom_pdf_storage_path && existing.custom_pdf_storage_path !== storagePath) {
    await supabaseAdmin.storage
      .from(PRIVATE_PDF_BUCKET)
      .remove([existing.custom_pdf_storage_path])
      .catch(() => {});
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error: updateErr } = await supabaseAdmin
    .from('izaque_ebooks_catalog')
    .update({
      custom_pdf_storage_path: storagePath,
      custom_pdf_file_name: finalName,
      custom_pdf_size_bytes: pdfBuffer.length,
      custom_pdf_updated_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', existing.id)
    .select('*')
    .single();

  if (updateErr) {
    await supabaseAdmin.storage.from(PRIVATE_PDF_BUCKET).remove([storagePath]).catch(() => {});
    throw new Error(`Falha ao registrar PDF do eBook no banco: ${updateErr.message}`);
  }

  invalidateEbooksCatalogCache();
  return mapRowToEbook(updated);
}

export async function removeSuperAdminEbookPdf(idOrSlug) {
  const existing = await resolveRecordRowByIdOrSlug(idOrSlug);
  if (existing.custom_pdf_storage_path) {
    await supabaseAdmin.storage
      .from(PRIVATE_PDF_BUCKET)
      .remove([existing.custom_pdf_storage_path])
      .catch(() => {});
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error } = await supabaseAdmin
    .from('izaque_ebooks_catalog')
    .update({
      custom_pdf_storage_path: null,
      custom_pdf_file_name: null,
      custom_pdf_size_bytes: null,
      custom_pdf_updated_at: null,
      updated_at: nowIso,
    })
    .eq('id', existing.id)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao restaurar PDF automático: ${error.message}`);
  }

  invalidateEbooksCatalogCache();
  return mapRowToEbook(updated);
}

export async function uploadSuperAdminEbookCover(
  idOrSlug,
  { fileName = 'cover.jpg', mimeType = 'image/jpeg', base64Data = '' } = {}
) {
  const existing = await resolveRecordRowByIdOrSlug(idOrSlug);
  const rawBase64 = String(base64Data || '')
    .replace(/^data:image\/[a-z0-9+.-]+;base64,/i, '')
    .trim();
  if (!rawBase64) {
    throw new Error('Nenhuma imagem recebida.');
  }

  const allowedMimes = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  const normMime = String(mimeType || 'image/jpeg').toLowerCase();
  const ext = allowedMimes[normMime] || 'jpg';

  const imgBuffer = Buffer.from(rawBase64, 'base64');
  if (imgBuffer.length < 16) {
    throw new Error('Arquivo de imagem inválido ou vazio.');
  }
  if (imgBuffer.length > MAX_COVER_BYTES) {
    throw new Error('A imagem de capa excede o limite de 5 MB.');
  }

  await ensureStorageBucket(PUBLIC_COVER_BUCKET, {
    public: true,
    fileSizeLimit: MAX_COVER_BYTES + 512 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  });

  const safePrefix = slugifyText(fileName.replace(/\.[^.]+$/, '')) || existing.slug;
  const storagePath = `covers/${existing.id}/${Date.now()}-${safePrefix.slice(0, 40)}.${ext}`;

  const { error: uploadErr } = await supabaseAdmin.storage
    .from(PUBLIC_COVER_BUCKET)
    .upload(storagePath, imgBuffer, {
      contentType: normMime === 'image/jpg' ? 'image/jpeg' : normMime,
      upsert: false,
    });

  if (uploadErr) {
    throw new Error(`Falha ao enviar capa ao Storage: ${uploadErr.message}`);
  }

  const { data: pubData } = supabaseAdmin.storage
    .from(PUBLIC_COVER_BUCKET)
    .getPublicUrl(storagePath);

  const coverUrl = pubData?.publicUrl || '';
  if (!coverUrl) {
    throw new Error('Não foi possível obter a URL pública da capa.');
  }

  const { data: updated, error: updateErr } = await supabaseAdmin
    .from('izaque_ebooks_catalog')
    .update({
      cover_url: coverUrl,
      updated_at: new Date().toISOString(),
    })
    .eq('id', existing.id)
    .select('*')
    .single();

  if (updateErr) {
    throw new Error(`Erro ao atualizar URL da capa: ${updateErr.message}`);
  }

  invalidateEbooksCatalogCache();
  return {
    coverUrl,
    ebook: mapRowToEbook(updated),
  };
}

export async function resolveOfficialEbookPdf({
  slugOrId,
  buyerName = '',
  purchaseDateStr = '',
  includeInactive = false,
} = {}) {
  const catalog = await getDynamicEbooksCatalog({ includeInactive, includeStoragePath: true });
  const clean = String(slugOrId || '').trim().toLowerCase();

  let product = null;
  if (clean === 'colecao-completa' || clean === 'bundle-all-8' || clean === 'todos') {
    product = catalog.bundle;
  } else {
    product =
      catalog.ebooks.find(
        (v) => v.slug.toLowerCase() === clean || v.id.toLowerCase() === clean
      ) || null;
  }

  if (!product) {
    throw new Error(`eBook "${slugOrId}" não encontrado no catálogo.`);
  }

  if (product.customPdfStoragePath) {
    const { data: blobData, error: dlErr } = await supabaseAdmin.storage
      .from(PRIVATE_PDF_BUCKET)
      .download(product.customPdfStoragePath);

    if (dlErr || !blobData) {
      throw new Error(`Erro ao baixar o PDF personalizado no Storage: ${dlErr?.message || 'arquivo indisponível'}`);
    }

    const arrayBuf = await blobData.arrayBuffer();
    const pdfBuffer = Buffer.from(arrayBuf);
    const fileName = product.customPdfFileName || getEbookPdfFileName(product.slug, product);
    return {
      pdfBuffer,
      fileName,
      isCustomPdf: true,
      product,
    };
  }

  const pdfBuffer = await generateEbookBilingualPdfBuffer({
    slugOrId: product.slug,
    buyerName,
    purchaseDateStr,
    productOverride: product,
    allVolumesOverride: catalog.ebooks,
  });

  return {
    pdfBuffer,
    fileName: getEbookPdfFileName(product.slug, product),
    isCustomPdf: false,
    product,
  };
}
