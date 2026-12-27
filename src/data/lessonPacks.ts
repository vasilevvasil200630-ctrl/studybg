import type { LessonData } from '../types';

// Всеки файл с уроци е отделен пакет, който се сваля само когато трябва урок от него.
// Кой урок в кой файл е, пише в указателя (scripts/lib/lessonIndex.mjs го обновява).
const FILES = import.meta.glob<Record<string, unknown>>([
  './monLessons/*.ts',
  '!./monLessons/group*.ts',
  '!./monLessons/index.ts',
  '!./monLessons/hydrateMonLessons.ts',
  '!./monLessons/writeLessons.ts',
  './curriculumExpansionLessons*.ts',
  './curriculumCorePack.ts',
  './vocationalEngineeringLessons.ts',
]);

const fileOf = (pack: string) => `./${pack}.ts`;

/** Имената на всички пакети */
export const LESSON_PACKS: readonly string[] = Object.keys(FILES).map((f) => f.slice(2, -3));

const isLesson = (x: unknown): x is LessonData => typeof x === 'object' && x !== null && 'quiz' in x && 'summary' in x;

/** Уроците в пакета, както са записани във файла */
export async function readLessonPack(pack: string): Promise<LessonData[]> {
  const load = FILES[fileOf(pack)];
  if (!load) throw new Error(`Няма пакет с уроци „${pack}“`);
  return Object.values(await load()).flatMap((v) => (Array.isArray(v) ? v.filter(isLesson) : []));
}
