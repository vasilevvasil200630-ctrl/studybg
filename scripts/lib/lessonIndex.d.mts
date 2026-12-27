import type { LessonData } from '../../src/types';

export const INDEX_FILE: string;
export const SEARCH_FILE: string;
export function buildLessonIndex(
  load: (url: string) => Promise<unknown>
): Promise<{ lessons: LessonData[]; index: string; search: string }>;
