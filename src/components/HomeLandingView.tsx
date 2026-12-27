import React, { useState } from 'react';
import { ArrowUpRight, BookOpen, Clock, Play } from 'lucide-react';
import type { LessonCard, LessonMeta } from '../types';
import type { AppNavTab } from './Navbar';
import type { CultureSubTab } from './CultureHero';
import { HomeSearch } from './HomeSearch';
import { SiteSections } from './SiteSections';
import type { SiteTarget } from '../lib/siteSections';
import { readLastLesson } from '../lib/lastLesson';
import { errorBankService } from '../services/errorBankService';
import { TOTAL_CURRICULUM_LESSONS_COUNT } from '../data/curriculumDatabase';

interface HomeLandingViewProps {
  lessons: LessonCard[];
  onSelectLesson?: (lesson: LessonMeta, targetTab?: AppNavTab) => void;
  onOpenLessonId?: (lessonId: string, targetTab?: AppNavTab) => void;
  onNavigateTab: (tab: AppNavTab) => void;
  onNavigateCultureTab?: (tab: CultureSubTab) => void;
  onOpenTarget: (to: SiteTarget) => void;
  onRequestFullCurriculum?: () => void;
}

const PRIMARY =
  'inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-lg bg-brand-sapphire px-4 text-base font-bold text-white shadow-sm transition hover:bg-brand-sapphire-dark active:scale-[0.98] cursor-pointer';
const SECONDARY =
  'inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-base font-semibold text-slate-800 transition hover:bg-slate-50 active:scale-[0.98] cursor-pointer';

/**
 * Началната страница: картина, едно изречение, търсачка и два бутона.
 * Всички останали раздели са подредени в шест групи отдолу (SiteSections).
 */
export const HomeLandingView: React.FC<HomeLandingViewProps> = ({
  lessons,
  onSelectLesson,
  onOpenLessonId,
  onNavigateTab,
  onNavigateCultureTab,
  onOpenTarget,
  onRequestFullCurriculum
}) => {
  const totalLessonsCount = Math.max(lessons.length, TOTAL_CURRICULUM_LESSONS_COUNT);
  const [lastLesson] = useState(readLastLesson);

  return (
    <div>
      <section className="lg:bg-gradient-to-b lg:from-blue-200 lg:to-blue-50">
        <div className="mx-auto grid max-w-7xl grid-cols-1 lg:grid-cols-[minmax(0,1fr)_460px] lg:gap-10 xl:grid-cols-[minmax(0,1fr)_560px] lg:px-8">
          <div className="h-[264px] overflow-hidden bg-gradient-to-b from-blue-200 to-blue-50 sm:h-[340px] lg:order-2 lg:h-[440px] lg:self-end lg:bg-none xl:h-[560px]">
            <img
              src="/owl-globe.svg"
              alt="Бухал с академична шапка, кацнал върху глобус; България е отбелязана със златен знак"
              width={600}
              height={600}
              fetchPriority="high"
              className="mx-auto h-auto w-full max-w-[420px] pt-3 sm:max-w-[520px] lg:max-w-none lg:pt-6"
            />
          </div>

          <div className="min-w-0 px-4 pb-10 pt-6 sm:px-6 sm:text-center lg:self-center lg:px-0 lg:py-10 lg:text-left">
            <h1 className="mx-auto max-w-[17ch] text-[32px] font-bold leading-[1.12] tracking-tight text-slate-900 text-balance sm:max-w-[20ch] sm:text-5xl lg:mx-0 lg:text-[42px] xl:text-[54px]">
              Учи за <span className="text-brand-sapphire">матурата</span> и за всеки час от 8. до 12. клас
            </h1>
            <p className="mx-auto mt-4 max-w-[46ch] text-base leading-relaxed text-slate-700 sm:text-lg lg:mx-0">
              <span className="tabular-nums">{totalLessonsCount}</span> урока с тестове по програмите на МОН, пробни матури и изпити за ДИППК. Безплатно и без регистрация.
            </p>

            <div className="mx-auto mt-6 max-w-xl lg:mx-0">
              <HomeSearch
                lessons={lessons}
                totalLessonsCount={totalLessonsCount}
                onSelectLesson={onSelectLesson}
                onNavigateCultureTab={onNavigateCultureTab}
                onRequestFullCurriculum={onRequestFullCurriculum}
              />
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[2fr_3fr]">
                {lastLesson ? (
                  <button type="button" onClick={() => onOpenLessonId?.(lastLesson.id)} className={`${PRIMARY} sm:col-span-2`}>
                    <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 truncate">Продължи: {lastLesson.title}</span>
                  </button>
                ) : null}
                <button type="button" onClick={() => onNavigateTab('catalog')} className={lastLesson ? SECONDARY : PRIMARY}>
                  <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Избери урок
                </button>
                <button type="button" onClick={() => onNavigateTab('simulator')} className={SECONDARY}>
                  <Clock className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                  Реши пробна матура
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pb-24 lg:pt-16">
        <h2 className="mb-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl lg:mb-6">Какво ти трябва днес?</h2>
        <SiteSections
          layout="page"
          onOpen={onOpenTarget}
          counts={{ 'tab:catalog': totalLessonsCount, 'tab:errorbank': errorBankService.getUnresolvedCount() }}
        />
        <a
          href="https://maturaplus.eu"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900"
        >
          <span>
            Готвиш се за НВО след 7. клас? Отвори <span className="text-brand-ink">Матура</span>
            <span className="text-emerald-700">Плюс</span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        </a>
      </section>
    </div>
  );
};
