import React, { useState } from 'react';
import { Plus, Edit3, Trash2, Check, X, Loader2 } from 'lucide-react';
import { saveAdminAgentStyles } from '../services/adminApi';

export const DEFAULT_AGENT_STYLES = [
  { id: 'objetivo', label: 'Objetivo', desc: 'Direto e prático', value: 0.3 },
  { id: 'equilibrado', label: 'Equilibrado', desc: 'Natural e claro', value: 0.6 },
  { id: 'criativo', label: 'Criativo', desc: 'Mais reflexivo', value: 0.85 },
];

export const AGENT_STYLES_CACHE_KEY = 'isaac_agent_styles_v1';

export function readCachedAgentStyles() {
  if (typeof window === 'undefined') return DEFAULT_AGENT_STYLES;
  try {
    const raw = localStorage.getItem(AGENT_STYLES_CACHE_KEY);
    if (!raw) return DEFAULT_AGENT_STYLES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_AGENT_STYLES;
  } catch {
    return DEFAULT_AGENT_STYLES;
  }
}

export function writeCachedAgentStyles(styles) {
  if (typeof window === 'undefined') return;
  try {
    if (Array.isArray(styles) && styles.length > 0) {
      localStorage.setItem(AGENT_STYLES_CACHE_KEY, JSON.stringify(styles));
    }
  } catch {
    // ignore storage quota errors
  }
}

function findMatchingStyleId(styles, value) {
  const num = Number(value ?? 0.6);
  let best = styles[0] || DEFAULT_AGENT_STYLES[0];
  let bestDiff = Infinity;
  for (const s of styles) {
    const diff = Math.abs(Number(s.value) - num);
    if (diff < bestDiff) {
      best = s;
      bestDiff = diff;
    }
  }
  return best?.id;
}

