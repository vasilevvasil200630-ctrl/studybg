/**
 * Родителски портал и седмичен аналитичен дайджест (пренесени от МатураПлюс и адаптирани за StudyBG — ДЗИ и гимназиален етап по МОН).
 */

import { studyProgressService, LOCAL_DATA_MUTATED_EVENT } from './studyProgressService';
import { examHistoryService } from './examHistoryService';
import { errorBankService } from './errorBankService';
import { getCachedGoogleProfile } from './authService';
import { LITERATURE_CANON } from '../data/literatureDatabase';
import { pointsToGrade } from '../lib/monGradeScale';
import type { WeeklyDigestData } from './mailingService';
import type { LessonData } from '../types';

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 6;
const PARENT_PORTAL_STORAGE_KEY = 'studybg_parent_portal_v1';

export type Subject = 'БЕЛ' | 'Математика';

const MATH_KEYWORDS = [
  'математика',
  'уравнение',
  'неравенство',
  'триъгълник',
  'четириъгълник',
  'трапец',
  'успоредник',
  'правоъгълник',
  'квадрат',
  'ромб',
  'процент',
  'пропорция',
  'питагор',
  'статистика',
  'вероятност',
  'степен',
  'многоъгълник',
  'рационални',
  'прогреси',
  'логарит',
  'тригонометр',
  'функция',
  'производн',
  'стереометр'
];

export function generateParentCode(): string {
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    const idx = Math.floor(Math.random() * ALPHABET.length);
    out += ALPHABET[idx];
  }
  return out;
}

/**
 * Само главни букви и цифри. Без замяна O/I/L → 0/1: нито родителските, нито ученическите
 * кодове съдържат 0 или 1, а ученическите съдържат „L“.
 */
