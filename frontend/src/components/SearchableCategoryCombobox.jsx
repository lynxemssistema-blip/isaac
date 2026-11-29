import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, X, Check } from 'lucide-react';

function normalizeLookupText(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Combobox pesquisável com suporte a teclado (ArrowUp, ArrowDown, Enter, Escape),
 * filtro sem acentos/maiúsculas e estado inicial desmarcado ("Selecione").
 */
export default function SearchableCategoryCombobox({
  value = '',
  onChange,
  options = [],
  placeholder = 'Selecione',
  compact = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const normalizedQuery = normalizeLookupText(query).trim();
  const filteredOptions = (Array.isArray(options) ? options : []).filter((opt) =>
    normalizeLookupText(opt).includes(normalizedQuery)
  );

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const t = setTimeout(() => searchInputRef.current?.focus(), 10);
    return () => clearTimeout(t);
  }, [open, query]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSelectOption = (opt) => {
    onChange?.(opt);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredOptions[activeIndex]) {
        handleSelectOption(filteredOptions[activeIndex]);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative w-full sm:w-auto sm:min-w-[180px] min-w-0" onKeyDown={handleKeyDown}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border text-left transition cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
        } ${
          value
            ? 'bg-white dark:bg-slate-900 border-stone-300 dark:border-slate-700 text-stone-900 dark:text-stone-100 font-medium'
            : 'bg-white dark:bg-slate-900 border-stone-300 dark:border-slate-700 text-stone-400 dark:text-slate-400'
        } hover:border-emerald-500`}
      >
        <span className="truncate">{value || placeholder}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 shadow-xl overflow-hidden min-w-[180px] sm:min-w-[220px] max-w-[calc(100vw-2rem)]">
          <div className="p-2 border-b border-stone-200 dark:border-slate-800 flex items-center gap-1.5 bg-stone-50 dark:bg-slate-950/60">
            <Search className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar categoria..."
              className="flex-1 bg-transparent text-xs text-stone-800 dark:text-stone-100 outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-stone-400 hover:text-stone-700 dark:hover:text-white cursor-pointer"
                title="Limpar busca"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-48 overflow-y-auto py-1">
            {value && (
              <button
                type="button"
                onClick={() => handleSelectOption('')}
                className="w-full px-3 py-1.5 text-left text-[11px] text-stone-400 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                — {placeholder} —
              </button>
            )}
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-stone-400 text-center">
                Nenhuma categoria encontrada.
              </div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt === value;
                const isHighlighted = idx === activeIndex;
                return (
                  <button
                    key={opt}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelectOption(opt)}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                      isHighlighted
                        ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold'
                        : isSelected
                        ? 'bg-stone-100 dark:bg-slate-800 text-stone-900 dark:text-white font-semibold'
                        : 'text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
