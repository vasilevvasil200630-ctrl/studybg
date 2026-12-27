import { useEffect, useMemo, useState } from 'react';
import type { LessonCard, LessonData } from '../types';
import { getLoadedLesson, loadLesson, loadLessonSearch, loadSameTopicLessons, type DeepSearch } from '../data/lessonCatalog';
import { searchLessonCards } from './lessonIndexCodec';

/** Съдържанието на урока; undefined, докато се сваля. `failed` — свалянето не успя */
export function useLesson(id: string | undefined): { lesson: LessonData | undefined; failed: boolean; retry: () => void } {
  const [, setArrived] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [failedId, setFailedId] = useState<string | null>(null);
  const lesson = id === undefined ? undefined : getLoadedLesson(id);
  const missing = id !== undefined && !lesson;
  useEffect(() => {
    if (!missing || id === undefined) return;
    let active = true;
    loadLesson(id)
      .then(() => active && setArrived((n) => n + 1))
      .catch(() => active && setFailedId(id));
    return () => {
      active = false;
    };
  }, [id, missing, attempt]);
  return {
    lesson,
    failed: missing && failedId === id,
    retry: () => {
      setFailedId(null);
      setAttempt((n) => n + 1);
    },
  };
}

/** Урокът и другите уроци по същата тема — за нови варианти на теста */
export function useTopicLessons(lesson: LessonData | undefined, enabled: boolean): LessonData[] {
  const [found, setFound] = useState<{ id: string; others: LessonData[] } | null>(null);
  useEffect(() => {
    if (!enabled || !lesson) return;
    let active = true;
    loadSameTopicLessons(lesson)
      .then((others) => active && setFound({ id: lesson.id, others }))
      // Без връзка тестът остава само с въпросите на урока
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [lesson, enabled]);
  return useMemo(() => (lesson ? [lesson, ...(found?.id === lesson.id ? found.others : [])] : []), [lesson, found]);
}

/** Уроците, които отговарят на търсенето. Веднага — по заглавие и начало на конспекта, после и по целия текст */
export function useLessonSearch(lessons: LessonCard[], query: string): LessonCard[] {
  const [deep, setDeep] = useState<DeepSearch | undefined>(undefined);
  const searching = query.trim().length > 0;
  useEffect(() => {
    if (!searching || deep) return;
    let active = true;
    loadLessonSearch()
      .then((d) => active && setDeep(d))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [searching, deep]);
  return useMemo(() => searchLessonCards(lessons, query, deep), [lessons, query, deep]);
}
