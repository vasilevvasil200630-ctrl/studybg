import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, RotateCcw } from 'lucide-react';
import { DIPPK_LEVELS, DIPPK_SOURCE_URL, EXAM_BLUEPRINTS, blueprintMax, blueprintMinutes, blueprintTasks, type ExamBlueprint } from '../data/examBlueprints';
import { DIPPK_EXAMS, generateExam } from '../lib/examGenerator';
import { MAX_SEED, randomSeed } from '../lib/examGenerator/rng';
import { examIdForLesson } from '../lib/examForLesson';
import type { ExamPaper } from '../lib/examPaperScoring';
import { loadTestProgress } from '../lib/testProgress';
import { examHistoryService } from '../services/examHistoryService';
import type { LessonData } from '../types';
import { ExamRunner } from './exam-engine/ExamRunner';

/**
 * Симулация на истинския изпит: избираш предмет, виждаш официалния формат и решаваш нов вариант.
 * Номерът на варианта го определя изцяло — същият номер дава същите задачи на всяко устройство.
 */

const LAST_KEY = 'studybg_generated_exam_last';
const GROUPS: ExamBlueprint['group'][] = ['Задължителна матура', 'Втора матура: профилирана подготовка', 'Втора матура: чужд език (B2)', 'Държавен изпит за професия (ДИППК)'];

interface ExamChoice { id: string; name: string; group: ExamBlueprint['group'] }
const EXAMS: ExamChoice[] = [
  ...EXAM_BLUEPRINTS.map((b) => ({ id: b.id, name: b.subject, group: b.group })),
  ...DIPPK_EXAMS.map((d) => ({ ...d, group: GROUPS[3] })),
];

const readLast = (): Record<string, number> => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(LAST_KEY) ?? '{}');
    return v && typeof v === 'object' ? (v as Record<string, number>) : {};
  } catch {
    return {};
  }
};
const saveLast = (examId: string, seed: number) => {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ ...readLast(), [examId]: seed }));
  } catch {
    // без localStorage просто няма „Продължи“
  }
};
const hours = (minutes: number) => (minutes % 60 === 0 ? `${minutes / 60} ч.` : `${Math.floor(minutes / 60)} ч. ${minutes % 60} мин.`);
const score = (n: number) => String(n).replace('.', ',');

