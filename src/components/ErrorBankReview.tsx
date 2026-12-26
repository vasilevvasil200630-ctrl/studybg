import React, { useEffect, useMemo, useState } from 'react';
import { buildMistakesPaper, sourcePaperTitle } from '../data/mistakesPaper';
import { generatedPapersFor } from '../lib/examGenerator';
import type { ExamPaper } from '../lib/examPaperScoring';
import { errorBankService } from '../services/errorBankService';
import { ExamRunner } from './exam-engine/ExamRunner';

/** Изпитният двигател и вариантите за Банката с грешки — зареждат се само при „Реши отново“ */

/** „Реши отново“: сгрешените задачи от изпитите в един набор без таймер */
export const MistakesReview: React.FC<{ questionIds: string[]; onExit: () => void }> = ({ questionIds, onExit }) => {
  // Наборът се сглобява веднъж при отваряне — задачите, усвоени по време на решаването, не изчезват от екрана
  const [ids] = useState(questionIds);
  const [savedPrompts] = useState(() => new Map(errorBankService.getAllErrors().flatMap((e) => (e.examQuestionId ? [[e.examQuestionId, e.questionOrRequirement] as const] : []))));
  const [generated, setGenerated] = useState<ExamPaper[] | null>(null);
  useEffect(() => {
    let active = true;
    void generatedPapersFor(ids).then((papers) => { if (active) setGenerated(papers); });
    return () => { active = false; };
  }, [ids]);
  const paper = useMemo(() => (generated ? buildMistakesPaper(ids, generated, savedPrompts) : null), [ids, generated, savedPrompts]);
  if (!generated) return <p role="status" className="p-8 text-center text-sm text-slate-500">Събирам задачите…</p>;
  if (!paper) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Задачите вече не са налични във вариантите.{' '}
        <button type="button" onClick={onExit} className="font-semibold text-brand-sapphire hover:underline">
          Обратно към Банката
        </button>
      </div>
    );
  }
  return <ExamRunner key={paper.id} paper={paper} onExit={onExit} recordHistory={false} exitLabel="Обратно към Банката" sourceTitleOf={(id) => sourcePaperTitle(id) ?? generated.find((p) => p.sections.some((s) => s.questions.some((q) => q.id === id)))?.title ?? null} />;
};

