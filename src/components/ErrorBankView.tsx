import React, { Suspense, lazy, useState, useEffect } from 'react';
import { copyText } from '../lib/clipboard';
import { AlertCircle, CheckCircle2, RotateCcw, Trash2, Check, BookOpen, ArrowRight, Sparkles, Loader2 } from 'lucide-react';
import { errorBankService, type SavedErrorItem } from '../services/errorBankService';
import { analyzeErrorBankWithGemini, type ErrorBankAiDiagnosis, AI_EXAMINER_LABEL } from '../services/geminiService';
import type { QuizQuestion, LessonData } from '../types';

// Задачите от изпитите ползват изпитния двигател (KaTeX, вариантите) — зареждат се само при нужда
const ExamTaskText = lazy(() => import('./exam-engine/MathText').then((m) => ({ default: m.MathText })));
const MistakesReview = lazy(() => import('./ErrorBankReview').then((m) => ({ default: m.MistakesReview })));

/** Докато се зарежда KaTeX: текстът без знаците за формула */
const PlainTaskText: React.FC<{ text: string }> = ({ text }) => <span className="whitespace-pre-line">{text.replace(/\$/g, '')}</span>;
const TaskText: React.FC<{ text: string }> = ({ text }) => (
  <Suspense fallback={<PlainTaskText text={text} />}>
    <ExamTaskText text={text} />
  </Suspense>
);

interface ErrorBankViewProps {
  onStartCustomQuiz?: (questions: QuizQuestion[]) => void;
  allLessons?: LessonData[];
  onSelectLesson?: (lesson: LessonData) => void;
}

