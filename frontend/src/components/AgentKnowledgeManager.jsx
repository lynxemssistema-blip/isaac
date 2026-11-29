import React, { useState, useEffect, useRef } from 'react';
import {
  BookOpen,
  Trash2,
  FileText,
  CheckCircle,
  AlertCircle,
  FileUp,
  ChevronDown,
  ChevronUp,
  Layers,
  Loader2,
  Type,
  UploadCloud,
} from 'lucide-react';
import {
  fetchAgentDocuments,
  uploadAgentDocument,
  deleteAgentDocument,
  fetchDocumentChunks,
} from '../services/adminApi';

function readStudyFilePayload(file) {
  return new Promise((resolve, reject) => {
    const lowerName = String(file.name || '').toLowerCase();
    const isPdf = lowerName.endsWith('.pdf') || file.type === 'application/pdf';
    const isText =
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md') ||
      String(file.type || '').startsWith('text/');

    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Não foi possível ler o arquivo "${file.name}".`));

    if (isText) {
      reader.onload = (ev) => {
        resolve({
          title: file.name.replace(/\.[^/.]+$/, '').trim() || file.name,
          content: String(ev.target?.result || '').trim(),
          fileBase64: undefined,
          mimeType: file.type || 'text/plain',
          fileType: 'file',
        });
      };
      reader.readAsText(file);
    } else {
      reader.onload = (ev) => {
        const dataUrl = String(ev.target?.result || '');
        const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        resolve({
          title: file.name.replace(/\.[^/.]+$/, '').trim() || file.name,
          content: '',
          fileBase64: b64,
          mimeType: file.type || (isPdf ? 'application/pdf' : 'application/octet-stream'),
          fileType: isPdf ? 'pdf' : 'file',
        });
      };
      reader.readAsDataURL(file);
    }
  });
}

export default function AgentKnowledgeManager({ agent, onUpdated, onCountChange }) {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('file'); // 'file' | 'text'
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');

  // Modo "Colar Texto"
  const [textTitle, setTextTitle] = useState('');
  const [textContent, setTextContent] = useState('');

  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Expandir trechos de estudo
  const [expandedDocId, setExpandedDocId] = useState(null);
  const [chunksMap, setChunksMap] = useState({});
  const [loadingChunksDocId, setLoadingChunksDocId] = useState(null);

  const fileInputRef = useRef(null);

  const loadDocs = async () => {
    if (!agent?.id) return;
    try {
      setLoading(true);
      const list = await fetchAgentDocuments(agent.id);
      const safeList = Array.isArray(list) ? list : [];
      setDocuments(safeList);
      onCountChange?.(safeList.length);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setExpandedDocId(null);
    setChunksMap({});
    loadDocs();
  }, [agent?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleInstantFilesUpload = async (fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length || !agent?.id || isUploading) return;

    setErrorMsg('');
    setFeedback('');
    setIsUploading(true);

    let successCount = 0;
    const failedNames = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadProgress(`Enviando ${i + 1} de ${files.length}: ${file.name}...`);
        try {
          const payload = await readStudyFilePayload(file);
          if (!payload.content && !payload.fileBase64) {
            throw new Error('Arquivo vazio ou ilegível.');
          }
          await uploadAgentDocument(agent.id, payload);
          successCount += 1;
        } catch (fileErr) {
          console.error(fileErr);
          failedNames.push(`${file.name} (${fileErr.message || 'erro'})`);
        }
      }

      if (successCount > 0) {
        setFeedback(
          successCount === 1
            ? 'Arquivo enviado e memorizado pelo agente!'
            : `${successCount} arquivos enviados e memorizados pelo agente!`
        );
        setTimeout(() => setFeedback(''), 4500);
        await loadDocs();
        onUpdated?.();
      }
      if (failedNames.length > 0) {
        setErrorMsg(`Falha em: ${failedNames.join(', ')}`);
      }
    } finally {
      setIsUploading(false);
      setUploadProgress('');
    }
  };

  const handleTextSubmit = async (e) => {
    e.preventDefault();
    if (!textTitle.trim() || !textContent.trim() || !agent?.id || isUploading) {
      setErrorMsg('Preencha o título e cole o conteúdo antes de salvar.');
      return;
    }

    setErrorMsg('');
    setIsUploading(true);
    setUploadProgress('Salvando conteúdo na memória do agente...');
    try {
      await uploadAgentDocument(agent.id, {
        title: textTitle.trim(),
        content: textContent.trim(),
        mimeType: 'text/plain',
        fileType: 'text',
      });
      setFeedback(`Estudo "${textTitle.trim()}" memorizado com sucesso!`);
      setTimeout(() => setFeedback(''), 4500);
      setTextTitle('');
      setTextContent('');
      await loadDocs();
      onUpdated?.();
    } catch (err) {
      setErrorMsg(err.message || 'Falha ao salvar texto de estudo.');
    } finally {
      setIsUploading(false);
      setUploadProgress('');
    }
  };

  const handleDelete = async (docId, docTitle) => {
    if (!window.confirm(`Remover "${docTitle}" dos estudos deste agente?`)) return;
    try {
      await deleteAgentDocument(agent.id, docId);
      await loadDocs();
      onUpdated?.();
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao excluir estudo.');
    }
  };

  const toggleExpandDoc = async (docId) => {
    if (expandedDocId === docId) {
      setExpandedDocId(null);
      return;
    }
    setExpandedDocId(docId);
    if (!chunksMap[docId]) {
      try {
        setLoadingChunksDocId(docId);
        const chunks = await fetchDocumentChunks(agent.id, docId);
        setChunksMap((prev) => ({ ...prev, [docId]: chunks }));
      } catch (err) {
        console.error('Erro ao buscar trechos:', err);
      } finally {
        setLoadingChunksDocId(null);
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* BARRA DE MODO RÁPIDO: ARQUIVOS vs COLAR TEXTO */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-stone-600 dark:text-stone-300">
          Envie PDFs, TXTs ou cole textos para este agente consultar nas conversas.
        </span>

        <div className="inline-flex bg-stone-100 dark:bg-slate-900 rounded-xl p-1 border border-stone-200 dark:border-slate-700 text-xs">
          <button
            type="button"
            onClick={() => setMode('file')}
            className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition cursor-pointer ${
              mode === 'file'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>Enviar Arquivos</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('text')}
            className={`px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition cursor-pointer ${
              mode === 'text'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Colar Texto</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ÁREA DE ENVIO */}
      {mode === 'file' ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleInstantFilesUpload(e.dataTransfer?.files);
          }}
          onClick={() => !isUploading && fileInputRef.current?.click()}
          className={`border border-dashed rounded-2xl px-4 py-3 cursor-pointer transition flex items-center justify-between gap-3 ${
            isDragging
              ? 'border-emerald-400 bg-emerald-500/10'
              : 'border-stone-300 dark:border-slate-700 hover:border-emerald-500/60 bg-stone-50/70 dark:bg-slate-900/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.txt,.md,.doc,.docx,.text"
            onChange={(e) => {
              handleInstantFilesUpload(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          {isUploading ? (
            <div className="flex items-center gap-2.5 w-full py-0.5">
              <Loader2 className="w-4 h-4 text-emerald-400 animate-spin shrink-0" />
              <span className="text-xs font-semibold text-emerald-300 truncate">
                {uploadProgress || 'Processando arquivo...'}
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <UploadCloud className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-stone-800 dark:text-stone-100 truncate">
                    Arraste PDFs/TXTs aqui ou clique
                  </div>
                  <div className="text-[10.5px] text-stone-500 dark:text-slate-400 truncate">
                    Envio múltiplo e automático (.pdf, .txt, .md, .doc, .docx)
                  </div>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shrink-0">
                Escolher
              </span>
            </>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleTextSubmit}
          className="p-4 rounded-3xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-800 space-y-3"
        >
          <input
            type="text"
            required
            value={textTitle}
            onChange={(e) => setTextTitle(e.target.value)}
            placeholder="Título deste material (ex: Regras de Atendimento)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none focus:border-teal-600"
          />
          <textarea
            rows={5}
            required
            value={textContent}
            onChange={(e) => setTextContent(e.target.value)}
            placeholder="Cole aqui o texto, método ou instruções completas..."
            className="w-full p-3.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-300 dark:border-slate-700 text-xs text-stone-800 dark:text-stone-100 outline-none focus:border-teal-600 leading-relaxed"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isUploading || !textTitle.trim() || !textContent.trim()}
              className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
              <span>{isUploading ? 'Salvando...' : 'Salvar Texto'}</span>
            </button>
          </div>
        </form>
      )}

      {/* LISTA DE ARQUIVOS / ESTUDOS */}
      <div className="space-y-2.5 pt-2">
        <div className="flex items-center justify-between text-xs font-semibold text-stone-600 dark:text-slate-300">
          <span className="flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            Arquivos memorizados
          </span>
          <span className="text-[11px] opacity-70">{documents.length} item(ns)</span>
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-stone-500">Carregando estudos...</div>
        ) : documents.length === 0 ? (
          <div className="py-6 px-4 rounded-2xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200 dark:border-slate-800 text-center text-xs text-stone-500 dark:text-slate-400">
            Nenhum arquivo enviado ainda para este agente.
          </div>
        ) : (
          <div className="space-y-2">
            {documents.map((doc) => {
              const isExpanded = expandedDocId === doc.id;
              const chunks = chunksMap[doc.id];
              const isLoadingChunks = loadingChunksDocId === doc.id;

              return (
                <div
                  key={doc.id}
                  className="rounded-2xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-800 overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-teal-700/10 dark:bg-teal-500/15 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-stone-900 dark:text-stone-100 truncate">
                          {doc.title}
                        </div>
                        <div className="text-[10.5px] text-stone-500 dark:text-slate-400 flex items-center gap-1.5">
                          <span>{doc.total_chunks || 0} trechos</span>
                          <span>•</span>
                          <span>{String(doc.file_type || 'ARQUIVO').toUpperCase()}</span>
                          <span>•</span>
                          <span>{new Date(doc.created_at).toLocaleDateString('pt-BR')}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleExpandDoc(doc.id)}
                        className="px-2 py-1 text-[11px] text-stone-600 dark:text-slate-300 hover:bg-stone-200/60 dark:hover:bg-slate-800 rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Ver trechos</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(doc.id, doc.title)}
                        title="Remover estudo"
                        className="p-1.5 text-stone-400 hover:text-rose-500 rounded-lg hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-3.5 pb-3 pt-2 border-t border-stone-200 dark:border-slate-800 space-y-2">
                      {isLoadingChunks ? (
                        <div className="py-3 text-center text-xs text-stone-500">Carregando trechos...</div>
                      ) : !chunks || chunks.length === 0 ? (
                        <div className="py-2 text-xs text-stone-500">Nenhum trecho encontrado.</div>
                      ) : (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                          {chunks.map((chunk, idx) => (
                            <div
                              key={chunk.id || idx}
                              className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-[11px] text-stone-700 dark:text-slate-300 leading-relaxed"
                            >
                              <div className="text-[9.5px] uppercase text-stone-400 mb-1">
                                Trecho #{idx + 1}
                              </div>
                              <p className="whitespace-pre-wrap">{chunk.content}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