export const RealExamView: React.FC<{ currentLesson: LessonData; onOpenErrorBank?: () => void; onOpenPapers: () => void }> = ({ currentLesson, onOpenErrorBank, onOpenPapers }) => {
  const [examId, setExamId] = useState(() => examIdForLesson(currentLesson));
  const [paper, setPaper] = useState<ExamPaper | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [number, setNumber] = useState('');

  useEffect(() => setExamId(examIdForLesson(currentLesson)), [currentLesson]);

  const exam = EXAMS.find((e) => e.id === examId) ?? EXAMS[0];
  const blueprint = EXAM_BLUEPRINTS.find((b) => b.id === exam.id) ?? null;

  // Историята се чете наново при връщане от изпита (paper става null)
  const attempts = useMemo(
    () => (paper ? [] : examHistoryService.getAllAttempts().filter((a) => a?.examPreset?.startsWith(`paper:gen-${exam.id}-`)).slice(0, 3)),
    [exam.id, paper],
  );
  const started = useMemo(() => {
    const seed = readLast()[exam.id];
    return !paper && seed && loadTestProgress(`paper:gen-${exam.id}-${seed}`) ? seed : null;
  }, [exam.id, paper]);

  const open = async (seed: number) => {
    setStatus('loading');
    try {
      const next = await generateExam(exam.id, seed);
      saveLast(exam.id, seed);
      setPaper(next);
      setStatus('idle');
      window.scrollTo({ top: 0 });
    } catch {
      setStatus('error');
    }
  };

  if (paper) {
    return <ExamRunner key={paper.id} paper={paper} onExit={() => setPaper(null)} exitLabel="Към избора на изпит" onOpenErrorBank={onOpenErrorBank} />;
  }

  const wanted = Number(number);
  const validNumber = Number.isInteger(wanted) && wanted >= 1 && wanted <= MAX_SEED;
  const isTenth = currentLesson.grade.startsWith('10. клас (НВО');

  return (
    <div className="space-y-6">
      <header className="max-w-3xl">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Симулация на истинския изпит</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
          Същият брой задачи, същите точки и същото време като на изпита. Всеки път получаваш нов вариант.
        </p>
      </header>

      {isTenth && (
        <p className="rounded-xl border border-brand-sapphire-line bg-brand-sapphire-soft px-4 py-3 text-sm text-slate-700">
          Готвиш се за НВО след 10. клас?{' '}
          <button type="button" onClick={onOpenPapers} className="font-semibold text-brand-sapphire hover:underline">
            Отвори вариантите по формата за 2027 г.
          </button>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
        <div>
          <label htmlFor="real-exam" className="mb-1.5 block text-sm font-semibold text-slate-900 lg:hidden">Изпит</label>
          <select id="real-exam" value={exam.id} onChange={(e) => setExamId(e.target.value)} className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 lg:hidden">
            {GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {EXAMS.filter((e) => e.group === g).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </optgroup>
            ))}
          </select>
          <nav aria-label="Избор на изпит" className="hidden space-y-4 lg:block">
            {GROUPS.map((g) => (
              <div key={g}>
                <p className="mb-1 px-3 text-sm font-bold text-slate-900">{g}</p>
                <ul>
                  {EXAMS.filter((e) => e.group === g).map((e) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        aria-current={e.id === exam.id}
                        onClick={() => setExamId(e.id)}
                        className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${e.id === exam.id ? 'bg-brand-sapphire font-semibold text-white' : 'text-slate-700 hover:bg-slate-100'}`}
                      >
                        {e.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <section aria-labelledby="real-exam-title" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h3 id="real-exam-title" className="text-xl font-bold tracking-tight text-slate-900">{exam.name}</h3>
          <p className="mt-1 text-[15px] tabular-nums text-slate-700">
            {blueprint ? `${blueprintTasks(blueprint)} задачи, ${blueprintMax(blueprint)} точки, ${hours(blueprintMinutes(blueprint))}` : '24 задачи, 100 точки, до 4 ч.'}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" disabled={status === 'loading'} onClick={() => void open(randomSeed())} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand-sapphire px-5 text-base font-semibold text-white transition-colors hover:bg-brand-sapphire-dark disabled:opacity-60">
              {status === 'loading' ? 'Подготвям варианта…' : 'Започни нов вариант'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            {started && (
              <button type="button" disabled={status === 'loading'} onClick={() => void open(started)} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-base font-semibold text-slate-800 transition-colors hover:bg-slate-50">
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Продължи № {started}
              </button>
            )}
          </div>
          {status === 'error' && <p role="alert" className="mt-3 text-sm font-medium text-rose-700">Вариантът не се зареди. Провери връзката и опитай пак.</p>}

          <div className="mt-7 border-t border-slate-200 pt-5">
            <h4 className="text-base font-bold text-slate-900">Как протича изпитът</h4>
            {blueprint ? <BlueprintParts b={blueprint} /> : <DippkParts />}
          </div>

          <form
            className="mt-6 flex flex-wrap items-end gap-3 border-t border-slate-200 pt-5"
            onSubmit={(e) => { e.preventDefault(); if (validNumber) void open(wanted); }}
          >
            <div>
              <label htmlFor="variant-number" className="block text-sm font-semibold text-slate-900">Номер на вариант</label>
              <p id="variant-hint" className="mb-1.5 text-sm text-slate-600">С еднакъв номер двама души решават едни и същи задачи.</p>
              <input id="variant-number" aria-describedby="variant-hint" inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="напр. 2026" className="min-h-11 w-40 rounded-lg border border-slate-300 px-3 text-base tabular-nums" />
            </div>
            <button type="submit" disabled={!validNumber || status === 'loading'} className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50">Отвори</button>
          </form>

          {attempts.length > 0 && (
            <div className="mt-6 border-t border-slate-200 pt-5">
              <h4 className="text-base font-bold text-slate-900">Последни опити</h4>
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {attempts.map((a, i) => {
                  const seed = Number(a.examPreset!.split('-').pop());
                  return (
                    <li key={a.id ?? i} className="flex flex-wrap items-center justify-between gap-3 py-2">
                      <span className="text-slate-700">Вариант № {seed}: <strong className="tabular-nums text-slate-900">{score(a.totalPoints)} т.</strong></span>
                      <button type="button" onClick={() => void open(seed)} className="min-h-9 font-semibold text-brand-sapphire hover:underline">Реши го пак</button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      </div>

      <p className="text-sm text-slate-600">
        Искаш варианта, даден от МОН?{' '}
        <button type="button" onClick={onOpenPapers} className="font-semibold text-brand-sapphire hover:underline">Виж официалните варианти от минали години</button>
      </p>
    </div>
  );
};

const SourceLink: React.FC<{ href: string; label: string }> = ({ href, label }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-sapphire hover:underline">
    {label}
    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
  </a>
);

const BlueprintParts: React.FC<{ b: ExamBlueprint }> = ({ b }) => {
  let from = 1;
  return (
    <>
      <ol className="mt-3 divide-y divide-slate-100">
        {b.parts.map((p, i) => {
          const first = from;
          from += p.points.length;
          return (
            <li key={i} className="grid gap-1 py-3 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-4">
              <p className="text-sm font-bold text-slate-900">Част {i + 1}<span className="ml-2 font-normal tabular-nums text-slate-600 sm:ml-0 sm:block">{p.minutes} мин.</span></p>
              <p className="text-[15px] leading-relaxed text-slate-700">
                {p.about}.
                <span className="block text-sm tabular-nums text-slate-600">
                  {p.points.length === 1 ? `Задача ${first}` : `Задачи ${first}–${from - 1}`}, {score(p.points.reduce((x, y) => x + y, 0))} т.
                </span>
              </p>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-sm leading-relaxed text-slate-600">
        Всяка част има отделно време и след нея няма връщане назад. Форматът е преброен от официалния вариант, а задачите съставя StudyBG{b.id === 'bel' || b.id === 'math' ? ' и част от тях са от минали матури' : ''}.{b.note ? ` ${b.note}` : ''}
      </p>
      <div className="mt-2"><SourceLink href={b.sourceUrl} label={`Източник: МОН, ${b.sourceLabel}`} /></div>
    </>
  );
};

const DippkParts: React.FC = () => (
  <>
    <ul className="mt-3 divide-y divide-slate-100 text-[15px] text-slate-700">
      {DIPPK_LEVELS.map((l) => (
        <li key={l.name} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
          <span className="font-semibold text-slate-900">{l.name}</span>
          <span className="tabular-nums">{l.tasks} задачи по {l.points} т.</span>
        </li>
      ))}
    </ul>
    <p className="mt-3 text-sm leading-relaxed text-slate-600">
      Това е изпитът по теория на професията: писмен тест по една изпитна тема, издържан от 50 точки. Изпитът по практика е отделен — до 100 точки, най-много
      3 дни по 6 часа. За III степен двата тежат поравно, а за II степен теорията е 40%. Оценката е точките, умножени по 0,06. Матрицата е от модела на
      МОН; точната за твоята професия е в националната изпитна програма.
    </p>
    <div className="mt-2"><SourceLink href={DIPPK_SOURCE_URL} label="Източник: МОН, модел на писмен тест" /></div>
  </>
);
