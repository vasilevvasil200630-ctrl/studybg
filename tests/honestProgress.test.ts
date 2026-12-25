import { beforeEach, describe, expect, it, vi } from 'vitest';
import { studyProgressService } from '../src/services/studyProgressService';
import { errorBankService } from '../src/services/errorBankService';
import { examHistoryService, type ExamAttemptRecord } from '../src/services/examHistoryService';
import { parentPortalService } from '../src/services/parentPortalService';
import { isExcellentResult } from '../src/components/QuizView';
import { CURRICULUM_LESSONS } from '../src/data/curriculumDatabase';
import { buildWeeklyDigestHtml } from '../src/services/mailingService';

let store: Record<string, string> = {};
beforeEach(() => {
  store = {};
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
    removeItem: (k: string) => {
      delete store[k];
    }
  });
});

const [lessonA, lessonB] = CURRICULUM_LESSONS.filter((l) => l.quiz.length > 1);

describe('Напредъкът показва само реално свършеното', () => {
  it('нов ученик започва от нула', () => {
    const p = studyProgressService.getProgress();
    expect(p.masteredLessonIds).toEqual([]);
    expect(p.masteredAuthorIds).toEqual([]);
    expect(p.grammarQuestionsSolved).toBe(0);
    expect(p.completedWeeklyDays).toEqual([]);
  });

  it('поредицата прекъсва след пропуснати дни, а рекордът остава', () => {
    const progress = studyProgressService.getProgress();
    studyProgressService.saveProgress({
      ...progress,
      activeDaysHistory: ['2020-01-01', '2020-01-02', '2020-01-03'],
      currentDailyStreak: 3
    });
    const p = studyProgressService.getProgress();
    expect(p.currentDailyStreak).toBe(1);
    expect(p.longestDailyStreak).toBe(3);
  });

  it('отчетът за родители не измисля проценти без решени симулации', () => {
    const data = parentPortalService.computeChildPortalData(CURRICULUM_LESSONS);
    expect(data).toMatchObject({ averageExamPercent: null, estimatedGrade: null, totalTestsDone: 0, weakAreas: [], strengths: [] });
    expect(data.bel.averagePercent).toBeNull();
    expect(data.math.averagePercent).toBeNull();

    const digest = parentPortalService.buildStudentWeeklyDigestData(CURRICULUM_LESSONS);
    expect(digest).toMatchObject({ testsCompleted: 0, avgScorePercent: null, weakAreasResolved: [] });
    expect(buildWeeklyDigestHtml(digest)).not.toContain('null');
  });

  it('смята отчета от реалните симулации и разделя БЕЛ от другите предмети', () => {
    const attempt = (id: string, subject: string, totalPoints: number) =>
      ({ id, subject, totalPoints, lessonTitle: `Вариант ${id}`, timestamp: new Date().toISOString(), gradeNumeric: 5, durationMinutes: 60 }) as ExamAttemptRecord;
    examHistoryService.saveAttempts([attempt('1', 'Български език и литература', 90), attempt('2', 'Биология и ЗО', 50)]);
    const data = parentPortalService.computeChildPortalData(CURRICULUM_LESSONS);
    expect(data.averageExamPercent).toBe(70);
    expect(data.estimatedGrade).toContain('Много добър');
    expect(data.bel).toEqual({ averagePercent: 90, testsDone: 1 });
    expect(data.math).toEqual({ averagePercent: 50, testsDone: 1 });
    expect(data.strengths[0].valueLabel).toBe('90% на симулация');
  });
});

describe('Банка с грешки при тестове с повтарящи се номера', () => {
  it('пази два различни въпроса с един и същ номер', () => {
    errorBankService.recordQuizError({ ...lessonA.quiz[0], id: 1 }, lessonA, 0);
    errorBankService.recordQuizError({ ...lessonA.quiz[1], id: 1 }, lessonA, 0);
    errorBankService.recordQuizError({ ...lessonB.quiz[0], id: 1 }, lessonB, 0);
    const errors = errorBankService.getAllErrors();
    expect(errors).toHaveLength(3);
    expect(new Set(errors.map((e) => e.id)).size).toBe(3);
  });

  it('не дублира един въпрос и го отбелязва като преодолян след верен отговор', () => {
    errorBankService.recordQuizError({ ...lessonA.quiz[0], id: 1 }, lessonA, 0);
    errorBankService.recordQuizError({ ...lessonA.quiz[0], id: 7 }, lessonA, 1);
    expect(errorBankService.getAllErrors()).toHaveLength(1);
    errorBankService.resolveQuizError(lessonA.quiz[0]);
    expect(errorBankService.getUnresolvedCount()).toBe(0);
  });

  it('Отличен започва от 5.50', () => {
    expect(isExcellentResult(9, 10)).toBe(true);
    expect(isExcellentResult(8, 10)).toBe(false);
    expect(isExcellentResult(0, 0)).toBe(false);
  });
});
