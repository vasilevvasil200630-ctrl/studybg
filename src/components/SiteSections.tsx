import React, { useState, useSyncExternalStore } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { SITE_SECTIONS, siteTargetKey, type SiteSection, type SiteTarget } from '../lib/siteSections';

interface SiteSectionsProps {
  onOpen: (to: SiteTarget) => void;
  /** Брой до името на раздела, напр. { 'tab:catalog': 1806 } */
  counts?: Record<string, number>;
  /** Къде е ученикът сега — отбелязва се в менюто */
  currentKey?: string;
  /** 'page' = на компютър групите стоят отляво, а разделите им — отдясно; 'menu' = винаги един под друг */
  layout: 'page' | 'menu';
}

const DESKTOP = '(min-width: 1024px)';
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(DESKTOP);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
const useIsDesktop = () => useSyncExternalStore(subscribe, () => window.matchMedia(DESKTOP).matches, () => false);

/** Шестте групи на сайта: натискаш група и виждаш само нейните раздели */
export const SiteSections: React.FC<SiteSectionsProps> = ({ onOpen, counts = {}, currentKey, layout }) => {
  const isDesktop = useIsDesktop();
  const split = layout === 'page' && isDesktop;
  const [openId, setOpenId] = useState<SiteSection['id'] | null>(
    () => (layout === 'menu' && SITE_SECTIONS.find((s) => s.links.some((l) => siteTargetKey(l.to) === currentKey))?.id) || null
  );
  const shownId = openId ?? (split ? SITE_SECTIONS[0].id : null);
  const Heading = layout === 'page' ? 'h3' : 'div';

  return (
    <div
      className={
        layout === 'page'
          ? 'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid lg:min-h-[432px] lg:grid-cols-[340px_1fr] lg:grid-rows-[repeat(6,minmax(0,1fr))]'
          : 'divide-y divide-slate-100'
      }
    >
      {SITE_SECTIONS.map((section, index) => {
        const open = shownId === section.id;
        const amber = section.id === 'culture';
        const Icon = section.icon;
        const panelId = `${layout}-section-${section.id}`;
        return (
          <React.Fragment key={section.id}>
            <Heading
              className={layout === 'page' ? `border-slate-100 lg:col-start-1 lg:border-r ${index > 0 ? 'border-t' : ''}` : ''}
              style={split ? { gridRow: index + 1 } : undefined}
            >
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpenId(open && !split ? null : section.id)}
                className={`flex h-full w-full cursor-pointer items-center gap-3.5 text-left transition-colors ${
                  layout === 'page' ? 'min-h-[72px] px-4 py-3 sm:px-5' : 'min-h-14 px-2 py-2'
                } ${open ? (amber ? 'bg-amber-50/70' : 'bg-blue-50') : 'hover:bg-slate-50'}`}
              >
                <Icon className={`h-6 w-6 shrink-0 stroke-[1.75] ${amber ? 'text-amber-700' : 'text-brand-sapphire'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-bold leading-snug text-slate-900">{section.title}</span>
                  <span className="block text-sm font-normal leading-snug text-slate-600">{section.hint}</span>
                </span>
                {split ? (
                  <ChevronRight className={`h-5 w-5 shrink-0 ${open ? 'text-slate-700' : 'text-slate-400'}`} aria-hidden="true" />
                ) : (
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                )}
              </button>
            </Heading>

            <ul
              id={panelId}
              hidden={!open}
              className={
                layout === 'page'
                  ? `grid-cols-1 content-start gap-1 px-2 pb-3 pt-1 sm:grid-cols-2 sm:px-3 lg:col-start-2 lg:row-start-1 lg:row-end-7 lg:gap-2 lg:p-6 ${open ? 'grid' : ''}`
                  : `pb-2 ${open ? 'block' : ''}`
              }
            >
              {section.links.map((link) => {
                const key = siteTargetKey(link.to);
                const LinkIcon = link.icon;
                const current = key === currentKey;
                const count = counts[key] ?? 0;
                return (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => onOpen(link.to)}
                      aria-current={current ? 'page' : undefined}
                      className={`flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        layout === 'page' ? 'min-h-14 lg:p-4' : 'min-h-12 items-center'
                      } ${current ? (amber ? 'bg-amber-50' : 'bg-brand-sapphire-soft') : amber ? 'hover:bg-amber-50/70' : 'hover:bg-blue-50'}`}
                    >
                      <LinkIcon
                        className={`mt-0.5 h-[18px] w-[18px] shrink-0 ${amber ? 'text-amber-700' : 'text-brand-sapphire'}`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2 text-[15px] font-semibold leading-snug text-slate-900">
                          {link.label}
                          {count > 0 && <span className="text-xs font-semibold tabular-nums text-slate-500">{count}</span>}
                        </span>
                        {layout === 'page' && <span className="mt-0.5 block text-sm leading-snug text-slate-600">{link.hint}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </React.Fragment>
        );
      })}
    </div>
  );
};
