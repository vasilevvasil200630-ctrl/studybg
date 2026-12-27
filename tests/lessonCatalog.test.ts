import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { INDEX_FILE, SEARCH_FILE, buildLessonIndex } from '../scripts/lib/lessonIndex.mjs';
import { loadFullCurriculumLessons } from '../src/data/curriculumDatabase';
import { cardStem, decodeSearchIndex, searchLessonCards, snippet } from '../src/lib/lessonIndexCodec';
import { lessonNeighbours, lessonPlace } from '../src/lib/lessonOrder';
import type { LessonData } from '../src/types';

const MODULES: Record<string, () => Promise<unknown>> = {
  '/src/data/curriculumDatabase.ts': () => import('../src/data/curriculumDatabase'),
  '/src/data/lessonPacks.ts': () => import('../src/data/lessonPacks'),
  '/src/lib/lessonIndexCodec.ts': () => import('../src/lib/lessonIndexCodec'),
  '/src/lib/lessonOrder.ts': () => import('../src/lib/lessonOrder'),
};
const read = (file: string) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

let full: LessonData[];
beforeAll(async () => {
  full = await loadFullCurriculumLessons();
}, 120_000);

describe('указател на уроците', () => {
  it('отговаря на уроците в сайта (иначе: node scripts/sync-lesson-counts.mjs)', async () => {
    const built = await buildLessonIndex((url: string) => MODULES[url]());
    expect(read(INDEX_FILE) === built.index).toBe(true);
    expect(read(SEARCH_FILE) === built.search).toBe(true);
  }, 120_000);

  it('местата и съседните теми са същите като при пълното подреждане', async () => {
    const plain = (p: ReturnType<typeof lessonPlace>) => ({ ...p, order: 0 });
    const before = full.map((l) => plain(lessonPlace(l.id)));
    const nav = lessonNeighbours(full, full[500].id)!;
    const { loadLessonCards } = await import('../src/data/lessonCatalog');
    const cards = await loadLessonCards();
    expect(cards.map((c) => plain(lessonPlace(c.id)))).toEqual(before);
    const light = lessonNeighbours(cards, full[500].id)!;
    expect([light.position, light.total, light.previous?.id, light.next?.id]).toEqual([nav.position, nav.total, nav.previous?.id, nav.next?.id]);
  });

  it('всеки урок се отваря от своя файл със същото съдържание', async () => {
    const { loadLessonCards, loadLessons } = await import('../src/data/lessonCatalog');
    const cards = await loadLessonCards();
    expect(cards.map((c) => c.id)).toEqual(full.map((l) => l.id));
    const loaded = await loadLessons(cards.map((c) => c.id));
    expect(loaded.length).toBe(full.length);
    expect(loaded.filter((l, i) => JSON.stringify(l) !== JSON.stringify(full[i])).map((l) => l.id)).toEqual([]);
    expect(cards.filter((c, i) => c.quizCount !== full[i].quiz.length || c.cardCount !== full[i].flashcards.length)).toEqual([]);
  }, 120_000);

  it('намира урока на всяка флашкарта', async () => {
    const { loadLessonsOfCards } = await import('../src/data/lessonCatalog');
    for (const l of full.filter((_, i) => i % 20 === 0)) {
      const id = l.flashcards.at(-1)!.id;
      const found = await loadLessonsOfCards([id]);
      expect(found.some((x) => x.id === l.id), `${l.id} ${cardStem(id)}`).toBe(true);
    }
  });

  it('търсенето намира думи от картите и конспекта, които не се виждат в списъка', async () => {
    const { loadLessonCards } = await import('../src/data/lessonCatalog');
    const cards = await loadLessonCards();
    const at = new Map(cards.map((c, i) => [c.id, i]));
    const deep = { search: decodeSearchIndex(read(SEARCH_FILE)), indexOf: (id: string) => at.get(id) };
    const text = (l: LessonData) => [l.title, l.summary.overview, ...l.summary.keyPoints, ...l.flashcards.flatMap((f) => [f.front, f.back])].join(' ').toLowerCase();
    for (const word of ['фотосинтеза', 'никотиана', 'дискриминанта', 'subjuntivo']) {
      const expected = full.filter((l) => new RegExp(`(?<!\\p{L})${word}`, 'u').test(text(l))).map((l) => l.id);
      const found = new Set(searchLessonCards(cards, word, deep).map((c) => c.id));
      expect(expected.length, word).toBeGreaterThan(0);
      expect(expected.filter((id) => !found.has(id)), word).toEqual([]);
    }
    expect(searchLessonCards(cards, 'щщщщъъъъ', deep)).toEqual([]);
  });

  it('откъсът не реже дума и не оставя отворена формула', () => {
    expect(snippet('кратък текст')).toBe('кратък текст');
    const cut = snippet(`${'дума '.repeat(29)}има $a^2 + b^2 = c^2$ и още много текст след формулата`);
    expect(cut.endsWith('…')).toBe(true);
    expect((cut.match(/\$/g) ?? []).length % 2).toBe(0);
  });

  it('един урок сваля само своя файл', async () => {
    vi.resetModules();
    const { getLoadedLesson, loadLesson, loadLessonCards } = await import('../src/data/lessonCatalog');
    const cards = await loadLessonCards();
    const own = cards.find((c) => c.pack.endsWith('/esA1'))!;
    expect((await loadLesson(own.id))?.quiz.length).toBe(own.quizCount);
    expect([...new Set(cards.filter((c) => c.pack !== 'core' && getLoadedLesson(c.id)).map((c) => c.pack))]).toEqual([own.pack]);
    expect(await loadLesson('няма-такъв-урок')).toBeUndefined();
  });
});
