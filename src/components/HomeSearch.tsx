import React, { useState, useEffect, useMemo } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Compass, GraduationCap, Mic, Search, X } from 'lucide-react';
import type { LessonCard, LessonMeta } from '../types';
import { useLessonSearch } from '../lib/useLessons';
import type { AppNavTab } from './Navbar';
import type { CultureSubTab } from './CultureHero';
import type { UnsolvedMysteryItem } from '../data/generalKnowledgeData';

interface HomeSearchProps {
  lessons: LessonCard[];
  totalLessonsCount: number;
  onSelectLesson?: (lesson: LessonMeta, targetTab?: AppNavTab) => void;
  onNavigateCultureTab?: (tab: CultureSubTab) => void;
  /** Иска списъка с всички уроци само при реално взаимодействие с търсачката */
  onRequestFullCurriculum?: () => void;
}

/** Търсачката на началната страница: уроци и досиета, резултатите излизат под полето */
export const HomeSearch: React.FC<HomeSearchProps> = ({ lessons, totalLessonsCount, onSelectLesson, onNavigateCultureTab, onRequestFullCurriculum }) => {
  const [omniSearchQuery, setOmniSearchQuery] = useState('');

  const [mysteriesPool, setMysteriesPool] = useState<UnsolvedMysteryItem[]>([]);

  useEffect(() => {
    if (!omniSearchQuery.trim()) return;
    onRequestFullCurriculum?.();
    if (mysteriesPool.length > 0) return;
    let active = true;
    import('../data/generalKnowledgeData').then((m) => {
      if (active) {
        setMysteriesPool(m.UNSOLVED_MYSTERIES_DATA);
      }
    });
    return () => {
      active = false;
    };
  }, [omniSearchQuery, mysteriesPool.length, onRequestFullCurriculum]);

  const foundLessons = useLessonSearch(lessons, omniSearchQuery);

  // Omni-search filtered results
  const omniResults = useMemo(() => {
    const q = omniSearchQuery.trim().toLowerCase();
    if (!q) return null;

    // Първо темите, в чието заглавие е търсеното
    const inTitle = (l: LessonCard) => l.title.toLowerCase().includes(q);
    const matchedLessons = [...foundLessons.filter(inTitle), ...foundLessons.filter((l) => !inTitle(l))].slice(0, 6);

    const matchedMysteries = mysteriesPool.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.subtitle.toLowerCase().includes(q) ||
        m.tag.toLowerCase().includes(q) ||
        m.unsolvedMystery.toLowerCase().includes(q)
    ).slice(0, 4);

    return {
      matchedLessons,
      matchedMysteries,
      total: matchedLessons.length + matchedMysteries.length
    };
  }, [omniSearchQuery, foundLessons, mysteriesPool]);

  return (
          <div className="relative text-left">
      <label htmlFor="home-omni-search" className="sr-only">
        Търси урок, тема, автор или формула
      </label>
      <div className="relative flex items-center rounded-xl border border-slate-200 bg-white shadow-sm shadow-blue-500/10 transition-shadow focus-within:border-brand-sapphire focus-within:ring-2 focus-within:ring-brand-sapphire/40">
        <Search className="w-5 h-5 text-slate-400 ml-4 shrink-0" aria-hidden="true" />
        <input
          id="home-omni-search"
          type="text"
          value={omniSearchQuery}
          onChange={(e) => setOmniSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOmniSearchQuery('');
          }}
          onFocus={onRequestFullCurriculum}
          placeholder="Търси тема, автор или формула"
          className="w-full min-h-12 py-3.5 px-3 text-sm sm:text-base text-slate-900 placeholder:text-slate-500 bg-transparent !outline-none"
        />
        {omniSearchQuery && (
          <button
            onClick={() => setOmniSearchQuery('')}
            className="p-2 mr-1 text-slate-500 hover:text-slate-700 rounded-lg"
            aria-label="Изчисти търсенето"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Резултати от търсенето */}
      {omniResults && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 max-h-[70vh] space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-lg shadow-slate-900/10 sm:p-5">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <span className="text-sm font-semibold text-slate-700">
              Резултати за „<span className="text-brand-sapphire">{omniSearchQuery}</span>“ ({omniResults.total})
            </span>
            <button
              onClick={() => setOmniSearchQuery('')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              <span>Затвори</span>
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {omniResults.total === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              {lessons.length < totalLessonsCount
                ? 'Зареждам всички уроци…'
                : 'Няма съвпадение. Опитай с друга дума или отвори „Всички уроци“ по-долу.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-brand-sapphire">
                  <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Учебни уроци по МОН ({omniResults.matchedLessons.length})</span>
                </div>
                {omniResults.matchedLessons.length === 0 ? (
                  <p className="text-xs text-slate-500">Няма намерени уроци по тази дума.</p>
                ) : (
                  omniResults.matchedLessons.map((lesson) => (
                    <div
                      key={lesson.id}
                      className="p-3 rounded-xl border border-slate-200/80 bg-white hover:border-blue-200 hover:bg-blue-50/40 transition-colors flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                          <span className="text-brand-sapphire">{lesson.subject}</span>
                          <span className="tabular-nums">{lesson.grade}</span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-0.5">{lesson.title}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          onClick={() => {
                            setOmniSearchQuery('');
                            onSelectLesson?.(lesson, 'summary');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-sapphire hover:bg-brand-sapphire-light text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Конспект</span>
                        </button>
                        <button
                          onClick={() => {
                            setOmniSearchQuery('');
                            onSelectLesson?.(lesson, 'quiz');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          <span>Тест ({lesson.quizCount})</span>
                        </button>
                        <button
                          onClick={() => {
                            setOmniSearchQuery('');
                            onSelectLesson?.(lesson, 'oralexam');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Mic className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                          <span>Устен</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Секретни досиета & мистерии ({omniResults.matchedMysteries.length})</span>
                </div>
                {omniResults.matchedMysteries.length === 0 ? (
                  <p className="text-xs text-slate-500">Няма намерени досиета по тази дума.</p>
                ) : (
                  omniResults.matchedMysteries.map((mystery) => (
                    <button
                      key={mystery.id}
                      type="button"
                      onClick={() => {
                        try {
                          sessionStorage.setItem('studybg_focus_mystery_id', mystery.id);
                        } catch {
                          // ignore storage errors
                        }
                        setOmniSearchQuery('');
                        onNavigateCultureTab?.('mysteries');
                      }}
                      className="w-full text-left p-3 rounded-xl border border-amber-200/80 bg-amber-50/50 hover:bg-amber-50 transition-colors cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800">
                        <span>{mystery.tag}</span>
                        <span className="inline-flex items-center gap-1">Досие <ArrowRight className="w-3 h-3" aria-hidden="true" /></span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{mystery.title}</div>
                      <p className="text-xs text-slate-600 line-clamp-2">{mystery.subtitle}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
