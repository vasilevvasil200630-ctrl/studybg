import React, { useState, useRef, useEffect } from 'react';
import { Camera, BookMarked, Clock, Compass, Menu, X, ArrowUpRight, Home, Search, ChevronDown, Layers, Flame } from 'lucide-react';
import { errorBankService } from '../services/errorBankService';
import { BrandLogo } from './BrandLogo';
import { SiteSections } from './SiteSections';
import { SITE_SECTIONS, siteTargetKey, type SiteTarget } from '../lib/siteSections';
import { authService, getCachedGoogleProfile, getCloudSyncLiveStatus, AUTH_SYNC_EVENT, type GoogleUserProfile } from '../services/authService';
import { studyProgressService, computeUserXpAndLevel, LOCAL_DATA_MUTATED_EVENT } from '../services/studyProgressService';

const NavbarGoogleIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.275c0-.85-.075-1.665-.215-2.45H12v4.635h6.445c-.28 1.495-1.125 2.765-2.395 3.615v3.005h3.875c2.265-2.085 3.565-5.16 3.565-8.805z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.955-1.075 7.94-2.91l-3.875-3.005c-1.075.72-2.45 1.145-4.065 1.145-3.125 0-5.775-2.11-6.72-4.945H1.275v3.1C3.25 21.305 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.285c-.24-.72-.375-1.49-.375-2.285s.135-1.565.375-2.285v-3.1H1.275C.465 8.23 0 10.065 0 12s.465 3.77 1.275 5.385l4.005-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.605 4.585 1.795l3.44-3.44C17.95 1.19 15.235 0 12 0 7.31 0 3.25 2.695 1.275 6.615l4.005 3.1C6.225 6.88 8.875 4.77 12 4.77z"
    />
  </svg>
);
import type { CultureSubTab } from './CultureHero';

export type AppNavTab =
  | 'home'
  | 'planner'
  | 'program'
  | 'scan'
  | 'audit'
  | 'summary'
  | 'cases'
  | 'flashcards'
  | 'quiz'
  | 'simulator'
  | 'errorbank'
  | 'timeline'
  | 'generator'
  | 'catalog'
  | 'knowledge'
  | 'calculator'
  | 'grammar'
  | 'moduletwo'
  | 'literature'
  | 'mathlab'
  | 'sciencelab'
  | 'oralexam'
  | 'atlas'
  | 'english'
  | 'civics'
  | 'practice'
  | 'blitz'
  | 'specialties';

