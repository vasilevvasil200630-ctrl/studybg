import React, { useState, useEffect, useMemo } from 'react';
import { ArrowRight, Calendar, Check, CheckCircle2, Clock, Flame, Pause, Play, RefreshCw, RotateCcw, Sparkles, Target, XCircle, Zap } from 'lucide-react';
import type { LessonCard, LessonMeta } from '../types';
import { useLesson } from '../lib/useLessons';
import type { AppNavTab } from './Navbar';
import { errorBankService } from '../services/errorBankService';
import { studyProgressService } from '../services/studyProgressService';
import { TOTAL_CURRICULUM_LESSONS_COUNT } from '../data/curriculumDatabase';
import { interleaveBySubject, isLessonForGrade } from '../lib/lessonOrder';
import { loadStudentProfile } from '../lib/studentProfile';

interface PracticeViewProps {
  lessons: LessonCard[];
  onNavigateTab: (tab: AppNavTab) => void;
  onSelectLesson?: (lesson: LessonMeta, targetTab?: AppNavTab) => void;
}

const LoadingItem: React.FC<{ failed: boolean; onRetry: () => void }> = ({ failed, onRetry }) => (
  <div role="status" className="grid min-h-[210px] place-items-center rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-600">
    {failed ? (
      <span>
        Не се зареди. Провери връзката с интернет.{' '}
        <button type="button" onClick={onRetry} className="min-h-9 font-semibold text-brand-sapphire underline underline-offset-2 cursor-pointer">
          Опитай пак
        </button>
      </span>
    ) : (
      'Зарежда се…'
    )}
  </div>
);

