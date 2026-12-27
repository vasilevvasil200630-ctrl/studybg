import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Clock,
  Target,
  CheckCircle2,
  Flame,
  Award,
  BookOpen,
  BookMarked,
  PenTool,
  AlertCircle,
  ArrowRight,
  Sparkles,
  TrendingUp,
  ShieldCheck,
  Printer,
  Mail
} from 'lucide-react';
import {
  studyProgressService,
  MON_OFFICIAL_EXAMS,
  MON_EXAM_CALENDAR,
  nextExamSession,
  computeUserXpAndLevel,
  evaluateUserAchievements,
  type MonOfficialExamDate,
  type TargetExamTrack,
  type UserStudyProgress
} from '../services/studyProgressService';
import { errorBankService } from '../services/errorBankService';
import { AUTH_SYNC_EVENT, getCachedGoogleProfile, type GoogleUserProfile } from '../services/authService';
import { LITERATURE_CANON } from '../data/literatureDatabase';
import { GRAMMAR_QUESTIONS } from '../data/grammarDatabase';
import { LESSON_SUBJECTS, type LessonMeta, type LessonSubject } from '../types';
import { isLessonForGrade } from '../lib/lessonOrder';
import { loadStudentProfile } from '../lib/studentProfile';
import type { AppNavTab } from './Navbar';
import { ExcellenceCertificateModal } from './ExcellenceCertificateModal';
import { PlannerExamResults } from './PlannerExamResults';
import { EmailShareModal } from './EmailShareModal';
import { ParentCodeCard } from './ParentCodeCard';
import { ParentPortalView } from './ParentPortalView';

const INITIAL_CHECKLIST_LESSONS = 48;
const CHECKLIST_LOAD_MORE_STEP = 60;

interface LiveExamCountdownGridProps {
  activeExam: MonOfficialExamDate;
}

const LiveExamCountdownGrid: React.FC<LiveExamCountdownGridProps> = React.memo(({ activeExam }) => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const nextSession = nextExamSession(activeExam, now);
  const examDate = nextSession.date;
  const diffMs = Math.max(0, examDate.getTime() - now.getTime());

  const countdownDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const countdownHours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
  const countdownMinutes = Math.floor((diffMs / (1000 * 60)) % 60);
  const countdownSeconds = Math.floor((diffMs / 1000) % 60);

  return (
    <div className="lg:col-span-7 space-y-4">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
        <Clock className="w-4 h-4" />
        <span>
          Оставащо време до {nextSession.label} ({examDate.toLocaleDateString('bg-BG')}
          {nextSession.official ? '' : ' — ориентировъчно, МОН още не е обявил графика'}):
        </span>
      </div>

      <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200 text-center backdrop-blur-xs">
          <div className="text-2xl sm:text-4xl font-bold tabular-nums text-slate-900 tracking-tight">
            {countdownDays}
          </div>
          <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 mt-1">
            Дни
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200 text-center backdrop-blur-xs">
          <div className="text-2xl sm:text-4xl font-bold tabular-nums text-slate-900 tracking-tight">
            {String(countdownHours).padStart(2, '0')}
          </div>
          <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 mt-1">
            Часа
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200 text-center backdrop-blur-xs">
          <div className="text-2xl sm:text-4xl font-bold tabular-nums text-slate-900 tracking-tight">
            {String(countdownMinutes).padStart(2, '0')}
          </div>
          <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 mt-1">
            Минути
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-emerald-200 text-center backdrop-blur-xs">
          <div className="text-2xl sm:text-4xl font-bold tabular-nums text-emerald-700 tracking-tight">
            {String(countdownSeconds).padStart(2, '0')}
          </div>
          <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 mt-1">
            Секунди
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 pt-1">
        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 tabular-nums">
          Времетраене: {activeExam.durationText}
        </span>
        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 tabular-nums">
          Максимум: {activeExam.maxPoints} т.
        </span>
        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200">
          {activeExam.resultText}
        </span>
      </div>
    </div>
  );
});

LiveExamCountdownGrid.displayName = 'LiveExamCountdownGrid';

interface StudyPlannerDashboardProps {
  lessons: LessonMeta[];
  onNavigateTab: (tab: AppNavTab) => void;
  onSelectLesson: (lesson: LessonMeta, preferredTab?: AppNavTab) => void;
  onOpenAuthModal?: () => void;
}

interface WeeklyPlanDay {
  id: string;
  dayName: string;
  focusBadge: string;
  title: string;
  description: string;
  targetTab: AppNavTab;
  actionLabel: string;
  accentClass: string;
}