export default function AgentStyleSelector({
  value = 0.6,
  onChange,
  styles = DEFAULT_AGENT_STYLES,
  onStylesChange,
}) {
  const activeList = Array.isArray(styles) && styles.length > 0 ? styles : DEFAULT_AGENT_STYLES;
  const activeStyleId = findMatchingStyleId(activeList, value);

  // Editor inline ('create' | style.id | null)
  const [editorMode, setEditorMode] = useState(null);
  const [labelDraft, setLabelDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [valueDraft, setValueDraft] = useState(0.6);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const openCreateEditor = () => {
    setEditorMode('create');
    setLabelDraft('');
    setDescDraft('');
    setValueDraft(Number(value ?? 0.6));
    setErrorMsg('');
  };

  const openEditEditor = (e, styleItem) => {
    e.stopPropagation();
    setEditorMode(styleItem.id);
    setLabelDraft(styleItem.label || '');
    setDescDraft(styleItem.desc || '');
    setValueDraft(Number(styleItem.value ?? 0.6));
    setErrorMsg('');
  };

  const persistStyles = async (nextStyles, selectValue = null) => {
    setSaving(true);
    setErrorMsg('');
    try {
      const saved = await saveAdminAgentStyles(nextStyles);
      writeCachedAgentStyles(saved);
      onStylesChange?.(saved);
      if (selectValue !== null) {
        onChange?.(Number(selectValue));
      }
      setEditorMode(null);
    } catch (err) {
      setErrorMsg(err.message || 'Falha ao salvar estilo.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEditor = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (e?.stopPropagation) e.stopPropagation();
    const cleanLabel = labelDraft.trim();
    if (!cleanLabel || saving) {
      setErrorMsg('Informe o nome do estilo.');
      return;
    }
    const cleanDesc = descDraft.trim();
    const clampedVal = Math.max(0.1, Math.min(1.0, Math.round(Number(valueDraft) * 100) / 100));

    let nextStyles;
    if (editorMode === 'create') {
      const newItem = {
        id: `estilo-${Date.now()}`,
        label: cleanLabel,
        desc: cleanDesc || 'Personalizado',
        value: clampedVal,
      };
      nextStyles = [...activeList, newItem];
    } else {
      nextStyles = activeList.map((s) =>
        s.id === editorMode
          ? { ...s, label: cleanLabel, desc: cleanDesc || 'Personalizado', value: clampedVal }
          : s
      );
    }

    await persistStyles(nextStyles, clampedVal);
  };

  const handleDeleteStyle = async (e, styleItem) => {
    e.stopPropagation();
    if (activeList.length <= 1 || saving) return;
    if (!window.confirm(`Remover o estilo "${styleItem.label}"?`)) return;
    const nextStyles = activeList.filter((s) => s.id !== styleItem.id);
    const nextSelectedValue =
      activeStyleId === styleItem.id && nextStyles[0] ? nextStyles[0].value : null;
    await persistStyles(nextStyles, nextSelectedValue);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-stone-700 dark:text-slate-200">
          Estilo das respostas
        </span>
        <div className="flex items-center gap-2.5">
          <span className="text-[11px] font-mono text-stone-500 dark:text-slate-400">
            Nível: {Number(value ?? 0.6).toFixed(2)}
          </span>
          <button
            type="button"
            onClick={openCreateEditor}
            className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Estilo</span>
          </button>
        </div>
      </div>

      {/* GRID DE ESTILOS (ALTO CONTRASTE NO TEMA ESCURO E OURO) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {activeList.map((preset) => {
          const isSelected = preset.id === activeStyleId;
          return (
            <div
              key={preset.id}
              role="button"
              tabIndex={0}
              onClick={() => onChange?.(Number(preset.value))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onChange?.(Number(preset.value));
                }
              }}
              className={`p-3 rounded-2xl text-left transition cursor-pointer flex items-start justify-between gap-2 ${
                isSelected
                  ? 'bg-emerald-500/15 border-2 border-emerald-400 text-stone-900 dark:text-white shadow-sm'
                  : 'bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:border-emerald-500/50'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-1.5">
                  {isSelected && (
                    <span className="w-4 h-4 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                  <span className="text-xs font-bold truncate">{preset.label}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 text-stone-600 dark:text-slate-300 shrink-0">
                    {Number(preset.value).toFixed(2)}
                  </span>
                </div>
                <div className="text-[11px] text-stone-500 dark:text-slate-400 truncate">
                  {preset.desc || 'Personalizado'}
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => openEditEditor(e, preset)}
                  title="Editar estilo"
                  className="p-1 rounded-lg text-stone-400 hover:text-amber-400 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                {activeList.length > 1 && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={(e) => handleDeleteStyle(e, preset)}
                    title="Excluir estilo"
                    className="p-1 rounded-lg text-stone-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* EDITOR INLINE PARA CRIAR / EDITAR ESTILO */}
      {editorMode && (
        <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-900 border border-emerald-500/40 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-stone-800 dark:text-slate-100">
            <span>
              {editorMode === 'create' ? 'Criar Novo Estilo de Resposta' : 'Editar Estilo de Resposta'}
            </span>
            <button
              type="button"
              onClick={() => setEditorMode(null)}
              className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {errorMsg && (
            <div className="text-[11px] text-rose-400 font-semibold">{errorMsg}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold mb-1 text-stone-600 dark:text-slate-300">
                Nome do Estilo *
              </label>
              <input
                type="text"
                value={labelDraft}
                onChange={(e) => setLabelDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveEditor(e);
                }}
                placeholder="Ex: Pastoral, Cirúrgico, Poético..."
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1 text-stone-600 dark:text-slate-300">
                Descrição curta
              </label>
              <input
                type="text"
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveEditor(e);
                }}
                placeholder="Ex: Calmo, acolhedor e firme"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-900 dark:text-stone-100 outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] font-semibold mb-1 text-stone-600 dark:text-slate-300">
              <span>Nível de Criatividade (Temperatura IA)</span>
              <span className="font-mono text-emerald-400">{Number(valueDraft).toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={valueDraft}
              onChange={(e) => setValueDraft(parseFloat(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditorMode(null)}
              className="px-3 py-1.5 rounded-xl bg-stone-200 dark:bg-slate-800 text-stone-700 dark:text-slate-300 text-xs cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving || !labelDraft.trim()}
              onClick={handleSaveEditor}
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{saving ? 'Salvando...' : 'Salvar Estilo'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
