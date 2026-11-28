import React, { useState } from 'react';
import {
  X,
  Save,
  Loader2,
  BookOpen,
  Image as ImageIcon,
  DollarSign,
  Layers,
  Plus,
  Trash2,
  Upload,
  Eye,
  EyeOff,
  AlertTriangle,
} from 'lucide-react';
import {
  createSuperAdminEbook,
  updateSuperAdminEbook,
  uploadSuperAdminEbookCover,
} from '../services/ebookStoreApi';

const ACCENT_OPTIONS = [
  { value: 'teal', label: 'Teal (Esmeralda Profundo)' },
  { value: 'indigo', label: 'Índigo (Safira)' },
  { value: 'amber', label: 'Âmbar (Ouro Editorial)' },
  { value: 'emerald', label: 'Verde (Vitalidade)' },
  { value: 'rose', label: 'Rosé (Propósito)' },
  { value: 'sky', label: 'Azul Céu (Expansão)' },
  { value: 'violet', label: 'Violeta (Consciência)' },
  { value: 'stone', label: 'Neutro (Clássico)' },
];

function createEmptyChapter(number = 1) {
  return {
    number,
    title: '',
    coreExplanation: '',
    deepDive: '',
    caseStudy: '',
    clarityKey: '',
    frameworkTitle: '',
    frameworkItems: [],
    practicalExercise: '',
  };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

export default function EbookEditorialFormModal({
  mode = 'edit', // 'create' | 'edit'
  initialEbook = null,
  suggestedVolumeNumber = 9,
  onClose,
  onSaved,
}) {
  const isCreate = mode === 'create';
  const isBundle = !isCreate && Boolean(initialEbook?.isBundle);

  const [modalTab, setModalTab] = useState('general'); // 'general' | 'media' | 'sales' | 'chapters'
  const [chaptersLang, setChaptersLang] = useState('pt'); // 'pt' | 'en'
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState(() => {
    const src = isCreate ? {} : initialEbook || {};
    const ptChapters = Array.isArray(src.chapters) ? src.chapters : [];
    const enChapters = Array.isArray(src.en?.chapters)
      ? src.en.chapters
      : Array.isArray(src.enGb?.chapters)
        ? src.enGb.chapters
        : [];
    const sk = src.salesKit || {};
    return {
      title: src.title || '',
      subtitle: src.subtitle || '',
      enTitle: src.enTitle || src.en?.title || '',
      enSubtitle: src.enSubtitle || src.en?.subtitle || '',
      slug: src.slug || '',
      volumeNumber: isBundle ? 0 : Number(src.volumeNumber || suggestedVolumeNumber || 1),
      segmentBadge: src.segmentBadge || '',
      accentColor: src.accentColor || (isBundle ? 'amber' : 'teal'),
      price: src.price !== undefined ? String(src.price) : '19.90',
      originalPrice:
        src.originalPrice !== undefined && src.originalPrice !== null
          ? String(src.originalPrice)
          : '',
      discountPercent: src.discountPercent !== undefined ? String(src.discountPercent) : '0',
      bilingualBadge: src.bilingualBadge || 'Português + Inglês Britânico no mesmo PDF',
      authorName: src.authorName || 'Thiago Prata',
      authorRole: src.authorRole || 'Mentor & Idealizador da Plataforma ISAAC®',
      readingTimeMin: String(src.readingTimeMin || 28),
      isActive: src.isActive !== false,
      coverUrl: src.coverUrl || '/ebooks/covers/colecao-completa.jpg',
      illustrationUrl: src.illustrationUrl || '',
      illustrationCaptionPt: src.illustrationCaptionPt || '',
      illustrationCaptionEn: src.illustrationCaptionEn || '',
      executiveSummary: src.executiveSummary || '',
      enExecutiveSummary: src.enExecutiveSummary || src.en?.executiveSummary || '',
      salesKit: {
        targetAudience: sk.targetAudience || '',
        corePain: sk.corePain || '',
        transformationPromise: sk.transformationPromise || '',
        headline: sk.headline || '',
        whatsappCopy: sk.whatsappCopy || '',
        enHeadline: sk.enHeadline || '',
        enWhatsappCopy: sk.enWhatsappCopy || '',
        deliverablesText: Array.isArray(sk.deliverables) ? sk.deliverables.join('\n') : '',
      },
      chaptersPt: ptChapters.map((c, idx) => ({
        number: Number(c.number) || idx + 1,
        title: c.title || '',
        coreExplanation: c.coreExplanation || '',
        deepDive: c.deepDive || (Array.isArray(c.deepParagraphs) ? c.deepParagraphs.join('\n\n') : ''),
        caseStudy: c.caseStudy || '',
        clarityKey: c.clarityKey || '',
        frameworkTitle: c.frameworkTitle || '',
        frameworkItemsText: Array.isArray(c.frameworkItems) ? c.frameworkItems.join('\n') : '',
        practicalExercise: c.practicalExercise || '',
      })),
      chaptersEn: enChapters.map((c, idx) => ({
        number: Number(c.number) || idx + 1,
        title: c.title || '',
        coreExplanation: c.coreExplanation || '',
        deepDive: c.deepDive || (Array.isArray(c.deepParagraphs) ? c.deepParagraphs.join('\n\n') : ''),
        caseStudy: c.caseStudy || '',
        clarityKey: c.clarityKey || '',
        frameworkTitle: c.frameworkTitle || '',
        frameworkItemsText: Array.isArray(c.frameworkItems) ? c.frameworkItems.join('\n') : '',
        practicalExercise: c.practicalExercise || '',
      })),
    };
  });

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
      setFormError('Selecione uma imagem JPG, PNG ou WebP para a capa.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('A imagem da capa deve ter no máximo 5 MB.');
      return;
    }
    if (isCreate || !initialEbook?.id) {
      setFormError('Salve primeiro o novo eBook para enviar uma imagem de capa do seu computador.');
      return;
    }

    setUploadingCover(true);
    setFormError('');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await uploadSuperAdminEbookCover(initialEbook.id, {
        fileName: file.name,
        mimeType: file.type,
        base64Data: dataUrl,
      });
      if (res?.coverUrl) {
        setForm((prev) => ({ ...prev, coverUrl: res.coverUrl }));
      }
    } catch (err) {
      setFormError(err.message || 'Erro ao enviar nova imagem de capa.');
    } finally {
      setUploadingCover(false);
    }
  };

  const activeChapterListKey = chaptersLang === 'en' ? 'chaptersEn' : 'chaptersPt';
  const activeChapters = form[activeChapterListKey];

  const handleUpdateChapter = (idx, key, val) => {
    setForm((prev) => {
      const next = [...prev[activeChapterListKey]];
      next[idx] = { ...next[idx], [key]: val };
      return { ...prev, [activeChapterListKey]: next };
    });
  };

  const handleAddChapter = () => {
    setForm((prev) => {
      const list = prev[activeChapterListKey];
      const nextNum = list.length + 1;
      return {
        ...prev,
        [activeChapterListKey]: [
          ...list,
          { ...createEmptyChapter(nextNum), frameworkItemsText: '' },
        ],
      };
    });
  };

  const handleRemoveChapter = (idx) => {
    setForm((prev) => {
      const list = prev[activeChapterListKey].filter((_, i) => i !== idx);
      return { ...prev, [activeChapterListKey]: list };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError('O título do eBook em Português é obrigatório.');
      setModalTab('general');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const mapChaptersOut = (arr) =>
        arr.map((c, idx) => ({
          number: Number(c.number) || idx + 1,
          title: c.title.trim() || `Capítulo ${idx + 1}`,
          coreExplanation: c.coreExplanation.trim(),
          deepDive: c.deepDive.trim(),
          caseStudy: c.caseStudy.trim(),
          clarityKey: c.clarityKey.trim(),
          frameworkTitle: c.frameworkTitle.trim(),
          frameworkItems: String(c.frameworkItemsText || '')
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean),
          practicalExercise: c.practicalExercise.trim(),
        }));

      const payload = {
        title: form.title.trim(),
        subtitle: form.subtitle.trim(),
        enTitle: form.enTitle.trim(),
        enSubtitle: form.enSubtitle.trim(),
        ...(!isBundle && form.slug.trim() ? { slug: form.slug.trim() } : {}),
        ...(!isBundle ? { volumeNumber: Number(form.volumeNumber) || 1 } : {}),
        segmentBadge: form.segmentBadge.trim(),
        accentColor: form.accentColor,
        price: Number(String(form.price).replace(',', '.')) || 0,
        ...(form.originalPrice !== ''
          ? { originalPrice: Number(String(form.originalPrice).replace(',', '.')) || 0 }
          : {}),
        discountPercent: Number(form.discountPercent) || 0,
        bilingualBadge: form.bilingualBadge.trim(),
        authorName: form.authorName.trim() || 'Thiago Prata',
        authorRole: form.authorRole.trim(),
        readingTimeMin: Number(form.readingTimeMin) || 28,
        isActive: Boolean(form.isActive),
        coverUrl: form.coverUrl.trim(),
        illustrationUrl: form.illustrationUrl.trim(),
        illustrationCaptionPt: form.illustrationCaptionPt.trim(),
        illustrationCaptionEn: form.illustrationCaptionEn.trim(),
        executiveSummary: form.executiveSummary.trim(),
        enExecutiveSummary: form.enExecutiveSummary.trim(),
        salesKit: {
          targetAudience: form.salesKit.targetAudience.trim(),
          corePain: form.salesKit.corePain.trim(),
          transformationPromise: form.salesKit.transformationPromise.trim(),
          headline: form.salesKit.headline.trim(),
          whatsappCopy: form.salesKit.whatsappCopy.trim(),
          enHeadline: form.salesKit.enHeadline.trim(),
          enWhatsappCopy: form.salesKit.enWhatsappCopy.trim(),
          deliverables: String(form.salesKit.deliverablesText || '')
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean),
        },
        chapters: mapChaptersOut(form.chaptersPt),
        enChapters: mapChaptersOut(form.chaptersEn),
      };

      const savedEbook = isCreate
        ? await createSuperAdminEbook(payload)
        : await updateSuperAdminEbook(initialEbook.id, payload);

      onSaved?.(savedEbook, isCreate);
    } catch (err) {
      setFormError(err.message || 'Erro ao salvar dados do eBook.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl border border-stone-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Cabeçalho do Modal */}
        <div className="px-5 sm:px-7 py-4 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-stone-50/80 dark:bg-slate-950/60">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              {isCreate
                ? 'Cadastro Editorial SuperAdmin'
                : isBundle
                  ? 'Edição do Pacote Completo (Coleção)'
                  : `Edição Completa • Volume ${String(form.volumeNumber).padStart(2, '0')}`}
            </span>
            <h2 className="text-base sm:text-lg font-serif font-bold text-stone-900 dark:text-white">
              {isCreate ? 'Cadastrar Novo eBook na Plataforma' : initialEbook?.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-stone-200/70 dark:bg-slate-800 hover:bg-stone-300 dark:hover:bg-slate-700 text-stone-600 dark:text-stone-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Abas Internas do Modal */}
        <div className="px-5 sm:px-7 py-2.5 border-b border-stone-200 dark:border-slate-800 flex flex-wrap gap-1.5 bg-white dark:bg-slate-900">
          {[
            { id: 'general', label: 'Dados Gerais & Preço', icon: DollarSign },
            { id: 'media', label: 'Capa & Visibilidade', icon: ImageIcon },
            { id: 'sales', label: 'Sinopse & Kit Comercial', icon: Layers },
            ...(!isBundle ? [{ id: 'chapters', label: 'Capítulos (PT / EN)', icon: BookOpen }] : []),
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setModalTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                  modalTab === tab.id
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Formulário Scrollável */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5">
          {formError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          {/* TAB 1: DADOS GERAIS & PREÇO */}
          {modalTab === 'general' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Título Principal (Português) *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Ex: O Despertar da Clareza..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm outline-none focus:border-teal-600"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Subtítulo (Português)
                  </label>
                  <textarea
                    rows={2}
                    value={form.subtitle}
                    onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Título em Inglês (EN-GB)
                  </label>
                  <input
                    type="text"
                    value={form.enTitle}
                    onChange={(e) => setForm((p) => ({ ...p, enTitle: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Subtítulo em Inglês (EN-GB)
                  </label>
                  <input
                    type="text"
                    value={form.enSubtitle}
                    onChange={(e) => setForm((p) => ({ ...p, enSubtitle: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Slug da Página de Vendas (/loja/ebooks/slug)
                  </label>
                  <input
                    type="text"
                    disabled={isBundle}
                    value={form.slug}
                    onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                    placeholder="gerado-automaticamente-se-vazio"
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600 disabled:opacity-60"
                  />
                  {!isCreate && !isBundle && form.slug !== initialEbook?.slug && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" /> Alterar o slug muda o link público da página de vendas deste eBook.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Selo / Segmento (Badge)
                  </label>
                  <input
                    type="text"
                    value={form.segmentBadge}
                    onChange={(e) => setForm((p) => ({ ...p, segmentBadge: e.target.value }))}
                    placeholder="Ex: 1. Fundamentos & Clareza"
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                      Preço de Venda (R$) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={form.price}
                      onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                      className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs font-bold text-emerald-700 dark:text-emerald-400 outline-none focus:border-teal-600"
                    />
                  </div>
                  {!isBundle && (
                    <div>
                      <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                        Ordem / Volume Nº
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="999"
                        value={form.volumeNumber}
                        onChange={(e) => setForm((p) => ({ ...p, volumeNumber: e.target.value }))}
                        className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                      />
                    </div>
                  )}
                  {isBundle && (
                    <div>
                      <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                        Preço Original Riscado (R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.originalPrice}
                        onChange={(e) => setForm((p) => ({ ...p, originalPrice: e.target.value }))}
                        className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                      Cor do Tema
                    </label>
                    <select
                      value={form.accentColor}
                      onChange={(e) => setForm((p) => ({ ...p, accentColor: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                    >
                      {ACCENT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                      Leitura (min)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={form.readingTimeMin}
                      onChange={(e) => setForm((p) => ({ ...p, readingTimeMin: e.target.value }))}
                      className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Nome do Autor
                  </label>
                  <input
                    type="text"
                    value={form.authorName}
                    onChange={(e) => setForm((p) => ({ ...p, authorName: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Cargo / Assinatura do Autor
                  </label>
                  <input
                    type="text"
                    value={form.authorRole}
                    onChange={(e) => setForm((p) => ({ ...p, authorRole: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Selo Bilíngue / Formato
                  </label>
                  <input
                    type="text"
                    value={form.bilingualBadge}
                    onChange={(e) => setForm((p) => ({ ...p, bilingualBadge: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CAPA & VISIBILIDADE */}
          {modalTab === 'media' && (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold text-stone-900 dark:text-white flex items-center gap-1.5">
                    {form.isActive ? (
                      <Eye className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <EyeOff className="w-4 h-4 text-amber-600" />
                    )}
                    <span>Visibilidade na Loja Pública (/loja/ebooks)</span>
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    Quando desativado, o eBook fica salvo apenas aqui no Estúdio SuperAdmin e não aparece para compra pública.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, isActive: !p.isActive }))}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition shrink-0 ${
                    form.isActive
                      ? 'bg-emerald-600 text-white'
                      : 'bg-stone-300 dark:bg-slate-700 text-stone-800 dark:text-stone-200'
                  }`}
                >
                  {form.isActive ? 'Ativo na Loja' : 'Oculto na Loja'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
                <div className="sm:col-span-4 space-y-2.5">
                  <span className="block text-xs font-bold text-stone-700 dark:text-stone-200">
                    Prévia da Capa
                  </span>
                  <div className="aspect-[3/4.25] rounded-2xl overflow-hidden bg-stone-200 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 flex items-center justify-center">
                    {form.coverUrl ? (
                      <img
                        src={form.coverUrl}
                        alt="Capa do eBook"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-10 h-10 text-stone-400" />
                    )}
                  </div>
                  {!isCreate && initialEbook?.id ? (
                    <label className="w-full py-2 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                      {uploadingCover ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{uploadingCover ? 'Enviando Capa...' : 'Enviar Nova Capa'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleCoverUpload}
                        className="hidden"
                      />
                    </label>
                  ) : (
                    <p className="text-[11px] text-stone-500">
                      Após criar o eBook, você poderá enviar uma imagem JPG/PNG/WebP direto do seu dispositivo.
                    </p>
                  )}
                </div>

                <div className="sm:col-span-8 space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                      URL da Imagem de Capa
                    </label>
                    <input
                      type="text"
                      value={form.coverUrl}
                      onChange={(e) => setForm((p) => ({ ...p, coverUrl: e.target.value }))}
                      placeholder="/ebooks/covers/vol-01.jpg ou https://..."
                      className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                      URL da Ilustração Editorial (16:9)
                    </label>
                    <input
                      type="text"
                      value={form.illustrationUrl}
                      onChange={(e) => setForm((p) => ({ ...p, illustrationUrl: e.target.value }))}
                      placeholder="/ebooks/illustrations/ilus-01.jpg ou https://..."
                      className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                      Legenda da Ilustração (PT-BR)
                    </label>
                    <input
                      type="text"
                      value={form.illustrationCaptionPt}
                      onChange={(e) => setForm((p) => ({ ...p, illustrationCaptionPt: e.target.value }))}
                      className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                      Legenda da Ilustração (EN-GB)
                    </label>
                    <input
                      type="text"
                      value={form.illustrationCaptionEn}
                      onChange={(e) => setForm((p) => ({ ...p, illustrationCaptionEn: e.target.value }))}
                      className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SINOPSE & KIT COMERCIAL */}
          {modalTab === 'sales' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                  Síntese Executiva (PT-BR)
                </label>
                <textarea
                  rows={3}
                  value={form.executiveSummary}
                  onChange={(e) => setForm((p) => ({ ...p, executiveSummary: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                  Síntese Executiva (Inglês EN-GB)
                </label>
                <textarea
                  rows={2}
                  value={form.enExecutiveSummary}
                  onChange={(e) => setForm((p) => ({ ...p, enExecutiveSummary: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Público-Alvo Ideal
                  </label>
                  <textarea
                    rows={3}
                    value={form.salesKit.targetAudience}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        salesKit: { ...p.salesKit, targetAudience: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Dor Principal Resolvida
                  </label>
                  <textarea
                    rows={3}
                    value={form.salesKit.corePain}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        salesKit: { ...p.salesKit, corePain: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                    Promessa de Transformação
                  </label>
                  <textarea
                    rows={3}
                    value={form.salesKit.transformationPromise}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        salesKit: { ...p.salesKit, transformationPromise: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                  Headline da Página de Vendas
                </label>
                <input
                  type="text"
                  value={form.salesKit.headline}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      salesKit: { ...p.salesKit, headline: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                  Copy Pronta de Oferta WhatsApp (PT-BR)
                </label>
                <textarea
                  rows={3}
                  value={form.salesKit.whatsappCopy}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      salesKit: { ...p.salesKit, whatsappCopy: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                  Bullets de Entregáveis (1 item por linha)
                </label>
                <textarea
                  rows={4}
                  value={form.salesKit.deliverablesText}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      salesKit: { ...p.salesKit, deliverablesText: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-teal-600"
                />
              </div>
            </div>
          )}

          {/* TAB 4: EDITOR DE CAPÍTULOS */}
          {modalTab === 'chapters' && !isBundle && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setChaptersLang('pt')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      chaptersLang === 'pt'
                        ? 'bg-teal-700 text-white'
                        : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    Capítulos PT-BR ({form.chaptersPt.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setChaptersLang('en')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      chaptersLang === 'en'
                        ? 'bg-indigo-700 text-white'
                        : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    Chapters EN-GB ({form.chaptersEn.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddChapter}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar Capítulo</span>
                </button>
              </div>

              {activeChapters.length === 0 ? (
                <div className="py-8 text-center text-xs text-stone-500">
                  Nenhum capítulo cadastrado neste idioma. Clique em &ldquo;Adicionar Capítulo&rdquo; acima para incluir conteúdo.
                </div>
              ) : (
                <div className="space-y-4">
                  {activeChapters.map((ch, idx) => (
                    <div
                      key={`${chaptersLang}-${idx}`}
                      className="p-4 rounded-2xl bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
                          {chaptersLang === 'en' ? 'Chapter' : 'Capítulo'} #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveChapter(idx)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          title="Remover este capítulo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                            Nº
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={ch.number}
                            onChange={(e) => handleUpdateChapter(idx, 'number', e.target.value)}
                            className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                            Título do Capítulo
                          </label>
                          <input
                            type="text"
                            value={ch.title}
                            onChange={(e) => handleUpdateChapter(idx, 'title', e.target.value)}
                            className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs font-semibold"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                          Explicação Principal
                        </label>
                        <textarea
                          rows={3}
                          value={ch.coreExplanation}
                          onChange={(e) => handleUpdateChapter(idx, 'coreExplanation', e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                          Aprofundamento (Parágrafos separados por linha em branco)
                        </label>
                        <textarea
                          rows={3}
                          value={ch.deepDive}
                          onChange={(e) => handleUpdateChapter(idx, 'deepDive', e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                            Chave de Clareza
                          </label>
                          <input
                            type="text"
                            value={ch.clarityKey}
                            onChange={(e) => handleUpdateChapter(idx, 'clarityKey', e.target.value)}
                            className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                            Título da Estrutura Prática
                          </label>
                          <input
                            type="text"
                            value={ch.frameworkTitle}
                            onChange={(e) => handleUpdateChapter(idx, 'frameworkTitle', e.target.value)}
                            className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                          Itens da Estrutura Prática (1 item por linha)
                        </label>
                        <textarea
                          rows={3}
                          value={ch.frameworkItemsText}
                          onChange={(e) => handleUpdateChapter(idx, 'frameworkItemsText', e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                            Estudo de Caso Prático
                          </label>
                          <textarea
                            rows={2}
                            value={ch.caseStudy}
                            onChange={(e) => handleUpdateChapter(idx, 'caseStudy', e.target.value)}
                            className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                            Exercício Prático
                          </label>
                          <textarea
                            rows={2}
                            value={ch.practicalExercise}
                            onChange={(e) => handleUpdateChapter(idx, 'practicalExercise', e.target.value)}
                            className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Rodapé do Modal */}
          <div className="pt-4 border-t border-stone-200 dark:border-slate-800 flex items-center justify-end gap-2.5 sticky bottom-0 bg-white dark:bg-slate-900 pb-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-xs font-semibold text-stone-700 dark:text-stone-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isCreate ? 'Cadastrar eBook' : 'Salvar Alterações'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
