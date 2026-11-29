import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Lock,
  ShieldAlert,
  ArrowLeft,
  Search,
  RefreshCw,
  Send,
  Image as ImageIcon,
  Mic,
  Square,
  Users,
  MessageCircle,
  UserCheck,
  Bot,
  User,
  PauseCircle,
  Zap,
  Plus,
  Edit3,
  Trash2,
  Check,
  CheckCheck,
  X,
  Loader2,
  Palette,
  Sparkles,
  BookOpen,
  Layers,
  Tag,
  WifiOff,
  ExternalLink,
  Save,
  Volume2,
  ChevronDown,
  Paperclip,
  FileText,
  Film,
  Music,
  Download,
  ArrowDown,
} from 'lucide-react';
import {
  WhatsWebMessageBubble,
  WhatsWebMediaLightbox,
  getWaDateKey,
  formatWaDateDivider,
  formatWaSidebarTime,
  formatFileSize,
  formatDuration,
} from './WhatsWebMessageBubble';
import {
  fetchWhatsWebBootstrapApi,
  fetchWhatsWebMessagesApi,
  fetchWhatsWebMediaApi,
  updateWhatsWebContactAttendanceApi,
  updateWhatsWebContactGroupsApi,
  sendWhatsWebMessageApi,
  downloadWhatsWebContactsVcfApi,
} from '../services/whatsappWebApi';
import {
  syncAdminEvolutionContactsApi,
  updateAdminWhatsappContactNameApi,
  createAdminUserGroup,
  updateAdminUserGroup,
  deleteAdminUserGroup,
  sendAdminGroupBroadcast,
  uploadBroadcastAudio,
} from '../services/adminApi';
import WhatsappCustomTemplateModal from './WhatsappCustomTemplateModal';
import { THEMES, ALL_THEMES, getCurrentTheme, saveAppTheme } from '../services/themeService';
import { updateUserProfile } from '../services/api';

const WHATSWEB_LAYOUT_STORAGE_KEY = 'isaac_whatsweb_layout_v1';
const DEFAULT_SIDEBAR_WIDTH = 380;
const MIN_SIDEBAR_WIDTH = 240;
const DEFAULT_COMPOSER_HEIGHT = 66;
const MIN_COMPOSER_HEIGHT = 46;

function clampSidebarWidth(rawWidth) {
  const maxW =
    typeof window !== 'undefined'
      ? Math.max(320, Math.min(720, Math.floor(window.innerWidth * 0.6)))
      : 720;
  const n = Number(rawWidth);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_SIDEBAR_WIDTH;
  return Math.max(MIN_SIDEBAR_WIDTH, Math.min(maxW, Math.round(n)));
}

function clampComposerHeight(rawHeight) {
  const maxH =
    typeof window !== 'undefined'
      ? Math.max(120, Math.min(420, Math.floor(window.innerHeight * 0.5)))
      : 420;
  const n = Number(rawHeight);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_COMPOSER_HEIGHT;
  return Math.max(MIN_COMPOSER_HEIGHT, Math.min(maxH, Math.round(n)));
}

function readSavedWhatsWebLayout() {
  try {
    const raw = localStorage.getItem(WHATSWEB_LAYOUT_STORAGE_KEY);
    if (!raw) return { sidebarWidth: DEFAULT_SIDEBAR_WIDTH, composerHeight: DEFAULT_COMPOSER_HEIGHT };
    const parsed = JSON.parse(raw);
    return {
      sidebarWidth: clampSidebarWidth(parsed?.sidebarWidth),
      composerHeight: clampComposerHeight(parsed?.composerHeight),
    };
  } catch {
    return { sidebarWidth: DEFAULT_SIDEBAR_WIDTH, composerHeight: DEFAULT_COMPOSER_HEIGHT };
  }
}

