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
  Sun,
  Moon,
  Sparkles,
  BookOpen,
  Layers,
  Tag,
  WifiOff,
  ExternalLink,
  Save,
  Volume2,
  ChevronDown,
} from 'lucide-react';
import {
  fetchWhatsWebBootstrapApi,
  fetchWhatsWebMessagesApi,
  fetchWhatsWebMediaApi,
  updateWhatsWebContactAttendanceApi,
  updateWhatsWebContactGroupsApi,
  sendWhatsWebMessageApi,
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

function formatWaInline(line, isDark) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const linkCls = isDark ? 'text-[#53bdeb] underline break-all' : 'text-[#027eb5] underline break-all';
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

  const [darkTheme, setDarkTheme] = useState(true);
  const [loadingBootstrap, setLoadingBootstrap] = useState(false);
  const [syncingContacts, setSyncingContacts] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Dados principais
  const [evoConnection, setEvoConnection] = useState({ connected: true, instanceName: 'isaac' });
  const [chats, setChats] = useState([]);
  const [allContacts, setAllContacts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [groupBroadcasts, setGroupBroadcasts] = useState([]);
  const [templates, setTemplates] = useState(null);
  const [ebooks, setEbooks] = useState([]);

  // Navegação e Seleção
  const [sidebarTab, setSidebarTab] = useState('chats'); // 'chats' | 'groups' | 'contacts'
  const [searchQuery, setSearchQuery] = useState('');
  const [attendanceFilter, setAttendanceFilter] = useState('all'); // 'all' | 'both' | 'human' | 'ai' | 'paused'
  const [groupFilterId, setGroupFilterId] = useState('all');

  const [selectedChatJid, setSelectedChatJid] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState('');

  // Chat Ativo (Mensagens + Mídias carregadas sob demanda)
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadedMediaById, setLoadedMediaById] = useState({});
  const [loadingMediaId, setLoadingMediaId] = useState('');
  const messagesEndRef = useRef(null);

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
  const [sendingMsg, setSendingMsg] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recTimerRef = useRef(null);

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
        setEvoConnection(data.evolutionConnection || { connected: false, instanceName: 'isaac' });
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

  const loadChatMessages = useCallback(async (jid, { silent = false } = {}) => {
    if (!jid) return;
    if (!silent) setLoadingMessages(true);
    try {
      const list = await fetchWhatsWebMessagesApi(jid, 60);
      setMessages(list || []);
    } catch (err) {
      if (!silent) setErrorMsg(err.message || 'Erro ao carregar mensagens.');
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedChatJid) return;
    loadChatMessages(selectedChatJid);
    const interval = setInterval(() => {
      loadChatMessages(selectedChatJid, { silent: true });
    }, 6500);
    return () => clearInterval(interval);
  }, [selectedChatJid, loadChatMessages]);

  useEffect(() => {
    if (messages.length > 0 && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, selectedChatJid]);

  // Conversa selecionada enriquecida com os dados mais recentes (chats + allContacts)
  const activeContact = useMemo(() => {
    if (!selectedChatJid) return null;
    const fromChat = chats.find((c) => c.jid === selectedChatJid);
    const fromAll = allContacts.find((c) => c.jid === selectedChatJid);
    if (fromChat && fromAll) return { ...fromChat, ...fromAll, lastMessageText: fromChat.lastMessageText, lastMessageAt: fromChat.lastMessageAt };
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

  const handleLoadMedia = async (msg) => {
    if (!msg?.mediaKey || loadingMediaId) return;
    setLoadingMediaId(msg.id);
    try {
      const res = await fetchWhatsWebMediaApi(msg.mediaKey);
      setLoadedMediaById((prev) => ({
        ...prev,
        [msg.id]: `data:${res.mimetype};base64,${res.base64}`,
      }));
    } catch (err) {
      setErrorMsg(err.message || 'Não foi possível carregar a mídia.');
    } finally {
      setLoadingMediaId('');
    }
  };

  // Envio no chat individual
  const handleSendChatMessage = async () => {
    if (!activeContact?.jid || sendingMsg) return;
    if (!composerText.trim() && !composerImageUrl.trim()) return;

    setSendingMsg(true);
    setErrorMsg('');
    try {
      await sendWhatsWebMessageApi({
        jid: activeContact.jid,
        text: composerText.trim(),
        imageUrl: composerImageUrl.trim(),
        caption: composerText.trim(),
      });
      setComposerText('');
      setComposerImageUrl('');
      setShowQuickReplies(false);
      setShowImagePicker(false);
      await loadChatMessages(activeContact.jid, { silent: true });
      loadBootstrap({ silent: true });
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
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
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
            await loadChatMessages(activeContact.jid, { silent: true });
            loadBootstrap({ silent: true });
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
      mediaRecorderRef.current.stop();
      setIsRecordingAudio(false);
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
      <div className="min-h-screen bg-[#0b141a] text-white flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 text-emerald-500 animate-spin mx-auto" />
          <p className="text-xs text-slate-400">Verificando credenciais SuperAdmin do WhatsWeb ISAAC...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0b141a] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full p-8 rounded-3xl bg-[#202c33] border border-slate-700 shadow-2xl text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-serif font-bold">WhatsWeb ISAAC — Acesso SuperAdmin</h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            Este painel unificado de atendimento WhatsApp, Grupos e Orquestrador ISAAC é exclusivo para a conta <strong>Superadmin Master</strong>.
          </p>
          <div className="pt-2 space-y-2.5">
            <button
              type="button"
              onClick={onOpenLogin}
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Entrar como Superadmin
            </button>
            <button
              type="button"
              onClick={onBackToApp}
              className="w-full py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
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
      <div className="min-h-screen bg-[#0b141a] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full p-8 rounded-3xl bg-[#202c33] border border-rose-800/70 shadow-2xl text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-serif font-bold">Acesso Estritamente Restrito (403)</h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            Somente o usuário <strong>Superadmin Master</strong> tem permissão para acessar o WhatsWeb ISAAC. Sua conta atual ({user.email}) não está autorizada.
          </p>
          <button
            type="button"
            onClick={onBackToApp}
            className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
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

  const shellBg = darkTheme ? 'bg-[#0b141a] text-[#e9edef]' : 'bg-[#eae6df] text-[#111b21]';
  const sidebarBg = darkTheme ? 'bg-[#111b21] border-[#222d34]' : 'bg-white border-stone-200';
  const headerBg = darkTheme ? 'bg-[#202c33] border-[#2a3942]' : 'bg-[#f0f2f5] border-stone-200';
  const inputBg = darkTheme ? 'bg-[#2a3942] text-[#e9edef] placeholder-[#8696a0]' : 'bg-white text-[#111b21] placeholder-stone-400';

  return (
    <div className={`h-[100dvh] w-full overflow-hidden flex flex-col font-sans ${shellBg}`}>
      {/* TOASTS & ERROS FLUTUANTES */}
      {(toastMsg || errorMsg) && (
        <div className="fixed top-3 right-3 z-50 max-w-md space-y-2">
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
          className={`${
            hasOpenConversation ? 'hidden md:flex' : 'flex'
          } w-full md:w-[370px] lg:w-[410px] flex-col border-r shrink-0 min-h-0 ${sidebarBg}`}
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
                src="/invite-isaac-black.jpg"
                alt="ISAAC"
                className="w-9 h-9 rounded-full object-cover border border-emerald-500/40 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold truncate">WhatsWeb ISAAC</span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      evoConnection?.connected ? 'bg-emerald-400' : 'bg-rose-500'
                    }`}
                    title={evoConnection?.connected ? 'Evolution API Online' : 'Evolution API Desconectada'}
                  />
                </div>
                <span className="block text-[10px] font-semibold text-amber-400">
                  SUPERADMIN • {evoConnection?.instanceName || 'isaac'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setCustomTplModal({ mode: 'create', template: null })}
                title="Criar Nova Mensagem Pronta"
                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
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
                onClick={() => setDarkTheme((p) => !p)}
                title="Alternar tema Claro/Escuro"
                className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                {darkTheme ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* ALERTA EVOLUTION DESCONECTADA */}
          {evoConnection && !evoConnection.connected && (
            <div className="px-3.5 py-2 bg-rose-600/20 border-b border-rose-500/40 text-[11px] text-rose-200 flex items-center justify-between gap-2 shrink-0">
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
          <div className="p-2.5 space-y-2 border-b border-black/10 dark:border-white/10 shrink-0">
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
                      ? 'bg-emerald-600 text-white'
                      : darkTheme
                        ? 'bg-[#202c33] text-slate-300 hover:bg-[#2a3942]'
                        : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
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
                        ? 'bg-teal-600 text-white'
                        : darkTheme
                          ? 'bg-[#202c33] text-slate-300'
                          : 'bg-stone-100 text-stone-600'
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
          <div className="flex-1 overflow-y-auto divide-y divide-black/5 dark:divide-white/5">
            {loadingBootstrap ? (
              <div className="py-12 text-center opacity-60 text-xs">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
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
                  className="w-full py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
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
                            ? darkTheme
                              ? 'bg-[#2a3942] border-emerald-500'
                              : 'bg-emerald-50 border-emerald-500'
                            : darkTheme
                              ? 'bg-[#182229] border-[#222d34] hover:bg-[#202c33]'
                              : 'bg-stone-50 border-stone-200 hover:bg-stone-100'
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
                        ? darkTheme
                          ? 'bg-[#2a3942]'
                          : 'bg-[#f0f2f5]'
                        : darkTheme
                          ? 'hover:bg-[#202c33]'
                          : 'hover:bg-stone-50'
                    }`}
                  >
                    {c.profilePicUrl ? (
                      <img
                        src={c.profilePicUrl}
                        alt={c.displayName}
                        className="w-11 h-11 rounded-full object-cover shrink-0 bg-slate-800"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-teal-700/30 text-teal-300 font-bold text-sm flex items-center justify-center shrink-0">
                        {(c.displayName || 'W').slice(0, 1).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate">
                          {c.countryFlag} {c.displayName}
                        </span>
                        <span className="text-[10px] opacity-60 shrink-0">
                          {formatShortTime(c.lastMessageAt)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] opacity-70 truncate">
                          {c.lastMessageFromMe ? 'Você: ' : ''}
                          {c.lastMessageText || c.formattedPhone}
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
                          <span className="px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold bg-teal-500/15 text-teal-400">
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

        {/* ============================================================ */}
        {/* PAINEL DIREITO: CONVERSA INDIVIDUAL OU SALA DO GRUPO         */}
        {/* ============================================================ */}
        <main
          className={`${
            hasOpenConversation ? 'flex' : 'hidden md:flex'
          } flex-1 flex-col min-w-0 min-h-0 relative`}
          style={{
            backgroundImage: darkTheme
              ? 'radial-gradient(rgba(255,255,255,0.03) 1px, transparent 0)'
              : 'radial-gradient(rgba(0,0,0,0.04) 1px, transparent 0)',
            backgroundSize: '20px 20px',
          }}
        >
          {/* ESTADO VAZIO INICIAL */}
          {!selectedChatJid && !selectedGroupId && (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
              <div className="w-20 h-20 rounded-3xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-lg">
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

                    <div className="w-10 h-10 rounded-full bg-teal-700/30 text-teal-300 font-bold text-sm flex items-center justify-center shrink-0 overflow-hidden">
                      {activeContact.profilePicUrl ? (
                        <img
                          src={activeContact.profilePicUrl}
                          alt={activeContact.displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        (activeContact.displayName || 'W').slice(0, 1).toUpperCase()
                      )}
                    </div>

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
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                        darkTheme
                          ? 'bg-[#111b21] border-slate-700 text-slate-200 hover:border-emerald-500'
                          : 'bg-white border-stone-300 text-stone-800'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Grupos ({(activeContact.groupIds || []).length})</span>
                      <ChevronDown className="w-3 h-3" />
                    </button>

                    {showGroupAssignPopover && (
                      <div
                        className={`absolute right-0 top-11 z-40 w-64 p-3 rounded-2xl border shadow-2xl space-y-2 ${
                          darkTheme
                            ? 'bg-[#202c33] border-slate-700 text-white'
                            : 'bg-white border-stone-200 text-stone-900'
                        }`}
                      >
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
                <div
                  className={`p-2 rounded-2xl border flex flex-wrap items-center justify-between gap-2 ${
                    darkTheme
                      ? 'bg-[#111b21]/90 border-slate-700/80'
                      : 'bg-white border-stone-200'
                  }`}
                >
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
                          : 'bg-slate-800/60 text-slate-400 border-slate-700'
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
                          : 'bg-slate-800/60 text-slate-400 border-slate-700'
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
                            ? 'bg-emerald-600 text-white'
                            : darkTheme
                              ? 'bg-[#202c33] text-slate-300 hover:bg-[#2a3942]'
                              : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </header>

              {/* LINHA DO TEMPO DE MENSAGENS */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2.5">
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
                  messages.map((m) => {
                    const loadedSrc = loadedMediaById[m.id];
                    const isOut = Boolean(m.fromMe);
                    const bubbleCls = isOut
                      ? darkTheme
                        ? 'bg-[#005c4b] text-[#e9edef] rounded-tr-xs'
                        : 'bg-[#d9fdd3] text-[#111b21] rounded-tr-xs'
                      : darkTheme
                        ? 'bg-[#202c33] text-[#e9edef] rounded-tl-xs'
                        : 'bg-white text-[#111b21] rounded-tl-xs';

                    return (
                      <div
                        key={m.id}
                        className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}
                      >
                        <div className={`max-w-[82%] sm:max-w-[68%] rounded-2xl px-3 py-2 shadow-xs space-y-1.5 ${bubbleCls}`}>
                          {m.hasMedia && loadedSrc && m.messageType === 'image' && (
                            <img src={loadedSrc} alt="Mídia" className="rounded-xl max-h-64 object-cover" />
                          )}
                          {m.hasMedia && loadedSrc && m.messageType === 'audio' && (
                            <audio controls src={loadedSrc} className="max-w-[240px]" />
                          )}
                          {m.hasMedia && !loadedSrc && m.mediaKey && (
                            <button
                              type="button"
                              disabled={loadingMediaId === m.id}
                              onClick={() => handleLoadMedia(m)}
                              className="px-2.5 py-1 rounded-lg bg-black/20 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              {loadingMediaId === m.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                              <span>Carregar {m.messageType === 'audio' ? 'Áudio' : 'Mídia'}</span>
                            </button>
                          )}

                          <div className="text-[13px] leading-snug whitespace-pre-wrap break-words">
                            {m.text.split('\n').map((line, i) => (
                              <div key={i}>{line === '' ? <div className="h-2" /> : formatWaInline(line, darkTheme)}</div>
                            ))}
                          </div>

                          <div className="flex items-center justify-end gap-1 text-[10px] opacity-70">
                            <span>{formatShortTime(m.timestampIso)}</span>
                            {isOut && <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* COMPOSER INDIVIDUAL */}
              <footer className={`p-3 border-t relative shrink-0 ${headerBg}`}>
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
                      <div
                        className={`p-3 rounded-2xl border shadow-xl space-y-2 max-h-64 overflow-y-auto ${
                          darkTheme ? 'bg-[#111b21] border-slate-700' : 'bg-white border-stone-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold flex items-center gap-1.5 text-emerald-400">
                            <Zap className="w-3.5 h-3.5" /> Mensagens Prontas &amp; Personalizadas
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setCustomTplModal({ mode: 'create', template: null })}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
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
                              className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                                darkTheme ? 'bg-[#202c33] border-slate-700' : 'bg-stone-50 border-stone-200'
                              }`}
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
                                  <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* POPOVER ESCOLHER IMAGEM */}
                    {showImagePicker && (
                      <div
                        className={`p-3 rounded-2xl border shadow-xl space-y-2 ${
                          darkTheme ? 'bg-[#111b21] border-slate-700' : 'bg-white border-stone-200'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Anexar Imagem ISAAC ao Envio</span>
                          <button type="button" onClick={() => setShowImagePicker(false)} className="cursor-pointer">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {OFFICIAL_INVITE_IMAGE_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setComposerImageUrl(opt.url);
                                setShowImagePicker(false);
                              }}
                              className="p-1.5 rounded-xl border border-slate-700 hover:border-emerald-500 text-left flex items-center gap-2 cursor-pointer"
                            >
                              <img src={opt.previewSrc} alt={opt.shortTitle} className="w-8 h-8 rounded object-cover" />
                              <span className="text-[10px] font-semibold line-clamp-2">{opt.shortTitle}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {composerImageUrl && (
                      <div className="px-3 py-1.5 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate">🖼️ Imagem anexada: {composerImageUrl}</span>
                        <button type="button" onClick={() => setComposerImageUrl('')} className="cursor-pointer">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="flex items-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowQuickReplies((p) => !p);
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
                          setShowImagePicker((p) => !p);
                          setShowQuickReplies(false);
                        }}
                        title="Anexar Imagem"
                        className="p-2.5 rounded-xl bg-black/15 hover:bg-black/25 cursor-pointer shrink-0"
                      >
                        <ImageIcon className="w-4 h-4" />
                      </button>

                      {isRecordingAudio ? (
                        <button
                          type="button"
                          onClick={stopAudioRecording}
                          className="px-3 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center gap-1 animate-pulse cursor-pointer shrink-0"
                        >
                          <Square className="w-3.5 h-3.5" />
                          <span>{recordingSec}s (Enviar Áudio)</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startAudioRecording('individual')}
                          title="Gravar Nota de Voz"
                          className="p-2.5 rounded-xl bg-black/15 hover:bg-black/25 cursor-pointer shrink-0"
                        >
                          <Mic className="w-4 h-4" />
                        </button>
                      )}

                      <textarea
                        rows={2}
                        enterKeyHint="enter"
                        value={composerText}
                        onChange={(e) => setComposerText(e.target.value)}
                        placeholder="Digite sua mensagem (Enter quebra linha)..."
                        className={`flex-1 px-3.5 py-2 rounded-2xl text-xs sm:text-sm outline-none resize-none max-h-32 ${inputBg}`}
                      />

                      <button
                        type="button"
                        disabled={sendingMsg || (!composerText.trim() && !composerImageUrl.trim())}
                        onClick={handleSendChatMessage}
                        className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {sendingMsg ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        <span className="hidden sm:inline">Enviar</span>
                      </button>
                    </div>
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
                      <div
                        className={`max-w-[85%] sm:max-w-[70%] rounded-2xl rounded-tr-xs p-3.5 shadow-xs space-y-1.5 ${
                          darkTheme ? 'bg-[#005c4b] text-[#e9edef]' : 'bg-[#d9fdd3] text-[#111b21]'
                        }`}
                      >
                        <div className="text-xs font-bold text-amber-300">{b.title}</div>
                        {b.content && (
                          <div className="text-[13px] whitespace-pre-wrap leading-snug">{b.content}</div>
                        )}
                        {b.audio_url && <audio controls src={b.audio_url} className="max-w-[260px]" />}
                        <div className="text-[10px] opacity-70 text-right">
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
                  <div
                    className={`p-3 rounded-2xl border shadow-xl space-y-2 max-h-56 overflow-y-auto ${
                      darkTheme ? 'bg-[#111b21] border-slate-700' : 'bg-white border-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-400">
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
                          className={`p-2 rounded-xl border text-left cursor-pointer ${
                            darkTheme ? 'bg-[#202c33] border-slate-700 hover:border-emerald-500' : 'bg-stone-50 border-stone-200'
                          }`}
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
                    value={grpContent}
                    onChange={(e) => setGrpContent(e.target.value)}
                    placeholder="Mensagem para todos os membros do grupo (Enter quebra linha)..."
                    className={`flex-1 px-3.5 py-2 rounded-2xl text-xs sm:text-sm outline-none resize-none ${inputBg}`}
                  />

                  <button
                    type="button"
                    disabled={sendingGrpBroadcast}
                    onClick={handleSendGroupMessage}
                    className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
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
            className="w-full max-w-md rounded-3xl bg-[#202c33] border border-slate-700 p-6 space-y-4 text-white shadow-2xl"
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
                className="w-full px-3.5 py-2 rounded-xl bg-[#111b21] border border-slate-700 text-xs outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Descrição</label>
              <textarea
                rows={2}
                value={groupFormDesc}
                onChange={(e) => setGroupFormDesc(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#111b21] border border-slate-700 text-xs outline-none"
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
                className="px-4 py-2 rounded-xl bg-slate-700 text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingGroup}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold cursor-pointer"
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
          officialImageOptions={OFFICIAL_INVITE_IMAGE_OPTIONS}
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
    </div>
  );
}
