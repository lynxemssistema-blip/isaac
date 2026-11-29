import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Play,
  Pause,
  Download,
  X,
  Clock,
  Check,
  CheckCheck,
  Loader2,
  RefreshCw,
  Mic,
  Headphones,
  FileText,
  MapPin,
  User,
  Ban,
  Maximize2,
  Film,
  ExternalLink,
} from 'lucide-react';

const TZ_BR = 'America/Sao_Paulo';

export function getWaDateKey(iso) {
  if (!iso) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ_BR,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(iso));
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    return y && m && d ? `${y}-${m}-${d}` : '';
  } catch {
    return '';
  }
}

export function formatWaDateDivider(iso) {
  const key = getWaDateKey(iso);
  if (!key) return '';
  const todayKey = getWaDateKey(new Date().toISOString());
  const yesterdayKey = getWaDateKey(new Date(Date.now() - 86400000).toISOString());
  if (key === todayKey) return 'HOJE';
  if (key === yesterdayKey) return 'ONTEM';

  try {
    const targetDate = new Date(iso);
    const diffDays = Math.floor((Date.now() - targetDate.getTime()) / 86400000);
    if (diffDays >= 0 && diffDays < 6) {
      return new Intl.DateTimeFormat('pt-BR', {
        timeZone: TZ_BR,
        weekday: 'long',
      })
        .format(targetDate)
        .toUpperCase();
    }
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: TZ_BR,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(targetDate);
  } catch {
    return key;
  }
}

