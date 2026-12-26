import { describe, expect, it } from 'vitest';
import { EXAM_PAPERS } from '../src/data/examPapers';
import { EXAM_BLUEPRINTS } from '../src/data/examBlueprints';
import { LANGUAGE_PACKS, generateLanguageDzi, readingTexts } from '../src/lib/examGenerator/language';
import { validateExamPaper } from '../src/lib/examPaperScoring';

describe('матурите по чужд език (B2)', () => {
  it.each(Object.keys(LANGUAGE_PACKS))('%s: 150 валидни варианта по формата', (id) => {
    const b = EXAM_BLUEPRINTS.find((x) => x.id === id)!;
    const seen = new Set<string>();
    for (let seed = 1; seed <= 150; seed++) {
      const p = generateLanguageDzi(id, seed, EXAM_PAPERS);
      expect(validateExamPaper(p), `${id} ${seed}`).toEqual([]);
      const parts = b.parts.map((_, i) => p.sections.filter((s) => s.part === i).flatMap((s) => s.questions.map((q) => q.points)));
      expect(parts).toEqual(b.parts.map((x) => x.points));
      const q = p.sections.flatMap((s) => s.questions);
      for (const x of q) if (x.kind === 'choice') expect(new Set(x.options).size, x.prompt).toBe(x.options.length);
      expect(p.sections.filter((s) => s.questions[0].stimulus?.[0]?.kind === 'audio')).toHaveLength(5);
      seen.add(JSON.stringify(p.sections));
    }
    expect(seen.size).toBe(150);
  });
  it('всеки език има готови текстове за четене и еднаква структура на банката', () => {
    for (const [id, pack] of Object.entries(LANGUAGE_PACKS)) {
      expect(readingTexts(id, EXAM_PAPERS).length, id).toBeGreaterThanOrEqual(2);
      expect([pack.trueFalse.length, pack.choice.length, pack.open.length]).toEqual([3, 4, 2]);
      expect(pack.trueFalse.every((s) => s.items.length === 7) && pack.choice.every((s) => s.items.length === 5) && pack.open.every((s) => s.items.length === 7), id).toBe(true);
      expect(pack.trueFalse.map((s) => s.items.map((i) => i[1]))).toEqual(LANGUAGE_PACKS.en.trueFalse.map((s) => s.items.map((i) => i[1])));
      // Моделният отговор е със свои думи, а не препис
      for (const s of pack.open) for (const [q, a] of s.items) expect(s.text.includes(a.replace(/[.]$/, '')), q).toBe(false);
    }
  });
});
