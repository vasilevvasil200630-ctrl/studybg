import React, { Suspense, lazy, useEffect, useState } from 'react';
import { clearSimulatorMode, peekSimulatorMode, type SimulatorMode } from '../lib/simulatorMode';
import type { LessonData } from '../types';

const RealExamView = lazy(() => import('./RealExamView').then((m) => ({ default: m.RealExamView })));
const ExamPapersView = lazy(() => import('./ExamPapersView').then((m) => ({ default: m.ExamPapersView })));

const TABS: { id: SimulatorMode; label: string }[] = [
  { id: 'real', label: 'Нов вариант' },
  { id: 'papers', label: 'Официални варианти и теми' },
];

/** Симулаторът: нов вариант в истинския формат или готовите варианти на МОН */
export const ExamSimulatorView: React.FC<{ currentLesson: LessonData; onOpenErrorBank?: () => void }> = ({ currentLesson, onOpenErrorBank }) => {
  const [mode, setMode] = useState<SimulatorMode>(() => peekSimulatorMode('real'));
  useEffect(() => clearSimulatorMode(), []);
  const open = (next: SimulatorMode) => {
    setMode(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="space-y-6">
      <div role="group" aria-label="Вид варианти" className="inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={mode === t.id} onClick={() => setMode(t.id)} className={`min-h-10 rounded-lg px-4 text-sm font-semibold transition-colors ${mode === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
            {t.label}
          </button>
        ))}
      </div>
      <Suspense fallback={<div role="status" className="p-8 text-center text-sm text-slate-500">Зареждане на изпитите…</div>}>
        {mode === 'papers' ? <ExamPapersView onOpenErrorBank={onOpenErrorBank} onOpenGenerator={() => open('real')} /> : <RealExamView currentLesson={currentLesson} onOpenErrorBank={onOpenErrorBank} onOpenPapers={() => open('papers')} />}
      </Suspense>
    </div>
  );
};