export function formatWaSidebarTime(iso) {
  if (!iso) return '';
  const key = getWaDateKey(iso);
  const todayKey = getWaDateKey(new Date().toISOString());
  const yesterdayKey = getWaDateKey(new Date(Date.now() - 86400000).toISOString());
  try {
    if (key === todayKey) {
      return new Intl.DateTimeFormat('pt-BR', {
        timeZone: TZ_BR,
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    }
    if (key === yesterdayKey) return 'Ontem';
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: TZ_BR,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function formatWaBubbleTime(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: TZ_BR,
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function formatFileSize(bytes) {
  const n = Number(bytes || 0);
  if (!n || n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function buildFallbackWaveform(seedStr = '', count = 34) {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const bars = [];
  for (let i = 0; i < count; i++) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    bars.push(18 + (hash % 75));
  }
  return bars;
}

function formatWaInlineText(line, isDark, isOut = false) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const linkCls = isOut
    ? 'underline font-semibold break-all opacity-95 hover:opacity-80'
    : 'text-teal-700 dark:text-teal-300 underline break-all hover:opacity-85';

  return String(line || '')
    .split(urlRegex)
    .map((seg, idx) => {
      if (/^https?:\/\/[^\s]+$/.test(seg)) {
        return (
          <a key={idx} href={seg} target="_blank" rel="noopener noreferrer" className={linkCls}>
            {seg}
          </a>
        );
      }
      return seg.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|`[^`\n]+`)/g).map((part, pIdx) => {
        const k = `${idx}-${pIdx}`;
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return (
            <strong key={k} className="font-bold">
              {part.slice(1, -1)}
            </strong>
          );
        }
        if (part.startsWith('_') && part.endsWith('_') && part.length > 2) {
          return (
            <em key={k} className="italic">
              {part.slice(1, -1)}
            </em>
          );
        }
        if (part.startsWith('~') && part.endsWith('~') && part.length > 2) {
          return (
            <del key={k} className="line-through opacity-75">
              {part.slice(1, -1)}
            </del>
          );
        }
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          return (
            <code
              key={k}
              className="px-1 py-0.5 rounded bg-black/20 font-mono text-[12px]"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <React.Fragment key={k}>{part}</React.Fragment>;
      });
    });
}

function renderMessageTicks(status, isOut) {
  if (!isOut) return null;
  const s = String(status ?? '').toUpperCase();
  if (s === 'PENDING' || s === '0') {
    return <Clock className="w-3 h-3 opacity-70" />;
  }
  if (s === 'SERVER_ACK' || s === '1') {
    return <Check className="w-3.5 h-3.5 opacity-75" />;
  }
  if (s === 'READ' || s === 'PLAYED' || s === '3' || s === '4') {
    return <CheckCheck className="w-3.5 h-3.5 opacity-100" />;
  }
  if (s === 'DELIVERY_ACK' || s === '2') {
    return <CheckCheck className="w-3.5 h-3.5 opacity-75" />;
  }
  return <CheckCheck className="w-3.5 h-3.5 opacity-70" />;
}

function getDocumentBadgeStyle(fileName = '', mimetype = '') {
  const extMatch = String(fileName || '').match(/\.([a-zA-Z0-9]{1,6})$/);
  let ext = extMatch ? extMatch[1].toUpperCase() : '';
  if (!ext && mimetype.includes('pdf')) ext = 'PDF';
  if (!ext) ext = 'ARQ';

  if (ext === 'PDF') return { ext, cls: 'bg-rose-600 text-white' };
  if (['DOC', 'DOCX', 'TXT', 'RTF'].includes(ext)) return { ext, cls: 'bg-sky-600 text-white' };
  if (['XLS', 'XLSX', 'CSV'].includes(ext)) return { ext, cls: 'bg-emerald-600 text-white' };
  if (['ZIP', 'RAR', '7Z'].includes(ext)) return { ext, cls: 'bg-amber-600 text-white' };
  return { ext: ext.slice(0, 4), cls: 'bg-slate-600 text-white' };
}

function triggerFileDownload(url, fileName) {
  if (!url) return;
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || `arquivo-${Date.now()}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function WhatsAppAudioPlayer({
  msg,
  darkTheme,
  contactAvatarUrl,
  contactDisplayName,
  mediaEntry,
  onRequestMedia,
}) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(Number(msg?.mediaMeta?.seconds || 0));
  const [playbackRate, setPlaybackRate] = useState(1);
  const [autoPlayPending, setAutoPlayPending] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [contactAvatarUrl]);

  const isPtt = Boolean(msg?.mediaMeta?.ptt);
  const bars = useMemo(() => {
    const wf = msg?.mediaMeta?.waveform;
    if (Array.isArray(wf) && wf.length >= 8) {
      return wf.map((v) => Math.max(16, Math.min(100, Number(v) || 18)));
    }
    return buildFallbackWaveform(msg?.id || 'audio', 34);
  }, [msg?.id, msg?.mediaMeta?.waveform]);

  useEffect(() => {
    if (autoPlayPending && mediaEntry?.status === 'loaded' && mediaEntry?.objectUrl && audioRef.current) {
      setAutoPlayPending(false);
      audioRef.current.playbackRate = playbackRate;
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [autoPlayPending, mediaEntry?.status, mediaEntry?.objectUrl, playbackRate]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return undefined;
    const onTime = () => setCurrentTime(el.currentTime || 0);
    const onLoaded = () => {
      if (el.duration && Number.isFinite(el.duration)) {
        setDuration(el.duration);
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onLoaded);
    el.addEventListener('ended', onEnded);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onLoaded);
      el.removeEventListener('ended', onEnded);
    };
  }, [mediaEntry?.objectUrl]);

  const handleTogglePlay = async () => {
    if (mediaEntry?.status === 'loading') return;
    if (!mediaEntry?.objectUrl) {
      setAutoPlayPending(true);
      onRequestMedia?.(msg, { force: mediaEntry?.status === 'error' });
      return;
    }
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.playbackRate = playbackRate;
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleSeekBar = (barIndex) => {
    const el = audioRef.current;
    if (!el || !duration) return;
    const ratio = (barIndex + 0.5) / bars.length;
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  };

  const handleCycleSpeed = () => {
    const next = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const activeColor = msg.fromMe
    ? 'bg-current opacity-95'
    : 'bg-emerald-600 dark:bg-emerald-400';
  const inactiveColor = msg.fromMe
    ? 'bg-current opacity-30'
    : 'bg-stone-300 dark:bg-white/25';

  return (
    <div className="flex items-center gap-2.5 min-w-[200px] sm:min-w-[270px] max-w-full pt-0.5">
      {mediaEntry?.objectUrl && (
        <audio ref={audioRef} src={mediaEntry.objectUrl} preload="metadata" className="hidden" />
      )}

      {/* Avatar ou botão de velocidade quando reproduzindo */}
      {isPlaying ? (
        <button
          type="button"
          onClick={handleCycleSpeed}
          title="Alterar velocidade de reprodução"
          className="w-10 h-10 rounded-full bg-black/25 hover:bg-black/35 text-[11px] font-bold flex items-center justify-center shrink-0 cursor-pointer"
        >
          {playbackRate}x
        </button>
      ) : (
        <div className="relative w-10 h-10 shrink-0">
          {!msg.fromMe && contactAvatarUrl && !avatarFailed ? (
            <img
              src={contactAvatarUrl}
              alt={contactDisplayName}
              onError={() => setAvatarFailed(true)}
              className="w-10 h-10 rounded-full object-cover"
            />
          ) : (
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center ${
                msg.fromMe
                  ? 'bg-black/20 text-current'
                  : 'bg-stone-200 dark:bg-slate-700 text-stone-700 dark:text-stone-200'
              }`}
            >
              {isPtt ? <Mic className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
            </div>
          )}
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center border ${
              darkTheme
                ? 'bg-slate-800 border-slate-700 text-emerald-400'
                : 'bg-white border-stone-200 text-emerald-700'
            }`}
          >
            <Mic className="w-2.5 h-2.5" />
          </span>
        </div>
      )}

      {/* Play / Pause */}
      {mediaEntry?.status === 'error' ? (
        <button
          type="button"
          onClick={() => onRequestMedia?.(msg, { force: true })}
          title="Tentar carregar áudio novamente"
          className="w-8 h-8 rounded-full bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={handleTogglePlay}
          title={isPlaying ? 'Pausar áudio' : 'Reproduzir áudio'}
          className="w-8 h-8 rounded-full hover:bg-black/15 flex items-center justify-center shrink-0 cursor-pointer"
        >
          {mediaEntry?.status === 'loading' ? (
            <Loader2 className="w-4 h-4 animate-spin opacity-80" />
          ) : isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      )}

      {/* Waveform + tempo */}
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-[2px] h-6 cursor-pointer">
          {bars.map((val, idx) => {
            const played = idx / bars.length <= progressRatio && (isPlaying || currentTime > 0);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSeekBar(idx)}
                className={`flex-1 rounded-full transition-colors min-w-[2px] cursor-pointer ${
                  played ? activeColor : inactiveColor
                }`}
                style={{ height: `${Math.max(20, val)}%` }}
                aria-label={`Ir para ${Math.round((idx / bars.length) * 100)}%`}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[10px] opacity-75">
          <span>
            {isPlaying || currentTime > 0
              ? formatDuration(currentTime)
              : formatDuration(duration)}
          </span>
          {mediaEntry?.objectUrl && (
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(mediaEntry.objectUrl, `audio-${msg.id}.ogg`)
              }
              title="Baixar áudio"
              className="hover:opacity-100 opacity-70 cursor-pointer"
            >
              <Download className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function WhatsWebMessageBubble({
  msg,
  isFirstInGroup,
  isLastInGroup,
  darkTheme,
  contactAvatarUrl,
  contactDisplayName,
  mediaEntry,
  onRequestMedia,
  onOpenLightbox,
}) {
  const [autoDownloadDoc, setAutoDownloadDoc] = useState(false);
  const [autoPlayVideo, setAutoPlayVideo] = useState(false);

  const isOut = Boolean(msg.fromMe);
  const isSticker = msg.messageType === 'sticker';
  const hasReactions = Array.isArray(msg.reactions) && msg.reactions.length > 0;

  useEffect(() => {
    if (autoDownloadDoc && mediaEntry?.status === 'loaded' && mediaEntry?.objectUrl) {
      setAutoDownloadDoc(false);
      const fname = msg?.mediaMeta?.fileName || `documento-${msg.id}`;
      if (String(msg?.mediaMeta?.mimetype || '').includes('pdf')) {
        window.open(mediaEntry.objectUrl, '_blank', 'noopener,noreferrer');
      } else {
        triggerFileDownload(mediaEntry.objectUrl, fname);
      }
    }
  }, [autoDownloadDoc, mediaEntry?.status, mediaEntry?.objectUrl, msg]);

  const bubbleBg = isOut
    ? 'bg-teal-700 text-white shadow-sm'
    : 'bg-white dark:bg-slate-800 border border-stone-200/95 dark:border-slate-700/90 border-l-[3px] border-l-emerald-500 dark:border-l-emerald-400 text-stone-900 dark:text-stone-100 shadow-sm';

  const cornerCls = isFirstInGroup
    ? isOut
      ? 'rounded-2xl rounded-tr-xs'
      : 'rounded-2xl rounded-tl-xs'
    : 'rounded-2xl';

  const spacingCls = isFirstInGroup ? 'mt-2.5' : 'mt-[3px]';
  const bottomReactionGap = hasReactions ? 'mb-3' : '';

  const visualSrc = mediaEntry?.objectUrl || msg?.mediaMeta?.thumbnailDataUrl || '';
  const hasCaption = Boolean(msg.text && msg.text.trim());

  // Sticker transparente sem bolha de fundo
  if (isSticker) {
    return (
      <div className={`flex ${isOut ? 'justify-end' : 'justify-start'} ${spacingCls} ${bottomReactionGap}`}>
        <div className="relative group max-w-[170px]">
          {mediaEntry?.objectUrl ? (
            <img
              src={mediaEntry.objectUrl}
              alt="Figurinha"
              onClick={() => onOpenLightbox?.(msg, mediaEntry.objectUrl, 'image')}
              className="w-36 h-36 object-contain drop-shadow-md cursor-pointer"
            />
          ) : (
            <button
              type="button"
              onClick={() => onRequestMedia?.(msg, { force: true })}
              className="w-32 h-32 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-[11px] border cursor-pointer bg-white/90 dark:bg-slate-800/90 border-stone-200 dark:border-slate-700 text-stone-600 dark:text-slate-300"
            >
              {mediaEntry?.status === 'loading' ? (
                <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>Figurinha</span>
            </button>
          )}

          <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] float-right bg-white/90 dark:bg-slate-800/90 border border-stone-200 dark:border-slate-700 text-stone-600 dark:text-slate-300 shadow-xs">
            <span>{formatWaBubbleTime(msg.timestampIso)}</span>
            {renderMessageTicks(msg.status, isOut)}
          </div>

          {hasReactions && (
            <div
              className={`absolute -bottom-2 ${isOut ? 'right-2' : 'left-2'} px-1.5 py-0.5 rounded-full text-xs shadow border flex items-center gap-0.5 bg-white dark:bg-slate-800 border-stone-200 dark:border-slate-700`}
            >
              {msg.reactions.map((r, i) => (
                <span key={i}>{r.emoji}</span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex ${isOut ? 'justify-end pl-6 sm:pl-14' : 'justify-start pr-6 sm:pr-14'} ${spacingCls} ${bottomReactionGap}`}
      data-last-in-group={isLastInGroup ? 'true' : 'false'}
    >
      <div
        className={`relative max-w-[85%] sm:max-w-[66%] lg:max-w-[58%] ${cornerCls} ${bubbleBg} ${
          msg.messageType === 'image' || msg.messageType === 'video' ? 'p-1.5' : 'px-3.5 py-2'
        }`}
      >
        {isFirstInGroup && (
          <div
            className={`flex items-center justify-between gap-3 text-[10px] font-semibold mb-1 pb-1 border-b ${
              isOut
                ? 'border-white/20 text-current opacity-90'
                : 'border-stone-200/80 dark:border-slate-700/70 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <span className="truncate">
              {isOut ? 'Você • Plataforma ISAAC' : contactDisplayName || msg.pushName || 'Contato'}
            </span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9px] uppercase tracking-wider shrink-0 ${
                isOut
                  ? 'bg-black/20 text-current'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {isOut ? 'Enviada' : 'Recebida'}
            </span>
          </div>
        )}

        {/* CITAÇÃO / RESPOSTA (QUOTED REPLY) */}
        {msg.quoted && (
          <div
            className={`mb-1.5 px-2.5 py-1.5 rounded-md border-l-4 text-[11px] leading-snug ${
              isOut ? 'border-emerald-300' : 'border-sky-400'
            } ${darkTheme ? 'bg-black/25' : 'bg-black/5'}`}
          >
            <div className="font-bold text-[10.5px] text-emerald-400 truncate">
              {msg.quoted.participant
                ? `+${String(msg.quoted.participant).split('@')[0]}`
                : 'Mensagem respondida'}
            </div>
            <div className="opacity-80 line-clamp-2 break-words">{msg.quoted.text}</div>
          </div>
        )}

        {/* MENSAGEM DE IMAGEM */}
        {msg.messageType === 'image' && (
          <div className="relative overflow-hidden rounded-md bg-black/25 min-w-[180px] sm:min-w-[220px] max-w-full">
            {visualSrc ? (
              <img
                src={visualSrc}
                alt={msg.text || 'Imagem'}
                onClick={() => {
                  if (mediaEntry?.objectUrl) {
                    onOpenLightbox?.(msg, mediaEntry.objectUrl, 'image');
                  } else {
                    onRequestMedia?.(msg, { force: true });
                  }
                }}
                className={`w-full max-h-[340px] object-cover cursor-pointer transition ${
                  !mediaEntry?.objectUrl ? 'blur-[2px] brightness-90' : 'hover:brightness-95'
                }`}
              />
            ) : (
              <div className="w-60 h-44 flex flex-col items-center justify-center gap-2 text-xs opacity-75">
                {mediaEntry?.status === 'loading' ? (
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
                ) : (
                  <RefreshCw className="w-5 h-5" />
                )}
                <span>Carregando imagem...</span>
              </div>
            )}

            {mediaEntry?.status === 'loading' && (
              <div className="absolute top-2 left-2 px-2 py-1 rounded-full bg-black/60 text-white text-[10px] flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>HD</span>
              </div>
            )}

            {mediaEntry?.status === 'error' && (
              <button
                type="button"
                onClick={() => onRequestMedia?.(msg, { force: true })}
                className="absolute inset-0 m-auto w-fit h-fit px-3 py-1.5 rounded-full bg-black/70 hover:bg-black/85 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar carregar</span>
              </button>
            )}

            {!hasCaption && (
              <div className="absolute bottom-0 inset-x-0 px-2 py-1 bg-gradient-to-t from-black/70 via-black/30 to-transparent flex items-center justify-end gap-1 text-[10px] text-white/90">
                <span>{formatWaBubbleTime(msg.timestampIso)}</span>
                {renderMessageTicks(msg.status, isOut)}
              </div>
            )}
          </div>
        )}

        {/* MENSAGEM DE ÁUDIO / NOTA DE VOZ */}
        {msg.messageType === 'audio' && (
          <WhatsAppAudioPlayer
            msg={msg}
            darkTheme={darkTheme}
            contactAvatarUrl={contactAvatarUrl}
            contactDisplayName={contactDisplayName}
            mediaEntry={mediaEntry}
            onRequestMedia={onRequestMedia}
          />
        )}

        {/* MENSAGEM DE VÍDEO */}
        {msg.messageType === 'video' && (
          <div className="relative overflow-hidden rounded-md bg-black min-w-[180px] sm:min-w-[220px] max-w-full">
            {mediaEntry?.objectUrl ? (
              <div className="relative group">
                <video
                  controls
                  playsInline
                  autoPlay={autoPlayVideo}
                  src={mediaEntry.objectUrl}
                  className="w-full max-h-80 rounded-md bg-black"
                />
                <button
                  type="button"
                  onClick={() => onOpenLightbox?.(msg, mediaEntry.objectUrl, 'video')}
                  title="Expandir vídeo"
                  className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div
                onClick={() => {
                  setAutoPlayVideo(true);
                  onRequestMedia?.(msg, { force: true });
                }}
                className="relative w-full min-w-[180px] sm:min-w-[230px] max-w-full h-48 cursor-pointer flex items-center justify-center bg-slate-900"
              >
                {msg?.mediaMeta?.thumbnailDataUrl && (
                  <img
                    src={msg.mediaMeta.thumbnailDataUrl}
                    alt="Prévia do vídeo"
                    className="w-full h-full object-cover opacity-75"
                  />
                )}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center shadow-lg">
                    {mediaEntry?.status === 'loading' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </div>
                </div>
                <div className="absolute bottom-1.5 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] flex items-center gap-1">
                  <Film className="w-3 h-3" />
                  <span>
                    {msg?.mediaMeta?.seconds ? formatDuration(msg.mediaMeta.seconds) : 'Vídeo'}
                    {msg?.mediaMeta?.fileLength ? ` • ${formatFileSize(msg.mediaMeta.fileLength)}` : ''}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* MENSAGEM DE DOCUMENTO / PDF */}
        {msg.messageType === 'document' && (() => {
          const docName = msg?.mediaMeta?.fileName || msg?.mediaMeta?.title || 'Documento';
          const badge = getDocumentBadgeStyle(docName, msg?.mediaMeta?.mimetype || '');
          const sizeTxt = formatFileSize(msg?.mediaMeta?.fileLength);
          const pagesTxt = msg?.mediaMeta?.pageCount ? `${msg.mediaMeta.pageCount} pág.` : '';
          return (
            <div
              className={`p-2.5 rounded-xl flex items-center gap-3 min-w-[180px] sm:min-w-[230px] max-w-full ${
                darkTheme ? 'bg-black/20' : 'bg-black/5'
              }`}
            >
              <div
                className={`w-10 h-11 rounded-lg flex flex-col items-center justify-center text-[10px] font-extrabold shrink-0 shadow-xs ${badge.cls}`}
              >
                <FileText className="w-4 h-4 mb-0.5" />
                <span>{badge.ext}</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold truncate">{docName}</div>
                <div className="text-[10px] opacity-70 truncate">
                  {[pagesTxt, sizeTxt, badge.ext].filter(Boolean).join(' • ')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (mediaEntry?.objectUrl) {
                    if (String(msg?.mediaMeta?.mimetype || '').includes('pdf')) {
                      window.open(mediaEntry.objectUrl, '_blank', 'noopener,noreferrer');
                    } else {
                      triggerFileDownload(mediaEntry.objectUrl, docName);
                    }
                  } else {
                    setAutoDownloadDoc(true);
                    onRequestMedia?.(msg, { force: true });
                  }
                }}
                title="Baixar / Abrir documento"
                className="w-9 h-9 rounded-full bg-black/20 hover:bg-black/35 flex items-center justify-center shrink-0 cursor-pointer"
              >
                {mediaEntry?.status === 'loading' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
              </button>
            </div>
          );
        })()}

        {/* LOCALIZAÇÃO */}
        {msg.messageType === 'location' && msg.location && (
          <a
            href={`https://maps.google.com/?q=${msg.location.lat},${msg.location.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`p-2.5 rounded-xl flex items-center gap-2.5 ${
              darkTheme ? 'bg-black/20 hover:bg-black/30' : 'bg-black/5 hover:bg-black/10'
            }`}
          >
            <div className="w-9 h-9 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold truncate">
                {msg.location.name || 'Localização compartilhada'}
              </div>
              <div className="text-[10px] opacity-75 truncate">
                {msg.location.address || `${msg.location.lat.toFixed(5)}, ${msg.location.lng.toFixed(5)}`}
              </div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 opacity-60 shrink-0" />
          </a>
        )}

        {/* CARTÃO DE CONTATO (vCARD) */}
        {msg.messageType === 'contact' && msg.contactCard && (
          <div
            className={`p-2.5 rounded-xl flex items-center gap-2.5 min-w-[180px] sm:min-w-[200px] max-w-full ${
              darkTheme ? 'bg-black/20' : 'bg-black/5'
            }`}
          >
            <div className="w-9 h-9 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold truncate">{msg.contactCard.displayName}</div>
              {msg.contactCard.phone && (
                <div className="text-[11px] font-mono opacity-75 truncate">
                  {msg.contactCard.phone}
                </div>
              )}
            </div>
          </div>
        )}

        {/* MENSAGEM APAGADA */}
        {msg.messageType === 'revoked' && (
          <div className="flex items-center gap-1.5 text-xs italic opacity-70 pr-12">
            <Ban className="w-3.5 h-3.5 shrink-0" />
            <span>Esta mensagem foi apagada</span>
          </div>
        )}

        {/* TEXTO / LEGENDA */}
        {hasCaption && msg.messageType !== 'revoked' && msg.messageType !== 'location' && msg.messageType !== 'contact' && (
          <div
            className={`text-[13.5px] leading-[1.35] whitespace-pre-wrap break-words ${
              msg.messageType === 'image' || msg.messageType === 'video' ? 'px-1.5 pt-1.5' : ''
            }`}
          >
            {msg.text.split('\n').map((line, i) => (
              <div key={i}>
                {line === '' ? <div className="h-2" /> : formatWaInlineText(line, darkTheme, isOut)}
              </div>
            ))}
          </div>
        )}

        {/* HORÁRIO E TICKS DE ENTREGA / LEITURA */}
        {!(msg.messageType === 'image' && !hasCaption) && (
          <div
            className={`flex items-center justify-end gap-1 text-[10px] opacity-75 mt-0.5 ${
              msg.messageType === 'image' || msg.messageType === 'video' ? 'px-1.5 pb-0.5' : ''
            }`}
          >
            <span>{formatWaBubbleTime(msg.timestampIso)}</span>
            {renderMessageTicks(msg.status, isOut)}
          </div>
        )}

        {/* PILULA DE REAÇÕES */}
        {hasReactions && (
          <div
            className={`absolute -bottom-2.5 ${isOut ? 'right-2' : 'left-2'} px-1.5 py-0.5 rounded-full text-xs shadow border flex items-center gap-0.5 bg-white dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-800 dark:text-stone-100`}
          >
            {msg.reactions.map((r, i) => (
              <span key={i}>{r.emoji}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function WhatsWebMediaLightbox({ item, onClose }) {
  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/92 backdrop-blur-xs flex flex-col"
      onClick={onClose}
    >
      {/* Topbar do Lightbox */}
      <div
        className="px-4 py-3 flex items-center justify-between gap-3 bg-black/50 text-white shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <div className="text-sm font-bold truncate">{item.senderName || 'Mídia do WhatsApp'}</div>
          <div className="text-[11px] text-slate-300">
            {formatWaDateDivider(item.timestampIso)} às {formatWaBubbleTime(item.timestampIso)}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                item.url,
                item.fileName || `isaac-whatsapp-${Date.now()}.${item.type === 'video' ? 'mp4' : 'jpg'}`
              )
            }
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Baixar</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
            title="Fechar (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Conteúdo central */}
      <div
        className="flex-1 min-h-0 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="max-w-5xl max-h-full flex flex-col items-center justify-center"
          onClick={(e) => e.stopPropagation()}
        >
          {item.type === 'video' ? (
            <video
              controls
              autoPlay
              playsInline
              src={item.url}
              className="max-h-[80vh] max-w-full rounded-xl shadow-2xl"
            />
          ) : (
            <img
              src={item.url}
              alt={item.caption || 'Imagem em tamanho original'}
              className="max-h-[80vh] max-w-full object-contain rounded-xl shadow-2xl"
            />
          )}
          {item.caption && (
            <div className="mt-3 max-w-2xl px-4 py-2 rounded-xl bg-black/70 text-white text-xs sm:text-sm text-center whitespace-pre-wrap">
              {item.caption}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
