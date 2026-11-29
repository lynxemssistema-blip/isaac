import React, { useState } from 'react';
import {
  GripVertical,
  ArrowUp,
  ArrowDown,
  Edit3,
  Trash2,
  Plus,
  Check,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';

const MODAL_TITLES = {
  text: 'Gerenciar Categorias do Texto (2.2)',
  question: 'Gerenciar Categorias da Pergunta (2.3)',
  restriction: 'Gerenciar Categorias do Comando (3.2)',
};

/**
 * Modal centralizado compartilhado para gerenciar categorias ordenáveis
 * (drag-and-drop nativo + setas ArrowUp/ArrowDown) nos subpainéis 2.2, 2.3 e 3.2.
 */
export default function AgentTaxonomyModal({
  taxonomyType = 'text',
  categories = [],
  onSaveCategories,
  onCategoryCreated,
  onCategoryRenamed,
  onClose,
}) {
  const [newName, setNewName] = useState('');
  const [editingIdx, setEditingIdx] = useState(-1);
  const [editingDraft, setEditingDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [dragIndex, setDragIndex] = useState(null);

  const persistList = async (nextList) => {
    setErrorMsg('');
    setSaving(true);
    try {
      await onSaveCategories?.(nextList);
    } catch (err) {
      setErrorMsg(err.message || 'Falha ao salvar categorias.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async () => {
    const clean = newName.trim().slice(0, 60);
    if (!clean) return;
    if (categories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setErrorMsg('Já existe uma categoria com este nome.');
      return;
    }
    const nextList = [...categories, clean];
    setNewName('');
    await persistList(nextList);
    onCategoryCreated?.(clean);
  };

  const handleMove = async (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= categories.length) return;
    const nextList = [...categories];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(target, 0, moved);
    await persistList(nextList);
  };

  const handleDrop = async (targetIndex) => {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      return;
    }
    const nextList = [...categories];
    const [moved] = nextList.splice(dragIndex, 1);
    nextList.splice(targetIndex, 0, moved);
    setDragIndex(null);
    await persistList(nextList);
  };

  const handleSaveEdit = async (idx) => {
    const oldName = categories[idx];
    const clean = editingDraft.trim().slice(0, 60);
    if (!clean) return;
    if (
      categories.some(
        (c, i) => i !== idx && c.toLowerCase() === clean.toLowerCase()
      )
    ) {
      setErrorMsg('Já existe outra categoria com este nome.');
      return;
    }
    const nextList = categories.map((c, i) => (i === idx ? clean : c));
    setEditingIdx(-1);
    setEditingDraft('');
    await persistList(nextList);
    if (oldName && oldName !== clean) {
      onCategoryRenamed?.(oldName, clean);
    }
  };

  const handleDelete = async (idx) => {
    if (categories.length <= 1) {
      setErrorMsg('Mantenha pelo menos 1 categoria ativa.');
      return;
    }
    const nextList = categories.filter((_, i) => i !== idx);
    await persistList(nextList);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border-2 border-emerald-500/60 bg-white dark:bg-slate-900 shadow-2xl p-5 space-y-4 text-stone-900 dark:text-stone-100">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-serif font-bold">
            {MODAL_TITLES[taxonomyType] || 'Gerenciar Categorias'}
          </h3>
          {saving && <Loader2 className="w-4 h-4 animate-spin text-emerald-500 shrink-0" />}
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* CRIAR NOVA CATEGORIA */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            maxLength={60}
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCreate();
              }
            }}
            placeholder="Nova categoria (até 60 caracteres)..."
            className="flex-1 px-3 py-2 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs outline-none focus:border-emerald-500"
          />
          <button
            type="button"
            disabled={saving || !newName.trim()}
            onClick={handleCreate}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 disabled:opacity-45 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Criar Nova</span>
          </button>
        </div>

        {/* LISTA ORDENÁVEL (DRAG-AND-DROP + SETAS) */}
        <div className="max-h-64 overflow-y-auto space-y-2 pr-0.5">
          {categories.map((cat, idx) => {
            const isEditing = editingIdx === idx;
            return (
              <div
                key={`${cat}-${idx}`}
                draggable={!isEditing}
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(idx)}
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                  dragIndex === idx
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'bg-stone-50 dark:bg-slate-800/80 border-stone-200 dark:border-slate-700'
                }`}
              >
                {isEditing ? (
                  <div className="flex-1 flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={60}
                      value={editingDraft}
                      onChange={(e) => setEditingDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveEdit(idx);
                        } else if (e.key === 'Escape') {
                          setEditingIdx(-1);
                        }
                      }}
                      autoFocus
                      className="flex-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-500 text-xs outline-none"
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSaveEdit(idx)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" />
                      <span>Salvar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingIdx(-1);
                        setEditingDraft('');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
                    >
                      <X className="w-3 h-3" />
                      <span>Cancelar</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <GripVertical
                        className="w-4 h-4 text-stone-400 cursor-grab shrink-0"
                        title="Arraste para reordenar"
                      />
                      <span className="font-mono tabular-nums text-[11px] text-stone-400 shrink-0">
                        {idx + 1}.
                      </span>
                      <span className="text-xs font-medium truncate">{cat}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={saving || idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        className="p-1 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                        title="Mover para cima"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={saving || idx === categories.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        className="p-1 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                        title="Mover para baixo"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingIdx(idx);
                          setEditingDraft(cat);
                        }}
                        className="p-1 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-500/15 cursor-pointer"
                        title="Renomear categoria"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={saving || categories.length <= 1}
                        onClick={() => handleDelete(idx)}
                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/15 disabled:opacity-30 cursor-pointer"
                        title={
                          categories.length <= 1
                            ? 'Mantenha pelo menos 1 categoria ativa'
                            : 'Excluir categoria'
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex justify-end pt-2 border-t border-stone-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