/** „Бърза тренировка“: въпроси един по един, фокус таймер и флашкарти от всички предмети */
export const PracticeView: React.FC<PracticeViewProps> = ({ lessons, onNavigateTab, onSelectLesson }) => {
  const totalLessonsCount = Math.max(lessons.length, TOTAL_CURRICULUM_LESSONS_COUNT);

  // 2. Interactive Pomodoro Study Timer State (25 min default)
  const [timerModeMinutes, setTimerModeMinutes] = useState<25 | 45>(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isTimerRunning]);

  const handleSelectTimerMode = (mins: 25 | 45) => {
    setIsTimerRunning(false);
    setTimerModeMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const formattedTimer = useMemo(() => {
    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [secondsLeft]);

  // 3. Interactive "Question of the Day" (Multi-Subject Live Trainer Widget)
  const [trainerSubjectFilter, setTrainerSubjectFilter] = useState<
    'all' | 'bel' | 'math' | 'bio_chem' | 'phys_geo' | 'phil_eng' | 'specialties' | 'history'
  >('all');

  const allQuizPool = useMemo(() => {
    // Първо темите за класа на ученика (без профил — 12. клас), после останалите; предметите се редуват
    const grade = loadStudentProfile()?.grade ?? 12;
    const orderedLessons = [
      ...interleaveBySubject(lessons.filter((l) => isLessonForGrade(l, grade))),
      ...interleaveBySubject(lessons.filter((l) => !isLessonForGrade(l, grade)))
    ];

    const filteredLessons = orderedLessons.filter((l) => {
      if (trainerSubjectFilter === 'bel') return l.subject.includes('Български');
      if (trainerSubjectFilter === 'math') return l.subject.includes('Математика');
      if (trainerSubjectFilter === 'bio_chem')
        return l.subject.includes('Биология') || l.subject.includes('Химия');
      if (trainerSubjectFilter === 'phys_geo')
        return l.subject.includes('Физика') || l.subject.includes('География');
      if (trainerSubjectFilter === 'phil_eng')
        return (
          l.subject.includes('Гражданско') ||
          l.subject.includes('Английски') ||
          l.subject.includes('Чужди езици')
        );
      if (trainerSubjectFilter === 'specialties')
        return (
          l.subject.includes('Информатика') ||
          l.subject.includes('Икономика') ||
          l.subject.includes('Професионални') ||
          l.subject.includes('Чужди езици')
        );
      if (trainerSubjectFilter === 'history') return l.subject.includes('История');
      return true;
    });

    const sourceLessons = filteredLessons.length > 0 ? filteredLessons : orderedLessons;

    // Интерлийвинг (Round-Robin): взимаме въпрос №1 от всеки урок, после въпрос №2 от всеки урок и т.н.
    // Така всяко натискане на „Следващ въпрос“ гарантирано сменя както предмета, така и темата!
    const interleaved: { at: number; card: LessonCard }[] = [];
    let qIdx = 0;
    let added = true;
    while (added) {
      added = false;
      for (const lesson of sourceLessons) {
        if (qIdx < lesson.quizCount) {
          interleaved.push({ at: qIdx, card: lesson });
          added = true;
        }
      }
      qIdx++;
    }
    return interleaved;
  }, [lessons, trainerSubjectFilter]);

  const [dailyQuestionIndex, setDailyQuestionIndex] = useState(0);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState<number | null>(null);
  const [dailyStreakCount, setDailyStreakCount] = useState(0);

  // Сваля се само урокът на текущия въпрос и — предварително — на следващия
  const dailySlot = allQuizPool[dailyQuestionIndex % Math.max(1, allQuizPool.length)];
  const daily = useLesson(dailySlot?.card.id);
  useLesson(allQuizPool[(dailyQuestionIndex + 1) % Math.max(1, allQuizPool.length)]?.card.id);
  const dailyQuestion = dailySlot && daily.lesson?.quiz[dailySlot.at];
  const currentDailyItem = dailyQuestion && daily.lesson ? { question: dailyQuestion, lesson: daily.lesson } : undefined;

  const handleSelectTrainerFilter = (
    filter: 'all' | 'bel' | 'math' | 'bio_chem' | 'phys_geo' | 'phil_eng' | 'specialties' | 'history'
  ) => {
    setTrainerSubjectFilter(filter);
    setSelectedOptionIdx(null);
    setDailyQuestionIndex(0);
  };

  const handleAnswerDailyQuestion = (idx: number) => {
    if (selectedOptionIdx !== null || !currentDailyItem) return;
    setSelectedOptionIdx(idx);
    if (idx === currentDailyItem.question.correctIndex) {
      setDailyStreakCount((prev) => prev + 1);
    } else {
      errorBankService.recordQuizError(currentDailyItem.question, currentDailyItem.lesson, idx);
    }
  };

  const handleNextDailyQuestion = () => {
    setSelectedOptionIdx(null);
    setDailyQuestionIndex((prev) => (prev + 1) % Math.max(1, allQuizPool.length));
  };

  // 4. Real Student Telemetry from localStorage
  const telemetry = useMemo(() => {
    let masteredCount = 0;
    let oralExamCount = 0;
    // Без записани опити не показваме измислена средна оценка
    let oralAvgGrade = '—';
    try {
      masteredCount = studyProgressService.getProgress().masteredLessonIds.length;
      const rawOral = localStorage.getItem('studybg_oral_exam_history_v1');
      if (rawOral) {
        const parsedOral: unknown = JSON.parse(rawOral);
        if (Array.isArray(parsedOral) && parsedOral.length > 0) {
          oralExamCount = parsedOral.length;
          const grades = parsedOral
            .map((item: { grade?: unknown } | null) => Number(item?.grade))
            .filter((g) => Number.isFinite(g) && g >= 2 && g <= 6);
          if (grades.length > 0) {
            oralAvgGrade = (grades.reduce((acc, g) => acc + g, 0) / grades.length).toFixed(2);
          }
        }
      }
    } catch {
      // Ignore storage read errors
    }
    const unresolvedErrors = errorBankService.getUnresolvedCount();
    return {
      masteredCount,
      oralExamCount,
      oralAvgGrade,
      unresolvedErrors
    };
  }, [selectedOptionIdx]);

  // 6. Live Interactive Flashcard Deck State
  const [flashcardIndex, setFlashcardIndex] = useState<number>(0);
  const [isFlashcardFlipped, setIsFlashcardFlipped] = useState<boolean>(false);
  const [knownFlashcardsCount, setKnownFlashcardsCount] = useState<number>(0);

  const interleavedFlashcards = useMemo(() => {
    const cards: { at: number; card: LessonCard }[] = [];
    let cIdx = 0;
    let added = true;
    while (added) {
      added = false;
      for (const lesson of lessons) {
        if (cIdx < lesson.cardCount) {
          cards.push({ at: cIdx, card: lesson });
          added = true;
        }
      }
      cIdx++;
    }
    return cards;
  }, [lessons]);

  const flashcardSlot = interleavedFlashcards[flashcardIndex % Math.max(1, interleavedFlashcards.length)];
  const flash = useLesson(flashcardSlot?.card.id);
  useLesson(interleavedFlashcards[(flashcardIndex + 1) % Math.max(1, interleavedFlashcards.length)]?.card.id);
  const flashcard = flashcardSlot && flash.lesson?.flashcards[flashcardSlot.at];
  const currentFlashcardItem = flashcard && flash.lesson ? { card: flashcard, lesson: flash.lesson } : undefined;

  return (
    <div className="space-y-5">
      <section>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

          {/* Тренажор на живо */}
          <div className="lg:col-span-7 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between gap-4 cv-widget">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-brand-sapphire">
                    <Target className="w-4.5 h-4.5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Тренажор на живо</h2>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Изпитни въпроси от всички предмети ({allQuizPool.length})
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {dailyStreakCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold tabular-nums">
                      <Flame className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      Серия: {dailyStreakCount}
                    </span>
                  )}
                  <button
                    onClick={handleNextDailyQuestion}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                    title="Зареди въпрос от следващ предмет и урок"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                    <span>Следващ въпрос</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                {[
                  { id: 'all' as const, label: 'Всички предмети' },
                  { id: 'bel' as const, label: 'БЕЛ & литература' },
                  { id: 'math' as const, label: 'Математика' },
                  { id: 'bio_chem' as const, label: 'Биология & химия' },
                  { id: 'phys_geo' as const, label: 'Физика & география' },
                  { id: 'phil_eng' as const, label: 'Философия & езици' },
                  { id: 'specialties' as const, label: 'ИТ, бизнес & специалности' },
                  { id: 'history' as const, label: 'История' }
                ].map((pill) => {
                  const isActive = trainerSubjectFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => handleSelectTrainerFilter(pill.id)}
                      aria-pressed={isActive}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer border ${
                        isActive
                          ? 'bg-brand-sapphire text-white border-brand-sapphire'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              {!currentDailyItem && dailySlot && <LoadingItem failed={daily.failed} onRetry={daily.retry} />}
              {currentDailyItem && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-brand-sapphire">
                      {currentDailyItem.lesson.subject} • {currentDailyItem.lesson.grade}
                    </span>
                    <button
                      onClick={() => onSelectLesson?.(currentDailyItem.lesson, 'summary')}
                      className="text-left text-brand-sapphire hover:underline underline-offset-2 font-semibold"
                    >
                      <span className="inline-flex items-center gap-1">Към урока: {currentDailyItem.lesson.title.slice(0, 38)}… <ArrowRight className="w-3 h-3" aria-hidden="true" /></span>
                    </button>
                  </div>

                  <h3 className="text-base font-semibold text-slate-900 leading-snug">
                    {currentDailyItem.question.question}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {currentDailyItem.question.options.map((opt, idx) => {
                      const isSelected = selectedOptionIdx === idx;
                      const isCorrect = idx === currentDailyItem.question.correctIndex;
                      const showResult = selectedOptionIdx !== null;

                      let btnStyle = 'bg-white hover:bg-blue-50/50 border-slate-200 hover:border-blue-200 text-slate-800';
                      if (showResult) {
                        if (isCorrect) {
                          btnStyle = 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold';
                        } else if (isSelected) {
                          btnStyle = 'bg-rose-50 border-rose-300 text-rose-950 font-medium';
                        } else {
                          btnStyle = 'bg-white border-slate-200 text-slate-500';
                        }
                      }

                      return (
                        <button
                          key={idx}
                          onClick={() => handleAnswerDailyQuestion(idx)}
                          disabled={showResult}
                          className={`p-3 rounded-xl border text-left text-sm transition-colors flex items-start justify-between gap-2 cursor-pointer disabled:cursor-default ${btnStyle}`}
                        >
                          <span>
                            <strong className="mr-1.5 font-semibold text-slate-500">
                              {['А)', 'Б)', 'В)', 'Г)'][idx] || `${idx + 1}.`}
                            </strong>
                            {opt}
                          </span>
                          {showResult && isCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                          {showResult && isSelected && !isCorrect && (
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {selectedOptionIdx !== null && (
                    <div
                      className={`p-3.5 rounded-xl border text-sm leading-relaxed ${
                        selectedOptionIdx === currentDailyItem.question.correctIndex
                          ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                          : 'bg-amber-50/80 border-amber-200 text-amber-950'
                      }`}
                    >
                      <div className="font-semibold mb-1">
                        {selectedOptionIdx === currentDailyItem.question.correctIndex
                          ? 'Верен отговор!'
                          : 'Обяснение (записано в Банката с грешки):'}
                      </div>
                      <p>{currentDailyItem.question.explanation}</p>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">Искаш пълен изпит с хронометър и проверка на есе?</span>
              <button
                onClick={() => onNavigateTab('simulator')}
                className="inline-flex items-center gap-1.5 py-2.5 font-semibold text-brand-sapphire hover:text-brand-sapphire-dark cursor-pointer"
              >
                <span>Пусни 100-точков симулатор</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Фокус таймер и личен напредък — сапфирената лента от Матура Плюс */}
          <div className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-blue-50/60 border border-blue-100 shadow-sm flex flex-col justify-between gap-5 cv-widget">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Clock className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span>Фокус таймер</span>
                </h2>
                <div className="flex items-center gap-0.5 bg-white p-0.5 rounded-lg border border-slate-200 text-xs">
                  <button
                    onClick={() => handleSelectTimerMode(25)}
                    aria-pressed={timerModeMinutes === 25}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                      timerModeMinutes === 25 ? 'bg-white text-brand-sapphire' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    25 мин
                  </button>
                  <button
                    onClick={() => handleSelectTimerMode(45)}
                    aria-pressed={timerModeMinutes === 45}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                      timerModeMinutes === 45 ? 'bg-white text-brand-sapphire' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    45 мин (урок)
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-600">Сесия за дълбока концентрация</div>
                  <div className="text-4xl font-bold tracking-tight tabular-nums text-slate-900 mt-0.5">
                    {formattedTimer}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsTimerRunning(!isTimerRunning)}
                    className={`min-h-10 px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm ${
                      isTimerRunning ? 'bg-amber-300 hover:bg-amber-200 text-amber-950' : 'bg-brand-sapphire hover:bg-brand-sapphire-dark text-white'
                    }`}
                  >
                    {isTimerRunning ? (
                      <>
                        <Pause className="w-4 h-4" aria-hidden="true" />
                        <span>Пауза</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" aria-hidden="true" />
                        <span>Старт</span>
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setIsTimerRunning(false);
                      setSecondsLeft(timerModeMinutes * 60);
                    }}
                    className="min-h-10 min-w-10 grid place-items-center rounded-lg bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 transition-colors cursor-pointer"
                    title="Нулирай таймера"
                    aria-label="Нулирай таймера"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <button
                  onClick={() => onNavigateTab('planner')}
                  className="p-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[11px] text-slate-600 font-medium">Усвоени теми</div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                    {telemetry.masteredCount} / {totalLessonsCount}
                  </div>
                  <div className="inline-flex items-center gap-1 text-[11px] text-emerald-700 mt-0.5">Планер <ArrowRight className="w-3 h-3" aria-hidden="true" /></div>
                </button>

                <button
                  onClick={() => onNavigateTab('oralexam')}
                  className="p-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[11px] text-slate-600 font-medium">Устен изпит</div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                    {telemetry.oralExamCount > 0 ? `Ср. ${telemetry.oralAvgGrade}` : 'Готов'}
                  </div>
                  <div className="inline-flex items-center gap-1 text-[11px] text-emerald-700 mt-0.5">Пред дъската <ArrowRight className="w-3 h-3" aria-hidden="true" /></div>
                </button>

                <button
                  onClick={() => onNavigateTab('errorbank')}
                  className="p-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[11px] text-slate-600 font-medium">Банка грешки</div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                    {telemetry.unresolvedErrors}
                  </div>
                  <div className="inline-flex items-center gap-1 text-[11px] text-emerald-700 mt-0.5">За преговор <ArrowRight className="w-3 h-3" aria-hidden="true" /></div>
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Персонален седмичен план за Отличен 6.00</span>
              </span>
              <button
                onClick={() => onNavigateTab('planner')}
                className="text-slate-900 hover:text-emerald-700 font-semibold cursor-pointer"
              >
                <span className="inline-flex items-center gap-1">Отвори планера <ArrowRight className="w-3 h-3" aria-hidden="true" /></span>
              </button>
            </div>
          </div>

        </div>
      </section>

      <section>
      <div className="p-5 sm:p-7 rounded-2xl bg-blue-50/60 border border-blue-100 shadow-sm flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <Sparkles className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    <span>Експресни флашкарти</span>
                    <span className="text-xs font-medium text-slate-600 tabular-nums">({interleavedFlashcards.length})</span>
                  </h2>
                  {knownFlashcardsCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-emerald-700 text-xs font-semibold tabular-nums">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Научени днес: {knownFlashcardsCount}
                    </span>
                  )}
                </div>

                {!currentFlashcardItem && flashcardSlot && <LoadingItem failed={flash.failed} onRetry={flash.retry} />}
                {currentFlashcardItem && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-emerald-700">
                        {currentFlashcardItem.lesson.subject} • {currentFlashcardItem.lesson.grade}
                      </span>
                      <span className="tabular-nums text-[11px] text-slate-600">
                        Карта #{(flashcardIndex % interleavedFlashcards.length) + 1} / {interleavedFlashcards.length}
                      </span>
                    </div>

                    {/* Interactive Flip Card Box */}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={isFlashcardFlipped ? 'Покажи въпроса' : 'Покажи отговора'}
                      onClick={() => setIsFlashcardFlipped(!isFlashcardFlipped)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setIsFlashcardFlipped(!isFlashcardFlipped);
                        }
                      }}
                      className={`min-h-[210px] p-5 rounded-2xl border transition-colors cursor-pointer flex flex-col justify-between select-none ${
                        isFlashcardFlipped
                          ? 'bg-emerald-50 border-emerald-300'
                          : 'bg-white hover:bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className={isFlashcardFlipped ? 'text-emerald-700' : 'text-slate-600'}>
                          {isFlashcardFlipped ? 'Отговор / формула' : 'Въпрос / термин — кликни, за да обърнеш'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white text-slate-900 text-[10px]">
                          {isFlashcardFlipped ? 'Гръб' : 'Лице'}
                        </span>
                      </div>

                      <div className="my-auto py-3">
                        <p
                          className={`leading-relaxed ${
                            isFlashcardFlipped
                              ? 'text-xs sm:text-sm text-emerald-900 font-medium'
                              : 'text-sm sm:text-base text-slate-900 font-bold'
                          }`}
                        >
                          {isFlashcardFlipped ? currentFlashcardItem.card.back : currentFlashcardItem.card.front}
                        </p>
                      </div>

                      <div className="text-[11px] text-slate-500 flex items-center justify-between pt-2 border-t border-slate-200">
                        <span className="truncate max-w-[230px]">
                          Урок: {currentFlashcardItem.lesson.title}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          Обърни
                        </span>
                      </div>
                    </div>

                    {/* Controls */}
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsFlashcardFlipped(!isFlashcardFlipped)}
                        className="min-h-10 py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 transition-colors cursor-pointer"
                      >
                        {isFlashcardFlipped ? 'Виж въпроса' : 'Виж отговора'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setKnownFlashcardsCount((prev) => prev + 1);
                          setIsFlashcardFlipped(false);
                          setFlashcardIndex((prev) => (prev + 1) % Math.max(1, interleavedFlashcards.length));
                        }}
                        className="min-h-10 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-brand-sapphire hover:bg-brand-sapphire-dark text-white text-xs font-bold transition-colors cursor-pointer shadow-sm"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Знам го
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsFlashcardFlipped(false);
                          setFlashcardIndex((prev) => (prev + 1) % Math.max(1, interleavedFlashcards.length));
                        }}
                        className="min-h-10 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Следваща
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => {
                    if (currentFlashcardItem) {
                      onSelectLesson?.(currentFlashcardItem.lesson, 'flashcards');
                    } else {
                      onNavigateTab('flashcards');
                    }
                  }}
                  className="inline-flex items-center gap-1 text-slate-900 hover:text-emerald-700 font-semibold cursor-pointer"
                >
                  Всички флашкарти към урока
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('blitz')}
                  className="inline-flex items-center gap-1 text-slate-900 hover:text-emerald-700 font-semibold cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  60-сек. блиц
                </button>
              </div>
            </div>
      </section>
    </div>
  );
};
