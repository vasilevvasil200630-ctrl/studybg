// Сглобява двата файла в src/data/lessonIndex: списъка с уроците и думите за търсене.
export const INDEX_FILE = 'src/data/lessonIndex/lessons.tsv';
export const SEARCH_FILE = 'src/data/lessonIndex/search.txt';

/** @param load зарежда модул от сайта по адрес, напр. server.ssrLoadModule */
export async function buildLessonIndex(load) {
  const { loadFullCurriculumLessons, CURRICULUM_LESSONS } = await load('/src/data/curriculumDatabase.ts');
  const { LESSON_PACKS, readLessonPack } = await load('/src/data/lessonPacks.ts');
  const { encodeLessonIndex, encodeSearchIndex } = await load('/src/lib/lessonIndexCodec.ts');
  const { lessonPlace } = await load('/src/lib/lessonOrder.ts');
  const lessons = await loadFullCurriculumLessons();

  // Някои файлове само събират уроците от други; верният пакет е най-малкият, в който е урокът
  const packOf = new Map();
  for (const pack of LESSON_PACKS) {
    const ids = (await readLessonPack(pack)).map((l) => l.id);
    for (const id of ids) {
      const known = packOf.get(id);
      if (!known || ids.length < known.size) packOf.set(id, { pack, size: ids.length });
    }
  }
  for (const l of CURRICULUM_LESSONS) packOf.set(l.id, { pack: 'core', size: 0 });
  const orphan = lessons.filter((l) => !packOf.has(l.id)).map((l) => l.id);
  if (orphan.length) throw new Error(`Уроци без файл: ${orphan.join(', ')}`);

  return {
    lessons,
    index: encodeLessonIndex(lessons, (id) => packOf.get(id).pack, (id) => lessonPlace(id)),
    search: encodeSearchIndex(lessons),
  };
}
