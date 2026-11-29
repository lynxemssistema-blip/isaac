import React, { useState, useRef } from 'react';
import {
  X,
  AlertCircle,
  Plus,
  Trash2,
  UploadCloud,
  FileText,
  Loader2,
  Bot,
  HelpCircle,
  BookOpen,
} from 'lucide-react';
import { createAgent, uploadAgentDocument } from '../services/adminApi';

const QUICK_TEMPLATES = [
  {
    title: 'Conselheiro Bíblico',
    icon: '📖',
    type: 'espiritualidade',
    name: 'Pastor João - Conselheiro Bíblico (JFA)',
    prompt:
      'Você é o Pastor João, Conselheiro Espiritual especialista na Bíblia JFA. Acolha com fala mansa, pastoral e cheia de esperança, citando passagens com fidelidade e usando reticências (...) para pausas serenas.',
    temperature: 0.5,
  },
  {
    title: 'Financeiro',
    icon: '💰',
    type: 'financeiro',
    name: 'Dr. Marcus - Mentor Financeiro',
    prompt:
      'Você é Dr. Marcus, Mentor de Mentalidade Financeira da Plataforma ISAAC. Ajude a destravar crenças de escassez, culpa ao lucrar e medo de cobrar o valor justo com perguntas reflexivas e acolhedoras.',
    temperature: 0.6,
  },
  {
    title: 'Liderança',
    icon: '👥',
    type: 'lideranca',
    name: 'Helena Vance - Liderança & Delegação',
    prompt:
      'Você é Helena Vance, mentora de liderança e delegação. Ajude o líder a soltar o controle excessivo e o perfeccionismo com calma e parágrafos curtos.',
    temperature: 0.6,
  },
  {
    title: 'Foco & Ação',
    icon: '🎯',
    type: 'foco',
    name: 'Apolo - Guia de Execução & Foco',
    prompt:
      'Você é Apolo, treinador de clareza e foco prático. Ajude o usuário a vencer a procrastinação dando o menor passo possível hoje, sem julgamentos.',
    temperature: 0.3,
  },
  {
    title: 'Vendas',
    icon: '🌿',
    type: 'vendas',
    name: 'Vitor Hugo - Posicionamento & Vendas',
    prompt:
      'Você é Vitor Hugo, mentor de vendas e coragem comercial. Acolha o medo da rejeição e mostre que oferecer soluções é um ato de serviço.',
    temperature: 0.6,
  },
];

const SPECIALTY_CHIPS = [
  'Mentalidade',
  'Financeiro',
  'Liderança',
  'Espiritualidade',
  'Foco',
  'Vendas',
];

const STYLE_OPTIONS = [
  { label: 'Objetivo', value: 0.3 },
  { label: 'Equilibrado', value: 0.6 },
  { label: 'Criativo', value: 0.85 },
];

