import type { LessonCard, LessonData, LessonMeta } from '../types';
import { cardStem, decodeLessonIndex, decodeSearchIndex, type LessonIndexEntry, type WordSearch } from '../lib/lessonIndexCodec';
import { registerLessonPlaces } from '../lib/lessonOrder';
import { CURRICULUM_LESSONS, ensureNotebookChecklist } from './curriculumDatabase';

/** Уроците от базовия пакет са в самото приложение */
export const CORE_PACK = 'core';

/** Пази обещанието, но не и неуспеха: след връщане на връзката следващият опит започва отначало */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let known: Promise<T> | null = null;
  return () => {
    known ??= load().catch((e: unknown) => {
      known = null;
      throw e;
    });
    return known;
  };
}

interface LessonIndex {
  entries: LessonIndexEntry[];
  cards: LessonCard[];
  at: Map<string, number>;
}

const loadIndex = once(async (): Promise<LessonIndex> => {
  const entries = decodeLessonIndex((await import('./lessonIndex/lessons.tsv?raw')).default);
  registerLessonPlaces(entries.map((e) => [e.card.id, e.place]));
  return { entries, cards: entries.map((e) => e.card), at: new Map(entries.map((e, i) => [e.card.id, i])) };
});

/** Всички уроци в реда на програмата — заглавия и данни за списъците, без съдържанието */
export const loadLessonCards = async (): Promise<LessonCard[]> => (await loadIndex()).cards;

export interface DeepSearch {
  search: WordSearch;
  indexOf: (id: string) => number | undefined;
}

/** Търсене и в конспектите, и в картите; сваля се едва когато някой търси */
export const loadLessonSearch = once(async (): Promise<DeepSearch> => {
  const [{ at }, raw] = await Promise.all([loadIndex(), import('./lessonIndex/search.txt?raw')]);
  return { search: decodeSearchIndex(raw.default), indexOf: (id) => at.get(id) };
});

const loaded = new Map<string, LessonData>(CURRICULUM_LESSONS.map((l) => [l.id, l]));
const packs = new Map<string, () => Promise<void>>();

function loadPack(pack: string): Promise<void> {
  if (pack === CORE_PACK) return Promise.resolve();
  let load = packs.get(pack);
  if (!load) {
    load = once(async () => {
      const { readLessonPack } = await import('./lessonPacks');
      for (const lesson of await readLessonPack(pack)) loaded.set(lesson.id, ensureNotebookChecklist(lesson));
    });
    packs.set(pack, load);
  }
  return load();
}

/** Урокът, ако съдържанието му вече е свалено */
export const getLoadedLesson = (id: string): LessonData | undefined => loaded.get(id);

/** Собствен урок (от сканирани записки) — само в тази сесия */
export function rememberLesson(lesson: LessonData): void {
  loaded.set(lesson.id, lesson);
}

/** Съдържанието на уроците в дадения ред; непознатите id се пропускат */
export async function loadLessons(ids: readonly string[]): Promise<LessonData[]> {
  const missing = ids.filter((id) => !loaded.has(id));
  if (missing.length) {
    const { entries, at } = await loadIndex();
    const needed = new Set(missing.flatMap((id) => (at.has(id) ? [entries[at.get(id)!].card.pack] : [])));
    await Promise.all([...needed].map(loadPack));
  }
  return ids.flatMap((id) => loaded.get(id) ?? []);
}

export const loadLesson = async (id: string): Promise<LessonData | undefined> => (await loadLessons([id]))[0];

/** Другите уроци по същата тема от програмата — от тях са допълнителните въпроси в теста */
export async function loadSameTopicLessons(lesson: LessonMeta): Promise<LessonData[]> {
  const topics = new Set(lesson.monTopicIds ?? []);
  if (!topics.size) return [];
  const cards = await loadLessonCards();
  return loadLessons(
    cards.filter((c) => c.id !== lesson.id && c.subject === lesson.subject && c.monTopicIds?.some((t) => topics.has(t))).map((c) => c.id)
  );
}

/** Уроците, чието id започва така (напр. „mon-pp-bio-“), в реда на програмата */
export async function loadLessonsByPrefix(prefix: string): Promise<LessonData[]> {
  return loadLessons((await loadLessonCards()).filter((c) => c.id.startsWith(prefix)).map((c) => c.id));
}

/** Уроците, на които са дадените флашкарти */
export async function loadLessonsOfCards(cardIds: readonly string[]): Promise<LessonData[]> {
  if (!cardIds.length) return [];
  const stems = new Set(cardIds.map(cardStem));
  const { entries } = await loadIndex();
  return loadLessons(entries.filter((e) => e.cardStems.some((s) => stems.has(s))).map((e) => e.card.id));
}
