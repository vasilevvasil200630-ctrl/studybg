import type { LessonData } from '../types';

const KEY = 'studybg_last_lesson_v1';

export interface LastLesson {
  id: string;
  title: string;
  subject: string;
  grade: string;
}

/** Последният урок, който ученикът сам е отворил — за „Продължи“ на началната страница */
export function rememberLastLesson(lesson: Pick<LessonData, 'id' | 'title' | 'subject' | 'grade'>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id: lesson.id, title: lesson.title, subject: lesson.subject, grade: lesson.grade }));
  } catch {
    // Пълно или забранено хранилище — просто няма да има пряк път
  }
}

export function readLastLesson(): LastLesson | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<LastLesson> | null;
    return v && typeof v.id === 'string' && typeof v.title === 'string' && v.title
      ? { id: v.id, title: v.title, subject: String(v.subject ?? ''), grade: String(v.grade ?? '') }
      : null;
  } catch {
    return null;
  }
}
