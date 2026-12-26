import { describe, expect, it } from 'vitest';
import * as EX from '../src/data/belExam/excerpts';
import * as LANG from '../src/data/belExam/languageBank';
import * as LIT from '../src/data/belExam/literatureBank';
import { BEL_TEXT_SETS } from '../src/data/belExam/readingTexts';
import { DZI_BEL_2022 } from '../src/data/officialPapers/dziBel2022';
import { DZI_BEL_2026 } from '../src/data/officialPapers/dziBel2026';
import { isShortAnswerCorrect, validateExamPaper, type ExamPaper } from '../src/lib/examPaperScoring';
import { generateDziBel } from '../src/lib/examGenerator/bel';

const SEEDS = Array.from({ length: 400 }, (_, i) => i * 97 + 1);
const questions = (p: ExamPaper) => p.sections.flatMap((s) => s.questions);
const flat = (s: string) => s.toLowerCase().replace(/[„“"]/g, '').replace(/[—–-]/g, '-').normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').replace(/o/g, 'о').replace(/\s*\/\s*|\s+/g, ' ').replace(/[.,!?:;]/g, '').trim();

describe('ДЗИ по БЕЛ — генератор във формата от 2026', () => {
  const papers = SEEDS.map(generateDziBel);

  it('всеки вариант е валиден', () => {
    expect(papers.flatMap(validateExamPaper)).toEqual([]);
  });

  it('точките на всяка от 41-те задачи са като на истинската матура', () => {
    const real = questions(DZI_BEL_2026).map((q) => q.points);
    for (const p of papers) expect(questions(p).map((q) => q.points)).toEqual(real);
  });

  it('видът на задачите с избираем отговор е като на истинската матура', () => {
    const real = questions(DZI_BEL_2026).map((q) => q.kind === 'choice');
    for (const p of papers) expect(questions(p).map((q) => q.kind === 'choice')).toEqual(real);
  });

  it('един и същ номер дава един и същ вариант, а различните номера — различни', () => {
    expect(generateDziBel(7)).toEqual(generateDziBel(7));
    const bodies = new Set(papers.map((p) => questions(p).map((q) => q.prompt + (q.kind === 'choice' ? q.options.join() : '')).join('\n')));
    expect(bodies.size).toBe(papers.length);
  });

  it('няма повторени задачи в един вариант и остатъци от шаблоните', () => {
    for (const p of papers) {
      const keys = questions(p).map((q) => q.prompt + (q.kind === 'choice' ? q.options.join() : '') + JSON.stringify(q.stimulus ?? ''));
      expect(new Set(keys).size).toBe(keys.length);
      expect(JSON.stringify(p)).not.toMatch(/\{[,:„“0-9]|undefined|NaN|\[object/);
    }
  });

  it('диаграмата и отговорът по нея съвпадат', () => {
    for (const p of papers) {
      const q19 = questions(p)[18];
      const bars = q19.stimulus?.find((s) => s.kind === 'bars');
      if (q19.kind !== 'short' || bars?.kind !== 'bars') throw new Error('няма диаграма');
      const values = bars.rows.map((r) => r.value);
      const target = /най-рядко|най-малко/.test(q19.prompt) ? Math.min(...values) : Math.max(...values);
      const row = bars.rows.find((r) => r.value === target)!;
      expect(isShortAnswerCorrect(q19, row.label), `${q19.prompt} → ${row.label}`).toBe(true);
    }
  });
});

describe('Банките за БЕЛ', () => {
  const corpus = flat([...Object.values(EX), ...DZI_BEL_2022.sections.map((s) => s.sourceText?.text ?? '')].join('\n'));

  it('двойките вярно/грешно наистина са различни и без повторения', () => {
    for (const [ok, bad] of LANG.SPELLING_WORDS) expect(ok).not.toBe(bad);
    for (const bank of [LANG.SPELLING_PAIRS, LANG.GRAMMAR_PAIRS, LANG.PUNCTUATION_PAIRS]) {
      for (const p of bank) expect(p.ok).not.toBe(p.bad);
      expect(new Set(bank.map((p) => p.ok)).size).toBe(bank.length);
    }
  });

  it('цитатите за тълкуване са от свалените откъси', () => {
    for (const q of LIT.QUOTE_MEANINGS) expect(corpus, q.work).toContain(flat(q.q));
  });

  it('изразните средства ги има в показания откъс', () => {
    for (const t of LIT.TROPES) {
      const text = flat(t.text);
      const words = t.answers.flatMap((a) => flat(a).split(' ').filter((w) => w.length > 3));
      expect(words.some((w) => text.includes(w)), t.prompt).toBe(true);
    }
  });

  it('27 творби с пълни данни, отговорът не се повтаря сред грешните', () => {
    expect(LIT.LIT_WORKS).toHaveLength(27);
    expect(new Set(LIT.LIT_WORKS.map((w) => w.id)).size).toBe(27);
    for (const w of LIT.LIT_WORKS) {
      expect(w.motifs).not.toContain(w.notMotif);
      expect(w.notProblems).not.toContain(w.problem);
    }
    const titles = new Set(LIT.LIT_WORKS.map((w) => w.title));
    for (const p of LIT.PRESENCE) for (const t of [...p.inn, ...p.out]) expect(titles, t).toContain(t);
  });

  it('изразите от Текст 1 се намират в текста', () => {
    for (const s of BEL_TEXT_SETS) for (const p of s.phrases) expect(p.answers.some((a) => flat(s.text).includes(flat(a))), `${s.id}: ${p.prompt}`).toBe(true);
  });
});