export function normalizeParentCode(raw: string): string {
  return raw.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/**
 * Кодът без префикса „MP-“ на ученическия код. Префиксът се маха само при повече от 6 знака,
 * защото и 6-знаков родителски код може да започва с „MP“.
 */
export function stripStudentCodePrefix(normalized: string): string {
  return normalized.length > 6 && normalized.startsWith('MP') ? normalized.slice(2) : normalized;
}

export function classifySubject(
  subject: string | undefined | null,
  topic: string | undefined | null
): Subject {
  const s = (subject ?? '').toLowerCase();
  if (s.startsWith('мат') || s.includes('stem') || s.includes('физик') || s.includes('информат')) {
    return 'Математика';
  }
  if (
    s.startsWith('бел') ||
    s.includes('български') ||
    s.includes('литератур') ||
    s.includes('правопис') ||
    s.includes('пунктуац')
  ) {
    return 'БЕЛ';
  }
  const t = (topic ?? '').toLowerCase();
  if (MATH_KEYWORDS.some((kw) => t.includes(kw))) return 'Математика';
  return 'БЕЛ';
}

export type WeakArea = {
  category: string;
  subject: Subject;
  description: string;
  occurrences: number;
  examples: string[];
};

export function detectCategory(subject: Subject, text: string): string {
  const t = text.toLowerCase();
  if (subject === 'БЕЛ') {
    if (/(запет|пункт|тире|двоеточ|скоб|точка и запет)/i.test(t)) return 'Пунктуация';
    if (/(правопис|пълен член|кратък член|слято|полуслято|разделно|главна буква|двойно)/i.test(t)) {
      return 'Правопис и членуване';
    }
    if (/(сложно|съставно|подчинен|съюз|изречение|синтакс)/i.test(t)) return 'Сложни изречения';
    if (/(преизказн|минало|време|глагол|причастие|деепричастие|учтива)/i.test(t)) {
      return 'Глаголни форми и учтива форма';
    }
    if (/(стил|повторен|разговорн|канцеларизъм|пароним|лексик)/i.test(t)) return 'Лексикална и стилна норма';
    if (/(литератур|цитат|образ|мотив|символ|композиц|жанр|автор)/i.test(t)) return 'Литературен канон за ДЗИ';
    if (/(теза|аргумент|заключен|структур|есе|интерпретатив)/i.test(t)) return 'Задача 41 (Есе / ЛИС)';
    return 'Обща езикова култура';
  }
  if (/(неравен)/i.test(t)) return 'Неравенства';
  if (/(уравнен)/i.test(t)) return 'Уравнения';
  if (/(питагор|тригонометр|синус|косинус)/i.test(t)) return 'Тригонометрия и метрични зависимости';
  if (/(триъгълн|четириъгълн|трапец|успоредник|ромб|квадрат|правоъгълн|многоъгълн|стереометр|пирамид|призм)/i.test(t)) {
    return 'Геометрия и стереометрия';
  }
  if (/(прогреси|редиц|лихв|процент|пропорц)/i.test(t)) return 'Прогресии и финансови задачи';
  if (/(степен|коре|логарит)/i.test(t)) return 'Степени и логаритми';
  if (/(вероятност|комбинатор)/i.test(t)) return 'Комбинаторика и вероятности';
  if (/(статистик|средно|медиана|мода|функци|производн|екстремум)/i.test(t)) {
    return 'Функции и статистика';
  }
  return 'Алгебрични преобразувания';
}

export function descriptionFor(subject: Subject, category: string): string {
  const MAP: Record<string, string> = {
    'Пунктуация': 'Пропуска или бърка запетаи в сложните изречения и обособените части.',
    'Правопис и членуване': 'Грешки при пълен/кратък член (-ът/-я), слято писане или главна буква.',
    'Сложни изречения': 'Бърка видовете сложни съставни изречения и синтактичните връзки.',
    'Глаголни форми и учтива форма': 'Греши при глаголни времена, причастия и учтива форма.',
    'Лексикална и стилна норма': 'Колебания при пароними, фразеологизми и стилна уместност.',
    'Литературен канон за ДЗИ': 'Нужда от преговор на междутекстови връзки, жанрове и цитати.',
    'Задача 41 (Есе / ЛИС)': 'Укрепване на тезата и аргументативната верига за Модул 3 на ДЗИ.',
    'Обща езикова култура': 'Дребни граматични колебания в тестовия Модул 1.',
    'Неравенства': 'Греши при решаване на квадратни и дробни неравенства.',
    'Уравнения': 'Пропуска допустими стойности или знак при решаване на уравнения.',
    'Тригонометрия и метрични зависимости': 'Колебания при синусова/косинусова теорема и тригонометрични тъждества.',
    'Геометрия и стереометрия': 'Нужда от затвърждаване на формулите за лица, обеми и елементи на фигурите.',
    'Прогресии и финансови задачи': 'Бърка формулите за общ член и сума на аритметична/геометрична прогресия.',
    'Степени и логаритми': 'Греши при свойствата на корените, степените и логаритмите.',
    'Комбинаторика и вероятности': 'Не разграничава пермутации, вариации и комбинации при класическа вероятност.',
    'Функции и статистика': 'Смесва изследване на функция, екстремуми и статистически характеристики.',
    'Алгебрични преобразувания': 'Пропуска знак или ред на действията при тъждествени преобразувания.'
  };
  const suffix = subject === 'БЕЛ' ? ' (ДЗИ БЕЛ)' : ' (Профилиращ / МАТ)';
  return (MAP[category] ?? category) + suffix;
}

export function bucketByCategory(raw: { subject: Subject; text: string }[]): WeakArea[] {
  const buckets = new Map<string, WeakArea>();
  for (const { subject, text } of raw) {
    const category = detectCategory(subject, text);
    const key = `${subject}::${category}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.occurrences += 1;
      if (existing.examples.length < 3 && !existing.examples.includes(text)) {
        existing.examples.push(text);
      }
    } else {
      buckets.set(key, {
        subject,
        category,
        description: descriptionFor(subject, category),
        occurrences: 1,
        examples: [text]
      });
    }
  }
  return Array.from(buckets.values()).sort((a, b) => b.occurrences - a.occurrences);
}

export function computeTargetMinutesPerWeek(hoursPerDay: number, studyDaysCount: number): number {
  return Math.max(0, hoursPerDay * studyDaysCount * 60);
}

export interface ParentPortalStoredState {
  studentCode: string;
  parentEmail: string | null;
  isConnected: boolean;
  linkedAt: string | null;
  studentName?: string;
}

/**
 * Слива локалното и облачното състояние на Родителския портал между устройствата.
 * Запазва активната връзка с родителския имейл и синхронизира ученическия код (MP-XXXXXX).
 */
export function mergeParentPortalState(
  local: ParentPortalStoredState,
  cloud: Partial<ParentPortalStoredState> | null | undefined
): ParentPortalStoredState {
  if (!cloud || typeof cloud !== 'object') {
    return local;
  }

  const cloudCleanCode =
    typeof cloud.studentCode === 'string' && cloud.studentCode.trim()
      ? stripStudentCodePrefix(normalizeParentCode(cloud.studentCode))
      : '';
  const localCleanCode = stripStudentCodePrefix(normalizeParentCode(local.studentCode));

  const studentCode =
    cloudCleanCode.length === CODE_LENGTH
      ? `MP-${cloudCleanCode}`
      : localCleanCode.length === CODE_LENGTH
      ? `MP-${localCleanCode}`
      : local.studentCode;

  const localConnected = Boolean(local.isConnected && local.parentEmail);
  const cloudConnected = Boolean(cloud.isConnected && typeof cloud.parentEmail === 'string' && cloud.parentEmail.trim());

  let parentEmail: string | null = local.parentEmail;
  let isConnected = localConnected;
  let linkedAt: string | null = local.linkedAt;

  if (localConnected && cloudConnected) {
    const localTime = local.linkedAt ? Date.parse(local.linkedAt) : 0;
    const cloudTime = typeof cloud.linkedAt === 'string' ? Date.parse(cloud.linkedAt) : 0;
    if ((Number.isNaN(cloudTime) ? 0 : cloudTime) > (Number.isNaN(localTime) ? 0 : localTime)) {
      parentEmail = cloud.parentEmail!.trim().toLowerCase();
      linkedAt = cloud.linkedAt ?? local.linkedAt;
    }
  } else if (cloudConnected) {
    parentEmail = cloud.parentEmail!.trim().toLowerCase();
    isConnected = true;
    linkedAt = typeof cloud.linkedAt === 'string' ? cloud.linkedAt : new Date().toISOString();
  }

  return {
    studentCode,
    parentEmail,
    isConnected,
    linkedAt,
    studentName: local.studentName || (typeof cloud.studentName === 'string' ? cloud.studentName : undefined)
  };
}

export interface PortalChildData {
  id: string;
  name: string;
  email: string;
  studentCode: string;
  grade: number;
  /** Среден резултат от изпитните симулации; null, докато няма решена симулация */
  averageExamPercent: number | null;
  /** Оценка по скалата на МОН за този среден резултат; null без шестобално оценен опит */
  estimatedGrade: string | null;
  totalTestsDone: number;
  math: {
    averagePercent: number | null;
    testsDone: number;
  };
  bel: {
    averagePercent: number | null;
    testsDone: number;
  };
  weakAreas: Array<{
    topic: string;
    subject: 'MATH' | 'BEL';
    count: number;
    /** Реален показател: брой грешки, резултат от симулация, брой верни задачи */
    valueLabel: string;
  }>;
  strengths: Array<{
    topic: string;
    subject: 'MATH' | 'BEL';
    count: number;
    /** Реален показател: брой грешки, резултат от симулация, брой верни задачи */
    valueLabel: string;
  }>;
  recentAttempts: Array<{
    id: string;
    subject: 'MATH' | 'BEL';
    topic: string;
    score: number;
    maxScore: number;
    scorePercent: number;
    timeSpentSec: number;
    completedAt: string;
  }>;
  topicMastery: {
    totalCurriculumTopics: number;
    masteredCount: number;
    overallProgressPct: number;
    recentlyMastered: Array<{
      topicId: string;
      title: string;
      subject: 'bel' | 'math';
      badgeName: string;
      badgeIcon: string;
    }>;
    needsReview: Array<{
      topicId: string;
      title: string;
      subject: 'bel' | 'math';
      reason: string;
    }>;
  };
}

/** БЕЛ или друг предмет: решава предметът на урока, а темата — само ако предметът липсва */
function isBelItem(subject: string | undefined | null, topic: string): boolean {
  const s = (subject ?? '').trim();
  if (s) return /^бел|български|литератур|правопис|пунктуац/i.test(s);
  return classifySubject(s, topic) === 'БЕЛ';
}

const averagePoints = (attempts: { totalPoints: number }[]): number | null =>
  attempts.length > 0
    ? Math.min(100, Math.round(attempts.reduce((sum, a) => sum + a.totalPoints, 0) / attempts.length))
    : null;

const mistakesLabel = (n: number) => (n === 1 ? '1 грешка' : `${n} грешки`);

export const parentPortalService = {
  getState(): ParentPortalStoredState {
    try {
      const raw = localStorage.getItem(PARENT_PORTAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ParentPortalStoredState>;
        if (parsed.studentCode && parsed.studentCode.trim()) {
          const cleanCode = stripStudentCodePrefix(normalizeParentCode(parsed.studentCode));
          return {
            studentCode: `MP-${cleanCode || generateParentCode()}`,
            parentEmail: parsed.parentEmail ?? null,
            isConnected: Boolean(parsed.isConnected && parsed.parentEmail),
            linkedAt: parsed.linkedAt ?? null,
            studentName: parsed.studentName
          };
        }
      }
    } catch {
      // ignore storage errors
    }

    const initial: ParentPortalStoredState = {
      studentCode: `MP-${generateParentCode()}`,
      parentEmail: null,
      isConnected: false,
      linkedAt: null
    };
    this.saveState(initial, { silentCloudTrigger: true });
    return initial;
  },

  saveState(state: ParentPortalStoredState, options?: { silentCloudTrigger?: boolean }): void {
    try {
      localStorage.setItem(PARENT_PORTAL_STORAGE_KEY, JSON.stringify(state));
      if (!options?.silentCloudTrigger && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent(LOCAL_DATA_MUTATED_EVENT, { detail: { source: 'parent_portal' } })
        );
      }
    } catch {
      // ignore storage errors
    }
  },

  regenerateCode(): string {
    const current = this.getState();
    const nextCode = `MP-${generateParentCode()}`;
    this.saveState({
      ...current,
      studentCode: nextCode
    });
    return nextCode;
  },

  connectParent(email: string): ParentPortalStoredState {
    const current = this.getState();
    const cleanEmail = email.trim().toLowerCase();
    const nextState: ParentPortalStoredState = {
      ...current,
      parentEmail: cleanEmail,
      isConnected: true,
      linkedAt: new Date().toISOString()
    };
    this.saveState(nextState);
    return nextState;
  },

  disconnectParent(): ParentPortalStoredState {
    const current = this.getState();
    const nextState: ParentPortalStoredState = {
      ...current,
      parentEmail: null,
      isConnected: false,
      linkedAt: null
    };
    this.saveState(nextState);
    return nextState;
  },

  /**
   * Изчислява пълните данни за Родителския портал от реалния прогрес на ученика в StudyBG.
   */
  computeChildPortalData(lessons: LessonData[] = []): PortalChildData {
    const state = this.getState();
    const progress = studyProgressService.getProgress();
    const googleProfile = getCachedGoogleProfile();
    const attempts = examHistoryService.getAllAttempts();
    const allErrors = errorBankService.getAllErrors();
    const unresolvedErrors = allErrors.filter((e) => !e.resolved);

    const studentName =
      (googleProfile && !googleProfile.isAnonymous && googleProfile.fullName) ||
      state.studentName ||
      'Зрелостник (StudyBG)';
    const studentEmail =
      (googleProfile && !googleProfile.isAnonymous && googleProfile.email) || '';

    const belAttempts = attempts.filter((a) => isBelItem(a.subject, a.lessonTitle));
    const otherAttempts = attempts.filter((a) => !isBelItem(a.subject, a.lessonTitle));

    // Всички проценти идват само от решени симулации — без тях няма прогноза
    const averageExamPercent = averagePoints(attempts);
    const gradedAverage = averagePoints(attempts.filter((a) => a.gradeNumeric !== null));
    const grade = gradedAverage === null ? null : pointsToGrade(gradedAverage);

    // Проблемни зони: активните грешки, групирани по дял (БЕЛ, математика) или по предмет и урок
    const languageAndMath: { subject: Subject; text: string }[] = [];
    const otherErrors = new Map<string, number>();
    for (const err of unresolvedErrors) {
      const text = `${err.lessonTitle}: ${err.questionOrRequirement}`;
      if (isBelItem(err.subject, err.lessonTitle)) languageAndMath.push({ subject: 'БЕЛ', text });
      else if ((err.subject ?? '').toLowerCase().startsWith('мат')) languageAndMath.push({ subject: 'Математика', text });
      else {
        const key = err.subject ? `${err.subject} — ${err.lessonTitle}` : err.lessonTitle;
        otherErrors.set(key, (otherErrors.get(key) ?? 0) + 1);
      }
    }
    const weakAreas: PortalChildData['weakAreas'] = [
      ...bucketByCategory(languageAndMath).map((w) => ({
        topic: `${w.subject} — ${w.category}`,
        subject: w.subject === 'Математика' ? ('MATH' as const) : ('BEL' as const),
        count: w.occurrences,
        valueLabel: mistakesLabel(w.occurrences)
      })),
      ...[...otherErrors].map(([topic, count]) => ({
        topic,
        subject: 'MATH' as const,
        count,
        valueLabel: mistakesLabel(count)
      }))
    ]
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    for (const att of attempts) {
      if (weakAreas.length >= 5) break;
      if (att.totalPoints < 65) {
        weakAreas.push({
          topic: att.lessonTitle,
          subject: isBelItem(att.subject, att.lessonTitle) ? 'BEL' : 'MATH',
          count: 1,
          valueLabel: `${Math.round(att.totalPoints)}% на симулация`
        });
      }
    }

    // Силни страни: симулации с >= 80%, отметнати автори, решени задачи
    const strengths: PortalChildData['strengths'] = [];
    for (const att of attempts) {
      if (att.totalPoints >= 80 && strengths.length < 4) {
        strengths.push({
          topic: att.lessonTitle,
          subject: isBelItem(att.subject, att.lessonTitle) ? 'BEL' : 'MATH',
          count: 1,
          valueLabel: `${Math.min(100, Math.round(att.totalPoints))}% на симулация`
        });
      }
    }
    const masteredAuthors = LITERATURE_CANON.filter((a) => progress.masteredAuthorIds.includes(a.id));
    for (const author of masteredAuthors.slice(0, 3)) {
      if (strengths.length >= 4) break;
      strengths.push({
        topic: `Литературен канон за ДЗИ: ${author.name}`,
        subject: 'BEL',
        count: 1,
        valueLabel: 'отбелязан като научен'
      });
    }
    if (progress.grammarQuestionsSolved >= 5 && strengths.length < 4) {
      strengths.push({
        topic: 'Модул 1 БЕЛ: езикови задачи',
        subject: 'BEL',
        count: progress.grammarQuestionsSolved,
        valueLabel: `${progress.grammarQuestionsSolved} верни`
      });
    }

    const recentAttempts: PortalChildData['recentAttempts'] = attempts.slice(0, 10).map((a) => ({
      id: a.id,
      subject: isBelItem(a.subject, a.lessonTitle) ? 'BEL' : 'MATH',
      topic: a.lessonTitle,
      score: Math.round(a.totalPoints),
      maxScore: 100,
      scorePercent: Math.min(100, Math.round(a.totalPoints)),
      timeSpentSec: a.timeSpentSeconds || a.durationMinutes * 60,
      completedAt: a.timestamp
    }));

    // Recently mastered topics (автори от канона + уроци)
    const recentlyMastered: PortalChildData['topicMastery']['recentlyMastered'] = [];
    const lessonMap = new Map(lessons.map((l) => [l.id, l]));

    for (const lessonId of progress.masteredLessonIds.slice(-4).reverse()) {
      const l = lessonMap.get(lessonId);
      const title = l ? l.title : lessonId;
      recentlyMastered.push({
        topicId: lessonId,
        title,
        subject: isBelItem(l?.subject, title) ? 'bel' : 'math',
        badgeName: 'Усвоен конспект МОН',
        badgeIcon: '🎓'
      });
    }

    for (const authorId of progress.masteredAuthorIds.slice(-3).reverse()) {
      if (recentlyMastered.length >= 5) break;
      const author = LITERATURE_CANON.find((a) => a.id === authorId);
      if (author) {
        recentlyMastered.push({
          topicId: author.id,
          title: `${author.name} (${author.works.map((w) => w.title).join(', ')})`,
          subject: 'bel',
          badgeName: 'Канон ДЗИ 12. клас',
          badgeIcon: '📚'
        });
      }
    }

    const needsReview: PortalChildData['topicMastery']['needsReview'] = unresolvedErrors
      .slice(0, 4)
      .map((err, idx) => ({
        topicId: err.id || `err-${idx}`,
        title: err.lessonTitle,
        subject: isBelItem(err.subject, err.lessonTitle) ? 'bel' : 'math',
        reason: `Допусната грешка: ${err.questionOrRequirement.slice(0, 75)}${err.questionOrRequirement.length > 75 ? '…' : ''}`
      }));

    const totalCanonAndCoreTopics = LITERATURE_CANON.length + 24; // 39 ключови ядра за ДЗИ
    const masteredCombinedCount = Math.min(
      totalCanonAndCoreTopics,
      progress.masteredAuthorIds.length + progress.masteredLessonIds.length
    );
    const overallProgressPct = Math.min(
      100,
      Math.round((masteredCombinedCount / totalCanonAndCoreTopics) * 100)
    );

    return {
      id: 'primary-student',
      name: studentName,
      email: studentEmail,
      studentCode: state.studentCode,
      grade: 12,
      averageExamPercent,
      estimatedGrade: grade ? `${grade.label} (${grade.numeric.toFixed(2).replace('.', ',')})` : null,
      totalTestsDone: attempts.length,
      bel: { averagePercent: averagePoints(belAttempts), testsDone: belAttempts.length },
      math: { averagePercent: averagePoints(otherAttempts), testsDone: otherAttempts.length },
      weakAreas,
      strengths,
      recentAttempts,
      topicMastery: {
        totalCurriculumTopics: totalCanonAndCoreTopics,
        masteredCount: masteredCombinedCount,
        overallProgressPct,
        recentlyMastered,
        needsReview
      }
    };
  },

  /**
   * Изгражда структурираните данни за седмичния родителски дайджест (buildWeeklyDigestHtml).
   */
  buildStudentWeeklyDigestData(lessons: LessonData[] = []): WeeklyDigestData {
    const progress = studyProgressService.getProgress();
    const childData = this.computeChildPortalData(lessons);
    const resolvedErrors = errorBankService.getAllErrors().filter((e) => e.resolved);

    const now = new Date();
    const startOfSchoolYear = new Date(
      now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1,
      8,
      15
    );
    const rawWeek = Math.ceil(
      (now.getTime() - startOfSchoolYear.getTime()) / (7 * 24 * 60 * 60 * 1000)
    );
    const weekNumber = Math.min(36, Math.max(1, rawWeek));

    // Само реално записаната активност през последните 7 дни
    const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const activeDays = (progress.activeDaysHistory ?? []).filter(
      (d) => new Date(`${d}T23:59:59`).getTime() > weekAgo
    ).length;
    const weekAttempts = examHistoryService
      .getAllAttempts()
      .filter((a) => new Date(a.timestamp).getTime() >= weekAgo);
    const avgScorePercent = averagePoints(weekAttempts);

    const weakAreasResolved = resolvedErrors.slice(0, 2).map((r) => `${r.lessonTitle} (${r.subject})`);

    const weakAreasToFocus =
      childData.weakAreas.length > 0
        ? childData.weakAreas.slice(0, 3).map((w) => w.topic)
        : childData.topicMastery.needsReview.slice(0, 3).map((n) => `${n.title}: ${n.reason}`);

    const adviceForParent =
      avgScorePercent === null
        ? 'През последните 7 дни няма решена изпитна симулация, затова още не можем да преценим нивото. Насърчете ученика да реши един вариант за ДЗИ или ДИППК — след него отчетът ще покаже реален резултат.'
        : avgScorePercent >= 80
        ? 'Резултатите от симулациите за ДЗИ тази седмица са високи. Похвалете ученика за постоянството и го насърчете да реши още един пълен вариант през уикенда.'
        : 'Има какво да се затвърди по изпитните модули за ДЗИ. Прегледайте заедно въпросите в секция „Банка с грешки“ и отделете 20 минути за преговор с флаш картите.';

    return {
      studentName: childData.name,
      weekNumber,
      activeDays,
      testsCompleted: weekAttempts.length,
      avgScorePercent,
      streakDays: progress.currentDailyStreak ?? 1,
      weakAreasResolved,
      weakAreasToFocus,
      adviceForParent
    };
  }
};
