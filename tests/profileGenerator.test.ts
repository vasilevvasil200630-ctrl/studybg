import { beforeAll, describe, expect, it } from 'vitest';
import { loadFullCurriculumLessons } from '../src/data/curriculumDatabase';
import { EXAM_PAPERS } from '../src/data/examPapers';
import { EXAM_BLUEPRINTS, blueprintMax, blueprintMinutes, blueprintTasks } from '../src/data/examBlueprints';
import { MATH_CHOICE } from '../src/data/profileExam/mathChoice';
import * as NUM from '../src/data/profileExam/numberTasks';
import { generateProfileDzi, type GeneratorBank } from '../src/lib/examGenerator/profile';
import { createRng } from '../src/lib/examGenerator/rng';
import { validateExamPaper, type ExamPaper } from '../src/lib/examPaperScoring';

let bank: GeneratorBank;
beforeAll(async () => { bank = { lessons: await loadFullCurriculumLessons(), papers: EXAM_PAPERS }; });

const PROFILE = EXAM_BLUEPRINTS.filter((b) => b.group === 'Втора матура: профилирана подготовка');
const tasks = (p: ExamPaper) => p.sections.flatMap((s) => s.questions);

describe('форматите на МОН', () => {
  it('БЕЛ и математика съвпадат с официалните варианти от 2026 г.', () => {
    for (const [id, paperId] of [['bel', 'official-dzi-bel-2026'], ['math', 'official-dzi-math-2026']]) {
      const official = EXAM_PAPERS.find((p) => p.id === paperId)!;
      const b = EXAM_BLUEPRINTS.find((x) => x.id === id)!;
      expect(b.parts.flatMap((p) => p.points)).toEqual(tasks(official).map((q) => q.points));
      expect(b.parts.map((p) => p.minutes)).toEqual(official.timedParts!.map((p) => p.minutes));
    }
  });
  it('сборът на точките и броят на задачите са верни', () => {
    const facts: Record<string, [number, number, number]> = {
      bel: [41, 100, 240], math: [18, 100, 240], bio: [50, 100, 240], chem: [34, 100, 240], phys: [40, 60, 240], hist: [26, 100, 240], geo: [41, 100, 240], phil: [32, 100, 240],
      inf: [28, 100, 240], it: [28, 100, 240], entr: [45, 100, 240], arts: [41, 100, 240], music: [40, 60, 240], en: [45, 100, 240], de: [45, 100, 240], fr: [45, 100, 240], es: [45, 100, 240], ru: [45, 100, 240],
    };
    expect(EXAM_BLUEPRINTS.map((b) => b.id).sort()).toEqual(Object.keys(facts).sort());
    for (const b of EXAM_BLUEPRINTS) expect([b.id, blueprintTasks(b), blueprintMax(b), blueprintMinutes(b)]).toEqual([b.id, ...facts[b.id]]);
  });
});

describe('генерираните профилирани матури', () => {
  it.each(PROFILE.map((b) => b.id))('%s: 120 варианта са валидни и следват формата', (id) => {
    const b = EXAM_BLUEPRINTS.find((x) => x.id === id)!;
    const seen = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) {
      const p = generateProfileDzi(id, seed, bank);
      expect(validateExamPaper(p), `${id} ${seed}`).toEqual([]);
      expect(tasks(p).map((q) => q.points), `${id} ${seed}`).toEqual(b.parts.flatMap((x) => x.points));
      const prompts = tasks(p).map((q) => q.prompt + (q.kind === 'multi' ? q.parts.map((x) => x.prompt).join() : ''));
      expect(new Set(prompts).size, `${id} ${seed}: повтарящи се задачи`).toBe(prompts.length);
      expect(JSON.stringify(p), `${id} ${seed}`).not.toMatch(/\bundefined \?|\$\{/);
      seen.add(prompts.join());
    }
    expect(seen.size).toBe(120);
  }, 180_000);
  it('един и същ номер дава един и същ вариант', () => {
    expect(generateProfileDzi('bio', 77, bank)).toEqual(generateProfileDzi('bio', 77, bank));
  });
});

describe('задачите с генерирани числа', () => {
  it('математика: четири различни отговора при всички числа', () => {
    MATH_CHOICE.forEach((t, i) => {
      for (let s = 1; s <= 400; s++) {
        const m = t.make(createRng(s * 31 + i));
        expect(new Set([m.right, ...m.wrong]).size, `шаблон ${i}: ${m.prompt} ${m.right} | ${m.wrong}`).toBe(4);
        expect(JSON.stringify(m)).not.toMatch(/undefined|NaN|Infinity|\+ 0x/);
      }
    });
  });
  it('числата са крайни и подточките имат отговор', () => {
    for (const [name, list] of Object.entries(NUM)) (list as typeof NUM.PHYSICS_TASKS).forEach((t, i) => {
      for (let s = 1; s <= 150; s++) {
        const task = t(createRng(s * 17 + i));
        for (const p of task.parts) {
          if (p.answer.type === 'number') expect(p.answer.acceptedAnswers[0], `${name} ${i}`).toMatch(/^-?\d+(,\d{1,4})?$/);
          if (p.answer.type === 'pick') expect(new Set(p.answer.options).size, `${name} ${i}`).toBe(p.answer.options.length);
        }
      }
    });
  });
});