export const StudyPlannerDashboard: React.FC<StudyPlannerDashboardProps> = ({
  lessons,
  onNavigateTab,
  onSelectLesson,
  onOpenAuthModal
}) => {
  const [progress, setProgress] = useState<UserStudyProgress>(() =>
    studyProgressService.getProgress()
  );
  const [checklistTab, setChecklistTab] = useState<'authors' | 'lessons'>('authors');
  const [visibleChecklistLessons, setVisibleChecklistLessons] = useState(INITIAL_CHECKLIST_LESSONS);
  const [checklistGrade, setChecklistGrade] = useState<number>(() => loadStudentProfile()?.grade ?? 12);
  const [checklistSubject, setChecklistSubject] = useState<LessonSubject>(LESSON_SUBJECTS[0]);
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);
  const [isEmailPlanModalOpen, setIsEmailPlanModalOpen] = useState(false);
  const [showParentPortal, setShowParentPortal] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(new URLSearchParams(window.location.search).get('code'));
  });
  const [googleProfile, setGoogleProfile] = useState<GoogleUserProfile | null>(() => getCachedGoogleProfile());

  useEffect(() => {
    const handleAuthOrProgressSync = () => {
      setProgress(studyProgressService.getProgress());
      setGoogleProfile(getCachedGoogleProfile());
    };
    window.addEventListener(AUTH_SYNC_EVENT, handleAuthOrProgressSync);
    return () => window.removeEventListener(AUTH_SYNC_EVENT, handleAuthOrProgressSync);
  }, []);

  const activeExam =
    MON_OFFICIAL_EXAMS.find(e => e.id === progress.targetExam) || MON_OFFICIAL_EXAMS[0];

  const masteredAuthorSet = useMemo(
    () => new Set(progress.masteredAuthorIds),
    [progress.masteredAuthorIds]
  );
  const masteredLessonSet = useMemo(
    () => new Set(progress.masteredLessonIds),
    [progress.masteredLessonIds]
  );
  const completedDaysSet = useMemo(
    () => new Set(progress.completedWeeklyDays),
    [progress.completedWeeklyDays]
  );

  // Readiness calculations across the 4 core pillars
  const totalAuthors = LITERATURE_CANON.length;
  const masteredAuthorsCount = progress.masteredAuthorIds.length;
  const authorsPercent = Math.min(100, Math.round((masteredAuthorsCount / totalAuthors) * 100));

  const totalLessons = lessons.length;
  const masteredLessonsCount = progress.masteredLessonIds.length;
  const lessonsPercent = Math.min(100, Math.round((masteredLessonsCount / Math.max(1, totalLessons)) * 100));

  const totalGrammarTarget = GRAMMAR_QUESTIONS.length;
  const grammarPercent = Math.min(
    100,
    Math.round((progress.grammarQuestionsSolved / Math.max(1, totalGrammarTarget)) * 100)
  );

  const allErrors = errorBankService.getAllErrors();
  const unresolvedErrorsCount = errorBankService.getUnresolvedCount();
  const errorCleanPercent =
    allErrors.length === 0
      ? 0 // без решени тестове няма какво да се отчита като готовност
      : Math.round(((allErrors.length - unresolvedErrorsCount) / allErrors.length) * 100);

  const overallReadinessPercent = Math.round(
    authorsPercent * 0.3 +
      lessonsPercent * 0.3 +
      grammarPercent * 0.25 +
      errorCleanPercent * 0.15
  );

  const resolvedErrorsCount = allErrors.length - unresolvedErrorsCount;
  const plannerLevelInfo = useMemo(
    () => computeUserXpAndLevel(progress, { resolvedErrorsCount }),
    [progress, resolvedErrorsCount]
  );
  const plannerAchievements = useMemo(
    () => evaluateUserAchievements(progress, { resolvedErrorsCount }),
    [progress, resolvedErrorsCount]
  );
  const unlockedBadgesCount = useMemo(
    () => plannerAchievements.filter(b => b.unlocked).length,
    [plannerAchievements]
  );

  const handleSelectExamTrack = (track: TargetExamTrack) => {
    const updated = studyProgressService.updateSettings({ targetExam: track });
    setProgress(updated);
  };

  const handleSelectDailyGoal = (minutes: 30 | 45 | 60 | 90) => {
    const updated = studyProgressService.updateSettings({ dailyGoalMinutes: minutes });
    setProgress(updated);
  };

  const handleSelectTargetGrade = (grade: 5.0 | 5.5 | 6.0) => {
    const updated = studyProgressService.updateSettings({ targetGrade: grade });
    setProgress(updated);
  };

  const handleToggleAuthor = (authorId: string) => {
    const updated = studyProgressService.toggleMasteredAuthor(authorId);
    setProgress(updated);
  };

  const handleToggleLesson = (lessonId: string) => {
    const updated = studyProgressService.toggleMasteredLesson(lessonId);
    setProgress(updated);
  };

  const handleToggleDay = (dayId: string) => {
    const updated = studyProgressService.toggleCompletedDay(dayId);
    setProgress(updated);
  };

  // Dynamic 7-day study schedule tailored to targetExam and dailyGoalMinutes
  const theoryMin = Math.round(progress.dailyGoalMinutes * 0.4);
  const practiceMin = progress.dailyGoalMinutes - theoryMin;

  const getWeeklySchedule = (track: TargetExamTrack): WeeklyPlanDay[] => {
    if (track === 'dzi_history') {
      return [
        {
          id: 'mon',
          dayName: 'Понеделник',
          focusBadge: `${theoryMin} мин конспект + ${practiceMin} мин тест`,
          title: 'Българско възраждане и Априлско въстание (1876)',
          description: 'Преговор на хронологията, комитетската мрежа на Левски и решаване на 10 тестови въпроса.',
          targetTab: 'summary',
          actionLabel: 'Отвори конспекта',
          accentClass: 'border-amber-200 bg-amber-50/40'
        },
        {
          id: 'tue',
          dayName: 'Вторник',
          focusBadge: `${progress.dailyGoalMinutes} мин архивни извори`,
          title: 'Анализ на исторически документи (Сан Стефано, Берлин и Търновска конституция)',
          description: 'Работа с автентични дипломатически текстове от ЦДА за Модул 2 и Модул 3 на ДЗИ.',
          targetTab: 'cases',
          actionLabel: 'Към Казуси за ДЗИ',
          accentClass: 'border-slate-200 bg-slate-50/40'
        },
        {
          id: 'wed',
          dayName: 'Сряда',
          focusBadge: `${progress.dailyGoalMinutes} мин БЕЛ Модул 1`,
          title: 'Пълен член, запетаи и слято писане за задължителната матура по БЕЛ',
          description: 'Решаване на 10 капана по нормите на БАН със следене на серията от верни отговори.',
          targetTab: 'grammar',
          actionLabel: 'Към Тренажор БЕЛ',
          accentClass: 'border-blue-200 bg-blue-50/40'
        },
        {
          id: 'thu',
          dayName: 'Четвъртък',
          focusBadge: `${theoryMin} мин одит + ${practiceMin} мин карти`,
          title: 'Следосвобожденска България: Съединението (1885) и Независимостта (1908)',
          description: 'Одит на ключовите дати и личности чрез флаш карти за активно припомняне.',
          targetTab: 'flashcards',
          actionLabel: 'Отвори Флаш карти',
          accentClass: 'border-emerald-200 bg-emerald-50/40'
        },
        {
          id: 'fri',
          dayName: 'Петък',
          focusBadge: `${progress.dailyGoalMinutes} мин Литературен канон`,
          title: 'Подготовка за 41. задача: Вазов („Епопея на забравените“) и Ботев',
          description: 'Извличане на 3 микротези и ключови цитати за темата „Паметта, свободата и дългът“.',
          targetTab: 'literature',
          actionLabel: 'Отвори Канона',
          accentClass: 'border-slate-200 bg-slate-50/40'
        },
        {
          id: 'sat',
          dayName: 'Събота',
          focusBadge: 'Пълна изпитна симулация (100 т.)',
          title: 'Тримодулен изпитен симулатор с AI проверка на писмената теза',
          description: 'Решаване на пълен вариант с хронометър и автоматично оценяване по скалата на МОН.',
          targetTab: 'simulator',
          actionLabel: 'Стартирай Симулатора',
          accentClass: 'border-amber-300 bg-amber-50/60'
        },
        {
          id: 'sun',
          dayName: 'Неделя',
          focusBadge: 'Анализ и корекция на грешките',
          title: 'Преглед на Банката с грешки и изчисляване на целевия ВУЗ бал',
          description: 'Изчистване на сгрешените въпроси от седмицата и сверка на точките по Наредба №11.',
          targetTab: 'errorbank',
          actionLabel: 'Отвори Банка с грешки',
          accentClass: 'border-rose-200 bg-rose-50/40'
        }
      ];
    }

    if (track === 'nvo_10') {
      return [
        {
          id: 'mon',
          dayName: 'Понеделник',
          focusBadge: `${progress.dailyGoalMinutes} мин Правопис и Граматика`,
          title: 'Членуване (-ът/-я), двойно „нн“ и учтива форма за НВО 10. клас',
          description: 'Интензивна тренировка върху първите 10 езикови задачи от формата на МОН за 10. клас.',
          targetTab: 'grammar',
          actionLabel: 'Към Тренажор БЕЛ',
          accentClass: 'border-blue-200 bg-blue-50/40'
        },
        {
          id: 'tue',
          dayName: 'Вторник',
          focusBadge: `${theoryMin} мин конспект + ${practiceMin} мин тест`,
          title: 'Литература за 10. клас: Алеко Константинов („Бай Ганьо“) и Елин Пелин',
          description: 'Преговор на сюжетите, конфликтите и нравствените послания с бърз 10-въпросен тест.',
          targetTab: 'summary',
          actionLabel: 'Отвори Конспекта',
          accentClass: 'border-blue-200 bg-blue-50/40'
        },
        {
          id: 'wed',
          dayName: 'Сряда',
          focusBadge: `${progress.dailyGoalMinutes} мин Математика НВО`,
          title: 'Алгебра и геометрия за 10. клас: Прогресии, тригонометрия и функции',
          description: 'Преговор на формулите от справочника на МОН и решаване на задачи от каталога.',
          targetTab: 'catalog',
          actionLabel: 'Избери урок по Математика',
          accentClass: 'border-emerald-200 bg-emerald-50/40'
        },
        {
          id: 'thu',
          dayName: 'Четвъртък',
          focusBadge: `${progress.dailyGoalMinutes} мин Пунктуация`,
          title: 'Запетаи в сложно съставно изречение и деепричастни обороти',
          description: 'Овладяване на правилата за пунктуация и пароними чрез интерактивния тренажор.',
          targetTab: 'grammar',
          actionLabel: 'Към Пунктуация',
          accentClass: 'border-blue-200 bg-blue-50/40'
        },
        {
          id: 'fri',
          dayName: 'Петък',
          focusBadge: `${progress.dailyGoalMinutes} мин Тези и Резюме`,
          title: 'Формулиране на теза и аргументация (Дебелянов, Яворов, Йовков)',
          description: 'Работа с цитатника и структурираните тези за последната задача на НВО.',
          targetTab: 'literature',
          actionLabel: 'Към Литературен Канон',
          accentClass: 'border-slate-200 bg-slate-50/40'
        },
        {
          id: 'sat',
          dayName: 'Събота',
          focusBadge: 'Изпитен Симулатор (90 мин)',
          title: 'Пълен пробен изпит за 10. клас със засичане на време',
          description: 'Проверка на скоростта на работа и автоматична оценка с AI обратна връзка.',
          targetTab: 'simulator',
          actionLabel: 'Стартирай Симулатора',
          accentClass: 'border-amber-300 bg-amber-50/60'
        },
        {
          id: 'sun',
          dayName: 'Неделя',
          focusBadge: 'Корекция и Одит 6.00',
          title: 'Разбор на допуснатите грешки и одит на научените термини',
          description: 'Превръщане на всяко колебание от седмицата в сигурни точки.',
          targetTab: 'errorbank',
          actionLabel: 'Към Банка с грешки',
          accentClass: 'border-rose-200 bg-rose-50/40'
        }
      ];
    }

    // Default: DZI BEL 12th grade (or STEM with BEL mandatory)
    return [
      {
        id: 'mon',
        dayName: 'Понеделник',
        focusBadge: `${progress.dailyGoalMinutes} мин Модул 1 (Граматика)`,
        title: 'Пълен и кратък член (-ът/-я) + Слято, полуслято и разделно писане',
        description: 'Упражняване на капаните с обърнат словоред и сложни прилагателни по речника на БАН.',
        targetTab: 'grammar',
        actionLabel: 'Отвори Тренажор БЕЛ',
        accentClass: 'border-blue-200 bg-blue-50/40'
      },
      {
        id: 'tue',
        dayName: 'Вторник',
        focusBadge: `${progress.dailyGoalMinutes} мин Литературен канон`,
        title: 'Родното и чуждото / Свободата: Ботев, Вазов, Алеко и Талев',
        description: 'Преговор на жанровете, основните конфликти и запаметяване на 4 ключови цитата за 41. задача.',
        targetTab: 'literature',
        actionLabel: 'Отвори Канона',
        accentClass: 'border-slate-200 bg-slate-50/40'
      },
      {
        id: 'wed',
        dayName: 'Сряда',
        focusBadge: `${theoryMin} мин конспект + ${practiceMin} мин одит`,
        title: 'Модернизъм и Символизъм: Пенчо Славейков, Яворов и Дебелянов',
        description: 'Анализ на мотивите за страданието, дома и раздвоената душа + Одит 6.00 на тетрадката.',
        targetTab: 'audit',
        actionLabel: 'Отвори Одит 6.00',
        accentClass: 'border-emerald-200 bg-emerald-50/40'
      },
      {
        id: 'thu',
        dayName: 'Четвъртък',
        focusBadge: `${progress.dailyGoalMinutes} мин Пунктуация и Норма`,
        title: 'Запетаи в сложни съставни изречения, деепричастия, двойно „нн“ и бройна форма',
        description: 'Покриване на всички пунктуационни правила за безгрешен Модул 1 и езикова култура в есето.',
        targetTab: 'grammar',
        actionLabel: 'Към Пунктуация',
        accentClass: 'border-blue-200 bg-blue-50/40'
      },
      {
        id: 'fri',
        dayName: 'Петък',
        focusBadge: `${progress.dailyGoalMinutes} мин Модул 3 (Тези)`,
        title: 'Човекът в обществото, вярата и изборът: Елин Пелин, Йовков, Смирненски, Вапцаров, Димов',
        description: 'Съставяне на 3-компонентна теза за ЛИС и есе с помощта на генератора на тези.',
        targetTab: 'literature',
        actionLabel: 'Към Генератор на тези',
        accentClass: 'border-slate-200 bg-slate-50/40'
      },
      {
        id: 'sat',
        dayName: 'Събота',
        focusBadge: 'Пълна симулация на матурата (100 т.)',
        title: '100-точков Симулатор на МОН + AI Оценител на Есе/ЛИС',
        description: 'Решаване на Модул 1, Модул 2 и написване на текст в Модул 3 с проверка по критериите на МОН.',
        targetTab: 'simulator',
        actionLabel: 'Стартирай 100т. Симулатор',
        accentClass: 'border-amber-300 bg-amber-50/60'
      },
      {
        id: 'sun',
        dayName: 'Неделя',
        focusBadge: 'Ревизия на грешките & ВУЗ Бал',
        title: 'Нулиране на Банката с грешки и проверка на бала по Наредба №11',
        description: 'Пререшаване на сгрешените въпроси и изчисляване на нужните точки за желаната специалност.',
        targetTab: 'calculator',
        actionLabel: 'Отвори МОН Калкулатор',
        accentClass: 'border-blue-200 bg-blue-50/40'
      }
    ];
  };

  const weeklySchedule = getWeeklySchedule(progress.targetExam);
  const completedDaysCount = progress.completedWeeklyDays.length;
  // Чеклистът върви по реда на програмата: класът на ученика, един предмет, темите една след друга
  const checklistSubjects = useMemo(() => {
    const present = new Set(lessons.filter((l) => isLessonForGrade(l, checklistGrade)).map((l) => l.subject));
    return LESSON_SUBJECTS.filter((s) => present.has(s));
  }, [lessons, checklistGrade]);
  const activeChecklistSubject = checklistSubjects.find((s) => s === checklistSubject) ?? checklistSubjects[0];
  const checklistLessons = useMemo(
    () => lessons.filter((l) => l.subject === activeChecklistSubject && isLessonForGrade(l, checklistGrade)),
    [lessons, activeChecklistSubject, checklistGrade]
  );
  const visibleLessonsSlice = checklistLessons.slice(0, visibleChecklistLessons);

  if (showParentPortal) {
    return (
      <ParentPortalView
        lessons={lessons}
        onClose={() => setShowParentPortal(false)}
      />
    );
  }

  return (
    <div className="space-y-8 animate-fadeIn">
      
      {/* ========================================================================= */}
      {/* 1. HERO COUNTDOWN & OVERALL READINESS SCORE */}
      {/* ========================================================================= */}
      <div className="p-6 sm:p-8 rounded-2xl bg-blue-50/60 border border-blue-100 shadow-xs relative overflow-hidden">
        <div className="relative z-10 space-y-6">
          
          {/* Top Bar: Badge & Target Exam Selector Pills */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 pt-1">
                {activeExam.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                {activeExam.officialNote}
              </p>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>
                  Дати по графика на МОН за {MON_EXAM_CALENDAR.schoolYear}:{' '}
                  {activeExam.sessions.map((s) => `${new Date(s.date).toLocaleDateString('bg-BG')} — ${s.label}`).join('; ')} (
                  <a href={MON_EXAM_CALENDAR.url} target="_blank" rel="noopener noreferrer" className="underline decoration-slate-300 underline-offset-2 hover:text-slate-900">
                    {MON_EXAM_CALENDAR.source}
                  </a>
                  )
                </span>
              </p>
            </div>

            {/* Exam Track Switcher */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {MON_OFFICIAL_EXAMS.map(exam => {
                const isSelected = exam.id === progress.targetExam;
                return (
                  <button aria-pressed={isSelected}
                    key={exam.id}
                    onClick={() => handleSelectExamTrack(exam.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-xs ring-1 ring-blue-400'
                        : 'bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-slate-200'
                    }`}
                  >
                    {exam.shortTitle}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Countdown Grid + Overall Readiness Index */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            
            {/* Left 7 cols: Live Countdown Timer isolated in child component */}
            <LiveExamCountdownGrid activeExam={activeExam} />

            {/* Right 5 cols: Personal Readiness Gauge */}
            <div className="lg:col-span-5 p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4" />
                    <span>Индекс на готовност</span>
                  </div>
                  <div className="text-xs text-slate-600">
                    Цел: Отличен ({progress.targetGrade.toFixed(2)})
                  </div>
                </div>
                <div className="text-3xl sm:text-4xl font-bold text-emerald-700 tabular-nums">
                  {overallReadinessPercent}%
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden p-0.5 border border-slate-200">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${Math.max(5, overallReadinessPercent)}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-700">
                <div className="flex items-center gap-1.5">
                  <BookMarked className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Автори: <strong>{masteredAuthorsCount}/{totalAuthors}</strong></span>
                </div>
                <div className="flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-brand-sapphire shrink-0" />
                  <span>Уроци: <strong>{masteredLessonsCount}/{totalLessons}</strong></span>
                </div>
                <div className="flex items-center gap-1.5">
                  <PenTool className="w-3.5 h-3.5 text-brand-sapphire shrink-0" />
                  <span>Модул 1 БЕЛ: <strong>{progress.grammarQuestionsSolved} решени</strong></span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>Рекорд серия: <strong>{progress.grammarBestStreak} поредни</strong></span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsCertModalOpen(true)}
                  className="w-full py-2 px-3 rounded-lg bg-brand-sapphire hover:bg-brand-sapphire-dark text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer"
                >
                  <Award className="w-4 h-4" />
                  <span>Разпечатай напредъка си (PDF / A4)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuthModal?.()}
                  className={`${onOpenAuthModal ? 'flex' : 'hidden'} mt-2 w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-900 font-bold text-xs border border-slate-200 items-center justify-center gap-1.5 transition-all cursor-pointer`}
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span>
                    {googleProfile && !googleProfile.isAnonymous
                      ? `Google Облачен Профил (${googleProfile.fullName})`
                      : 'Свържи с Google Акаунт (Облачен архив на плана)'}
                  </span>
                </button>
              </div>
            </div>

          </div>

        </div>
      </div>

      {/* ========================================================================= */}
      {/* 1.5. XP LEVEL, DAILY STREAK & ACHIEVEMENTS BAR                            */}
      {/* ========================================================================= */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col items-center justify-center shrink-0">
            <span className="text-[10px] font-bold uppercase text-amber-800 leading-none">Ниво</span>
            <span className="text-xl font-bold text-amber-900 tabular-nums leading-tight">
              {plannerLevelInfo.level}
            </span>
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm sm:text-base font-bold text-slate-900 whitespace-nowrap">
                {plannerLevelInfo.title}
              </span>
              <span className="text-xs tabular-nums font-bold px-2 py-0.5 rounded-md whitespace-nowrap bg-blue-50 text-blue-800 border border-blue-200">
                {plannerLevelInfo.totalXp} XP
              </span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200">
                <Flame className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                {progress.currentDailyStreak ?? 1} дни поред (рекорд: {progress.longestDailyStreak ?? 1})
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Отключени значки за постижения: <strong>{unlockedBadgesCount} от {plannerAchievements.length}</strong> • Следващо ниво при <strong>{plannerLevelInfo.nextLevelXp} XP</strong> ({plannerLevelInfo.progressPercent}%)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:max-w-[50%] lg:justify-end">
          {plannerAchievements.slice(0, 4).map((b) => (
            <span
              key={b.id}
              title={`${b.title}: ${b.description}`}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold border ${
                b.unlocked
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-slate-50 text-slate-500 border-slate-200'
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 ${b.unlocked ? 'text-emerald-600' : 'text-slate-400'}`} aria-hidden="true" />
              <span>{b.title}</span>
            </span>
          ))}
          {onOpenAuthModal && (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-brand-sapphire text-xs font-semibold transition-colors cursor-pointer"
            >
              Всички {plannerAchievements.length} значки & Облак →
            </button>
          )}
        </div>
      </div>

      {/* 1.8. РОДИТЕЛСКИ КОНТРОЛ И СЕДМИЧЕН ДАЙДЖЕСТ (ParentCodeCard) */}
      <ParentCodeCard
        lessons={lessons}
        onOpenPortal={() => setShowParentPortal(true)}
      />

      {/* 2. FOUR PILLARS OF READINESS BREAKDOWN CARDS */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Card 1: Literature Canon Mastery */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-slate-50 text-slate-700 border border-slate-200 flex items-center justify-center">
                <BookMarked className="w-4 h-4" />
              </div>
              <span className="text-sm font-bold tabular-nums text-slate-700">{authorsPercent}%</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">Литературен канон</h3>
            <p className="text-xs text-slate-500">
              Преговорени <strong>{masteredAuthorsCount}</strong> от общо <strong>{totalAuthors}</strong> автори в литературния канон на StudyBG.
            </p>
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full bg-slate-600 rounded-full transition-all" style={{ width: `${authorsPercent}%` }} />
            </div>
          </div>
          <button
            onClick={() => onNavigateTab('literature')}
            className="text-xs font-bold text-slate-700 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
          >
            <span>Преговори цитати и тези</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Card 2: Curriculum Topics */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center">
                <BookOpen className="w-4 h-4" />
              </div>
              <span className="text-sm font-bold tabular-nums text-blue-700">{lessonsPercent}%</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">Учебни теми по МОН</h3>
            <p className="text-xs text-slate-500">
              Овладени <strong>{masteredLessonsCount}</strong> от <strong>{totalLessons}</strong> конспекта в учебната програма.
            </p>
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full bg-blue-600 rounded-full transition-all" style={{ width: `${lessonsPercent}%` }} />
            </div>
          </div>
          <button
            onClick={() => onNavigateTab('catalog')}
            className="text-xs font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
          >
            <span>Отвори учебната програма</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Card 3: Grammar Module 1 */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center">
                <PenTool className="w-4 h-4" />
              </div>
              <span className="text-sm font-bold tabular-nums text-blue-700">{grammarPercent}%</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">Тренажор БЕЛ (Модул 1)</h3>
            <p className="text-xs text-slate-500">
              Решени <strong>{progress.grammarQuestionsSolved}</strong> задачи по БАН • Най-добра серия: <strong>{progress.grammarBestStreak}</strong>.
            </p>
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full bg-blue-600 rounded-full transition-all" style={{ width: `${grammarPercent}%` }} />
            </div>
          </div>
          <button
            onClick={() => onNavigateTab('grammar')}
            className="text-xs font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer"
          >
            <span>Тренирай правопис и член</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Card 4: Error Bank Status */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
                {unresolvedErrorsCount === 0 ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600" />
                )}
              </div>
              <span className="text-sm font-bold tabular-nums text-emerald-700">{allErrors.length === 0 ? '—' : `${errorCleanPercent}%`}</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">Досие в Банка с грешки</h3>
            <p className="text-xs text-slate-500">
              {allErrors.length === 0
                ? 'Още няма записани грешки. Реши тест и сгрешените въпроси ще се появят тук.'
                : unresolvedErrorsCount === 0
                ? 'Всички записани грешки са преодолени.'
                : `${unresolvedErrorsCount} активни грешки чакат повторно решаване.`}
            </p>
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full bg-emerald-600 rounded-full transition-all" style={{ width: `${errorCleanPercent}%` }} />
            </div>
          </div>
          <button
            onClick={() => onNavigateTab('errorbank')}
            className="text-xs font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1 cursor-pointer"
          >
            <span>Прегледай банката с грешки</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

      </div>

      {/* 2.5. РЕАЛНИТЕ РЕЗУЛТАТИ ОТ ИЗПИТНИТЕ ВАРИАНТИ ЗА ИЗБРАНИЯ ИЗПИТ */}
      <PlannerExamResults track={activeExam.id} onOpenSimulator={() => onNavigateTab('simulator')} onOpenErrorBank={() => onNavigateTab('errorbank')} />

      {/* ========================================================================= */}
      {/* 3. INTERACTIVE WEEKLY SCHEDULE GENERATOR ("МОЯТ СЕДМИЧЕН ГРАФИК ЗА 6.00") */}
      {/* ========================================================================= */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-6 cv-auto">
        
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Седмичен график за подготовка ({completedDaysCount}/7 дни изпълнени)
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Избери дневното си темпо и отмятай всеки ден след приключване на модула.
            </p>
          </div>

          {/* Daily Tempo & Target Grade Controls */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs">
              {([30, 45, 60, 90] as const).map(mins => (
                <button aria-pressed={progress.dailyGoalMinutes === mins}
                  key={mins}
                  onClick={() => handleSelectDailyGoal(mins)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                    progress.dailyGoalMinutes === mins
                      ? 'bg-white text-blue-700 shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mins} мин/ден
                </button>
              ))}
            </div>

            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs">
              {([5.0, 5.5, 6.0] as const).map(grade => (
                <button aria-pressed={progress.targetGrade === grade}
                  key={grade}
                  onClick={() => handleSelectTargetGrade(grade)}
                  className={`px-2.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                    progress.targetGrade === grade
                      ? 'bg-amber-700 text-white shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Target className="w-3 h-3" />
                  <span>{grade.toFixed(2)}</span>
                </button>
              ))}
            </div>

            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-sapphire hover:bg-brand-sapphire-light text-white text-xs font-bold shadow-2xs cursor-pointer print:hidden"
              title="Разпечатай седмичния план-график и чеклиста във формат A4 за бюрото"
            >
              <Printer className="w-3.5 h-3.5 text-amber-400" />
              <span>Принтирай A4 График</span>
            </button>

            <button
              type="button"
              onClick={() => setIsEmailPlanModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-2xs cursor-pointer print:hidden"
              title="Изпрати индекса на готовност и седмичния план по имейл чрез Resend"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Изпрати отчета по имейл</span>
            </button>
          </div>
        </div>

        {/* 7-Day Plan Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {weeklySchedule.map(day => {
            const isCompleted = completedDaysSet.has(day.id);
            return (
              <div
                key={day.id}
                className={`p-5 rounded-2xl border transition-all flex flex-col justify-between space-y-4 ${
                  isCompleted
                    ? 'bg-emerald-50/50 border-emerald-300 ring-1 ring-emerald-200'
                    : day.accentClass
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                      {day.dayName}
                    </span>
                    <button
                      onClick={() => handleToggleDay(day.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        isCompleted
                          ? 'bg-emerald-700 text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:border-emerald-400'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isCompleted ? 'Готово' : 'Отметни'}</span>
                    </button>
                  </div>

                  <div className="text-[11px] tabular-nums font-semibold text-blue-700 bg-white/80 px-2 py-0.5 rounded border border-slate-200/80 inline-block">
                    {day.focusBadge}
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 leading-snug">
                    {day.title}
                  </h3>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {day.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200/60">
                  <button
                    onClick={() => onNavigateTab(day.targetTab)}
                    className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 hover:text-blue-700 border border-slate-200 hover:border-blue-400 text-xs font-bold flex items-center justify-between transition-all cursor-pointer shadow-2xs"
                  >
                    <span>{day.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {/* 8th Summary Card in Grid: Weekly Bonus Goal */}
          <div className="p-5 rounded-2xl bg-blue-50/60 border border-blue-100 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white text-emerald-700 text-[11px] font-bold">
                <Award className="w-3.5 h-3.5" />
                <span>Седмична равносметка</span>
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {completedDaysCount >= 6
                  ? 'Безупречно темпо за Отличен 6.00!'
                  : `Още ${Math.max(0, 7 - completedDaysCount)} дни до пълна учебна седмица`}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                При {progress.dailyGoalMinutes} мин/ден инвестираш общо{' '}
                <strong>{Math.round((progress.dailyGoalMinutes * 7) / 60 * 10) / 10} астрономически часа</strong>{' '}
                седмично по критериите на МОН.
              </p>
            </div>

            <button
              onClick={() => onNavigateTab('simulator')}
              className="w-full py-2.5 px-4 rounded-xl bg-brand-sapphire hover:bg-brand-sapphire-dark text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <span>Тествай нивото си в 100т. Симулатор</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

      </div>

      {/* ========================================================================= */}
      {/* 4. INTERACTIVE MASTERY CHECKLIST: AUTHORS (15) & CURRICULUM LESSONS */}
      {/* ========================================================================= */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-6 cv-auto">
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              Личен чеклист на овладения материал
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Отбелязвай всеки научен автор и урок — твоят Индекс на готовност горе се преизчислява автоматично.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold self-start sm:self-auto">
            <button aria-pressed={checklistTab === 'authors'}
              onClick={() => setChecklistTab('authors')}
              className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                checklistTab === 'authors'
                  ? 'bg-white text-slate-700 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              15 Автори за ДЗИ ({masteredAuthorsCount}/{totalAuthors})
            </button>
            <button aria-pressed={checklistTab === 'lessons'}
              onClick={() => setChecklistTab('lessons')}
              className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                checklistTab === 'lessons'
                  ? 'bg-white text-blue-700 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Учебни конспекти ({masteredLessonsCount}/{totalLessons})
            </button>
          </div>
        </div>

        {checklistTab === 'authors' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {LITERATURE_CANON.map(author => {
              const isMastered = masteredAuthorSet.has(author.id);
              return (
                <div
                  key={author.id}
                  onClick={() => handleToggleAuthor(author.id)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    isMastered
                      ? 'bg-slate-50/70 border-slate-300 text-slate-950'
                      : 'bg-slate-50/60 hover:bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 ${
                        isMastered
                          ? 'bg-brand-sapphire text-white'
                          : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      {author.avatarText}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold truncate">{author.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {author.works.map(w => w.title).join(', ')}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                      isMastered
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-white text-slate-500 border border-slate-200'
                    }`}
                  >
                    {isMastered ? 'Научен ✓' : 'Очаква'}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <label className="text-xs font-semibold text-slate-700">
                Клас
                <select
                  value={checklistGrade}
                  onChange={(e) => {
                    setChecklistGrade(Number(e.target.value));
                    setVisibleChecklistLessons(INITIAL_CHECKLIST_LESSONS);
                  }}
                  className="mt-1 block w-full sm:w-32 min-h-11 px-3 rounded-xl bg-white border border-slate-300 text-sm text-slate-900"
                >
                  {[5, 6, 7, 8, 9, 10, 11, 12].map((g) => (
                    <option key={g} value={g}>{g}. клас</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-700 min-w-0">
                Предмет
                <select
                  value={activeChecklistSubject ?? ''}
                  onChange={(e) => {
                    setChecklistSubject(e.target.value as LessonSubject);
                    setVisibleChecklistLessons(INITIAL_CHECKLIST_LESSONS);
                  }}
                  className="mt-1 block w-full sm:w-80 min-h-11 px-3 rounded-xl bg-white border border-slate-300 text-sm text-slate-900"
                >
                  {checklistSubjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleLessonsSlice.map((lesson, idx) => {
                const isMastered = masteredLessonSet.has(lesson.id);
                return (
                  <div
                    key={lesson.id}
                    className={`${idx >= 6 ? 'cv-card ' : ''}p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                      isMastered
                        ? 'bg-blue-50/60 border-blue-300'
                        : 'bg-slate-50/60 border-slate-200'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                          Тема {idx + 1}
                        </span>
                        <button
                          onClick={() => handleToggleLesson(lesson.id)}
                          className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            isMastered
                              ? 'bg-emerald-700 text-white'
                              : 'bg-white text-slate-600 border border-slate-200 hover:border-blue-400'
                          }`}
                        >
                          {isMastered ? 'Научен ✓' : 'Отметни'}
                        </button>
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-1 pt-1">
                        {lesson.title}
                      </div>
                    </div>

                    <button
                      onClick={() => onSelectLesson(lesson, 'summary')}
                      className="text-[11px] font-bold text-blue-700 hover:text-blue-900 flex items-center gap-1 cursor-pointer self-start"
                    >
                      <span>Отвори конспекта</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            {checklistLessons.length > visibleChecklistLessons && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleChecklistLessons(prev =>
                      Math.min(checklistLessons.length, prev + CHECKLIST_LOAD_MORE_STEP)
                    )
                  }
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-2xs transition-colors cursor-pointer"
                >
                  Покажи още конспекти ({visibleChecklistLessons} от {checklistLessons.length})
                </button>
              </div>
            )}
          </div>
        )}

      </div>

      {/* ========================================================================= */}
      {/* 5. TARGET SCORE & DIPLOMA STRATEGY MATRIX (ДЗИ / ТРЕТА СПК / ВУЗ)          */}
      {/* ========================================================================= */}
      <div className="p-6 sm:p-8 rounded-2xl bg-blue-50/60 border border-blue-100 shadow-sm space-y-5 cv-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
              <Target className="w-4 h-4" />
              <span>Стратегическа матрица за целева оценка ({progress.targetGrade.toFixed(2)})</span>
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
              Точкова разбивка по модули за постигане на Цел: Отличен {progress.targetGrade.toFixed(2)}
            </h3>
          </div>

          <button
            onClick={() => setIsCertModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-sapphire hover:bg-brand-sapphire-dark text-white font-bold text-xs transition-all cursor-pointer shrink-0"
          >
            <Award className="w-4 h-4" />
            <span>Разпечатай напредъка си (A4)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
            <div className="text-amber-700 font-bold uppercase text-[11px]">
              1. ДЗИ Матура (БЕЛ / Профил — 100 т.)
            </div>
            <div className="text-xl font-bold tabular-nums text-slate-900">
              Минимум {progress.targetGrade >= 5.95 ? '95' : progress.targetGrade >= 5.5 ? '82' : '68'} / 100 т.
            </div>
            <p className="text-slate-600 leading-relaxed">
              • Модул 1 (Тест): цел ≥ 28/30 т.<br />
              • Модул 2 (Практически задачи): цел ≥ 36/40 т.<br />
              • Модул 3 (Задача 41 ИС/Есе): цел ≥ 27/30 т.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
            <div className="text-emerald-700 font-bold uppercase text-[11px]">
              2. ДИППК Трета СПК (Наредба № 1 — 100 т.)
            </div>
            <div className="text-xl font-bold tabular-nums text-slate-900">
              Минимум {progress.targetGrade >= 5.95 ? '98' : progress.targetGrade >= 5.5 ? '92' : '84'} / 100 т.
            </div>
            <p className="text-slate-600 leading-relaxed">
              По чл. 38 от ЗПОО прагът за Среден 3.00 е 50 т., а за Отличен 5.50 са нужни <strong>91,67 т.</strong> (Теория + Защита на дипломен проект пред комисия).
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
            <div className="text-brand-sapphire font-bold uppercase text-[11px]">
              3. Кандидат-студентски прием във ВУЗ (ДЗИ + Диплома)
            </div>
            <div className="text-xl font-bold tabular-nums text-slate-900">
              Минимум {progress.targetGrade >= 5.95 ? '96' : progress.targetGrade >= 5.5 ? '86' : '74'} / 100 т.
            </div>
            <p className="text-slate-600 leading-relaxed">
              Осигурява максимален състезателен бал при кандидатстване по матура в <strong>СУ, МУ, ТУ, УАСГ, УНСС и АУБГ</strong> (утроена оценка от ДЗИ + диплома).
            </p>
          </div>
        </div>
      </div>

      <ExcellenceCertificateModal
        isOpen={isCertModalOpen}
        onClose={() => setIsCertModalOpen(false)}
        achievementTitle="Напредък по „Моят план“"
        examOrTrackLabel={activeExam.title}
        scoreText={`Индекс на готовност: ${overallReadinessPercent}%`}
        gradeLabel={`Цел: Отличен (${progress.targetGrade.toFixed(2)})`}
        highlights={[
          `Автори по канона: ${masteredAuthorsCount}/${totalAuthors}`,
          `Учебни теми: ${masteredLessonsCount}/${totalLessons}`,
          `Модул 1 задачи: ${progress.grammarQuestionsSolved} решени`,
          `Най-дълга серия: ${progress.grammarBestStreak} верни`
        ]}
      />

      <EmailShareModal
        isOpen={isEmailPlanModalOpen}
        onClose={() => setIsEmailPlanModalOpen(false)}
        testResult={{
          lessonTitle: `Седмичен отчет по „Моят План за 6.00“ — ${activeExam.title} (Ниво ${plannerLevelInfo.level}: ${plannerLevelInfo.title}, ${completedDaysCount}/7 дни)`,
          score: overallReadinessPercent,
          total: 100,
          gradeBg: progress.targetGrade,
          missedQuestions: allErrors
            .filter(e => !e.resolved)
            .slice(0, 8)
            .map(e => `[${e.subject}] ${e.questionOrRequirement}`)
        }}
      />

    </div>
  );
};
