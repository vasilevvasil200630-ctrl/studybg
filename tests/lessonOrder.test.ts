import { beforeAll, describe, expect, it } from 'vitest';
import type { LessonData } from '../src/types';
import { LESSON_SUBJECTS, LESSON_GRADES } from '../src/types';
import { loadFullCurriculumLessons } from '../src/data/curriculumDatabase';
import { LEGACY_LESSON_TOPICS, PLANNED_PROGRAMS, plannedTopicIds } from '../src/data/monCurriculum/plannedPrograms';
import { loadMonCatalog, practiceTopics } from '../src/data/monCurriculum';
import { interleaveBySubject, isLessonForGrade, lessonNeighbours, lessonPlace } from '../src/lib/lessonOrder';

let lessons: LessonData[];
beforeAll(async () => {
  lessons = await loadFullCurriculumLessons();
}, 60_000);

describe('ред на уроците', () => {
  it('класовете вървят от 5. към 12., без връщане назад', () => {
    const grades = lessons.map((l) => {
      const p = lessonPlace(l.id)!;
      return p.section === 0 ? p.grades[0] : p.grades[p.grades.length - 1];
    });
    expect(grades).toEqual([...grades].sort((a, b) => a - b));
    expect(grades[0]).toBe(5);
    expect(grades[grades.length - 1]).toBe(12);
  });

  it('уроците по всяка програма следват реда на темите от документа', async () => {
    for (const program of await loadMonCatalog()) {
      const order = new Map(practiceTopics(program).map((t, i) => [t.id, i]));
      const seen = lessons
        .filter((l) => lessonPlace(l.id)!.groupKey.startsWith(`${program.id}|`) && l.monTopicIds?.some((id) => order.has(id)))
        .map((l) => Math.min(...l.monTopicIds!.filter((id) => order.has(id)).map((id) => order.get(id)!)));
      expect(seen, program.id).toEqual([...seen].sort((a, b) => a - b));
    }
  });

  it('съседните теми са в същата програма и сочат една към друга', () => {
    const math = lessons.filter((l) => lessonPlace(l.id)!.groupKey === '8-math|Математика');
    expect(math.length).toBeGreaterThan(5);
    const first = lessonNeighbours(lessons, math[0].id)!;
    expect(first).toMatchObject({ position: 1, total: math.length, groupLabel: 'Математика, 8. клас' });
    expect(first.previous).toBeUndefined();
    expect(first.next!.id).toBe(math[1].id);
    expect(lessonNeighbours(lessons, math[1].id)!.previous!.id).toBe(math[0].id);
    expect(lessonNeighbours(lessons, math[math.length - 1].id)!.next).toBeUndefined();
    expect(lessonNeighbours(lessons, 'няма-такъв-урок')).toBeNull();
  });

  it('профилираната подготовка е и за 11., и за 12. клас', () => {
    const pp = lessons.find((l) => l.monTopicIds?.[0]?.startsWith('pp-math:'))!;
    expect(isLessonForGrade(pp, 11) && isLessonForGrade(pp, 12)).toBe(true);
    expect(isLessonForGrade(pp, 10)).toBe(false);
    expect(lessonPlace(pp.id)!.groupLabel).toBe('Математика, 11.–12. клас (профил)');
  });

  it('смесеният тренажор сменя предмета и не губи уроци', () => {
    const mixed = interleaveBySubject(lessons);
    expect(new Set(mixed.map((l) => l.id)).size).toBe(lessons.length);
    expect(mixed[0].subject).not.toBe(mixed[1].subject);
  });
});

describe('план за липсващите уроци', () => {
  it('темите имат уникални номера, които не се застъпват с каталога', async () => {
    const ids = plannedTopicIds();
    expect(new Set(ids).size).toBe(ids.length);
    const catalog = await loadMonCatalog();
    const catalogIds = new Set(catalog.flatMap((p) => p.modules.flatMap((m) => m.topics.map((t) => t.id))));
    expect(ids.filter((id) => catalogIds.has(id))).toEqual([]);
  });

  it('всяка програма сочи официален документ, валиден клас и предмет и непразни заглавия', () => {
    for (const p of PLANNED_PROGRAMS) {
      expect(p.url).toMatch(/^https:\/\/www\.mon\.bg\/nfs\/.+\.pdf$/);
      expect(LESSON_GRADES).toContain(p.grade);
      for (const m of p.modules) {
        expect(LESSON_SUBJECTS).toContain(m.subject);
        expect(m.topics.length, `${p.id} ${m.title}`).toBeGreaterThan(0);
        for (const t of m.topics) expect(t.title.length, t.id).toBeGreaterThan(2);
      }
    }
  });

  it('по-старите уроци сочат съществуващи теми', () => {
    const ids = new Set(plannedTopicIds());
    const lessonIds = new Set(lessons.map((l) => l.id));
    for (const [lessonId, topics] of Object.entries(LEGACY_LESSON_TOPICS)) {
      expect(lessonIds.has(lessonId), lessonId).toBe(true);
      for (const t of topics) expect(ids.has(t), t).toBe(true);
    }
  });

  it('всяка тема от каталога за 8.–12. клас има урок', async () => {
    const covered = new Set(lessons.flatMap((l) => l.monTopicIds ?? []));
    for (const program of await loadMonCatalog()) {
      if (!program.testable) continue;
      expect(practiceTopics(program).filter((t) => !covered.has(t.id)).map((t) => t.id), program.id).toEqual([]);
    }
  });
});