export const ErrorBankView: React.FC<ErrorBankViewProps> = ({
  onStartCustomQuiz,
  allLessons = [],
  onSelectLesson
}) => {
  const [errors, setErrors] = useState<SavedErrorItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'quiz' | 'exam' | 'audit'>('all');
  const [reviewIds, setReviewIds] = useState<string[] | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [aiDiagnosis, setAiDiagnosis] = useState<ErrorBankAiDiagnosis | null>(null);
  const [isAiDiagnosing, setIsAiDiagnosing] = useState<boolean>(false);
  const [aiDiagnosisError, setAiDiagnosisError] = useState<string | null>(null);

  const loadErrors = () => {
    setErrors(errorBankService.getAllErrors());
  };

  useEffect(() => {
    loadErrors();
  }, []);

  const handleToggleResolved = (id: string) => {
    errorBankService.toggleResolved(id);
    loadErrors();
  };

  const handleRemove = (id: string) => {
    errorBankService.removeError(id);
    loadErrors();
  };

  const handleClearAll = () => {
    if (window.confirm('Сигурни ли сте, че искате да изчистите всички запазени грешки?')) {
      errorBankService.clearAll();
      loadErrors();
    }
  };

  const handleCopyNote = (id: string, text: string) => {
    void copyText(text).then((ok) => {
      if (!ok) return;
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const handleOpenLesson = (err: SavedErrorItem) => {
    if (!onSelectLesson) return;
    const target = allLessons.find(l => l.id === err.lessonId || l.title.toLowerCase() === err.lessonTitle.toLowerCase());
    if (target) {
      onSelectLesson(target);
    }
  };

  const filteredErrors = errors.filter(e => {
    if (filter === 'quiz') return e.type === 'quiz_question';
    if (filter === 'audit') return e.type === 'notebook_missing_point';
    if (filter === 'exam') return e.type === 'exam_task';
    return true;
  });

  const unresolvedCount = errors.filter(e => !e.resolved).length;
  const resolvedCount = errors.filter(e => e.resolved).length;

  const examReviewIds = errors.filter((e) => e.type === 'exam_task' && !e.resolved && e.examQuestionId).map((e) => e.examQuestionId as string);

  if (reviewIds) {
    return (
      <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Зареждане на задачите…</div>}>
        <MistakesReview
          questionIds={reviewIds}
          onExit={() => {
            setReviewIds(null);
            loadErrors();
            window.scrollTo({ top: 0 });
          }}
        />
      </Suspense>
    );
  }

  const quizErrorsWithData = errors
    .filter(e => e.type === 'quiz_question' && e.rawQuestionData && !e.resolved)
    .map(e => ({ ...(e.rawQuestionData as QuizQuestion), sourceLessonId: e.lessonId }));

  return (
    <div className="space-y-6">
      
      {/* Top Banner */}
      <div className="p-6 sm:p-7 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded text-xs font-semibold bg-rose-50 border border-rose-200 text-rose-700 mb-1">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Интелигентна банка на допуснатите грешки</span>
          </div>
        </div>

        {/* Action Buttons: Start Practice Quiz & AI Error Diagnosis */}
        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          {errors.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                if (isAiDiagnosing) return;
                setIsAiDiagnosing(true);
                setAiDiagnosisError(null);
                try {
                  const res = await analyzeErrorBankWithGemini({
                    errors: errors.map((e) => ({
                      subject: e.subject,
                      lessonTitle: e.lessonTitle,
                      question: e.questionOrRequirement,
                      correctAnswer: e.correctAnswerOrNote
                    }))
                  });
                  setAiDiagnosis(res);
                } catch (err) {
                  setAiDiagnosisError(err instanceof Error ? err.message : 'Грешка при връзка с AI Екзаминатора.');
                } finally {
                  setIsAiDiagnosing(false);
                }
              }}
              disabled={isAiDiagnosing}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors text-left sm:whitespace-nowrap cursor-pointer"
            >
              {isAiDiagnosing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isAiDiagnosing ? 'Анализирам пропуските...' : `AI диагностика на грешките (${AI_EXAMINER_LABEL})`}</span>
            </button>
          )}

          {examReviewIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setReviewIds(examReviewIds);
                window.scrollTo({ top: 0 });
              }}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Реши отново задачите от изпитите ({examReviewIds.length})</span>
            </button>
          )}

          {quizErrorsWithData.length > 0 && onStartCustomQuiz && (
            <button
              onClick={() => onStartCustomQuiz(quizErrorsWithData)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Генерирай тест само от грешките ({quizErrorsWithData.length})</span>
            </button>
          )}
        </div>
      </div>

      {aiDiagnosisError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {aiDiagnosisError}
        </div>
      )}

      {aiDiagnosis && (
        <div className="p-5 sm:p-6 rounded-2xl bg-blue-950 text-white border border-blue-700 space-y-4 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Персонална AI диагностика & 3-дневен план за наваксване ({AI_EXAMINER_LABEL}):</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">{aiDiagnosis.summary}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-white/10 border border-white/10 space-y-1">
              <div className="text-[11px] font-bold text-rose-300 uppercase">Основни слаби места:</div>
              {aiDiagnosis.weakSpots.map((ws, i) => (
                <div key={i} className="text-xs text-slate-200">• {ws}</div>
              ))}
            </div>
            <div className="p-3.5 rounded-xl bg-white/10 border border-white/10 space-y-1">
              <div className="text-[11px] font-bold text-emerald-300 uppercase">3-дневен план за Отличен 6.00:</div>
              {aiDiagnosis.threeDayActionPlan.map((step, i) => (
                <div key={i} className="text-xs text-slate-200">• {step}</div>
              ))}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-amber-500/20 border border-amber-400/40 text-xs text-amber-200 font-semibold">
            Златно правило: {aiDiagnosis.goldenRuleReminder}
          </div>
        </div>
      )}

      {/* Stats and Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filter === 'all'
                ? 'bg-blue-600 text-white font-semibold shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200'
            }`}
          >
            Всички ({errors.length})
          </button>
          <button aria-pressed={filter === 'quiz'}
            onClick={() => setFilter('quiz')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filter === 'quiz'
                ? 'bg-blue-600 text-white font-semibold shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200'
            }`}
          >
            Сгрешени въпроси ({errors.filter(e => e.type === 'quiz_question').length})
          </button>
          <button aria-pressed={filter === 'exam'}
            onClick={() => setFilter('exam')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filter === 'exam'
                ? 'bg-blue-600 text-white font-semibold shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200'
            }`}
          >
            От изпитните варианти ({errors.filter(e => e.type === 'exam_task').length})
          </button>
          <button aria-pressed={filter === 'audit'}
            onClick={() => setFilter('audit')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filter === 'audit'
                ? 'bg-blue-600 text-white font-semibold shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200'
            }`}
          >
            Липсващи в тетрадката ({errors.filter(e => e.type === 'notebook_missing_point').length})
          </button>
        </div>

        {/* Clear All / Stats */}
        <div className="flex items-center gap-3 self-end sm:self-auto text-xs text-slate-600">
          <span>Нерешени: <strong className="text-rose-600 tabular-nums">{unresolvedCount}</strong></span>
          <span>Усвоени: <strong className="text-emerald-700 tabular-nums">{resolvedCount}</strong></span>
          {errors.length > 0 && (
            <button
              onClick={handleClearAll}
              className="text-xs text-slate-500 hover:text-rose-600 transition-colors ml-2"
            >
              Изчисти всички
            </button>
          )}
        </div>
      </div>

      {/* Error List */}
      {filteredErrors.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200 text-center shadow-2xs">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-3 opacity-90" />
          <h4 className="text-base font-bold text-slate-900">
            Нямате нерешени грешки в този раздел!
          </h4>
          <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto">
            Когато решавате тестове, изпитни варианти или правите одит на тетрадката си, проблемните въпроси ще се записват автоматично тук.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredErrors.map((err) => {
            const isCopied = copiedId === err.id;
            const isExam = err.type === 'exam_task';

            return (
              <div
                key={err.id}
                className={`p-4 sm:p-5 rounded-xl border transition-all ${
                  err.resolved
                    ? 'bg-slate-50/70 border-slate-200 opacity-75'
                    : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="text-xs font-semibold text-emerald-700">
                        {err.subject}
                      </span>
                      <span className="text-[10px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        {err.grade}
                      </span>
                      
                      {/* Active Lesson Link; за задача от изпит — вариантът, от който е */}
                      {isExam ? (
                        <span className="text-xs font-semibold text-slate-700">{err.lessonTitle}</span>
                      ) : (
                        <button
                          onClick={() => handleOpenLesson(err)}
                          className="text-xs text-blue-700 hover:text-blue-800 hover:underline flex items-center gap-1 font-semibold transition-colors"
                          title="Отвори пълния урок в конспекта"
                        >
                          <BookOpen className="w-3 h-3 text-blue-600" />
                          <span>„{err.lessonTitle}“</span>
                        </button>
                      )}

                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                        err.type === 'notebook_missing_point'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        {err.type === 'quiz_question' ? 'Сгрешен въпрос' : isExam ? 'Задача от изпит' : 'Липсва в тетрадката'}
                      </span>
                    </div>

                    <h4 className="text-sm font-semibold text-slate-900 leading-snug">
                      {isExam ? <TaskText text={err.questionOrRequirement} /> : err.questionOrRequirement}
                    </h4>

                    {err.userAnswer && (
                      <div className="mt-1.5 text-xs text-rose-700">
                        Посочен отговор: <span className="line-through">{isExam ? <TaskText text={err.userAnswer} /> : err.userAnswer}</span>
                      </div>
                    )}

                    <div className="mt-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs">
                      <div className="text-emerald-800 font-semibold">
                        Верен отговор / записка: <span>{isExam ? <TaskText text={err.correctAnswerOrNote} /> : err.correctAnswerOrNote}</span>
                      </div>
                      <div className="text-slate-600 text-[11px] leading-relaxed">
                        Обяснение: {isExam ? <TaskText text={err.explanationOrReason} /> : err.explanationOrReason}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:self-start">
                    {onSelectLesson && !isExam && (
                      <button
                        onClick={() => handleOpenLesson(err)}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs border border-blue-200 transition-colors flex items-center gap-1 font-medium"
                        title="Отвори конспекта за този урок"
                      >
                        <span>Към урока</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      onClick={() => handleCopyNote(err.id, err.correctAnswerOrNote)}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs border border-slate-300 transition-colors flex items-center gap-1 shadow-2xs font-medium"
                      title="Копирай за тетрадката"
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <BookOpen className="w-3.5 h-3.5" />}
                      <span>{isCopied ? 'Копирано' : 'Копирай'}</span>
                    </button>

                    <button
                      onClick={() => handleToggleResolved(err.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1 ${
                        err.resolved
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{err.resolved ? 'Отработено' : 'Маркирай като усвоено'}</span>
                    </button>

                    <button
                      onClick={() => handleRemove(err.id)}
                      className="p-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-500 hover:text-rose-600 border border-slate-200 shadow-2xs transition-colors"
                      title="Изтрий"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
};
