import React from 'react';
import { BrandLogo } from './BrandLogo';
import { Cookie, ShieldCheck, ArrowUpRight } from 'lucide-react';
import type { AppNavTab } from './Navbar';
import type { CultureSubTab } from './CultureHero';
import type { LegalPolicyTab } from './LegalPoliciesModal';

interface FooterProps {
  onNavigateTab: (tab: AppNavTab) => void;
  onSelectCultureTab?: (tab: CultureSubTab) => void;
  onSelectPortalMode?: (mode: 'study' | 'culture') => void;
  onOpenPolicyModal?: (tab: LegalPolicyTab) => void;
  onOpenCookieSettings?: () => void;
}

const MAIN_LINKS: { tab: AppNavTab; label: string }[] = [
  { tab: 'catalog', label: 'Всички уроци' },
  { tab: 'simulator', label: 'Изпитен симулатор' },
  { tab: 'program', label: 'Моята програма' },
  { tab: 'planner', label: 'Моят план' }
];

export const Footer: React.FC<FooterProps> = ({
  onNavigateTab,
  onSelectCultureTab,
  onSelectPortalMode,
  onOpenPolicyModal,
  onOpenCookieSettings
}) => {
  const handleOpenStudyTab = (tab: AppNavTab) => {
    onSelectPortalMode?.('study');
    onNavigateTab(tab);
    const el = document.getElementById('workspace');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <footer className="border-t border-slate-200 bg-slate-50 pt-10 pb-10 text-slate-700">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Всички раздели са в менюто и на началната страница — тук са само главните входове */}
        <div className="flex flex-col gap-6 pb-8 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-sm space-y-3">
            <BrandLogo />
            <p className="text-sm leading-relaxed text-slate-600">
              Безплатна учебна платформа по програмите на МОН за 8.–12. клас: уроци, тестове и подготовка за ДЗИ и ДИППК.
            </p>
          </div>
          <ul className="grid grid-cols-2 gap-x-8 text-sm font-semibold text-slate-700 sm:grid-cols-3">
            {MAIN_LINKS.map(({ tab, label }) => (
              <li key={tab}>
                <button type="button" onClick={() => handleOpenStudyTab(tab)} className="min-h-11 cursor-pointer text-left hover:text-brand-sapphire">
                  {label}
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={() => onSelectCultureTab?.('mysteries')} className="min-h-11 cursor-pointer text-left hover:text-amber-800">
                Обща култура
              </button>
            </li>
            <li>
              <a href="https://maturaplus.eu" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 hover:text-emerald-700">
                МатураПлюс (7. клас)
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </li>
          </ul>
        </div>

        {/* Legal Policies & Cookie Settings Strip */}
        <div className="pt-6 pb-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
            <button
              onClick={() => onOpenPolicyModal?.('privacy')}
              className="hover:text-blue-600 transition-colors font-medium"
            >
              Политика за поверителност (GDPR)
            </button>
            <span>•</span>
            <button
              onClick={() => onOpenPolicyModal?.('ai_act')}
              className="hover:text-blue-600 transition-colors font-medium"
            >
              Прозрачност за ИИ (EU AI Act)
            </button>
            <span>•</span>
            <button
              onClick={() => onOpenPolicyModal?.('accessibility')}
              className="hover:text-emerald-600 transition-colors font-medium"
            >
              Достъпност (EAA / WCAG)
            </button>
            <span>•</span>
            <button
              onClick={() => onOpenPolicyModal?.('cookies')}
              className="hover:text-blue-600 transition-colors font-medium"
            >
              Политика за бисквитките
            </button>
            <span>•</span>
            <button
              onClick={() => onOpenPolicyModal?.('terms')}
              className="hover:text-blue-600 transition-colors font-medium"
            >
              Условия & DSA
            </button>
            <span>•</span>
            <button
              onClick={() => onOpenCookieSettings?.()}
              className="text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1"
            >
              <Cookie className="w-3.5 h-3.5" aria-hidden="true" />
              Настройки на бисквитките
            </button>
            <span>•</span>
            <button
              onClick={() => window.dispatchEvent(new CustomEvent('studybg:open-feedback'))}
              className="text-emerald-700 hover:text-emerald-900 font-semibold"
            >
              Обратна връзка & Мнение
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Съобразено с регламентите на ЕС (GDPR • EU AI Act • EAA • DSA)</span>
          </div>
        </div>

        {/* Bottom Bar: Copyright & Compliance */}
        <div className="pt-4 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-600">
          <div className="flex items-center gap-2 text-slate-700 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Съобразено с държавните образователни изисквания на МОН (8.–12. клас)</span>
          </div>
          <div className="flex items-center gap-3 text-slate-500 text-[11px]">
            <span>© {new Date().getFullYear()} StudyBG. Всички права запазени.</span>
          </div>
        </div>

      </div>
    </footer>
  );
};