function readPendingStudyFile(file) {
  return new Promise((resolve, reject) => {
    const lowerName = String(file.name || '').toLowerCase();
    const isPdf = lowerName.endsWith('.pdf') || file.type === 'application/pdf';
    const isText =
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md') ||
      String(file.type || '').startsWith('text/');

    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Falha ao ler "${file.name}".`));

    if (isText) {
      reader.onload = (ev) =>
        resolve({
          fileName: file.name,
          size: file.size,
          payload: {
            title: file.name.replace(/\.[^/.]+$/, '').trim() || file.name,
            content: String(ev.target?.result || '').trim(),
            mimeType: file.type || 'text/plain',
            fileType: 'file',
          },
        });
      reader.readAsText(file);
    } else {
      reader.onload = (ev) => {
        const dataUrl = String(ev.target?.result || '');
        const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        resolve({
          fileName: file.name,
          size: file.size,
          payload: {
            title: file.name.replace(/\.[^/.]+$/, '').trim() || file.name,
            content: '',
            fileBase64: b64,
            mimeType: file.type || (isPdf ? 'application/pdf' : 'application/octet-stream'),
            fileType: isPdf ? 'pdf' : 'file',
          },
        });
      };
      reader.readAsDataURL(file);
    }
  });
}

export default function CreateAgentModal({ isOpen, onClose, onSuccess }) {
  const [name, setName] = useState('');
  const [specialty, setSpecialty] = useState('mentalidade');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [temperature, setTemperature] = useState(0.6);

  // Perguntas Prontas opcionais
  const [starterQuestions, setStarterQuestions] = useState([]);
  const [qDraft, setQDraft] = useState('');

  // Arquivos de Estudo opcionais
  const [queuedFiles, setQueuedFiles] = useState([]);
  const fileInputRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const applyTemplate = (tpl) => {
    setName(tpl.name);
    setSpecialty(tpl.type);
    setSystemPrompt(tpl.prompt);
    setTemperature(tpl.temperature);
  };

  const handleAddQuestion = () => {
    const clean = qDraft.trim();
    if (!clean) return;
    setStarterQuestions((prev) => [
      ...prev,
      { id: `q_${Date.now()}_${prev.length}`, text: clean, category: 'Geral' },
    ]);
    setQDraft('');
  };

  const handleAttachFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    try {
      const prepared = await Promise.all(files.map((f) => readPendingStudyFile(f)));
      setQueuedFiles((prev) => [...prev, ...prepared]);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const resetForm = () => {
    setName('');
    setSpecialty('mentalidade');
    setSystemPrompt('');
    setTemperature(0.6);
    setStarterQuestions([]);
    setQDraft('');
    setQueuedFiles([]);
    setProgressText('');
    setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !systemPrompt.trim() || loading) return;

    setErrorMsg('');
    setLoading(true);
    setProgressText('Criando agente...');

    try {
      const finalQuestions = [...starterQuestions];
      if (qDraft.trim()) {
        finalQuestions.push({
          id: `q_${Date.now()}_last`,
          text: qDraft.trim(),
          category: 'Geral',
        });
      }

      const created = await createAgent({
        name: name.trim(),
        type: (specialty.trim() || 'mindset').toLowerCase(),
        system_prompt: systemPrompt.trim(),
        temperature,
        starter_questions: finalQuestions,
      });

      if (created?.id && queuedFiles.length > 0) {
        for (let i = 0; i < queuedFiles.length; i++) {
          setProgressText(`Enviando arquivo ${i + 1} de ${queuedFiles.length}: ${queuedFiles[i].fileName}...`);
          await uploadAgentDocument(created.id, queuedFiles[i].payload);
        }
      }

      resetForm();
      await onSuccess?.(created);
      onClose();
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || 'Não foi possível criar o agente.');
    } finally {
      setLoading(false);
      setProgressText('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto p-6 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-3xl shadow-2xl text-stone-800 dark:text-stone-100 space-y-5">
        {/* TOPBAR */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-teal-600/15 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-serif font-bold">Novo Agente</h2>
              <p className="text-[11px] text-stone-500 dark:text-slate-400">
                Preencha nome e instruções; perguntas e arquivos são opcionais.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MODELO RÁPIDO COMPACTO (OPCIONAL) */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold text-stone-500 dark:text-slate-400">
            Usar modelo pronto (opcional):
          </span>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.title}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-slate-800 hover:bg-teal-600/15 border border-stone-200 dark:border-slate-700 hover:border-teal-500 text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer transition"
              >
                <span>{tpl.icon}</span>
                <span>{tpl.title}</span>
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-500 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* NOME E ESPECIALIDADE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Nome do Agente *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Dra. Sarah - Mentora de Clareza"
                className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Especialidade
              </label>
              <input
                type="text"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="Ex: Financeiro, Liderança..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 -mt-1.5">
            {SPECIALTY_CHIPS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpecialty(sp.toLowerCase())}
                className={`text-[10.5px] px-2.5 py-0.5 rounded-full border cursor-pointer transition ${
                  specialty.toLowerCase() === sp.toLowerCase()
                    ? 'bg-teal-600 text-white border-teal-600'
                    : 'bg-stone-100 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-600 dark:text-slate-300'
                }`}
              >
                {sp}
              </button>
            ))}
          </div>

          {/* INSTRUÇÕES */}
          <div>
            <label className="block text-xs font-semibold mb-1">
              Como este agente deve agir *
            </label>
            <textarea
              rows={4}
              required
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Descreva o papel, o tom de voz e como o agente deve orientar o usuário..."
              className="w-full p-3.5 rounded-xl bg-stone-50 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm outline-none focus:border-teal-600 leading-relaxed"
            />
          </div>

          {/* ESTILO */}
          <div>
            <span className="block text-xs font-semibold mb-1.5">Estilo das respostas</span>
            <div className="grid grid-cols-3 gap-2">
              {STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setTemperature(opt.value)}
                  className={`py-2 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                    Math.abs(temperature - opt.value) < 0.05
                      ? 'bg-teal-600/20 border-teal-500 text-teal-700 dark:text-teal-300'
                      : 'bg-stone-50 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-600 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* PERGUNTAS PRONTAS (OPCIONAL) */}
          <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700 space-y-2">
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-teal-500" />
              <span>Perguntas Prontas (opcional)</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={qDraft}
                onChange={(e) => setQDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddQuestion();
                  }
                }}
                placeholder="Digite uma pergunta e aperte Enter..."
                className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 text-xs outline-none"
              />
              <button
                type="button"
                onClick={handleAddQuestion}
                disabled={!qDraft.trim()}
                className="px-3 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            {starterQuestions.length > 0 && (
              <div className="space-y-1 max-h-28 overflow-y-auto pt-1">
                {starterQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{q.text}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setStarterQuestions((prev) => prev.filter((item) => item.id !== q.id))
                      }
                      className="text-stone-400 hover:text-rose-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ARQUIVOS DE ESTUDO (OPCIONAL) */}
          <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-teal-500" />
                <span>Arquivos de Estudo (opcional — PDF, TXT, MD)</span>
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg bg-teal-600/15 hover:bg-teal-600/25 text-teal-600 dark:text-teal-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Anexar Arquivos</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.txt,.md,.doc,.docx,.text"
                className="hidden"
                onChange={(e) => {
                  handleAttachFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {queuedFiles.length > 0 && (
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {queuedFiles.map((qf, i) => (
                  <div
                    key={`${qf.fileName}-${i}`}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <FileText className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                      <span className="truncate">{qf.fileName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setQueuedFiles((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-stone-400 hover:text-rose-500 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* BOTÕES FINAIS */}
          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-medium text-stone-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={loading || !name.trim() || !systemPrompt.trim()}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? progressText || 'Criando...' : 'Criar Agente'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