interface NavbarProps {
  portalMode: 'study' | 'culture';
  onSelectPortalMode: (mode: 'study' | 'culture') => void;
  activeTab: AppNavTab;
  setActiveTab: (tab: AppNavTab) => void;
  activeCultureTab: CultureSubTab;
  onSelectCultureTab: (tab: CultureSubTab) => void;
  onOpenScan: () => void;
  onScrollToCatalog: () => void;
  onOpenFormulaModal: () => void;
  onOpenQuickSearch?: () => void;
  onOpenAuthModal?: () => void;
  totalLessonsCount?: number;
  /** 'app' = вътрешен екран със странично меню: без централни линкове, с бутон за менюто */
  variant?: 'site' | 'app';
  onOpenSidebar?: () => void;
  /** Името на текущия раздел — показва се вляво в режим 'app' */
  pageLabel?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  portalMode,
  onSelectPortalMode,
  activeTab,
  setActiveTab,
  activeCultureTab,
  onSelectCultureTab,
  onOpenScan,
  onScrollToCatalog,
  onOpenFormulaModal,
  onOpenQuickSearch,
  onOpenAuthModal,
  totalLessonsCount = 108,
  variant = 'site',
  onOpenSidebar,
  pageLabel
}) => {
  const isApp = variant === 'app';
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLabsDropdownOpen, setIsLabsDropdownOpen] = useState(false);
  const [userProfile, setUserProfile] = useState<GoogleUserProfile | null>(() => getCachedGoogleProfile());
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [navProgress, setNavProgress] = useState(() => studyProgressService.getProgress());
  const [syncLiveStatus, setSyncLiveStatus] = useState(() => getCloudSyncLiveStatus());

  useEffect(() => {
    const unsubscribe = authService.subscribeToAuthChanges((profile) => {
      setUserProfile(profile);
      setAvatarLoadError(false);
      setNavProgress(studyProgressService.getProgress());
      setSyncLiveStatus(getCloudSyncLiveStatus());
    });
    const onLocalOrAuthChange = () => {
      setNavProgress(studyProgressService.getProgress());
      setSyncLiveStatus(getCloudSyncLiveStatus());
    };
    window.addEventListener(LOCAL_DATA_MUTATED_EVENT, onLocalOrAuthChange);
    window.addEventListener(AUTH_SYNC_EVENT, onLocalOrAuthChange);
    return () => {
      unsubscribe();
      window.removeEventListener(LOCAL_DATA_MUTATED_EVENT, onLocalOrAuthChange);
      window.removeEventListener(AUTH_SYNC_EVENT, onLocalOrAuthChange);
    };
  }, []);

  const isGoogleUser = Boolean(userProfile && !userProfile.isAnonymous);
  const userFirstName = userProfile?.fullName?.split(/\s+/)[0] || 'Профил';
  const navLevelInfo = computeUserXpAndLevel(navProgress);
  const navDailyStreak = navProgress.currentDailyStreak ?? 1;
  const labsDropdownRef = useRef<HTMLDivElement>(null);
  const unresolvedErrorCount = errorBankService.getUnresolvedCount();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (labsDropdownRef.current && !labsDropdownRef.current.contains(event.target as Node)) {
        setIsLabsDropdownOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsLabsDropdownOpen(false);
      setIsMobileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleStudyNavClick = (tab: AppNavTab) => {
    if (tab === 'catalog') {
      onScrollToCatalog();
    } else {
      setActiveTab(tab);
    }
    if (portalMode !== 'study') {
      onSelectPortalMode('study');
    }
    setIsLabsDropdownOpen(false);
    setIsMobileMenuOpen(false);
  };

  const handleCultureNavClick = (subTab: CultureSubTab) => {
    onSelectCultureTab(subTab);
    if (portalMode !== 'culture') {
      onSelectPortalMode('culture');
    }
    setIsLabsDropdownOpen(false);
    setIsMobileMenuOpen(false);
  };

  const handleOpenTarget = (to: SiteTarget) => {
    if (to.kind === 'tab') {
      handleStudyNavClick(to.tab);
      return;
    }
    if (to.kind === 'culture') {
      handleCultureNavClick(to.subTab);
      return;
    }
    setIsLabsDropdownOpen(false);
    setIsMobileMenuOpen(false);
    if (to.action === 'scan') onOpenScan();
    else onOpenFormulaModal();
  };

  const currentKey = portalMode === 'culture' ? `culture:${activeCultureTab}` : `tab:${activeTab}`;

  return (
    <header data-print-hide className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className={isApp ? 'px-4 sm:px-6' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'}>
        
        {/* Main Platform Command Row — every group uses shrink-0 so items never overlap or collide */}
        <div className="flex items-center justify-between h-16 gap-2">
          
          {/* Left: Brand Identity */}
          <div className={`flex items-center gap-2 min-w-0 ${isApp ? 'flex-1' : 'shrink-0'}`}>
            {isApp && (
              <button
                type="button"
                onClick={onOpenSidebar}
                className="lg:hidden -ml-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 active:bg-slate-200 transition-colors"
                aria-label="Отвори менюто"
                aria-controls="app-sidebar"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <a
              href="/"
              aria-label="StudyBG — начална страница"
              className={`items-center shrink-0 rounded-lg ${isApp ? 'flex lg:hidden' : 'flex'}`}
              onClick={(e) => {
                e.preventDefault();
                handleStudyNavClick('home');
              }}
            >
              <BrandLogo />
            </a>
            {isApp && pageLabel && (
              <p className="hidden lg:block truncate text-sm text-slate-500">
                Учебна академия <span className="mx-1 text-slate-300">/</span>
                <span className="font-semibold text-slate-900">{pageLabel}</span>
              </p>
            )}

          </div>

          {/* Center: Core Interactive Platform Navigation (shrink-0 prevents flex compression overlap) */}
          <nav className={`${isApp ? 'hidden' : 'hidden lg:flex'} items-center gap-0.5 shrink-0`}>
            <button aria-current={portalMode === 'study' && activeTab === 'home' ? 'page' : undefined}
              onClick={() => handleStudyNavClick('home')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                portalMode === 'study' && activeTab === 'home'
                  ? 'bg-brand-sapphire-soft text-brand-sapphire'
                  : 'text-slate-600 hover:text-brand-sapphire hover:bg-slate-50'
              }`}
            >
              <Home className="w-3.5 h-3.5 shrink-0 opacity-80" />
              <span>Начало</span>
            </button>

            <button aria-current={portalMode === 'study' && activeTab === 'catalog' ? 'page' : undefined}
              onClick={() => handleStudyNavClick('catalog')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                portalMode === 'study' && activeTab === 'catalog'
                  ? 'bg-brand-sapphire-soft text-brand-sapphire'
                  : 'text-slate-600 hover:text-brand-sapphire hover:bg-slate-50'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5 shrink-0 opacity-80" />
              <span>Уроци ({totalLessonsCount})</span>
            </button>

            <button aria-current={portalMode === 'study' && activeTab === 'simulator' ? 'page' : undefined}
              onClick={() => handleStudyNavClick('simulator')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                portalMode === 'study' && activeTab === 'simulator'
                  ? 'bg-brand-sapphire-soft text-brand-sapphire'
                  : 'text-slate-600 hover:text-brand-sapphire hover:bg-slate-50'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0 opacity-80" />
              <span>Изпитен симулатор</span>
            </button>

            {/* Всички раздели, в същите шест групи като на началната страница */}
            <div ref={labsDropdownRef}>
              <button
                type="button"
                aria-expanded={isLabsDropdownOpen}
                aria-controls="all-sections-menu"
                onClick={() => setIsLabsDropdownOpen(!isLabsDropdownOpen)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isLabsDropdownOpen
                    ? 'bg-brand-sapphire-soft text-brand-sapphire'
                    : 'text-slate-600 hover:text-brand-sapphire hover:bg-slate-50'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span>Всички раздели</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform shrink-0 ${isLabsDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {isLabsDropdownOpen && (
                <div
                  id="all-sections-menu"
                  className="absolute inset-x-4 top-full z-50 mx-auto mt-2 max-h-[calc(100dvh-5rem)] max-w-5xl columns-3 gap-8 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-900/10"
                >
                  {SITE_SECTIONS.map((section) => (
                    <div key={section.id} className="mb-6 break-inside-avoid">
                      <p className="mb-1.5 px-2 text-sm font-bold text-slate-900">{section.title}</p>
                      <ul>
                        {section.links.map((link) => {
                          const key = siteTargetKey(link.to);
                          const LinkIcon = link.icon;
                          const amber = section.id === 'culture';
                          return (
                            <li key={key}>
                              <button
                                type="button"
                                onClick={() => handleOpenTarget(link.to)}
                                aria-current={key === currentKey ? 'page' : undefined}
                                className={`flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 text-left text-sm font-medium transition-colors ${
                                  key === currentKey
                                    ? amber ? 'bg-amber-50 text-amber-800' : 'bg-brand-sapphire-soft text-brand-sapphire'
                                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                                }`}
                              >
                                <LinkIcon className={`h-4 w-4 shrink-0 ${amber ? 'text-amber-700' : 'text-slate-500'}`} aria-hidden="true" />
                                {link.label}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button aria-pressed={portalMode === 'culture'}
              onClick={() => handleCultureNavClick('mysteries')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                portalMode === 'culture'
                  ? 'bg-amber-50 text-amber-800'
                  : 'text-slate-600 hover:text-brand-sapphire hover:bg-slate-50'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0 opacity-80" />
              <span>Мистерии</span>
            </button>
          </nav>

          {/* Right Action Bar: Compact Tools + Prominent Google Account Button */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Global Quick Search Button */}
            {onOpenQuickSearch && (
              <button
                onClick={onOpenQuickSearch}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                title="Бързо търсене на урок или тема (Ctrl+K)"
              >
                <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className={isApp ? 'hidden md:inline' : 'hidden xl:inline'}>Търси урок</span>
                <kbd className="hidden xl:inline rounded border border-slate-200 bg-slate-50 px-1 text-[10px] font-medium text-slate-500">Ctrl K</kbd>
              </button>
            )}

            {/* SmartScan OCR Button */}
            <button
              onClick={onOpenScan}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              title="Сканирай своя тетрадка с камера или качи PDF" aria-label="Сканирай тетрадка"
            >
              <Camera className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="lg:hidden 2xl:inline">Сканирай</span>
            </button>

            {isApp && (
              <div className="hidden md:flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/80 shrink-0">
                <span className="px-2.5 py-1 rounded-md bg-white text-brand-sapphire shadow-xs text-xs font-semibold">Академия</span>
                <button
                  type="button"
                  onClick={() => handleCultureNavClick('mysteries')}
                  className="px-2.5 py-1 rounded-md text-xs font-semibold text-slate-600 hover:text-amber-800 transition-colors cursor-pointer"
                  title="Обща култура и мистерии"
                >
                  Мистерии
                </button>
              </div>
            )}

            {/* PROMINENT Google Account / Cloud Profile Button */}
            {onOpenAuthModal && (
              <button
                type="button"
                onClick={onOpenAuthModal}
                aria-label={isGoogleUser ? `Профил на ${userProfile?.fullName}` : 'Вход с Google акаунт'}
                title={
                  isGoogleUser
                    ? `${userProfile?.fullName} • Облачната синхронизация е активна (GDPR защитен профил)`
                    : 'Вход с Google акаунт за автоматична облачна синхронизация, XP нива и значки'
                }
                className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-sm ${
                  isGoogleUser
                    ? 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-200'
                    : 'bg-brand-sapphire hover:bg-brand-sapphire-light text-white border border-brand-sapphire'
                }`}
              >
                {isGoogleUser && userProfile?.avatarUrl && !avatarLoadError ? (
                  <img
                    src={userProfile.avatarUrl}
                    alt=""
                    width={22}
                    height={22}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarLoadError(true)}
                    className="w-5.5 h-5.5 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-white border border-slate-200 flex items-center justify-center shrink-0 shadow-2xs">
                    <NavbarGoogleIcon className="w-3.5 h-3.5" />
                  </span>
                )}
                <span className="max-w-[110px] truncate">
                  {isGoogleUser ? (
                    userFirstName
                  ) : (
                    <>
                      <span className="sm:hidden">Вход</span>
                      <span className="hidden sm:inline lg:hidden 2xl:inline">Вход с Google</span>
                      <span className="hidden lg:inline 2xl:hidden">Вход</span>
                    </>
                  )}
                </span>
                {isGoogleUser && (
                  <span className="hidden xl:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums bg-amber-50 text-amber-800">
                    <Flame className="w-3 h-3 shrink-0 text-amber-600" aria-hidden="true" />
                    {navDailyStreak}д • Н.{navLevelInfo.level}
                  </span>
                )}
                {isGoogleUser && (
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      syncLiveStatus === 'syncing'
                        ? 'bg-amber-500 animate-ping'
                        : 'bg-emerald-500'
                    }`}
                  />
                )}
              </button>
            )}

            {/* Mobile Navigation Drawer Toggle */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className={`${isApp ? 'hidden' : 'lg:hidden inline-flex'} min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 active:bg-slate-200 transition-colors shrink-0`}
              aria-label={isMobileMenuOpen ? 'Затвори менюто' : 'Отвори менюто'}
              aria-expanded={isMobileMenuOpen}
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

        </div>

        {/* Mobile Dropdown Navigation Drawer (Full Platform Access on Every Screen) */}
        {!isApp && isMobileMenuOpen && (
          <div className="lg:hidden py-4 border-t border-slate-200 space-y-4 bg-white px-1 max-h-[82vh] overflow-y-auto">
            
            {/* Google Account Banner in Mobile Drawer */}
            {onOpenAuthModal && (
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenAuthModal();
                }}
                className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-semibold text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isGoogleUser && userProfile?.avatarUrl && !avatarLoadError ? (
                    <img
                      src={userProfile.avatarUrl}
                      alt=""
                      width={28}
                      height={28}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarLoadError(true)}
                      className="w-7 h-7 rounded-full object-cover border border-blue-300 shrink-0"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                      <NavbarGoogleIcon className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">
                      {isGoogleUser
                        ? `${userProfile?.fullName} (Google Профил)`
                        : 'Вход с Google Акаунт'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {isGoogleUser
                        ? `${userProfile?.email || 'Облачен профил'} • Ниво ${navLevelInfo.level} (${navLevelInfo.totalXp} XP) • серия ${navDailyStreak} дни`
                        : `Ниво ${navLevelInfo.level} (${navLevelInfo.totalXp} XP) • серия ${navDailyStreak} дни — запази в облака`}
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-brand-sapphire text-white text-[11px] font-bold shrink-0">
                  {isGoogleUser ? 'Профил' : 'Влез'}
                </span>
              </button>
            )}

            <nav aria-label="Всички раздели">
              <button
                type="button"
                onClick={() => handleStudyNavClick('home')}
                aria-current={currentKey === 'tab:home' ? 'page' : undefined}
                className="flex min-h-14 w-full items-center gap-3.5 border-b border-slate-100 px-2 text-left text-base font-bold text-slate-900"
              >
                <Home className="h-6 w-6 shrink-0 stroke-[1.75] text-brand-sapphire" aria-hidden="true" />
                Начална страница
              </button>
              <SiteSections
                layout="menu"
                currentKey={currentKey}
                onOpen={handleOpenTarget}
                counts={{ 'tab:catalog': totalLessonsCount, 'tab:errorbank': unresolvedErrorCount }}
              />
            </nav>

            <a
              href="https://maturaplus.eu"
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center justify-between border-t border-slate-200 px-2 pt-3 text-sm font-semibold text-slate-700"
            >
              <span>7. клас? Отвори МатураПлюс</span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            </a>
          </div>
        )}

      </div>
    </header>
  );
};
