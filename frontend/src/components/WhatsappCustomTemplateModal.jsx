import React, { useState, useRef } from 'react';
import {
  X,
  Save,
  Loader2,
  Image as ImageIcon,
  MessageSquare,
  Globe,
  Eye,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  createAdminWhatsappCustomTemplateApi,
  updateAdminWhatsappCustomTemplateApi,
} from '../services/adminApi';

export default function WhatsappCustomTemplateModal({
  mode = 'create', // 'create' | 'edit'
  initialTemplate = null,
  officialImageOptions = [],
  defaultImageUrl = 'https://isaac.lynxems.com.br/og-isaac-cover.jpg',
  renderLivePreviewText,
  onClose,
  onSaved,
}) {
  const isCreate = mode === 'create';
  const [title, setTitle] = useState(initialTemplate?.title || '');
  const [sendWithImage, setSendWithImage] = useState(
    initialTemplate?.sendWithImage !== undefined ? Boolean(initialTemplate.sendWithImage) : true
  );
  const [imageUrl, setImageUrl] = useState(
    initialTemplate?.imageUrl || defaultImageUrl || 'https://isaac.lynxems.com.br/og-isaac-cover.jpg'
  );
  const [bodyPt, setBodyPt] = useState(
    initialTemplate?.bodyPt ||
      `{saudacao}, {nome}! Tudo bem com você?\n\nEscreva aqui a sua mensagem personalizada da *Plataforma ISAAC*.\n\nhttps://isaac.lynxems.com.br/\n\n_(Se não desejar receber mensagens por aqui, basta responder "parar".)_`
  );
  const [bodyEn, setBodyEn] = useState(initialTemplate?.bodyEn || '');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [showPreview, setShowPreview] = useState(true);
  const [previewLang, setPreviewLang] = useState('pt');

  const ptTextareaRef = useRef(null);
  const enTextareaRef = useRef(null);

  const insertVariable = (lang, tag) => {
    const isEn = lang === 'en';
    const ref = isEn ? enTextareaRef.current : ptTextareaRef.current;
    const val = isEn ? bodyEn : bodyPt;
    const set = isEn ? setBodyEn : setBodyPt;

    if (ref && typeof ref.selectionStart === 'number') {
      const start = ref.selectionStart;
      const end = ref.selectionEnd;
      const next = `${val.slice(0, start)}${tag}${val.slice(end)}`;
      set(next);
      requestAnimationFrame(() => {
        ref.focus();
        const pos = start + tag.length;
        ref.setSelectionRange(pos, pos);
      });
    } else {
      set(`${val}${val.endsWith(' ') || !val ? '' : ' '}${tag}`);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Dê um nome para identificar esta mensagem.');
      return;
    }
    if (!bodyPt.trim()) {
      setFormError('O texto em Português da mensagem é obrigatório.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        title: title.trim(),
        sendWithImage: Boolean(sendWithImage),
        imageUrl: sendWithImage ? imageUrl.trim() || defaultImageUrl : '',
        bodyPt: bodyPt.trim(),
        bodyEn: bodyEn.trim(),
      };
      const res =
        !isCreate && initialTemplate?.id
          ? await updateAdminWhatsappCustomTemplateApi(initialTemplate.id, payload)
          : await createAdminWhatsappCustomTemplateApi(payload);

      onSaved?.(res.template, res.templates, isCreate);
    } catch (err) {
      setFormError(err.message || 'Erro ao salvar mensagem personalizada.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-fadeIn">
      <div className="w-full max-w-3xl rounded-3xl bg-white dark:bg-slate-900 border border-emerald-300/80 dark:border-emerald-700/70 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-950 via-slate-900 to-teal-950 text-white flex items-center justify-between gap-3 shrink-0">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Mensagem Personalizada WhatsApp
            </span>
            <h3 className="text-base sm:text-lg font-serif font-bold">
              {isCreate ? 'Criar Nova Mensagem de Envio' : `Editar Mensagem: ${initialTemplate?.title || ''}`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {formError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          {/* NOME + TIPO DE ENVIO */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
            <div className="sm:col-span-7">
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                Nome da Mensagem (aparece nos botões e campanhas) *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Convite Especial Live • Novembro"
                className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm text-stone-900 dark:text-white outline-none focus:border-emerald-600"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-200 mb-1">
                Formato de Disparo
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSendWithImage(true)}
                  className={`py-2.5 px-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 cursor-pointer transition ${
                    sendWithImage
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-stone-50 dark:bg-slate-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-slate-700'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Com Imagem</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSendWithImage(false)}
                  className={`py-2.5 px-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 cursor-pointer transition ${
                    !sendWithImage
                      ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                      : 'bg-stone-50 dark:bg-slate-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-slate-700'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Só Texto</span>
                </button>
              </div>
            </div>
          </div>

          {/* SELETOR DE IMAGEM QUANDO COM IMAGEM */}
          {sendWithImage && (
            <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-3">
              <span className="block text-xs font-bold text-amber-950 dark:text-amber-200">
                Imagem que acompanha esta mensagem:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {officialImageOptions.map((opt) => {
                  const selected = imageUrl.trim() === opt.url || imageUrl.trim().endsWith(opt.previewSrc);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setImageUrl(opt.url)}
                      className={`p-2 rounded-xl border text-left flex items-center gap-2 cursor-pointer transition ${
                        selected
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white dark:bg-slate-800 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-slate-700 hover:border-amber-400'
                      }`}
                    >
                      <img
                        src={opt.previewSrc}
                        alt={opt.shortTitle}
                        className="w-8 h-8 rounded-lg object-cover shrink-0 bg-black"
                      />
                      <span className="text-[10px] font-bold leading-tight line-clamp-2 flex-1">
                        {opt.shortTitle}
                      </span>
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Ou informe uma URL personalizada de imagem (HTTPS):
                </label>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://isaac.lynxems.com.br/og-isaac-cover.jpg"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-200 outline-none focus:border-amber-500"
                />
              </div>
            </div>
          )}

          {/* TEXTO PORTUGUÊS */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-stone-800 dark:text-stone-100">
                Texto em Português (Brasil +55) *
              </label>
              <div className="flex flex-wrap items-center gap-1">
                {['{saudacao}', '{nome}', '{contexto}'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => insertVariable('pt', tag)}
                    className="px-2 py-0.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border border-emerald-500/30 text-[10px] font-mono font-semibold cursor-pointer"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              ref={ptTextareaRef}
              rows={7}
              required
              value={bodyPt}
              onChange={(e) => setBodyPt(e.target.value)}
              className="w-full p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs leading-relaxed text-stone-900 dark:text-white outline-none focus:border-emerald-600"
            />
            <p className="text-[10px] text-stone-500 dark:text-stone-400">
              Suporta formatação WhatsApp (<code className="font-mono">*negrito*</code>,{' '}
              <code className="font-mono">_itálico_</code>) e variação anti-spam (
              <code className="font-mono">{'{Olá|Tudo bem?}'}</code>).
            </p>
          </div>

          {/* TEXTO INGLÊS BRITÂNICO OPCIONAL */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-stone-800 dark:text-stone-100 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-sky-600" />
                <span>Texto em Inglês Britânico (EN-GB) — opcional p/ números internacionais</span>
              </label>
              <div className="flex flex-wrap items-center gap-1">
                {['{saudacao}', '{nome}', '{contexto}'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => insertVariable('en', tag)}
                    className="px-2 py-0.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-800 dark:text-sky-200 border border-sky-500/30 text-[10px] font-mono font-semibold cursor-pointer"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              ref={enTextareaRef}
              rows={5}
              value={bodyEn}
              onChange={(e) => setBodyEn(e.target.value)}
              placeholder="Se deixado em branco, números internacionais também usarão o texto em Português acima."
              className="w-full p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs leading-relaxed text-stone-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>

          {/* PRÉVIA AO VIVO */}
          {typeof renderLivePreviewText === 'function' && (
            <div className="p-4 rounded-2xl bg-stone-100 dark:bg-slate-950/60 border border-stone-200 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreview((p) => !p)}
                  className="text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{showPreview ? 'Ocultar Prévia Instantânea' : 'Ver Prévia Instantânea'}</span>
                </button>
                {showPreview && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewLang('pt')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                        previewLang === 'pt'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white dark:bg-slate-800 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      🇧🇷 PT-BR
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewLang('en')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                        previewLang === 'en'
                          ? 'bg-sky-600 text-white'
                          : 'bg-white dark:bg-slate-800 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      🇬🇧 EN-GB
                    </button>
                  </div>
                )}
              </div>

              {showPreview && (
                <div className="p-3 rounded-xl bg-emerald-950 text-emerald-50 text-[11px] whitespace-pre-wrap border border-emerald-800/70">
                  {renderLivePreviewText(
                    previewLang === 'en' ? bodyEn || bodyPt : bodyPt,
                    {
                      sampleName: 'Thiago Prata',
                      sampleContext:
                        previewLang === 'en'
                          ? 'Your conversations remain safely stored in complete confidence.'
                          : 'Suas conversas seguem guardadas com todo sigilo.',
                      isIntl: previewLang === 'en',
                    }
                  )}
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-stone-200 dark:border-slate-800 flex items-center justify-end gap-2.5 sticky bottom-0 bg-white dark:bg-slate-900 pb-1">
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
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isCreate ? 'Salvar Nova Mensagem' : 'Salvar Alterações'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
