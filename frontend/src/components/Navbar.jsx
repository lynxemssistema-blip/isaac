import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Feather, Shield, Wind, LogOut, Heart, Home, Edit3, Sparkles, LifeBuoy, Sliders, Palette, Compass, MessageCircle, BookOpen } from 'lucide-react';
import { THEMES, saveAppTheme, getCurrentTheme, MULTI_THEME_ENABLED } from '../services/themeService';
import { updateUserProfile } from '../services/api';
import { useEbookCart } from '../services/ebookCartStore';
import UserNotificationsPopover from './UserNotificationsPopover';

export default function Navbar({
  user,
  profile,
  activeTab,
  setActiveTab,
  onOpenAuth,
  onLogout,
  onOpenOnboarding,
  onOpenProfile,
  onOpenSettings,
  onOpenFeedback,
  onOpenWhatsappPlan,
  onOpenEbookStore,
  onOpenSuperAdminEbooks,
  systemSettings,
}) {
  const { cart, itemCount } = useEbookCart();
  const isSuperAdmin =
    profile?.role === 'master' ||
    user?.email === 'edsonmanoel2012@gmail.com' ||
    profile?.email === 'edsonmanoel2012@gmail.com';
  const isMasterOrAdmin = isSuperAdmin || profile?.role === 'admin';
  const [guideName, setGuideName] = useState(() => {
    return localStorage.getItem('isaac_guide_name') || localStorage.getItem('izaque_guide_name') || 'Isaac';
  });

  const [currentTheme, setCurrentTheme] = useState(() => getCurrentTheme());
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);
  const themeBtnRef = useRef(null);

  useEffect(() => {
    setAvatarImgError(false);
  }, [profile?.avatar_url]);

  useEffect(() => {
    const handleThemeEvent = (e) => {
      if (e.detail) setCurrentTheme(e.detail);
    };
    window.addEventListener('app-theme-changed', handleThemeEvent);
    return () => window.removeEventListener('app-theme-changed', handleThemeEvent);
  }, []);

  // Atualiza o nome caso mude
  useEffect(() => {
    const handleStorage = () => {
      setGuideName(localStorage.getItem('isaac_guide_name') || localStorage.getItem('izaque_guide_name') || 'Isaac');
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const getInitials = () => {
    const name = profile?.full_name || user?.user_metadata?.full_name || user?.email || 'V';
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <header className="w-full border-b border-stone-200/80 dark:border-slate-800 bg-stone-50/95 dark:bg-slate-900/95 backdrop-blur-xl transition-colors shadow-xs">
      <div className="w-full max-w-[1920px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 h-14 flex items-center justify-between gap-2 lg:gap-3">
        {/* LOGO DA PLATAFORMA */}
        <div
          onClick={() => setActiveTab('landing')}
          className="flex items-center space-x-2.5 sm:space-x-3 cursor-pointer group min-w-0 shrink-0"
        >
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl overflow-hidden border border-black/10 dark:border-white/15 shadow-sm group-hover:scale-105 transition-transform shrink-0">
            <img src="/isaac-app-icon.png" alt="Plataforma ISAAC" className="w-full h-full object-cover" />
          </div>
          <div className="min-w-0">
            <span className="text-base sm:text-lg font-serif font-medium tracking-tight text-stone-900 dark:text-stone-50 flex items-center gap-1.5 whitespace-nowrap">
              Plataforma
              <span className="hidden 2xl:inline-block text-[10px] font-sans font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/40">
                Clareza & Direção
              </span>
            </span>
            <p className="hidden xl:block text-[10px] text-stone-500 dark:text-stone-400 -mt-0.5 truncate">
              Escuta atenta e desenvolvimento pessoal
            </p>
          </div>
        </div>

        {/* NAVEGAÇÃO CENTRAL TERAPÊUTICA */}
        <nav className="hidden lg:flex items-center space-x-1 bg-stone-200/50 dark:bg-slate-800/50 p-1 xl:p-1.5 rounded-2xl border border-stone-300/50 dark:border-slate-700/50 min-w-0 overflow-x-auto no-scrollbar">
          {user && (
            <button
              onClick={() => setActiveTab('chat')}
              className={`px-2.5 xl:px-3.5 py-1.5 rounded-xl text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              <Wind className="w-3.5 h-3.5 shrink-0" />
              <span>Sessão com {guideName}</span>
            </button>
          )}

          {user && (isSuperAdmin || systemSettings?.show_creative_troubles !== false) && (
            <button
              onClick={() => setActiveTab('incomodo')}
              className={`px-2.5 xl:px-3.5 py-1.5 rounded-xl text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'incomodo'
                  ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span>Incômodo Criativo</span>
            </button>
          )}

          {onOpenWhatsappPlan && (
            <button
              type="button"
              onClick={onOpenWhatsappPlan}
              className="px-2.5 xl:px-3.5 py-1.5 rounded-xl text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap shrink-0 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Planos &amp; WhatsApp</span>
            </button>
          )}

          {isSuperAdmin && onOpenSuperAdminEbooks && (
            <button
              type="button"
              onClick={onOpenSuperAdminEbooks}
              className="px-2.5 xl:px-3.5 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 cursor-pointer"
              title="Acessar página exclusiva do Superadmin dos eBooks (/ebooks)"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Acervo eBooks</span>
            </button>
          )}

          {isMasterOrAdmin && (
            <button
              onClick={() => setActiveTab('admin')}
              className={`px-2.5 xl:px-3.5 py-1.5 rounded-xl text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'admin'
                  ? 'bg-amber-600 text-white font-medium shadow-sm'
                  : 'text-amber-700 dark:text-amber-400 hover:text-amber-800'
              }`}
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>Super Admin</span>
            </button>
          )}

        </nav>

        {/* ÁREA DO USUÁRIO OU ENTRADA */}
        <div className="flex items-center space-x-1 sm:space-x-2 shrink-0">
          {/* SELETOR RÁPIDO DE TEMA VISUAL (DESATIVADO TEMPORARIAMENTE ENQUANTO MULTI_THEME_ENABLED === false) */}
          {MULTI_THEME_ENABLED && (isSuperAdmin || (systemSettings ? systemSettings.show_theme_selector !== false : true)) && (
            <div className="relative">
              <button
                ref={themeBtnRef}
                type="button"
                onClick={() => setIsThemeMenuOpen((prev) => !prev)}
                title={`Mudar Estilo Visual (Atual: ${THEMES.find((t) => t.id === currentTheme)?.name || 'Esmeralda'})`}
                className={`p-1.5 sm:p-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
                  isThemeMenuOpen
                    ? 'bg-teal-700/15 text-teal-800 dark:text-teal-300 ring-1 ring-teal-500/40'
                    : 'text-stone-500 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-stone-200/60 dark:hover:bg-slate-800'
                }`}
              >
                <Palette className="w-4 h-4" />
                <span className="hidden 2xl:inline text-xs font-serif">
                  {THEMES.find((t) => t.id === currentTheme)?.name.split(' ')[1] || 'Tema'}
                </span>
              </button>

              {isThemeMenuOpen && typeof document !== 'undefined' && createPortal(
                <>
                  <div
                    className="fixed inset-0 z-[90] bg-stone-950/20 sm:bg-transparent"
                    onClick={() => setIsThemeMenuOpen(false)}
                  />
                  <div
                    style={
                      window.innerWidth < 640
                        ? {
                            position: 'fixed',
                            top: 'calc(max(0.5rem, env(safe-area-inset-top, 0px)) + 3.75rem)',
                            left: '0.75rem',
                            right: '0.75rem',
                          }
                        : {
                            position: 'fixed',
                            top: `${Math.max(60, (themeBtnRef.current?.getBoundingClientRect().bottom || 56) + 8)}px`,
                            left: `${Math.max(12, Math.min(window.innerWidth - 252, (themeBtnRef.current?.getBoundingClientRect().right || 260) - 240))}px`,
                            width: '240px',
                          }
                    }
                    className="p-2 rounded-2xl bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 shadow-2xl z-[95] space-y-1 text-stone-800 dark:text-stone-100"
                  >
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                      Estilos Visuais
                    </div>
                    {THEMES.map((t) => {
                      const isSelected = currentTheme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            saveAppTheme(t.id);
                            setCurrentTheme(t.id);
                            setIsThemeMenuOpen(false);
                            if (user?.id) {
                              updateUserProfile(user.id, {
                                preferences: {
                                  ...(profile?.preferences || {}),
                                  app_theme: t.id,
                                },
                              }).catch(() => {});
                            }
                          }}
                          className={`w-full px-2.5 py-2 rounded-xl text-left text-xs transition flex items-center justify-between gap-2 cursor-pointer ${
                            isSelected
                              ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 font-semibold'
                              : 'hover:bg-stone-100 dark:hover:bg-slate-700/60 text-stone-700 dark:text-stone-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-base shrink-0">{t.previewIcon}</span>
                            <div className="min-w-0 truncate">
                              <span className="block truncate text-xs">{t.name}</span>
                              <span className="block truncate text-[10px] text-stone-400 font-normal">
                                {t.tagline}
                              </span>
                            </div>
                          </div>
                          <div
                            className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/50 shadow-xs"
                            style={{ backgroundColor: t.accent }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </>,
                document.body
              )}
            </div>
          )}

          {user ? (
            <div className="flex items-center space-x-1 sm:space-x-2">
              {/* Notificações & Mural de Comunicados (Áudio e Texto) */}
              <UserNotificationsPopover user={user} />

              {/* Botão de Suporte Oficial Lynx (Sugestões & Reclamações) */}
              <button
                type="button"
                onClick={onOpenFeedback}
                title="Suporte Oficial Lynx (Sugestões ou Reclamações)"
                aria-label="Suporte Oficial Lynx"
                className="p-1.5 sm:p-2 text-stone-500 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-stone-200/60 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
              >
                <LifeBuoy className="w-4 h-4" />
              </button>

              {/* Botão de Perfil com Avatar */}
              <button
                type="button"
                onClick={onOpenProfile}
                title="Visualizar e editar seu perfil"
                aria-label="Meu Perfil"
                className="flex items-center gap-2 p-1 sm:px-2.5 sm:py-1 rounded-2xl hover:bg-stone-200/60 dark:hover:bg-slate-800 transition text-left"
              >
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-teal-700/10 dark:bg-teal-500/20 border border-teal-700/20 dark:border-teal-500/30 overflow-hidden flex items-center justify-center text-teal-800 dark:text-teal-300 font-serif text-xs font-semibold shrink-0">
                  {profile?.avatar_url && !avatarImgError ? (
                    <img
                      src={profile.avatar_url}
                      alt="Avatar"
                      onError={() => setAvatarImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{getInitials()}</span>
                  )}
                </div>

                <div className="hidden xl:flex flex-col text-left">
                  <span className="text-xs font-medium text-stone-800 dark:text-stone-200 truncate max-w-[120px]">
                    {profile?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0]}
                  </span>
                  <span className="text-[10px] text-teal-700 dark:text-teal-400">
                    Meu Perfil
                  </span>
                </div>
              </button>

              {onOpenOnboarding && (
                <button
                  type="button"
                  onClick={onOpenOnboarding}
                  title="Alterar o nome do seu Guia"
                  aria-label="Preferências e nome do Guia"
                  className="hidden sm:inline-flex p-2 text-stone-500 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-stone-200/60 dark:hover:bg-slate-800 rounded-xl transition"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              )}

              <button
                onClick={onLogout}
                title="Sair com segurança"
                aria-label="Sair com segurança"
                className="p-1.5 sm:p-2 text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-stone-200/60 dark:hover:bg-slate-800 rounded-xl transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={onOpenAuth}
                className="px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-2xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-medium tracking-wide shadow-md shadow-teal-700/20 transition flex items-center gap-1.5 shrink-0"
              >
                <Heart className="w-3.5 h-3.5" />
                <span>Acessar Plataforma</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