function getAvatarInitials(name = '') {
  const parts = String(name || '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] || 'W').slice(0, 2).toUpperCase();
}

function ContactAvatar({
  src,
  fallbackSrc = '',
  name,
  sizeClass = 'w-10 h-10',
  textClass = 'text-sm',
}) {
  const [imgStage, setImgStage] = useState(0); // 0 = src, 1 = fallbackSrc, 2 = initials

  useEffect(() => {
    setImgStage(0);
  }, [src, fallbackSrc]);

  const activeSrc = imgStage === 0 ? src : imgStage === 1 ? fallbackSrc : '';

  if (!activeSrc) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-stone-200 dark:bg-slate-700 text-stone-700 dark:text-stone-200 font-bold ${textClass} flex items-center justify-center shrink-0 border border-stone-300/60 dark:border-slate-600/60 select-none`}
      >
        {getAvatarInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={name || 'Contato'}
      onError={() => {
        if (imgStage === 0 && fallbackSrc && fallbackSrc !== src) {
          setImgStage(1);
        } else {
          setImgStage(2);
        }
      }}
      className={`${sizeClass} rounded-full object-cover shrink-0 bg-stone-200 dark:bg-slate-700`}
    />
  );
}

const OFFICIAL_INVITE_IMAGE_OPTIONS = [
  {
    id: 'og-cover',
    shortTitle: 'Capa Ouro & Obsidiana',
    previewSrc: '/og-isaac-cover.jpg',
    url: 'https://isaac.lynxems.com.br/og-isaac-cover.jpg',
  },
  {
    id: 'isaac-black',
    shortTitle: 'ISAAC Fundo Preto & Pilares',
    previewSrc: '/invite-isaac-black.jpg',
    url: 'https://isaac.lynxems.com.br/invite-isaac-black.jpg',
  },
  {
    id: 'isaac-white',
    shortTitle: 'ISAAC Fundo Branco & Pilares',
    previewSrc: '/invite-isaac-white.jpg',
    url: 'https://isaac.lynxems.com.br/invite-isaac-white.jpg',
  },
  {
    id: 'isaac-mint',
    shortTitle: 'ISAAC Fundo Verde Menta',
    previewSrc: '/invite-isaac-mint.jpg',
    url: 'https://isaac.lynxems.com.br/invite-isaac-mint.jpg',
  },
];

const ATTENDANCE_MODE_BADGES = {
  both: {
    label: 'Híbrido (ISAAC + Humano)',
    shortLabel: 'ISAAC + Humano',
    cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    lightCls: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  ai: {
    label: 'Somente Agente ISAAC',
    shortLabel: 'Só ISAAC',
    cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    lightCls: 'bg-sky-100 text-sky-800 border-sky-300',
  },
  human: {
    label: 'Somente Humano',
    shortLabel: 'Só Humano',
    cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    lightCls: 'bg-amber-100 text-amber-800 border-amber-300',
  },
  paused: {
    label: 'Ambos Desativados',
    shortLabel: 'Pausado',
    cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    lightCls: 'bg-rose-100 text-rose-800 border-rose-300',
  },
};

function renderPersonalisedTemplate(
  template,
  { sampleName = '', sampleContext = '', isIntl = false } = {}
) {
  const hour = new Date().getHours();
  const greeting = isIntl
    ? hour < 12
      ? 'Good morning'
      : hour < 18
        ? 'Good afternoon'
        : 'Good evening'
    : hour < 12
      ? 'Bom dia'
      : hour < 18
        ? 'Boa tarde'
        : 'Boa noite';

  const firstName = String(sampleName || '').trim().split(/\s+/)[0] || '';
  let rendered = String(template || '');

  if (firstName) {
    rendered = rendered
      .replace(/\{saudacao\}\s*,\s*\{nome\}/gi, `${greeting}, ${firstName}`)
      .replace(/\{saudacao\}/gi, greeting)
      .replace(/\{nome\}/gi, firstName);
  } else {
    rendered = rendered
      .replace(/\{saudacao\}\s*,\s*\{nome\}\s*([!?.])?/gi, (_, p) => `${greeting}${p || '!'}`)
      .replace(/,\s*\{nome\}/gi, '')
      .replace(/\{nome\}\s*,\s*/gi, '')
      .replace(/\{saudacao\}/gi, greeting)
      .replace(/\{nome\}/gi, '');
  }

  return rendered
    .replace(/\{([^{}|]+\|[^{}]+)\}/g, (_, g) => g.split('|')[0].trim())
    .replace(/[ \t]*\{contexto\}/gi, sampleContext ? ` ${sampleContext}` : '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function formatWaInline(line, isDark, isOut = false) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const linkCls = isOut
    ? 'underline font-semibold break-all opacity-95'
    : 'text-teal-700 dark:text-teal-300 underline break-all';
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
      return seg.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g).map((part, pIdx) => {
        const k = `${idx}-${pIdx}`;
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return <strong key={k} className="font-bold">{part.slice(1, -1)}</strong>;
        }
        if (part.startsWith('_') && part.endsWith('_') && part.length > 2) {
          return <em key={k} className="italic">{part.slice(1, -1)}</em>;
        }
        if (part.startsWith('~') && part.endsWith('~') && part.length > 2) {
          return <del key={k} className="line-through opacity-75">{part.slice(1, -1)}</del>;
        }
        return <React.Fragment key={k}>{part}</React.Fragment>;
      });
    });
}

function formatShortTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function SuperAdminWhatsAppWebPage({
  user,
  profile,
  loadingProfile,
  onOpenLogin,
  onBackToApp,
}) {
  const isSuperAdmin =
    Boolean(user) &&
    (profile?.role === 'master' ||
      String(user?.email || '').trim().toLowerCase() === 'edsonmanoel2012@gmail.com');

  const [activeThemeId, setActiveThemeId] = useState(() => getCurrentTheme());
  const [showThemePicker, setShowThemePicker] = useState(false);

  useEffect(() => {
    const syncTheme = () => setActiveThemeId(getCurrentTheme());
    const onThemeEvent = (e) => {
      const next = e?.detail?.themeId;
      setActiveThemeId(next || getCurrentTheme());
    };
    window.addEventListener('app-theme-changed', onThemeEvent);
    window.addEventListener('storage', syncTheme);
    return () => {
      window.removeEventListener('app-theme-changed', onThemeEvent);
      window.removeEventListener('storage', syncTheme);
    };
  }, []);

  const activeThemeObj = useMemo(
    () => ALL_THEMES.find((t) => t.id === activeThemeId) || ALL_THEMES[0],
    [activeThemeId]
  );
  const darkTheme = activeThemeObj?.mode !== 'light';

  const [loadingBootstrap, setLoadingBootstrap] = useState(false);
  const [syncingContacts, setSyncingContacts] = useState(false);
  const [exportingVcf, setExportingVcf] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Dados principais
  const [evoConnection, setEvoConnection] = useState({
    connected: true,
    instanceName: 'Plataforma Isaac',
    instanceDisplayName: 'Plataforma Isaac',
  });
  const [chats, setChats] = useState([]);
  const [allContacts, setAllContacts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [groupBroadcasts, setGroupBroadcasts] = useState([]);
  const [templates, setTemplates] = useState(null);
  const inviteImageOptions =
    templates?.inviteImages?.length > 0
      ? templates.inviteImages
      : OFFICIAL_INVITE_IMAGE_OPTIONS;
  const [ebooks, setEbooks] = useState([]);

  // Navegação e Seleção
  const [sidebarTab, setSidebarTab] = useState('chats'); // 'chats' | 'groups' | 'contacts'
  const [searchQuery, setSearchQuery] = useState('');
  const [attendanceFilter, setAttendanceFilter] = useState('all'); // 'all' | 'both' | 'human' | 'ai' | 'paused'
  const [groupFilterId, setGroupFilterId] = useState('all');

  const [selectedChatJid, setSelectedChatJid] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState('');

  // Chat Ativo (Mensagens + Mídias carregadas automaticamente com ObjectURL)
  const [messages, setMessages] = useState([]);
  const [msgLimit, setMsgLimit] = useState(80);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [mediaCache, setMediaCache] = useState({});
  const mediaCacheRef = useRef({});
  const objectUrlsRef = useRef([]);
  const activeJidRef = useRef('');
  const [lightboxItem, setLightboxItem] = useState(null);
  const messagesContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const initialScrollPendingRef = useRef(false);
  const [showScrollToBottomBtn, setShowScrollToBottomBtn] = useState(false);

  // Edição inline de nome do contato
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);

  // Toggles de atendimento e popover de Grupos do contato
  const [updatingAttendance, setUpdatingAttendance] = useState(false);
  const [showGroupAssignPopover, setShowGroupAssignPopover] = useState(false);
  const [savingContactGroups, setSavingContactGroups] = useState(false);

  // Composer de Conversa Individual
  const [composerText, setComposerText] = useState('');
  const [composerImageUrl, setComposerImageUrl] = useState('');
  const [composerAttachment, setComposerAttachment] = useState(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputImageRef = useRef(null);
  const fileInputVideoRef = useRef(null);
  const fileInputDocRef = useRef(null);
  const fileInputAudioRef = useRef(null);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recTimerRef = useRef(null);
  const cancelRecordingRef = useRef(false);

  // Modal de Mensagens Personalizadas (Criar / Editar)
  const [customTplModal, setCustomTplModal] = useState(null);

  // Sala do Grupo: Criação/Edição de Grupo & Composer de Disparo do Grupo
  const [groupModal, setGroupModal] = useState(null); // { mode: 'create' | 'edit', group }
  const [groupFormName, setGroupFormName] = useState('');
  const [groupFormDesc, setGroupFormDesc] = useState('');
  const [groupFormColor, setGroupFormColor] = useState('#0f766e');
  const [savingGroup, setSavingGroup] = useState(false);

  const [grpTitle, setGrpTitle] = useState('');
  const [grpContent, setGrpContent] = useState('');
  const [grpSendWhatsapp, setGrpSendWhatsapp] = useState(true);
  const [grpAudioBlob, setGrpAudioBlob] = useState(null);
  const [grpAudioUrl, setGrpAudioUrl] = useState('');
  const [sendingGrpBroadcast, setSendingGrpBroadcast] = useState(false);
  const [showGrpQuickReplies, setShowGrpQuickReplies] = useState(false);

  // Largura da barra lateral + Altura da barra inferior ajustáveis e persistidas
  const [isDesktopMd, setIsDesktopMd] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [sidebarWidth, setSidebarWidth] = useState(() => readSavedWhatsWebLayout().sidebarWidth);
  const [composerHeight, setComposerHeight] = useState(() => readSavedWhatsWebLayout().composerHeight);
  const [draggingSplit, setDraggingSplit] = useState(null); // null | 'sidebar' | 'composer'
  const localLayoutTouchedRef = useRef(false);
  const layoutSyncTimerRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e) => setIsDesktopMd(e.matches);
    setIsDesktopMd(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const cloudLayout = profile?.preferences?.whatsweb_layout;
    if (!cloudLayout || localLayoutTouchedRef.current) return;
    let hasLocal = false;
    try {
      hasLocal = Boolean(localStorage.getItem(WHATSWEB_LAYOUT_STORAGE_KEY));
    } catch {
      hasLocal = false;
    }
    if (!hasLocal) {
      const nextW = clampSidebarWidth(cloudLayout.sidebarWidth);
      const nextH = clampComposerHeight(cloudLayout.composerHeight);
      setSidebarWidth(nextW);
      setComposerHeight(nextH);
      try {
        localStorage.setItem(
          WHATSWEB_LAYOUT_STORAGE_KEY,
          JSON.stringify({ sidebarWidth: nextW, composerHeight: nextH })
        );
      } catch {
        // noop
      }
    }
  }, [profile?.preferences?.whatsweb_layout]);

  const persistWhatsWebLayout = useCallback(
    (nextWidth, nextHeight) => {
      const cleanW = clampSidebarWidth(nextWidth);
      const cleanH = clampComposerHeight(nextHeight);
      localLayoutTouchedRef.current = true;
      try {
        localStorage.setItem(
          WHATSWEB_LAYOUT_STORAGE_KEY,
          JSON.stringify({ sidebarWidth: cleanW, composerHeight: cleanH })
        );
      } catch {
        // noop
      }
      if (user?.id) {
        if (layoutSyncTimerRef.current) clearTimeout(layoutSyncTimerRef.current);
        layoutSyncTimerRef.current = setTimeout(() => {
          updateUserProfile(user.id, {
            preferences: {
              ...(profile?.preferences || {}),
              whatsweb_layout: {
                sidebarWidth: cleanW,
                composerHeight: cleanH,
              },
            },
          }).catch(() => {});
        }, 600);
      }
    },
    [user?.id, profile?.preferences]
  );

  const handleStartSidebarDrag = (e) => {
    if (!isDesktopMd) return;
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    let latestWidth = startWidth;
    setDraggingSplit('sidebar');
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (moveEv) => {
      latestWidth = clampSidebarWidth(startWidth + (moveEv.clientX - startX));
      setSidebarWidth(latestWidth);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      setDraggingSplit(null);
      persistWhatsWebLayout(latestWidth, composerHeight);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleStartComposerDrag = (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = composerHeight;
    let latestHeight = startHeight;
    setDraggingSplit('composer');
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';

    const onMove = (moveEv) => {
      latestHeight = clampComposerHeight(startHeight + (startY - moveEv.clientY));
      setComposerHeight(latestHeight);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      setDraggingSplit(null);
      persistWhatsWebLayout(sidebarWidth, latestHeight);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4500);
  };

  useEffect(() => {
    document.title = 'WhatsWeb ISAAC (SuperAdmin) — Plataforma ISAAC';
  }, []);

  const loadBootstrap = useCallback(
    async ({ silent = false } = {}) => {
      if (!isSuperAdmin) return;
      if (!silent) setLoadingBootstrap(true);
      try {
        const data = await fetchWhatsWebBootstrapApi();
        setEvoConnection(
          data.evolutionConnection || {
            connected: false,
            instanceName: 'Plataforma Isaac',
            instanceDisplayName: 'Plataforma Isaac',
          }
        );
        setChats(data.chats || []);
        setAllContacts(data.allContacts || []);
        setGroups(data.groups || []);
        setGroupBroadcasts(data.groupBroadcasts || []);
        setTemplates(data.templates || null);
        setEbooks(data.ebooks || []);
      } catch (err) {
        if (!silent) setErrorMsg(err.message || 'Falha ao carregar WhatsWeb ISAAC.');
      } finally {
        if (!silent) setLoadingBootstrap(false);
      }
    },
    [isSuperAdmin]
  );

  useEffect(() => {
    if (isSuperAdmin) {
      loadBootstrap();
    }
  }, [isSuperAdmin, loadBootstrap]);

  const scrollToBottom = useCallback((behavior = 'smooth') => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior });
      isNearBottomRef.current = true;
      setShowScrollToBottomBtn(false);
    }
  }, []);

  const handleTimelineScroll = useCallback(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distFromBottom < 120;
    isNearBottomRef.current = near;
    setShowScrollToBottomBtn(!near);
  }, []);

  const loadChatMessages = useCallback(
    async (jid, { silent = false, limit } = {}) => {
      if (!jid) return;
      const targetLimit = limit || msgLimit;
      if (!silent) setLoadingMessages(true);
      try {
        const list = await fetchWhatsWebMessagesApi(jid, targetLimit);
        if (activeJidRef.current === jid) {
          setMessages(list || []);
        }
      } catch (err) {
        if (!silent) setErrorMsg(err.message || 'Erro ao carregar mensagens.');
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [msgLimit]
  );

  useEffect(() => {
    activeJidRef.current = selectedChatJid;
    if (!selectedChatJid) return undefined;
    setMessages([]);
    setLightboxItem(null);
    setMsgLimit(80);
    isNearBottomRef.current = true;
    initialScrollPendingRef.current = true;
    setShowScrollToBottomBtn(false);
    loadChatMessages(selectedChatJid, { limit: 80 });
    const interval = setInterval(() => {
      loadChatMessages(selectedChatJid, { silent: true });
    }, 6500);
    return () => clearInterval(interval);
  }, [selectedChatJid]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!messages.length) return;
    if (initialScrollPendingRef.current) {
      initialScrollPendingRef.current = false;
      requestAnimationFrame(() => scrollToBottom('auto'));
      return;
    }
    if (isNearBottomRef.current) {
      requestAnimationFrame(() => scrollToBottom('smooth'));
    }
  }, [messages, scrollToBottom]);

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      });
      objectUrlsRef.current = [];
    };
  }, []);

  // Conversa selecionada enriquecida com os dados mais recentes (chats + allContacts)
  const activeContact = useMemo(() => {
    if (!selectedChatJid) return null;
    const fromChat = chats.find((c) => c.jid === selectedChatJid);
    const fromAll = allContacts.find((c) => c.jid === selectedChatJid);
    if (fromChat && fromAll) {
      const livePic = fromChat.profilePicUrl || fromAll.profilePicUrl || null;
      const backupPic =
        fromChat.profilePicUrl && fromAll.profilePicUrl && fromChat.profilePicUrl !== fromAll.profilePicUrl
          ? fromAll.profilePicUrl
          : null;
      return {
        ...fromChat,
        ...fromAll,
        profilePicUrl: livePic,
        fallbackProfilePicUrl: backupPic,
        displayName: fromAll.displayName || fromChat.displayName,
        lastMessageText: fromChat.lastMessageText,
        lastMessageAt: fromChat.lastMessageAt,
      };
    }
    return fromChat || fromAll || {
      jid: selectedChatJid,
      phoneDigits: selectedChatJid.split('@')[0],
      formattedPhone: `+${selectedChatJid.split('@')[0]}`,
      displayName: selectedChatJid.split('@')[0],
      firstName: '',
      aiEnabled: true,
      humanEnabled: true,
      attendanceMode: 'both',
      groupIds: [],
    };
  }, [selectedChatJid, chats, allContacts]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) || null,
    [groups, selectedGroupId]
  );

  const activeGroupHistory = useMemo(() => {
    if (!selectedGroupId) return [];
    return (groupBroadcasts || [])
      .filter((b) => Array.isArray(b.target_group_ids) && b.target_group_ids.includes(selectedGroupId))
      .slice()
      .reverse();
  }, [groupBroadcasts, selectedGroupId]);

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chats.filter((c) => {
      if (attendanceFilter !== 'all' && c.attendanceMode !== attendanceFilter) return false;
      if (groupFilterId !== 'all' && !(c.groupIds || []).includes(groupFilterId)) return false;
      if (!q) return true;
      return (
        String(c.displayName || '').toLowerCase().includes(q) ||
        String(c.phoneDigits || '').includes(q) ||
        String(c.formattedPhone || '').toLowerCase().includes(q) ||
        String(c.lastMessageText || '').toLowerCase().includes(q)
      );
    });
  }, [chats, searchQuery, attendanceFilter, groupFilterId]);

  const filteredAllContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allContacts.filter((c) => {
      if (attendanceFilter !== 'all' && c.attendanceMode !== attendanceFilter) return false;
      if (groupFilterId !== 'all' && !(c.groupIds || []).includes(groupFilterId)) return false;
      if (!q) return true;
      return (
        String(c.displayName || '').toLowerCase().includes(q) ||
        String(c.phoneDigits || '').includes(q) ||
        String(c.appEmail || '').toLowerCase().includes(q)
      );
    });
  }, [allContacts, searchQuery, attendanceFilter, groupFilterId]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        String(g.name || '').toLowerCase().includes(q) ||
        String(g.description || '').toLowerCase().includes(q)
    );
  }, [groups, searchQuery]);

  // Handlers de atendimento (Humano / Orquestrador ISAAC / Ambos / Pausado)
  const handleUpdateAttendance = async (payload) => {
    if (!activeContact?.jid || updatingAttendance) return;
    setUpdatingAttendance(true);
    setErrorMsg('');
    try {
      const res = await updateWhatsWebContactAttendanceApi(activeContact.jid, payload);
      const patch = (item) =>
        item.jid === activeContact.jid
          ? {
              ...item,
              aiEnabled: res.aiEnabled,
              humanEnabled: res.humanEnabled,
              attendanceMode: res.attendanceMode,
            }
          : item;
      setChats((prev) => prev.map(patch));
      setAllContacts((prev) => prev.map(patch));
      const label = ATTENDANCE_MODE_BADGES[res.attendanceMode]?.label || res.attendanceMode;
      showToast(`Modo atualizado para: ${label}`);
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao alterar interface de atendimento.');
    } finally {
      setUpdatingAttendance(false);
    }
  };

  // Handler de Grupos do Contato (sincroniza bidirecionalmente com Grupos & Disparos)
  const handleToggleContactGroup = async (groupId) => {
    if (!activeContact?.jid || savingContactGroups) return;
    const current = Array.isArray(activeContact.groupIds) ? activeContact.groupIds : [];
    const nextIds = current.includes(groupId)
      ? current.filter((id) => id !== groupId)
      : [...current, groupId];

    setSavingContactGroups(true);
    try {
      await updateWhatsWebContactGroupsApi(activeContact.jid, nextIds);
      const patch = (item) =>
        item.jid === activeContact.jid ? { ...item, groupIds: nextIds } : item;
      setChats((prev) => prev.map(patch));
      setAllContacts((prev) => prev.map(patch));
      loadBootstrap({ silent: true });
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao atualizar grupo do contato.');
    } finally {
      setSavingContactGroups(false);
    }
  };

  const handleSaveInlineName = async () => {
    if (!activeContact?.contactId || savingName) return;
    setSavingName(true);
    try {
      const res = await updateAdminWhatsappContactNameApi(activeContact.contactId, nameDraft.trim());
      const newDisp = res?.contact?.display_name || nameDraft.trim() || activeContact.formattedPhone;
      const patch = (item) =>
        item.jid === activeContact.jid
          ? {
              ...item,
              displayName: newDisp,
              firstName: res?.contact?.first_name_clean || newDisp.split(/\s+/)[0] || '',
            }
          : item;
      setChats((prev) => prev.map(patch));
      setAllContacts((prev) => prev.map(patch));
      setEditingName(false);
      showToast('Nome atualizado na agenda!');
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao atualizar nome.');
    } finally {
      setSavingName(false);
    }
  };

  const handleSyncContacts = async () => {
    setSyncingContacts(true);
    setErrorMsg('');
    try {
      const res = await syncAdminEvolutionContactsApi();
      showToast(`Sincronizado: ${res.syncedTotal} contatos atualizados!`);
      await loadBootstrap({ silent: true });
    } catch (err) {
      setErrorMsg(err.message || 'Falha ao sincronizar contatos.');
    } finally {
      setSyncingContacts(false);
    }
  };

  const handleExportLegacyVcf = async () => {
    setExportingVcf(true);
    setErrorMsg('');
    try {
      const res = await downloadWhatsWebContactsVcfApi({ onlyLegacy: true });
      const countTxt = res.count ? ` (${res.count} contatos)` : '';
      showToast(`Arquivo ${res.filename}${countTxt} baixado! Importe no celular/Google Contacts da nova instância.`);
    } catch (err) {
      setErrorMsg(err.message || 'Falha ao exportar contatos da instância anterior.');
    } finally {
      setExportingVcf(false);
    }
  };

  const requestMediaForMessage = useCallback(async (msg, { force = false } = {}) => {
    if (!msg?.id || !msg?.mediaKey) return;
    const current = mediaCacheRef.current[msg.id];
    if (current?.status === 'loading') return;
    if (current?.status === 'loaded' && !force) return;

    const loadingEntry = { status: 'loading', objectUrl: current?.objectUrl || null };
    mediaCacheRef.current = { ...mediaCacheRef.current, [msg.id]: loadingEntry };
    setMediaCache((prev) => ({ ...prev, [msg.id]: loadingEntry }));

    try {
      const res = await fetchWhatsWebMediaApi(msg.mediaKey);
      const mime = res.mimetype || msg?.mediaMeta?.mimetype || 'application/octet-stream';
      const binStr = atob(res.base64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mime });
      const objectUrl = URL.createObjectURL(blob);
      objectUrlsRef.current.push(objectUrl);

      const loadedEntry = {
        status: 'loaded',
        objectUrl,
        mimetype: mime,
        fileName: res.fileName || msg?.mediaMeta?.fileName || null,
      };
      mediaCacheRef.current = { ...mediaCacheRef.current, [msg.id]: loadedEntry };
      setMediaCache((prev) => ({ ...prev, [msg.id]: loadedEntry }));
    } catch {
      const errEntry = { status: 'error', objectUrl: null };
      mediaCacheRef.current = { ...mediaCacheRef.current, [msg.id]: errEntry };
      setMediaCache((prev) => ({ ...prev, [msg.id]: errEntry }));
    }
  }, []);

  // Carrega automaticamente fotos, áudios e figurinhas da conversa (mais recentes primeiro, máx 3 simultâneos)
  useEffect(() => {
    const targetJid = selectedChatJid;
    if (!targetJid || !messages.length) return undefined;

    const queue = messages
      .filter(
        (m) =>
          m.hasMedia &&
          m.mediaKey &&
          ['image', 'audio', 'sticker'].includes(m.messageType) &&
          !mediaCacheRef.current[m.id]
      )
      .slice()
      .reverse();

    if (queue.length === 0) return undefined;

    let cancelled = false;
    const worker = async () => {
      while (!cancelled && queue.length > 0) {
        if (activeJidRef.current !== targetJid) break;
        const nextMsg = queue.shift();
        if (!nextMsg || mediaCacheRef.current[nextMsg.id]) continue;
        await requestMediaForMessage(nextMsg);
      }
    };

    const workersCount = Math.min(3, queue.length);
    Promise.all(Array.from({ length: workersCount }, () => worker())).catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [messages, selectedChatJid, requestMediaForMessage]);

  const handleSelectLocalFile = useCallback((file, forcedType = '') => {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg('Arquivo excede o limite de 20 MB para envio no WhatsApp.');
      return;
    }

    const mime = String(file.type || '').toLowerCase();
    let mediaType = forcedType;
    if (!mediaType) {
      if (mime.startsWith('image/')) mediaType = 'image';
      else if (mime.startsWith('video/')) mediaType = 'video';
      else if (mime.startsWith('audio/')) mediaType = 'audio';
      else mediaType = 'document';
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const cleanB64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
      setComposerAttachment({
        mediaType,
        mediaBase64: cleanB64,
        mimeType: file.type || (mediaType === 'document' ? 'application/pdf' : 'application/octet-stream'),
        fileName: file.name || `arquivo-${Date.now()}`,
        fileSize: file.size || 0,
        previewUrl: dataUrl,
      });
      setComposerImageUrl('');
      setShowAttachMenu(false);
      setShowImagePicker(false);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleComposerPaste = useCallback(
    (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((it) => it.type && it.type.startsWith('image/'));
      if (imgItem) {
        const file = imgItem.getAsFile();
        if (file) {
          e.preventDefault();
          handleSelectLocalFile(file, 'image');
        }
      }
    },
    [handleSelectLocalFile]
  );

  // Envio no chat individual
  const handleSendChatMessage = async () => {
    if (!activeContact?.jid || sendingMsg) return;
    if (!composerText.trim() && !composerImageUrl.trim() && !composerAttachment) return;

    setSendingMsg(true);
    setErrorMsg('');
    try {
      const payload = {
        jid: activeContact.jid,
        text: composerText.trim(),
        caption: composerText.trim(),
      };
      if (composerAttachment) {
        payload.mediaBase64 = composerAttachment.mediaBase64;
        payload.mediaType = composerAttachment.mediaType;
        payload.mimeType = composerAttachment.mimeType;
        payload.fileName = composerAttachment.fileName;
      } else if (composerImageUrl.trim()) {
        payload.imageUrl = composerImageUrl.trim();
      }

      await sendWhatsWebMessageApi(payload);
      setComposerText('');
      setComposerImageUrl('');
      setComposerAttachment(null);
      setShowQuickReplies(false);
      setShowImagePicker(false);
      setShowAttachMenu(false);
      isNearBottomRef.current = true;
      await loadChatMessages(activeContact.jid, { silent: true });
      loadBootstrap({ silent: true });
      requestAnimationFrame(() => scrollToBottom('smooth'));
    } catch (err) {
      setErrorMsg(err.message || 'Falha ao enviar mensagem.');
    } finally {
      setSendingMsg(false);
    }
  };

  // Gravação de Áudio (Individual ou Grupo)
  const startAudioRecording = async (targetMode = 'individual') => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      cancelRecordingRef.current = false;
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (cancelRecordingRef.current) {
          audioChunksRef.current = [];
          return;
        }
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        if (targetMode === 'group') {
          setGrpAudioBlob(blob);
          setGrpAudioUrl(URL.createObjectURL(blob));
        } else if (activeContact?.jid) {
          setSendingMsg(true);
          try {
            const b64 = await new Promise((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result || ''));
              r.onerror = reject;
              r.readAsDataURL(blob);
            });
            await sendWhatsWebMessageApi({ jid: activeContact.jid, audioBase64: b64 });
            isNearBottomRef.current = true;
            await loadChatMessages(activeContact.jid, { silent: true });
            loadBootstrap({ silent: true });
            requestAnimationFrame(() => scrollToBottom('smooth'));
          } catch (err) {
            setErrorMsg(err.message || 'Falha ao enviar áudio.');
          } finally {
            setSendingMsg(false);
          }
        }
      };

      mr.start();
      setIsRecordingAudio(true);
      setRecordingSec(0);
      recTimerRef.current = setInterval(() => setRecordingSec((s) => s + 1), 1000);
    } catch (err) {
      setErrorMsg('Microfone indisponível: ' + err.message);
    }
  };

  const stopAudioRecording = () => {
    if (mediaRecorderRef.current && isRecordingAudio) {
      cancelRecordingRef.current = false;
      mediaRecorderRef.current.stop();
      setIsRecordingAudio(false);
      clearInterval(recTimerRef.current);
    }
  };

  const cancelAudioRecording = () => {
    if (mediaRecorderRef.current && isRecordingAudio) {
      cancelRecordingRef.current = true;
      mediaRecorderRef.current.stop();
      setIsRecordingAudio(false);
      setRecordingSec(0);
      clearInterval(recTimerRef.current);
    }
  };

  // Aplica Mensagem Pronta / Personalizada no Composer (Individual ou Grupo)
  const handlePickReadyTemplate = (tplObj, target = 'individual') => {
    if (target === 'group') {
      setGrpTitle(tplObj.title || '');
      setGrpContent(tplObj.rawText || '');
      setShowGrpQuickReplies(false);
      return;
    }
    const personalised = renderPersonalisedTemplate(tplObj.rawText || '', {
      sampleName: activeContact?.firstName || activeContact?.displayName || '',
      sampleContext: '',
      isIntl: Boolean(activeContact?.isInternational),
    });
    setComposerText(personalised);
    if (tplObj.sendWithImage && tplObj.imageUrl) {
      setComposerImageUrl(tplObj.imageUrl);
    }
    setShowQuickReplies(false);
  };

  // Gestão de Grupos + Disparo em Sala de Grupo
  const handleSaveGroupModal = async (e) => {
    e.preventDefault();
    if (!groupFormName.trim() || savingGroup) return;
    setSavingGroup(true);
    try {
      if (groupModal?.mode === 'edit' && groupModal.group?.id) {
        await updateAdminUserGroup(groupModal.group.id, {
          name: groupFormName.trim(),
          description: groupFormDesc.trim(),
          color: groupFormColor,
        });
        showToast(`Grupo "${groupFormName.trim()}" atualizado!`);
      } else {
        const created = await createAdminUserGroup({
          name: groupFormName.trim(),
          description: groupFormDesc.trim(),
          color: groupFormColor,
        });
        if (created?.id) setSelectedGroupId(created.id);
        showToast(`Grupo "${groupFormName.trim()}" criado!`);
      }
      setGroupModal(null);
      await loadBootstrap({ silent: true });
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao salvar grupo.');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteGroup = async (grp) => {
    if (!grp?.id) return;
    if (!window.confirm(`Excluir o grupo "${grp.name}"?`)) return;
    try {
      await deleteAdminUserGroup(grp.id);
      if (selectedGroupId === grp.id) setSelectedGroupId('');
      showToast(`Grupo "${grp.name}" excluído.`);
      await loadBootstrap({ silent: true });
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao excluir grupo.');
    }
  };

  const handleSendGroupMessage = async () => {
    if (!activeGroup?.id || sendingGrpBroadcast) return;
    if (!grpContent.trim() && !grpAudioBlob) {
      setErrorMsg('Escreva uma mensagem ou grave um áudio para disparar ao grupo.');
      return;
    }

    setSendingGrpBroadcast(true);
    setErrorMsg('');
    try {
      let finalAudioUrl = null;
      if (grpAudioBlob) {
        finalAudioUrl = await uploadBroadcastAudio(grpAudioBlob);
      }
      const res = await sendAdminGroupBroadcast({
        title: grpTitle.trim() || `Comunicado — ${activeGroup.name}`,
        content: grpContent.trim(),
        audio_url: finalAudioUrl,
        target_group_ids: [activeGroup.id],
        sender_id: user?.id || null,
        send_whatsapp: grpSendWhatsapp,
      });
      setGrpTitle('');
      setGrpContent('');
      setGrpAudioBlob(null);
      setGrpAudioUrl('');
      showToast(res.message || 'Disparo enviado para o grupo!');
      await loadBootstrap({ silent: true });
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao disparar para o grupo.');
    } finally {
      setSendingGrpBroadcast(false);
    }
  };

  // Guardas de Autenticação & Permissão Exclusiva SuperAdmin
  if (loadingProfile) {
    return (
      <div className="min-h-[100dvh] w-full bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-stone-100 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 text-teal-600 dark:text-teal-400 animate-spin mx-auto" />
          <p className="text-xs text-stone-500 dark:text-slate-400">Verificando credenciais SuperAdmin do WhatsWeb ISAAC...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[100dvh] w-full bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-stone-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full p-8 rounded-3xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 shadow-2xl text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-teal-700/10 border border-teal-700/20 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-serif font-bold">WhatsWeb ISAAC — Acesso SuperAdmin</h1>
          <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed">
            Este painel unificado de atendimento WhatsApp, Grupos e Orquestrador ISAAC é exclusivo para a conta <strong>Superadmin Master</strong>.
          </p>
          <div className="pt-2 space-y-2.5">
            <button
              type="button"
              onClick={onOpenLogin}
              className="w-full py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer transition"
            >
              Entrar como Superadmin
            </button>
            <button
              type="button"
              onClick={onBackToApp}
              className="w-full py-2.5 rounded-2xl bg-stone-100 hover:bg-stone-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-xs text-stone-700 dark:text-slate-200 cursor-pointer transition"
            >
              Voltar à Plataforma ISAAC
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isSuperAdmin) {
    return (
      <div className="min-h-[100dvh] w-full bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-stone-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full p-8 rounded-3xl bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-800/70 shadow-2xl text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-serif font-bold">Acesso Estritamente Restrito (403)</h1>
          <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed">
            Somente o usuário <strong>Superadmin Master</strong> tem permissão para acessar o WhatsWeb ISAAC. Sua conta atual ({user.email}) não está autorizada.
          </p>
          <button
            type="button"
            onClick={onBackToApp}
            className="w-full py-3 rounded-2xl bg-stone-100 hover:bg-stone-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-stone-800 dark:text-white text-xs font-semibold cursor-pointer transition"
          >
            Voltar à Plataforma ISAAC
          </button>
        </div>
      </div>
    );
  }

  // Lista unificada de mensagens prontas para o popover
  const quickReadyItems = [
    ...(templates?.effectiveUnregisteredTemplate
      ? [
          {
            key: 'def_pt_unreg',
            badge: 'Padrão',
            title: 'Convite c/ Imagem (PT-BR)',
            sendWithImage: true,
            imageUrl: templates.unregisteredImageUrl,
            rawText: templates.effectiveUnregisteredTemplate,
          },
        ]
      : []),
    ...(templates?.effectiveRegisteredTemplate
      ? [
          {
            key: 'def_pt_reg',
            badge: 'Padrão',
            title: 'Planos Grátis & Pago (PT-BR)',
            sendWithImage: false,
            imageUrl: '',
            rawText: templates.effectiveRegisteredTemplate,
          },
        ]
      : []),
    ...(templates?.effectiveIntlUnregisteredTemplate
      ? [
          {
            key: 'def_en_unreg',
            badge: 'EN-GB',
            title: 'New User Invite (EN-GB)',
            sendWithImage: true,
            imageUrl: templates.unregisteredImageUrl,
            rawText: templates.effectiveIntlUnregisteredTemplate,
          },
        ]
      : []),
    ...(templates?.customTemplates || []).map((t) => ({
      key: t.id,
      badge: 'Personalizada',
      title: t.title,
      sendWithImage: t.sendWithImage,
      imageUrl: t.imageUrl,
      rawText: activeContact?.isInternational && t.bodyEn ? t.bodyEn : t.bodyPt,
      rawCustomObj: t,
    })),
    ...(ebooks || []).slice(0, 4).map((eb) => ({
      key: `eb_${eb.slug}`,
      badge: 'eBook',
      title: `Vol. 0${eb.volumeNumber}: ${eb.title}`,
      sendWithImage: false,
      imageUrl: '',
      rawText: `{saudacao}, {nome}! Segue o link oficial do eBook *${eb.title}* (por Thiago Prata):\nhttps://isaac.lynxems.com.br/biblioteca/${eb.slug}`,
    })),
  ];

  const hasOpenConversation = Boolean(selectedChatJid || selectedGroupId);

  const shellBg = 'bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-stone-100';
  const sidebarBg = 'bg-white dark:bg-slate-800 border-stone-200 dark:border-slate-700';
  const headerBg = 'bg-white dark:bg-slate-800 border-stone-200 dark:border-slate-700';
  const inputBg =
    'bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-stone-100 placeholder-stone-400 dark:placeholder-slate-400 border border-stone-200 dark:border-slate-700';

  return (
    <div className={`h-[100dvh] w-full overflow-hidden flex flex-col font-sans ${shellBg}`}>
      {/* TOASTS & ERROS FLUTUANTES */}
      {(toastMsg || errorMsg) && (
        <div className="fixed top-3 right-3 z-50 max-w-[calc(100vw-1.5rem)] sm:max-w-md space-y-2">
          {toastMsg && (
            <div className="px-4 py-2.5 rounded-2xl bg-emerald-600 text-white text-xs font-semibold shadow-xl flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{toastMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="px-4 py-2.5 rounded-2xl bg-rose-600 text-white text-xs font-semibold shadow-xl flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* ============================================================ */}
        {/* COLUNA ESQUERDA: LISTA DE CONVERSAS, GRUPOS & CONTATOS       */}
        {/* ============================================================ */}
        <aside
          style={{ width: isDesktopMd ? `${sidebarWidth}px` : undefined }}
          className={`${
            hasOpenConversation ? 'hidden md:flex' : 'flex'
          } w-full md:w-auto flex-col border-r shrink-0 min-h-0 ${sidebarBg}`}
        >
          {/* TOPBAR ESQUERDA */}
          <div className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${headerBg}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onBackToApp}
                title="Voltar ao Painel / Plataforma ISAAC"
                className="p-1.5 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <img
                src="/isaac-app-icon.png"
                alt="ISAAC"
                className="w-9 h-9 rounded-full object-cover border border-black/10 dark:border-white/15 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold truncate">WhatsWeb ISAAC</span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      evoConnection?.connected ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                    title={evoConnection?.connected ? 'Evolution API Online' : 'Evolution API Desconectada'}
                  />
                </div>
                <span className="block text-[10px] font-semibold text-teal-700 dark:text-teal-400 truncate">
                  SUPERADMIN • {evoConnection?.instanceDisplayName || evoConnection?.instanceName || 'Plataforma Isaac'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 relative">
              <button
                type="button"
                onClick={() => setCustomTplModal({ mode: 'create', template: null })}
                title="Criar Nova Mensagem Pronta"
                className="px-2.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nova MSG</span>
              </button>
              <button
                type="button"
                onClick={handleSyncContacts}
                disabled={syncingContacts}
                title="Sincronizar Contatos da Evolution"
                className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${syncingContacts ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={handleExportLegacyVcf}
                disabled={exportingVcf}
                title="Exportar contatos da instância anterior (.VCF) para importar no celular da nova instância"
                className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
              >
                {exportingVcf ? (
                  <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowThemePicker((p) => !p)}
                title={`Estilo Visual: ${activeThemeObj?.name || 'Padrão'}`}
                className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <Palette className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              </button>

              {showThemePicker && (
                <div className="absolute right-0 top-11 z-50 w-64 p-2 rounded-2xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 shadow-2xl space-y-1">
                  <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-bold text-stone-700 dark:text-stone-200 border-b border-stone-200 dark:border-slate-700 pb-1.5">
                    <span>Estilo Visual da Plataforma</span>
                    <button type="button" onClick={() => setShowThemePicker(false)} className="cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {THEMES.map((t) => {
                    const isCurrent = activeThemeId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          saveAppTheme(t.id);
                          setActiveThemeId(t.id);
                          setShowThemePicker(false);
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                          isCurrent
                            ? 'bg-teal-700 text-white font-bold'
                            : 'hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-700 dark:text-stone-200'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: t.accent }}
                          />
                          <span className="truncate">{t.name}</span>
                        </span>
                        {isCurrent && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* ALERTA EVOLUTION DESCONECTADA */}
          {evoConnection && !evoConnection.connected && (
            <div className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-300 dark:border-rose-700/60 text-[11px] text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2 shrink-0">
              <span className="flex items-center gap-1.5">
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
                <span>WhatsApp desconectado na Evolution</span>
              </span>
              <a
                href={evoConnection.managerUrl || 'https://evo.lynxems.com.br/manager'}
                target="_blank"
                rel="noreferrer"
                className="underline font-bold flex items-center gap-0.5 shrink-0"
              >
                <span>QR Code</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          {/* BUSCA + FILTROS + ABAS */}
          <div className="p-2.5 space-y-2 border-b border-stone-200 dark:border-slate-700 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar conversa, grupo ou telefone..."
                className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs outline-none ${inputBg}`}
              />
            </div>

            {/* ABAS CONVERSAS | GRUPOS | CONTATOS */}
            <div className="grid grid-cols-3 gap-1">
              {[
                { id: 'chats', label: `Conversas (${chats.length})` },
                { id: 'groups', label: `Grupos (${groups.length})` },
                { id: 'contacts', label: `Contatos (${allContacts.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSidebarTab(t.id)}
                  className={`py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                    sidebarTab === t.id
                      ? 'bg-teal-700 text-white'
                      : 'bg-stone-100 dark:bg-slate-900/70 text-stone-700 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* FILTROS POR MODO DE ATENDIMENTO E GRUPO */}
            {sidebarTab !== 'groups' && (
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { id: 'all', label: 'Todos' },
                  { id: 'both', label: '🤖+👤 Ambos' },
                  { id: 'human', label: '👤 Humano' },
                  { id: 'ai', label: '🤖 ISAAC' },
                  { id: 'paused', label: '⏸️ Pausado' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAttendanceFilter(f.id)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold cursor-pointer ${
                      attendanceFilter === f.id
                        ? 'bg-teal-700 text-white'
                        : 'bg-stone-100 dark:bg-slate-900/70 text-stone-600 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}

                {groups.length > 0 && (
                  <select
                    value={groupFilterId}
                    onChange={(e) => setGroupFilterId(e.target.value)}
                    className={`ml-auto px-2 py-0.5 rounded-lg text-[10px] font-semibold outline-none cursor-pointer ${inputBg}`}
                  >
                    <option value="all">Todos os Grupos</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        Grupo: {g.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {/* LISTA SCROLLÁVEL */}
          <div className="flex-1 overflow-y-auto divide-y divide-stone-200/70 dark:divide-slate-700/60">
            {loadingBootstrap ? (
              <div className="py-12 text-center opacity-60 text-xs">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-teal-600 dark:text-teal-400" />
                Carregando conversas e grupos...
              </div>
            ) : sidebarTab === 'groups' ? (
              <div className="p-2.5 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setGroupFormName('');
                    setGroupFormDesc('');
                    setGroupFormColor('#0f766e');
                    setGroupModal({ mode: 'create', group: null });
                  }}
                  className="w-full py-2.5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Criar Novo Grupo de Usuários</span>
                </button>

                {filteredGroups.length === 0 ? (
                  <p className="text-center text-xs opacity-60 py-8">Nenhum grupo encontrado.</p>
                ) : (
                  filteredGroups.map((g) => {
                    const isSel = selectedGroupId === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setSelectedGroupId(g.id);
                          setSelectedChatJid('');
                        }}
                        className={`w-full text-left p-3 rounded-2xl border transition flex items-center justify-between gap-2.5 cursor-pointer ${
                          isSel
                            ? 'bg-stone-100 dark:bg-slate-700 border-teal-600 dark:border-teal-500'
                            : 'bg-stone-50 dark:bg-slate-900/60 border-stone-200 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-700/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0"
                            style={{ backgroundColor: g.color || '#0f766e' }}
                          >
                            <Users className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{g.name}</div>
                            <div className="text-[10px] opacity-70 truncate">
                              {g.member_count || 0} membro(s) • Abrir sala de disparo
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            ) : (
              (sidebarTab === 'chats' ? filteredChats : filteredAllContacts).map((c) => {
                const isSel = selectedChatJid === c.jid;
                const modeInfo = ATTENDANCE_MODE_BADGES[c.attendanceMode] || ATTENDANCE_MODE_BADGES.both;
                const cGroups = (c.groupIds || [])
                  .map((gid) => groups.find((g) => g.id === gid))
                  .filter(Boolean);

                return (
                  <button
                    key={c.jid}
                    type="button"
                    onClick={() => {
                      setSelectedChatJid(c.jid);
                      setSelectedGroupId('');
                      setShowGroupAssignPopover(false);
                      setShowQuickReplies(false);
                      setEditingName(false);
                    }}
                    className={`w-full text-left px-3.5 py-3 flex items-start gap-3 transition cursor-pointer ${
                      isSel
                        ? 'bg-stone-100 dark:bg-slate-700/80'
                        : 'hover:bg-stone-50 dark:hover:bg-slate-700/40'
                    }`}
                  >
                    <ContactAvatar
                      src={c.profilePicUrl}
                      name={c.displayName}
                      sizeClass="w-11 h-11"
                      textClass="text-xs"
                    />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate">
                          {c.countryFlag} {c.displayName}
                        </span>
                        <span className="text-[10px] opacity-60 shrink-0">
                          {formatWaSidebarTime(c.lastMessageAt)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] opacity-70 truncate flex items-center gap-1">
                          {c.lastMessageFromMe && (
                            <CheckCheck className="w-3.5 h-3.5 opacity-70 shrink-0 inline" />
                          )}
                          <span className="truncate">{c.lastMessageText || c.formattedPhone}</span>
                        </span>
                        {c.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-bold shrink-0">
                            {c.unreadCount}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-bold border ${
                            darkTheme ? modeInfo.cls : modeInfo.lightCls
                          }`}
                        >
                          {modeInfo.shortLabel}
                        </span>
                        {c.isRegisteredUser && (
                          <span className="px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            App
                          </span>
                        )}
                        {cGroups.slice(0, 2).map((g) => (
                          <span
                            key={g.id}
                            className="px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold text-white truncate max-w-[90px]"
                            style={{ backgroundColor: g.color || '#0f766e' }}
                          >
                            {g.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* DIVISOR VERTICAL ARRASTÁVEL (AJUSTA LARGURA DA COLUNA ESQUERDA) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Arraste para ajustar a largura da lista de conversas"
          title="Arraste para ajustar a largura (duplo clique para restaurar)"
          onPointerDown={handleStartSidebarDrag}
          onDoubleClick={() => {
            setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
            persistWhatsWebLayout(DEFAULT_SIDEBAR_WIDTH, composerHeight);
          }}
          className={`hidden md:flex w-2 -mx-0.5 cursor-col-resize select-none touch-none relative z-20 group items-center justify-center shrink-0 transition-colors ${
            draggingSplit === 'sidebar'
              ? 'bg-teal-600/25'
              : 'hover:bg-teal-600/15'
          }`}
        >
          <span
            className={`w-0.5 h-12 rounded-full transition-colors ${
              draggingSplit === 'sidebar'
                ? 'bg-teal-500'
                : 'bg-stone-300 dark:bg-slate-700 group-hover:bg-teal-500'
            }`}
          />
        </div>

        {/* ============================================================ */}
        {/* PAINEL DIREITO: CONVERSA INDIVIDUAL OU SALA DO GRUPO         */}
        {/* ============================================================ */}
        <main
          onDragOver={(e) => {
            if (!selectedChatJid || !activeContact?.humanEnabled) return;
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget.contains(e.relatedTarget)) return;
            setIsDraggingFile(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            if (!selectedChatJid || !activeContact?.humanEnabled) return;
            const file = e.dataTransfer?.files?.[0];
            if (file) handleSelectLocalFile(file);
          }}
          className={`${
            hasOpenConversation ? 'flex' : 'hidden md:flex'
          } flex-1 flex-col min-w-0 min-h-0 relative bg-stone-50 dark:bg-slate-900`}
          style={{
            backgroundImage: darkTheme
              ? 'radial-gradient(rgba(255,255,255,0.035) 1px, transparent 0)'
              : 'radial-gradient(rgba(15,31,23,0.05) 1px, transparent 0)',
            backgroundSize: '20px 20px',
          }}
        >
          {isDraggingFile && selectedChatJid && (
            <div className="absolute inset-0 z-40 bg-emerald-950/80 backdrop-blur-xs border-2 border-dashed border-emerald-400 flex flex-col items-center justify-center gap-2 text-white pointer-events-none">
              <Paperclip className="w-10 h-10 text-emerald-400" />
              <div className="text-base font-bold">Solte a mídia ou documento aqui para anexar</div>
              <div className="text-xs text-emerald-200">Imagens, Vídeos, Áudios ou PDFs (até 20 MB)</div>
            </div>
          )}
          {/* ESTADO VAZIO INICIAL */}
          {!selectedChatJid && !selectedGroupId && (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
              <div className="w-20 h-20 rounded-3xl bg-teal-700/10 border border-teal-700/20 flex items-center justify-center text-teal-700 dark:text-teal-400 shadow-lg">
                <MessageCircle className="w-10 h-10" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h2 className="text-xl font-serif font-bold">WhatsWeb ISAAC — Estação SuperAdmin</h2>
                <p className="text-xs opacity-75 leading-relaxed">
                  Selecione uma conversa à esquerda para responder como Humano, ativar/desativar o <strong>Orquestrador ISAAC</strong> e o <strong>Atendimento Humano</strong> (inclusive os dois juntos!), organizar <strong>Grupos &amp; Disparos</strong> ou enviar <strong>Mensagens Prontas</strong>.
                </p>
              </div>
            </div>
          )}

          {/* MODO A: CONVERSA INDIVIDUAL */}
          {selectedChatJid && activeContact && (
            <>
              {/* TOPBAR DA CONVERSA + TOGGLES INDEPENDENTES (AGENTE ISAAC & HUMANO) */}
              <header className={`px-3.5 py-2.5 border-b space-y-2 shrink-0 ${headerBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedChatJid('')}
                      className="md:hidden p-1.5 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>

                    <ContactAvatar
                      src={activeContact.profilePicUrl}
                      fallbackSrc={activeContact.fallbackProfilePicUrl}
                      name={activeContact.displayName}
                      sizeClass="w-10 h-10"
                      textClass="text-xs"
                    />

                    <div className="min-w-0">
                      {editingName ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            className={`px-2.5 py-1 rounded-lg text-xs outline-none ${inputBg}`}
                            placeholder="Nome do contato..."
                          />
                          <button
                            type="button"
                            disabled={savingName}
                            onClick={handleSaveInlineName}
                            className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingName(false)}
                            className="px-2 py-1 rounded-lg bg-slate-700 text-white text-[11px] cursor-pointer"
                          >
                            X
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <h2 className="text-sm font-bold truncate">
                            {activeContact.countryFlag} {activeContact.displayName}
                          </h2>
                          {activeContact.contactId && (
                            <button
                              type="button"
                              onClick={() => {
                                setNameDraft(activeContact.displayName || '');
                                setEditingName(true);
                              }}
                              title="Editar Nome"
                              className="opacity-70 hover:opacity-100 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                      <div className="text-[11px] opacity-75 flex flex-wrap items-center gap-2">
                        <span className="font-mono">{activeContact.formattedPhone}</span>
                        <span>•</span>
                        <span>
                          {activeContact.isRegisteredUser ? 'Usuário do App' : 'Contato Evolution'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* SELETOR DE GRUPOS DO CONTATO (REFLETE EM GRUPOS & DISPAROS) */}
                  <div className="relative flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowGroupAssignPopover((p) => !p)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer bg-stone-50 dark:bg-slate-900 border-stone-200 dark:border-slate-700 text-stone-800 dark:text-slate-200 hover:border-teal-600 dark:hover:border-teal-500 transition"
                    >
                      <Tag className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                      <span>Grupos ({(activeContact.groupIds || []).length})</span>
                      <ChevronDown className="w-3 h-3" />
                    </button>

                    {showGroupAssignPopover && (
                      <div className="absolute right-0 top-11 z-40 w-64 p-3 rounded-2xl border shadow-2xl space-y-2 bg-white dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-900 dark:text-stone-100">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Sincronizar c/ Grupos &amp; Disparos</span>
                          <button
                            type="button"
                            onClick={() => setShowGroupAssignPopover(false)}
                            className="cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {groups.length === 0 ? (
                          <p className="text-[11px] opacity-70">Crie um grupo na aba Grupos primeiro.</p>
                        ) : (
                          <div className="space-y-1 max-h-56 overflow-y-auto">
                            {groups.map((g) => {
                              const checked = (activeContact.groupIds || []).includes(g.id);
                              return (
                                <button
                                  key={g.id}
                                  type="button"
                                  disabled={savingContactGroups}
                                  onClick={() => handleToggleContactGroup(g.id)}
                                  className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                                    checked
                                      ? 'bg-emerald-600/20 border border-emerald-500/40'
                                      : 'hover:bg-black/10 dark:hover:bg-white/5 border border-transparent'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 truncate">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: g.color || '#0f766e' }}
                                    />
                                    <span className="truncate font-semibold">{g.name}</span>
                                  </span>
                                  {checked && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* BARRA DE CONTROLE DE INTERFACE: AGENTE ISAAC vs HUMANO vs AMBOS */}
                <div className="p-2 rounded-2xl border flex flex-wrap items-center justify-between gap-2 bg-stone-50 dark:bg-slate-900/80 border-stone-200 dark:border-slate-700">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-70 px-1">
                      Atendimento deste Contato:
                    </span>

                    <button
                      type="button"
                      disabled={updatingAttendance}
                      onClick={() =>
                        handleUpdateAttendance({
                          aiEnabled: !activeContact.aiEnabled,
                          humanEnabled: activeContact.humanEnabled,
                        })
                      }
                      className={`px-3 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border cursor-pointer transition ${
                        activeContact.aiEnabled
                          ? 'bg-sky-600 text-white border-sky-500 shadow-xs'
                          : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-400 border-stone-200 dark:border-slate-700'
                      }`}
                      title="Ativar ou Desativar respostas automáticas do Agente Orquestrador ISAAC"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>Orquestrador ISAAC: {activeContact.aiEnabled ? 'ATIVO' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={updatingAttendance}
                      onClick={() =>
                        handleUpdateAttendance({
                          aiEnabled: activeContact.aiEnabled,
                          humanEnabled: !activeContact.humanEnabled,
                        })
                      }
                      className={`px-3 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border cursor-pointer transition ${
                        activeContact.humanEnabled
                          ? 'bg-amber-600 text-white border-amber-500 shadow-xs'
                          : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-400 border-stone-200 dark:border-slate-700'
                      }`}
                      title="Ativar ou Desativar a interface de envio manual Humano"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Humano: {activeContact.humanEnabled ? 'ATIVO' : 'OFF'}</span>
                    </button>
                  </div>

                  {/* ATALHOS RÁPIDOS DE MODO */}
                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      { mode: 'both', label: 'Os Dois Juntos' },
                      { mode: 'ai', label: 'Só ISAAC' },
                      { mode: 'human', label: 'Só Humano' },
                      { mode: 'paused', label: 'Pausar Tudo' },
                    ].map((preset) => (
                      <button
                        key={preset.mode}
                        type="button"
                        disabled={updatingAttendance}
                        onClick={() => handleUpdateAttendance({ mode: preset.mode })}
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer ${
                          activeContact.attendanceMode === preset.mode
                            ? 'bg-teal-700 text-white'
                            : 'bg-white dark:bg-slate-800 text-stone-700 dark:text-slate-300 border border-stone-200 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </header>

              {/* LINHA DO TEMPO DE MENSAGENS (ESTILO WHATSAPP WEB) */}
              <div
                ref={messagesContainerRef}
                onScroll={handleTimelineScroll}
                className="flex-1 overflow-y-auto px-3 sm:px-6 lg:px-10 py-4 relative"
              >
                {loadingMessages && messages.length === 0 ? (
                  <div className="py-12 text-center text-xs opacity-60">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
                    Carregando histórico do WhatsApp...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-12 text-center text-xs opacity-60">
                    Nenhuma mensagem recente encontrada neste histórico. Envie a primeira mensagem abaixo!
                  </div>
                ) : (
                  <div className="w-full max-w-5xl 2xl:max-w-6xl mx-auto">
                    {messages.length >= msgLimit && msgLimit < 240 && (
                      <div className="flex justify-center mb-3">
                        <button
                          type="button"
                          onClick={() => {
                            const nextLim = Math.min(240, msgLimit + 60);
                            setMsgLimit(nextLim);
                            loadChatMessages(selectedChatJid, { limit: nextLim });
                          }}
                          className="px-3.5 py-1.5 rounded-full text-[11px] font-semibold shadow-xs cursor-pointer transition bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-teal-700 dark:text-teal-300 hover:bg-stone-100 dark:hover:bg-slate-700"
                        >
                          Carregar mensagens anteriores
                        </button>
                      </div>
                    )}

                    {messages.map((m, idx) => {
                      const prev = idx > 0 ? messages[idx - 1] : null;
                      const next = idx < messages.length - 1 ? messages[idx + 1] : null;
                      const currDayKey = getWaDateKey(m.timestampIso);
                      const prevDayKey = prev ? getWaDateKey(prev.timestampIso) : '';
                      const nextDayKey = next ? getWaDateKey(next.timestampIso) : '';
                      const showDateDivider = currDayKey && currDayKey !== prevDayKey;
                      const isFirstInGroup =
                        !prev || showDateDivider || Boolean(prev.fromMe) !== Boolean(m.fromMe);
                      const isLastInGroup =
                        !next ||
                        (nextDayKey && nextDayKey !== currDayKey) ||
                        Boolean(next.fromMe) !== Boolean(m.fromMe);

                      return (
                        <React.Fragment key={m.id}>
                          {showDateDivider && (
                            <div className="flex justify-center my-3 sticky top-1 z-10 pointer-events-none">
                              <span className="px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wide shadow-xs bg-white/95 dark:bg-slate-800/95 border border-stone-200/80 dark:border-slate-700 text-stone-600 dark:text-slate-300">
                                {formatWaDateDivider(m.timestampIso)}
                              </span>
                            </div>
                          )}

                          <WhatsWebMessageBubble
                            msg={m}
                            isFirstInGroup={isFirstInGroup}
                            isLastInGroup={isLastInGroup}
                            darkTheme={darkTheme}
                            contactAvatarUrl={activeContact?.profilePicUrl}
                            contactDisplayName={activeContact?.displayName}
                            mediaEntry={mediaCache[m.id]}
                            onRequestMedia={requestMediaForMessage}
                            onOpenLightbox={(msgObj, url, type) =>
                              setLightboxItem({
                                url,
                                type,
                                caption: msgObj?.text || '',
                                fileName: msgObj?.mediaMeta?.fileName || '',
                                timestampIso: msgObj?.timestampIso,
                                senderName: msgObj?.fromMe
                                  ? 'Você (SuperAdmin)'
                                  : activeContact?.displayName || activeContact?.formattedPhone,
                              })
                            }
                          />
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
                <div ref={messagesEndRef} />

                {/* BOTÃO FLUTUANTE IR PARA ÚLTIMAS MENSAGENS */}
                {showScrollToBottomBtn && (
                  <button
                    type="button"
                    onClick={() => scrollToBottom('smooth')}
                    title="Ir para o final da conversa"
                    className="sticky bottom-3 ml-auto mr-1 w-10 h-10 rounded-full shadow-xl border flex items-center justify-center cursor-pointer transition bg-white dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-700"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* COMPOSER INDIVIDUAL */}
              {/* DIVISOR HORIZONTAL ARRASTÁVEL (AJUSTA ALTURA DA BARRA DE DIGITAÇÃO) */}
              {activeContact.humanEnabled && (
                <div
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label="Arraste para ajustar a altura da área de digitação"
                  title="Arraste para ajustar a altura (duplo clique para restaurar)"
                  onPointerDown={handleStartComposerDrag}
                  onDoubleClick={() => {
                    setComposerHeight(DEFAULT_COMPOSER_HEIGHT);
                    persistWhatsWebLayout(sidebarWidth, DEFAULT_COMPOSER_HEIGHT);
                  }}
                  className={`w-full h-2.5 -mt-1.5 cursor-row-resize select-none touch-none relative z-20 group flex items-center justify-center shrink-0 transition-colors ${
                    draggingSplit === 'composer'
                      ? 'bg-teal-600/20'
                      : 'hover:bg-teal-600/12'
                  }`}
                >
                  <span
                    className={`w-14 h-1 rounded-full transition-colors ${
                      draggingSplit === 'composer'
                        ? 'bg-teal-500'
                        : 'bg-stone-300 dark:bg-slate-700 group-hover:bg-teal-500'
                    }`}
                  />
                </div>
              )}

              <footer className={`p-3 border-t relative shrink-0 ${headerBg}`}>
                <input
                  ref={fileInputImageRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectLocalFile(e.target.files?.[0], 'image');
                    e.target.value = '';
                  }}
                />
                <input
                  ref={fileInputVideoRef}
                  type="file"
                  accept="video/mp4,video/webm,video/*"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectLocalFile(e.target.files?.[0], 'video');
                    e.target.value = '';
                  }}
                />
                <input
                  ref={fileInputDocRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectLocalFile(e.target.files?.[0], 'document');
                    e.target.value = '';
                  }}
                />
                <input
                  ref={fileInputAudioRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectLocalFile(e.target.files?.[0], 'audio');
                    e.target.value = '';
                  }}
                />

                {!activeContact.humanEnabled ? (
                  <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-amber-200">
                      Interface Humana está DESATIVADA para este contato ({ATTENDANCE_MODE_BADGES[activeContact.attendanceMode]?.label}).
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUpdateAttendance({ mode: 'both' })}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Ativar Os Dois (Híbrido)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateAttendance({ mode: 'human' })}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Ativar Só Humano
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {/* POPOVER MENSAGENS PRONTAS */}
                    {showQuickReplies && (
                      <div className="p-3 rounded-2xl border shadow-xl space-y-2 max-h-64 overflow-y-auto bg-white dark:bg-slate-800 border-stone-200 dark:border-slate-700">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold flex items-center gap-1.5 text-teal-700 dark:text-teal-400">
                            <Zap className="w-3.5 h-3.5" /> Mensagens Prontas &amp; Personalizadas
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setCustomTplModal({ mode: 'create', template: null })}
                              className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                            >
                              <Plus className="w-3 h-3" /> Nova MSG
                            </button>
                            <button type="button" onClick={() => setShowQuickReplies(false)} className="cursor-pointer">
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {quickReadyItems.map((it) => (
                            <div
                              key={it.key}
                              className="p-2.5 rounded-xl border flex items-center justify-between gap-2 bg-stone-50 dark:bg-slate-900/70 border-stone-200 dark:border-slate-700 hover:border-teal-600 dark:hover:border-teal-500 transition"
                            >
                              <button
                                type="button"
                                onClick={() => handlePickReadyTemplate(it, 'individual')}
                                className="text-left min-w-0 flex-1 cursor-pointer"
                              >
                                <div className="text-[11px] font-bold truncate">{it.title}</div>
                                <div className="text-[10px] opacity-65">{it.badge}</div>
                              </button>
                              {it.rawCustomObj && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCustomTplModal({ mode: 'edit', template: it.rawCustomObj })
                                  }
                                  className="p-1.5 rounded-lg hover:bg-black/15 cursor-pointer"
                                  title="Editar Mensagem"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* POPOVER MENU ANEXAR (ESTILO WHATSAPP WEB) */}
                    {showAttachMenu && (
                      <div className="p-2.5 rounded-2xl border shadow-xl flex flex-wrap items-center gap-2 bg-white dark:bg-slate-800 border-stone-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => fileInputImageRef.current?.click()}
                          className="px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <ImageIcon className="w-4 h-4" />
                          <span>Foto / Imagem</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputVideoRef.current?.click()}
                          className="px-3 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-700 dark:text-purple-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Film className="w-4 h-4" />
                          <span>Vídeo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputDocRef.current?.click()}
                          className="px-3 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="w-4 h-4" />
                          <span>Documento / PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputAudioRef.current?.click()}
                          className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Music className="w-4 h-4" />
                          <span>Arquivo de Áudio</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowImagePicker(true);
                            setShowAttachMenu(false);
                          }}
                          className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>Artes Oficiais ISAAC</span>
                        </button>
                      </div>
                    )}

                    {/* POPOVER ESCOLHER IMAGEM OFICIAL ISAAC */}
                    {showImagePicker && (
                      <div className="p-3 rounded-2xl border shadow-xl space-y-2 bg-white dark:bg-slate-800 border-stone-200 dark:border-slate-700">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Anexar Arte Oficial ISAAC ao Envio</span>
                          <button type="button" onClick={() => setShowImagePicker(false)} className="cursor-pointer">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {inviteImageOptions.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setComposerAttachment(null);
                                setComposerImageUrl(opt.url);
                                setShowImagePicker(false);
                              }}
                              className="p-1.5 rounded-xl border border-stone-200 dark:border-slate-700 hover:border-teal-600 dark:hover:border-teal-500 text-left flex items-center gap-2 cursor-pointer transition"
                            >
                              <img src={opt.previewSrc || opt.url} alt={opt.shortTitle} className="w-8 h-8 rounded object-cover" />
                              <span className="text-[10px] font-semibold line-clamp-2">{opt.shortTitle}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* PRÉVIA DE ANEXO LOCAL */}
                    {composerAttachment && (
                      <div className="p-2.5 rounded-2xl bg-emerald-600/15 border border-emerald-500/40 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {composerAttachment.mediaType === 'image' && (
                            <img
                              src={composerAttachment.previewUrl}
                              alt="Prévia"
                              className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/15"
                            />
                          )}
                          {composerAttachment.mediaType === 'video' && (
                            <video
                              src={composerAttachment.previewUrl}
                              className="w-14 h-12 rounded-xl object-cover shrink-0 bg-black"
                            />
                          )}
                          {composerAttachment.mediaType === 'document' && (
                            <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                              <FileText className="w-5 h-5" />
                            </div>
                          )}
                          {composerAttachment.mediaType === 'audio' && (
                            <audio controls src={composerAttachment.previewUrl} className="h-8 max-w-[210px]" />
                          )}
                          <div className="min-w-0">
                            <div className="font-bold truncate">{composerAttachment.fileName}</div>
                            <div className="text-[10px] opacity-75">
                              {composerAttachment.mediaType.toUpperCase()} • {formatFileSize(composerAttachment.fileSize)}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setComposerAttachment(null)}
                          className="p-1.5 rounded-lg hover:bg-black/20 cursor-pointer shrink-0"
                          title="Remover anexo"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {composerImageUrl && !composerAttachment && (
                      <div className="px-3 py-1.5 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate">🖼️ Arte ISAAC anexada: {composerImageUrl}</span>
                        <button type="button" onClick={() => setComposerImageUrl('')} className="cursor-pointer">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {isRecordingAudio ? (
                      <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-2xl bg-rose-500/15 border border-rose-500/40">
                        <button
                          type="button"
                          onClick={cancelAudioRecording}
                          title="Descartar gravação"
                          className="p-2 rounded-xl bg-black/20 hover:bg-rose-600/40 text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                          <span>Gravando nota de voz • {formatDuration(recordingSec)}</span>
                        </div>
                        <button
                          type="button"
                          onClick={stopAudioRecording}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Enviar Áudio</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowQuickReplies((p) => !p);
                            setShowAttachMenu(false);
                            setShowImagePicker(false);
                          }}
                          title="Mensagens Prontas & Personalizadas"
                          className="p-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 cursor-pointer shrink-0"
                        >
                          <Zap className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowAttachMenu((p) => !p);
                            setShowQuickReplies(false);
                            setShowImagePicker(false);
                          }}
                          title="Anexar Foto, Vídeo, PDF ou Áudio"
                          className={`p-2.5 rounded-xl cursor-pointer shrink-0 transition ${
                            showAttachMenu
                              ? 'bg-teal-700 text-white'
                              : 'bg-stone-100 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-700 hover:bg-stone-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          <Paperclip className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => startAudioRecording('individual')}
                          title="Gravar Nota de Voz"
                          className="p-2.5 rounded-xl bg-stone-100 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-700 hover:bg-stone-200 dark:hover:bg-slate-700 cursor-pointer shrink-0 transition"
                        >
                          <Mic className="w-4 h-4" />
                        </button>

                        <textarea
                          rows={2}
                          enterKeyHint="enter"
                          data-no-resize="true"
                          style={{ height: `${composerHeight}px` }}
                          value={composerText}
                          onChange={(e) => setComposerText(e.target.value)}
                          onPaste={handleComposerPaste}
                          onKeyDown={(e) => {
                            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                              e.preventDefault();
                              handleSendChatMessage();
                            }
                          }}
                          placeholder={
                            composerAttachment || composerImageUrl
                              ? 'Adicione uma legenda opcional (Ctrl+Enter envia)...'
                              : 'Digite sua mensagem (Enter quebra linha, Ctrl+Enter envia)...'
                          }
                          className={`flex-1 px-3.5 py-2 rounded-2xl text-xs sm:text-sm outline-none overflow-y-auto ${inputBg}`}
                        />

                        <button
                          type="button"
                          disabled={
                            sendingMsg ||
                            (!composerText.trim() && !composerImageUrl.trim() && !composerAttachment)
                          }
                          onClick={handleSendChatMessage}
                          className="px-4 py-2.5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 transition"
                        >
                          {sendingMsg ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                          <span className="hidden sm:inline">Enviar</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </footer>
            </>
          )}

          {/* MODO B: SALA DE GRUPO & DISPARO SINCRONIZADO */}
          {selectedGroupId && activeGroup && (
            <>
              <header className={`px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0 ${headerBg}`}>
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedGroupId('')}
                    className="md:hidden p-1.5 rounded-xl hover:bg-black/10 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: activeGroup.color || '#0f766e' }}
                  >
                    <Users className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold truncate">Grupo: {activeGroup.name}</h2>
                    <p className="text-[11px] opacity-75 truncate">
                      {activeGroup.member_count || 0} membro(s) • {activeGroup.description || 'Sincronizado com Grupos de Usuários & Disparos'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setGroupFormName(activeGroup.name || '');
                      setGroupFormDesc(activeGroup.description || '');
                      setGroupFormColor(activeGroup.color || '#0f766e');
                      setGroupModal({ mode: 'edit', group: activeGroup });
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-black/15 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteGroup(activeGroup)}
                    className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </header>

              {/* HISTÓRICO DE DISPAROS DO GRUPO */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
                {activeGroupHistory.length === 0 ? (
                  <div className="py-14 text-center text-xs opacity-65">
                    Nenhum comunicado enviado ainda para este grupo. Use o campo abaixo para disparar texto, áudio ou Mensagem Pronta!
                  </div>
                ) : (
                  activeGroupHistory.map((b) => (
                    <div key={b.id} className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[70%] rounded-2xl rounded-tr-xs p-3.5 shadow-sm space-y-1.5 bg-teal-700 text-white">
                        <div className="text-xs font-bold opacity-95">{b.title}</div>
                        {b.content && (
                          <div className="text-[13px] whitespace-pre-wrap leading-snug">{b.content}</div>
                        )}
                        {b.audio_url && <audio controls src={b.audio_url} className="max-w-[260px]" />}
                        <div className="text-[10px] opacity-75 text-right">
                          {formatShortTime(b.created_at)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* COMPOSER DO GRUPO */}
              <footer className={`p-3.5 border-t space-y-2.5 shrink-0 ${headerBg}`}>
                {showGrpQuickReplies && (
                  <div className="p-3 rounded-2xl border shadow-xl space-y-2 max-h-56 overflow-y-auto bg-white dark:bg-slate-800 border-stone-200 dark:border-slate-700">
                    <div className="flex items-center justify-between text-xs font-bold text-teal-700 dark:text-teal-400">
                      <span>Escolher Mensagem Pronta / Personalizada</span>
                      <button type="button" onClick={() => setShowGrpQuickReplies(false)} className="cursor-pointer">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {quickReadyItems.map((it) => (
                        <button
                          key={it.key}
                          type="button"
                          onClick={() => handlePickReadyTemplate(it, 'group')}
                          className="p-2 rounded-xl border text-left cursor-pointer bg-stone-50 dark:bg-slate-900/70 border-stone-200 dark:border-slate-700 hover:border-teal-600 dark:hover:border-teal-500 transition"
                        >
                          <div className="text-[11px] font-bold truncate">{it.title}</div>
                          <div className="text-[10px] opacity-65">{it.badge}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={grpTitle}
                    onChange={(e) => setGrpTitle(e.target.value)}
                    placeholder={`Título do comunicado p/ ${activeGroup.name}...`}
                    className={`sm:col-span-7 px-3.5 py-2 rounded-xl text-xs outline-none ${inputBg}`}
                  />
                  <label className="sm:col-span-5 flex items-center justify-end gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={grpSendWhatsapp}
                      onChange={(e) => setGrpSendWhatsapp(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <span className="font-semibold">Enviar também via WhatsApp</span>
                  </label>
                </div>

                {grpAudioUrl && (
                  <div className="p-2 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-between gap-2">
                    <audio controls src={grpAudioUrl} className="h-8 max-w-[240px]" />
                    <button
                      type="button"
                      onClick={() => {
                        setGrpAudioBlob(null);
                        setGrpAudioUrl('');
                      }}
                      className="text-xs text-rose-300 cursor-pointer"
                    >
                      Remover áudio
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGrpQuickReplies((p) => !p)}
                    title="Carregar Mensagem Pronta"
                    className="p-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 cursor-pointer shrink-0"
                  >
                    <Zap className="w-4 h-4" />
                  </button>

                  {isRecordingAudio ? (
                    <button
                      type="button"
                      onClick={stopAudioRecording}
                      className="px-3 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center gap-1 animate-pulse cursor-pointer shrink-0"
                    >
                      <Square className="w-3.5 h-3.5" />
                      <span>{recordingSec}s</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startAudioRecording('group')}
                      title="Gravar Áudio p/ o Grupo"
                      className="p-2.5 rounded-xl bg-black/15 hover:bg-black/25 cursor-pointer shrink-0"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                  )}

                  <textarea
                    rows={2}
                    enterKeyHint="enter"
                    data-resize-key="whatsweb-group-composer"
                    value={grpContent}
                    onChange={(e) => setGrpContent(e.target.value)}
                    placeholder="Mensagem para todos os membros do grupo (Enter quebra linha)..."
                    className={`flex-1 px-3.5 py-2 rounded-2xl text-xs sm:text-sm outline-none resize-y max-h-[55vh] ${inputBg}`}
                  />

                  <button
                    type="button"
                    disabled={sendingGrpBroadcast}
                    onClick={handleSendGroupMessage}
                    className="px-4 py-2.5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 transition"
                  >
                    {sendingGrpBroadcast ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>Disparar Grupo</span>
                  </button>
                </div>
              </footer>
            </>
          )}
        </main>
      </div>

      {/* MODAL CRIAR / EDITAR GRUPO */}
      {groupModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveGroupModal}
            className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 p-6 space-y-4 text-stone-900 dark:text-stone-100 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-serif font-bold">
                {groupModal.mode === 'edit' ? 'Editar Grupo' : 'Novo Grupo de Usuários'}
              </h3>
              <button type="button" onClick={() => setGroupModal(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Nome do Grupo *</label>
              <input
                type="text"
                required
                value={groupFormName}
                onChange={(e) => setGroupFormName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-stone-100 text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Descrição</label>
              <textarea
                rows={2}
                value={groupFormDesc}
                onChange={(e) => setGroupFormDesc(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-stone-900 dark:text-stone-100 text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Cor do Grupo</label>
              <input
                type="color"
                value={groupFormColor}
                onChange={(e) => setGroupFormColor(e.target.value)}
                className="w-14 h-8 rounded cursor-pointer bg-transparent"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setGroupModal(null)}
                className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-stone-700 dark:text-stone-200 text-xs cursor-pointer transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingGroup}
                className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer transition"
              >
                {savingGroup ? 'Salvando...' : 'Salvar Grupo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL CRIAR / EDITAR MENSAGEM PERSONALIZADA */}
      {customTplModal && (
        <WhatsappCustomTemplateModal
          mode={customTplModal.mode}
          initialTemplate={customTplModal.template}
          officialImageOptions={inviteImageOptions}
          defaultImageUrl={templates?.unregisteredImageUrl}
          renderLivePreviewText={renderPersonalisedTemplate}
          onClose={() => setCustomTplModal(null)}
          onSaved={async (savedTpl, refreshedTemplates, wasCreate) => {
            setCustomTplModal(null);
            if (refreshedTemplates) setTemplates(refreshedTemplates);
            showToast(
              wasCreate
                ? `Nova mensagem "${savedTpl?.title}" criada!`
                : `Mensagem "${savedTpl?.title}" atualizada!`
            );
            await loadBootstrap({ silent: true });
          }}
        />
      )}

      {/* LIGHTBOX PARA VISUALIZAR E BAIXAR FOTOS E VÍDEOS */}
      <WhatsWebMediaLightbox item={lightboxItem} onClose={() => setLightboxItem(null)} />
    </div>
  );
}
