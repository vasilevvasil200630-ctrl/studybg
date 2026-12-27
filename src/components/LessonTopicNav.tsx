import React, { useMemo } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { LessonMeta } from '../types';
import { lessonNeighbours } from '../lib/lessonOrder';

interface LessonTopicNavProps {
  lessons: LessonMeta[];
  lessonId: string;
  onSelectLesson: (lesson: LessonMeta) => void;
  /** „top“ — само мястото на темата; „bottom“ — и бутоните към съседните теми */
  placement: 'top' | 'bottom';
}

/** Къде е темата в програмата и кои са съседните ѝ — в реда от учебната програма на МОН */
export const LessonTopicNav: React.FC<LessonTopicNavProps> = ({ lessons, lessonId, onSelectLesson, placement }) => {
  const nav = useMemo(() => lessonNeighbours(lessons, lessonId), [lessons, lessonId]);
  if (!nav || nav.total < 2) return null;

  if (placement === 'top') {
    return (
      <p className="mb-3 text-sm text-slate-600">
        <span className="font-semibold text-slate-900">Тема {nav.position} от {nav.total}</span> · {nav.groupLabel}
      </p>
    );
  }

  const open = (lesson: LessonMeta) => {
    onSelectLesson(lesson);
    window.scrollTo({ top: 0 });
  };
  const base =
    'min-h-14 w-full px-4 py-3 rounded-xl border border-slate-200 bg-white hover:border-blue-400 transition-colors flex items-center gap-3 cursor-pointer';

  return (
    <nav aria-label="Съседни теми" className="mt-6 grid gap-3 sm:grid-cols-2">
      {nav.previous && (
        <button type="button" onClick={() => open(nav.previous!)} className={`${base} text-left`}>
          <ArrowLeft className="w-4 h-4 shrink-0 text-blue-700" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block text-xs text-slate-600">Предишна тема</span>
            <span className="block text-sm font-semibold text-slate-900 line-clamp-2">{nav.previous.title}</span>
          </span>
        </button>
      )}
      {nav.next && (
        <button type="button" onClick={() => open(nav.next!)} className={`${base} text-right justify-end sm:col-start-2`}>
          <span className="min-w-0">
            <span className="block text-xs text-slate-600">Следваща тема</span>
            <span className="block text-sm font-semibold text-slate-900 line-clamp-2">{nav.next.title}</span>
          </span>
          <ArrowRight className="w-4 h-4 shrink-0 text-blue-700" aria-hidden="true" />
        </button>
      )}
    </nav>
  );
};
