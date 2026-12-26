import { describe, expect, it } from 'vitest';
import { EXAM_PAPERS } from '../src/data/examPapers';
import { DIPPK_LEVELS } from '../src/data/examBlueprints';
import { DIPPK_DIRECTIONS } from '../src/data/profileExam/dippkTasks';
import { generateDippk } from '../src/lib/examGenerator/dippk';
import { createRng } from '../src/lib/examGenerator/rng';
import { validateExamPaper } from '../src/lib/examPaperScoring';

const EXPECTED = DIPPK_LEVELS.flatMap((l) => Array.from({ length: l.tasks }, () => l.points));

describe('ДИППК по модела на МОН', () => {
  it('матрицата е 24 задачи и 100 точки', () => {
    expect([EXPECTED.length, EXPECTED.reduce((a, b) => a + b, 0)]).toEqual([24, 100]);
  });
  it('има формат за всяко направление с вариант', () => {
    const inPapers = new Set(EXAM_PAPERS.filter((p) => p.id.startsWith('practice-dippk-')).map((p) => p.id.replace('practice-dippk-', '').replace(/-\d+$/, '')));
    expect(DIPPK_DIRECTIONS.map((d) => d.id).sort()).toEqual([...inPapers].sort());
  });
  it.each(DIPPK_DIRECTIONS.map((d) => d.id))('%s: 100 валидни варианта без повторения', (id) => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      const p = generateDippk(id, seed, EXAM_PAPERS);
      expect(validateExamPaper(p), `${id} ${seed}`).toEqual([]);
      const q = p.sections.flatMap((s) => s.questions);
      expect(q.map((x) => x.points)).toEqual(EXPECTED);
      const stems = q.map((x) => x.prompt.replace(/\nИзберете верния.*/, ''));
      expect(new Set(stems).size).toBe(24);
      seen.add(stems.join());
    }
    expect(seen.size).toBe(100);
  });
  it('числата в задачите за приложение са точни', () => {
    for (const d of DIPPK_DIRECTIONS) for (let s = 1; s <= 100; s++) for (const p of d.application(createRng(s)).parts) {
      if (p.answer.type === 'number') expect(p.answer.acceptedAnswers[0], d.id).toMatch(/^-?\d+(,\d{1,4})?$/);
    }
  });
});
