import { describe, expect, it } from 'vitest';
import {
  computeUserXpAndLevel,
  dropUntouchedSeed,
  getWeekKey,
  rollWeeklyPlan,
  type UserStudyProgress
} from '../src/services/studyProgressService';
import { mergeStudyProgress } from '../src/services/authService';

const base: UserStudyProgress = {
  targetExam: 'dzi_bel',
  dailyGoalMinutes: 45,
  targetGrade: 6.0,
  masteredLessonIds: [],
  masteredAuthorIds: [],
  grammarQuestionsSolved: 0,
  grammarBestStreak: 0,
  completedWeeklyDays: [],
  activeDaysHistory: ['2026-12-26']
};
const seed = {
  ...base,
  masteredLessonIds: ['bel-botev-poeziya', 'history-april-uprising'],
  masteredAuthorIds: ['botev', 'vazov', 'aleko'],
  grammarQuestionsSolved: 5,
  grammarBestStreak: 4,
  completedWeeklyDays: ['mon', 'tue']
};
const stats = { examAttemptsCount: 0, resolvedErrorsCount: 0, leitnerBox5Count: 0 };

describe('седмичен план', () => {
  it('седмицата започва в понеделник, включително за неделя и през Нова година', () => {
    expect(getWeekKey(new Date(2026, 11, 27))).toBe('2026-12-21');
    expect(getWeekKey(new Date(2026, 11, 28))).toBe('2026-12-28');
    expect(getWeekKey(new Date(2027, 0, 1))).toBe('2026-12-28');
  });

  it('в същата седмица отметките остават, в нова се изчистват', () => {
    const p = { ...base, completedWeeklyDays: ['mon', 'tue', 'wed'], weeklyDaysWeek: '2026-12-21' };
    expect(rollWeeklyPlan(p, '2026-12-21').completedWeeklyDays).toHaveLength(3);
    const next = rollWeeklyPlan(p, '2026-12-28');
    expect(next.completedWeeklyDays).toEqual([]);
    expect(next.bestWeeklyDays).toBe(3);
    expect(rollWeeklyPlan(next, '2026-12-28')).toBe(next);
  });

  it('точките не падат при нова седмица', () => {
    const p = { ...base, completedWeeklyDays: ['mon', 'tue', 'wed'], weeklyDaysWeek: '2026-12-21' };
    const before = computeUserXpAndLevel(p, stats).totalXp;
    expect(computeUserXpAndLevel(rollWeeklyPlan(p, '2026-12-28'), stats).totalXp).toBe(before);
  });

  it('отметки от стара седмица в облака не се връщат', () => {
    const local = { ...base, completedWeeklyDays: ['mon'], weeklyDaysWeek: '2026-12-28' };
    const old = { ...base, completedWeeklyDays: ['fri', 'sat'], weeklyDaysWeek: '2026-12-21' };
    expect(mergeStudyProgress(local, old).completedWeeklyDays).toEqual(['mon']);
    const same = { ...old, weeklyDaysWeek: '2026-12-28' };
    expect(mergeStudyProgress(local, same).completedWeeklyDays).toEqual(['mon', 'fri', 'sat']);
  });
});

describe('предварително попълнен напредък', () => {
  it('недокоснат начален набор се изчиства, също и от облака', () => {
    const clean = dropUntouchedSeed(seed);
    expect(clean.masteredLessonIds).toEqual([]);
    expect(clean.masteredAuthorIds).toEqual([]);
    expect(clean.grammarQuestionsSolved).toBe(0);
    const merged = mergeStudyProgress({ ...base, weeklyDaysWeek: '2026-12-21' }, seed);
    expect(merged.masteredLessonIds).toEqual([]);
    expect(merged.masteredAuthorIds).toEqual([]);
  });

  it('всяка реална работа на ученика пази записа непокътнат', () => {
    for (const change of [
      { masteredLessonIds: [...seed.masteredLessonIds, 'x'] },
      { masteredAuthorIds: ['botev', 'vazov'] },
      { grammarQuestionsSolved: 6 },
      { completedWeeklyDays: ['mon', 'tue', 'wed'] }
    ]) {
      const p = { ...seed, ...change };
      expect(dropUntouchedSeed(p)).toBe(p);
    }
  });
});
