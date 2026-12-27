import { describe, expect, it } from 'vitest';
import { EXAM_PAPERS } from '../src/data/examPapers';
import katex from 'katex';
import { FIGURES } from '../src/components/exam-engine/figures';
import { DIPPK_SCALE, DZI_SCALE } from '../src/lib/monGradeScale';
import {
  getPartAnswer,
  isPartCorrect,
  isShortAnswerCorrect,
  partKey,
  scorePaper,
  validateExamPaper,
  type ExamPaper,
  type MultiPartQuestion,
  type PaperAnswers,
  type ShortAnswerQuestion
} from '../src/lib/examPaperScoring';

const allQuestions = (paper: ExamPaper) => paper.sections.flatMap((s) => s.questions);

/** Отговори „по ключа“ за всички автоматично проверявани задачи и подточки */
const keyAnswers = (paper: ExamPaper): PaperAnswers => {
  const out: PaperAnswers = {};
  for (const q of allQuestions(paper)) {
    if (q.kind === 'choice') out[q.id] = q.correctIndex;
    else if (q.kind === 'short') out[q.id] = q.acceptedAnswers[0];
    else if (q.kind === 'multi') {
      for (const part of q.parts) {
        const a = getPartAnswer(part);
        if (a.type === 'number' || a.type === 'text') out[partKey(q, part)] = a.acceptedAnswers[0];
        else if (a.type === 'truefalse') out[partKey(q, part)] = a.correct;
        else if (a.type === 'pick') out[partKey(q, part)] = [...a.correctIndices];
      }
    }
  }
  return out;
};

/** Пълни точки за всичко със самооценка (задачи със свободен отговор и подточки „self“) */
const fullOpenScores = (paper: ExamPaper): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const q of allQuestions(paper)) {
    if (q.kind === 'open') out[q.id] = q.points;
    if (q.kind === 'multi') q.parts.filter((p) => getPartAnswer(p).type === 'self').forEach((p) => (out[partKey(q, p)] = p.points));
  }
  return out;
};

describe('изпитни варианти: данни', () => {
  it('има поне 2 варианта: БЕЛ ДЗИ и Математика', () => {
    expect(EXAM_PAPERS.length).toBeGreaterThanOrEqual(2);
    expect(EXAM_PAPERS.some((p) => p.exam === 'ДЗИ' && p.subject === 'Български език и литература')).toBe(true);
    expect(EXAM_PAPERS.some((p) => p.subject === 'Математика')).toBe(true);
  });

  it('всеки вариант минава валидацията (точки = 100, ключ, критерии)', () => {
    for (const paper of EXAM_PAPERS) {
      expect(validateExamPaper(paper), paper.id).toEqual([]);
    }
  });

  it('тренировъчните варианти са ясно обозначени и без officialSourceUrl', () => {
    for (const paper of EXAM_PAPERS.filter((p) => p.kind === 'practice')) {
      expect(paper.title).toMatch(/тренировъчен/i);
      expect(paper.officialSourceUrl).toBeUndefined();
    }
  });
});

describe('validateExamPaper хваща грешки', () => {
  const base = EXAM_PAPERS.find((p) => p.id === 'practice-nvo10-math-1')!;

  it('официален вариант без https източник', () => {
    const errors = validateExamPaper({ ...base, kind: 'official', officialSourceUrl: undefined });
    expect(errors.join('\n')).toMatch(/officialSourceUrl/);
  });

  it('официален вариант с https източник е валиден', () => {
    expect(validateExamPaper({ ...base, kind: 'official', officialSourceUrl: 'https://www.mon.bg/example.pdf' })).toEqual([]);
  });

  it('грешен сбор на точките и невалиден ключ', () => {
    const [first, ...rest] = base.sections;
    const broken: ExamPaper = {
      ...base,
      sections: [
        { ...first, questions: [{ ...first.questions[0], kind: 'choice', options: ['а', 'б'], correctIndex: 5 } as never, ...first.questions.slice(1)] },
        ...rest
      ],
      maxPoints: 90
    };
    const text = validateExamPaper(broken).join('\n');
    expect(text).toMatch(/невалиден correctIndex/);
    expect(text).toMatch(/сборът на точките/);
  });
});

describe('scorePaper', () => {
  it('всичко по ключа + пълна самооценка = 100 т.; БЕЛ ДЗИ → Отличен 6.00', () => {
    const bel = EXAM_PAPERS.find((p) => p.id === 'practice-dzi-bel-1')!;
    const result = scorePaper(bel, keyAnswers(bel), fullOpenScores(bel));
    expect(result.totalPoints).toBe(100);
    expect(result.autoPoints).toBe(60);
    expect(result.selfAssessedPoints).toBe(40);
    expect(result.grade?.numeric).toBe(6);
  });

  it('празен вариант = 0 т. и Слаб 2.00', () => {
    const bel = EXAM_PAPERS.find((p) => p.id === 'practice-dzi-bel-1')!;
    const result = scorePaper(bel, {}, {});
    expect(result.totalPoints).toBe(0);
    expect(result.grade?.label).toBe('Слаб');
  });

  it('НВО 10 по математика връща точки без оценка', () => {
    const math = EXAM_PAPERS.find((p) => p.id === 'practice-nvo10-math-1')!;
    const result = scorePaper(math, keyAnswers(math), {});
    expect(result.totalPoints).toBe(66);
    expect(result.grade).toBeNull();
  });

  it('самооценката се ограничава до точките на задачата', () => {
    const math = EXAM_PAPERS.find((p) => p.id === 'practice-nvo10-math-1')!;
    const result = scorePaper(math, {}, { 'math1-q19': 99, 'math1-q20': -5 });
    expect(result.selfAssessedPoints).toBe(17);
  });
});

describe('кратки отговори', () => {
  const numberQ: ShortAnswerQuestion = {
    id: 'n', number: 1, kind: 'short', answerType: 'number', prompt: 'p', acceptedAnswers: ['12000'], points: 5, explanation: 'e'
  };
  const textQ: ShortAnswerQuestion = {
    id: 't', number: 1, kind: 'short', answerType: 'text', prompt: 'p', acceptedAnswers: ['петнадесетте минути'], points: 5, explanation: 'e'
  };

  it('числата се сравняват независимо от интервали, мерни единици, индекси и множители', () => {
    expect(isShortAnswerCorrect(numberQ, '12 000')).toBe(true);
    expect(isShortAnswerCorrect(numberQ, '12,000')).toBe(true);
    expect(isShortAnswerCorrect(numberQ, '12 хиляди')).toBe(true);
    expect(isShortAnswerCorrect(numberQ, '12 хил. тома')).toBe(true);
    expect(isShortAnswerCorrect(numberQ, '12000 тома')).toBe(true);
    expect(isShortAnswerCorrect(numberQ, '1200')).toBe(false);
    expect(isShortAnswerCorrect(numberQ, '')).toBe(false);

    const seqQ: ShortAnswerQuestion = {
      id: 'seq', number: 2, kind: 'short', answerType: 'number', prompt: 'p', acceptedAnswers: ['39'], points: 3, explanation: 'e'
    };
    expect(isShortAnswerCorrect(seqQ, 'a10 = 39')).toBe(true);
    expect(isShortAnswerCorrect(seqQ, 'x_1 = 39')).toBe(true);
    expect(isShortAnswerCorrect(seqQ, 'S = 39 cm²')).toBe(true);
  });

  it('числата с думи се разпознават само като цели думи', () => {
    const q = (key: string): ShortAnswerQuestion => ({
      id: 'w', number: 1, kind: 'short', answerType: 'number', prompt: 'p', acceptedAnswers: [key], points: 1, explanation: 'e'
    });
    expect(isShortAnswerCorrect(q('10'), 'двадесет')).toBe(false);
    expect(isShortAnswerCorrect(q('10'), 'петдесет')).toBe(false);
    expect(isShortAnswerCorrect(q('10'), 'шестнадесет')).toBe(false);
    expect(isShortAnswerCorrect(q('20'), 'двадесет')).toBe(true);
    expect(isShortAnswerCorrect(q('16'), 'шестнадесет')).toBe(true);
    expect(isShortAnswerCorrect(q('25'), 'двадесет и пет')).toBe(true);
    expect(isShortAnswerCorrect(q('10'), 'десетте')).toBe(true);
  });

  it('caseSensitive проверява главната буква, когато грешката е в нея', () => {
    const q: ShortAnswerQuestion = {
      id: 'c', number: 1, kind: 'short', answerType: 'text', prompt: 'p', acceptedAnswers: ['Възраждането'], caseSensitive: true, points: 2, explanation: 'e'
    };
    expect(isShortAnswerCorrect(q, 'Възраждането')).toBe(true);
    expect(isShortAnswerCorrect(q, '„Възраждането“.')).toBe(true);
    expect(isShortAnswerCorrect(q, 'възраждането')).toBe(false);
    expect(isShortAnswerCorrect({ ...q, caseSensitive: undefined }, 'възраждането')).toBe(true);
  });

  it('десетична запетая по българската норма; „1,500“ се приема и като 1.5, и като 1500', () => {
    const q = (key: string): ShortAnswerQuestion => ({
      id: 'd', number: 1, kind: 'short', answerType: 'number', prompt: 'p', acceptedAnswers: [key], points: 1, explanation: 'e'
    });
    expect(isShortAnswerCorrect(q('1.5'), '1,500')).toBe(true);
    expect(isShortAnswerCorrect(q('1500'), '1,500')).toBe(true);
    expect(isShortAnswerCorrect(q('2.125'), '2,125 m')).toBe(true);
    expect(isShortAnswerCorrect(q('2.5'), '2,5')).toBe(true);
    expect(isShortAnswerCorrect(q('-3'), 'x = −3')).toBe(true);
  });

  it('отговор с няколко числа (колебание) не носи точки', () => {
    const q: ShortAnswerQuestion = {
      id: 'h', number: 1, kind: 'short', answerType: 'number', prompt: 'p', acceptedAnswers: ['12'], points: 1, explanation: 'e'
    };
    expect(isShortAnswerCorrect(q, '12 или 15')).toBe(false);
    expect(isShortAnswerCorrect(q, '12-15')).toBe(false);
    expect(isShortAnswerCorrect(q, '12, 15')).toBe(false);
    expect(isShortAnswerCorrect(q, '12 cm2')).toBe(true);
  });

  it('текстът се сравнява без главни букви, кавички и крайна точка', () => {
    expect(isShortAnswerCorrect(textQ, '„Петнадесетте минути“.')).toBe(true);
    expect(isShortAnswerCorrect(textQ, 'петнадесетте  минути')).toBe(true);
    expect(isShortAnswerCorrect(textQ, 'пет минути')).toBe(false);
  });
});

/** Всички текстове на варианта, в които може да има формули */
const paperTexts = (paper: ExamPaper): string[] =>
  allQuestions(paper).flatMap((q) => {
    const texts = [q.prompt];
    if (q.kind === 'choice') texts.push(...q.options, q.explanation);
    if (q.kind === 'short') texts.push(...q.acceptedAnswers, q.explanation);
    if (q.kind === 'open') texts.push(q.modelAnswer, ...q.criteria.map((c) => c.label));
    if (q.kind === 'multi') {
      texts.push(q.explanation);
      for (const p of q.parts) {
        texts.push(p.prompt);
        if (getPartAnswer(p).type === 'self') texts.push((getPartAnswer(p) as { type: 'self'; modelAnswer: string }).modelAnswer);
        if (getPartAnswer(p).type === 'pick') texts.push(...(getPartAnswer(p) as { type: 'pick'; options: string[] }).options);
      }
    }
    return texts;
  });

describe('официални варианти и примерни задачи на МОН', () => {
  // Примерните задачи също са на МОН и минават същите проверки (ключ, формули, връзка към PDF)
  const official = EXAM_PAPERS.filter((p) => p.kind === 'official' || p.kind === 'sample');

  it('всеки официален вариант сочи PDF на МОН', () => {
    expect(official.length).toBeGreaterThan(0);
    for (const paper of official) expect(paper.officialSourceUrl, paper.id).toMatch(/^https:\/\/www\.mon\.bg\/.+\.pdf$/);
  });

  it('целият официален ключ дава максимума точки', () => {
    for (const paper of official) {
      const result = scorePaper(paper, keyAnswers(paper), fullOpenScores(paper));
      expect(result.totalPoints, paper.id).toBe(paper.maxPoints);
    }
  });

  it('всяка формула се изобразява от KaTeX без грешка', () => {
    const pattern = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
    for (const paper of official) {
      for (const text of paperTexts(paper)) {
        for (const m of text.matchAll(pattern)) {
          const tex = (m[1] ?? m[2]).trim();
          expect(() => katex.renderToString(tex, { throwOnError: true, strict: 'ignore' }), `${paper.id}: ${tex}`).not.toThrow();
        }
        // Нечетен брой $ = незатворена формула
        expect((text.match(/\$/g) ?? []).length % 2, `${paper.id}: ${text.slice(0, 60)}`).toBe(0);
      }
    }
    // Стотици формули: при паралелно пускане на всички тестове 5 s по подразбиране не стигат
  }, 180_000);

  it('всеки чертеж, към който сочат данните, съществува', () => {
    for (const paper of EXAM_PAPERS) {
      for (const q of allQuestions(paper)) {
        for (const st of q.stimulus ?? []) {
          if (st.kind === 'figure') expect(FIGURES[st.figureId], `${q.id} → ${st.figureId}`).toBeTypeOf('function');
        }
      }
    }
  });

  it('НВО 10, 2026: 18 задачи, 120 мин, 40 + 35 + 25 т.', () => {
    const paper = EXAM_PAPERS.find((x) => x.id === 'official-nvo10-math-2026')!;
    expect(allQuestions(paper)).toHaveLength(18);
    expect(paper.durationMinutes).toBe(120);
    expect(paper.sections.map((sec) => sec.questions.reduce((n, q) => n + q.points, 0))).toEqual([40, 35, 25]);
  });
});

describe('НВО 10, формат до 2025 (2021–2025)', () => {
  it.each(['official-nvo10-math-2025', 'official-nvo10-math-2024', 'official-nvo10-math-2023', 'official-nvo10-math-2022'])('%s: 17 задачи, 90 мин, 15 × 4 т. + 2 × 20 т.', (id) => {
    const paper = EXAM_PAPERS.find((x) => x.id === id)!;
    expect(allQuestions(paper)).toHaveLength(17);
    expect(paper.durationMinutes).toBe(90);
    expect(paper.sections.map((sec) => sec.questions.reduce((n, q) => n + q.points, 0))).toEqual([60, 40]);
  });

  it('official-nvo10-math-2021: 17 задачи, 90 мин, 50 т. — 15 × 2 т. + 2 × 10 т.', () => {
    const paper = EXAM_PAPERS.find((x) => x.id === 'official-nvo10-math-2021')!;
    expect(allQuestions(paper)).toHaveLength(17);
    expect(paper.durationMinutes).toBe(90);
    expect(paper.maxPoints).toBe(50);
    expect(paper.sections.map((sec) => sec.questions.reduce((n, q) => n + q.points, 0))).toEqual([30, 20]);
  });
});

describe('задачи с подточки', () => {
  const paper = EXAM_PAPERS.find((x) => x.id === 'official-nvo10-math-2026')!;
  const find = (id: string) => allQuestions(paper).find((q) => q.id === id) as MultiPartQuestion;
  const q14 = find('m26-q14');
  const q15 = find('m26-q15');
  const q16 = find('m26-q16');

  it('половин точки: само А) на 15. носи 1,5 т. и задачата е частично решена', () => {
    const r = scorePaper(paper, { [partKey(q15, q15.parts[0])]: 'I = 10 A' }, {});
    const res = r.questions.find((x) => x.id === 'm26-q15')!;
    expect(res.points).toBe(1.5);
    expect(res.correct).toBeNull();
    expect(res.partial).toBe(true);
  });

  it('числото се приема с мерна единица и десетична запетая', () => {
    expect(isPartCorrect(q15.parts[2], '4,4 kWh')).toBe(true);
    expect(isPartCorrect(q15.parts[2], 'E = 4.4')).toBe(true);
    expect(isPartCorrect(q15.parts[1], '22 Ω')).toBe(true);
    expect(isPartCorrect(q15.parts[1], '2,2')).toBe(false);
  });

  it('изборът на градове се признава само при точно съвпадение', () => {
    const part = q14.parts[0];
    expect(isPartCorrect(part, [9, 3, 6])).toBe(true);
    expect(isPartCorrect(part, [3, 6])).toBe(false);
    expect(isPartCorrect(part, [3, 6, 9, 0])).toBe(false);
  });

  it('вярно/грешно и самооценка на израз', () => {
    expect(isPartCorrect(q16.parts[1], true)).toBe(true);
    expect(isPartCorrect(q16.parts[1], false)).toBe(false);
    const r = scorePaper(paper, {}, { [partKey(q16, q16.parts[2])]: 2 });
    expect(r.questions.find((x) => x.id === 'm26-q16')!.points).toBe(2);
    expect(r.selfAssessedPoints).toBe(2);
  });

  it('самооценката се закръгля до половин точка и не надхвърля максимума', () => {
    const r = scorePaper(paper, {}, { 'm26-q17': 7.3, 'm26-q18': 99 });
    expect(r.questions.find((x) => x.id === 'm26-q17')!.points).toBe(7.5);
    expect(r.questions.find((x) => x.id === 'm26-q18')!.points).toBe(13);
  });

  it('валидацията хваща подточки, чийто сбор не е равен на точките на задачата', () => {
    const broken = { ...q15, points: 6 };
    const p2: ExamPaper = {
      ...paper,
      maxPoints: 101,
      sections: paper.sections.map((sec) => ({ ...sec, questions: sec.questions.map((q) => (q.id === q15.id ? broken : q)) }))
    };
    expect(validateExamPaper(p2).join('\n')).toMatch(/подточките дават 5 т\., а задачата е за 6/);
  });
});

describe('другите предмети в НВО 10 — примерни задачи на МОН', () => {
  const samples = EXAM_PAPERS.filter((p) => p.kind === 'sample' && p.subject !== 'Български език и литература');

  it('по един набор за всеки от четирите предмета, без таймер', () => {
    expect(samples.map((p) => p.subject).sort()).toEqual(
      ['Биология и здравно образование', 'География и икономика', 'Физика и астрономия', 'Химия и опазване на околната среда'].sort()
    );
    for (const p of samples) {
      expect(p.untimed, p.id).toBe(true);
      expect(p.exam).toBe('НВО 10');
    }
  });

  it('първо са задачите от НВО 2026 (с ключа на МОН), после примерните; всяка задача е по предмета на набора', () => {
    const nvo2026 = EXAM_PAPERS.find((p) => p.id === 'official-nvo10-math-2026')!;
    const official2026 = new Map(allQuestions(nvo2026).map((q) => [q.id, q]));
    for (const p of samples) {
      expect(p.sections.map((s) => s.id), p.id).toEqual(['nvo2026', 'samples']);
      for (const q of p.sections[0].questions) {
        const src = official2026.get(q.id)!;
        expect(src, q.id).toBeDefined();
        expect({ ...q, number: src.number }).toEqual(src);
      }
      for (const q of allQuestions(p)) expect(q.topic, q.id).toBe(p.subject);
      expect(p.sections[1].questions.length, p.id).toBeGreaterThanOrEqual(9);
    }
  });
});

describe('ДЗИ по математика — профилирана подготовка', () => {
  it.each(['official-dzi-math-2026', 'official-dzi-math-2025', 'official-dzi-math-2024', 'official-dzi-math-2023', 'official-dzi-math-2022'])('%s: 18 задачи, 240 мин, част 1 — 55 т., част 2 — 3 × 15 т., оценка по скалата на МОН', (id) => {
    const paper = EXAM_PAPERS.find((x) => x.id === id)!;
    expect(paper.exam).toBe('ДЗИ');
    expect(allQuestions(paper)).toHaveLength(18);
    expect(paper.durationMinutes).toBe(240);
    expect(paper.gradeScale).toBe(DZI_SCALE);
    expect(paper.sections.map((sec) => sec.questions.reduce((n, q) => n + q.points, 0))).toEqual([55, 45]);
    expect(paper.sections[1].questions.every((q) => q.kind === 'open' && q.points === 15)).toBe(true);
  });
});

describe('ДЗИ по математика — формат до 2021 г.', () => {
  it('official-dzi-math-2021: 28 задачи в два модула — 50 + 20 + 30 т., оценка по скалата на МОН', () => {
    const paper = EXAM_PAPERS.find((x) => x.id === 'official-dzi-math-2021')!;
    expect(allQuestions(paper)).toHaveLength(28);
    expect(paper.durationMinutes).toBe(240);
    expect(paper.gradeScale).toBe(DZI_SCALE);
    expect(paper.sections.map((sec) => sec.questions.reduce((n, q) => n + q.points, 0))).toEqual([50, 20, 30]);
  });
});

describe('НВО 10 по БЕЛ — официални варианти', () => {
  it('official-nvo10-bel-2026: 21 задачи (13 с избираем отговор), 90 мин, 100 т.; Текст 1 и 2 сочат PDF-а на МОН', () => {
    const paper = EXAM_PAPERS.find((x) => x.id === 'official-nvo10-bel-2026')!;
    const qs = allQuestions(paper);
    expect(qs).toHaveLength(21);
    expect(qs.filter((q) => q.kind === 'choice')).toHaveLength(13);
    expect(paper.durationMinutes).toBe(90);
    expect(paper.maxPoints).toBe(100);
    const external = paper.sections.filter((s) => s.externalText).map((s) => s.externalText!);
    expect(external).toHaveLength(2);
    for (const e of external) expect(e.url).toBe(paper.officialSourceUrl);
    const all = JSON.stringify(paper);
    for (const fragment of ['В ерата на дигиталната трансформация', 'Парламентът прие на първо четене']) expect(all.includes(fragment), fragment).toBe(false);
  });

  // id, задачи, с избираем отговор, максимум, страници на външните текстове, откъси, които не бива да са копирани
  it.each([
    ['official-nvo10-bel-2025', 21, 13, 100, ['1', '2–3'], ['Кибертормозът е форма на насилие']],
    ['official-nvo10-bel-2024', 21, 13, 100, ['1', '2–3'], ['Науката е категорична, че слънцеизлагането']],
    ['official-nvo10-bel-2023', 23, 14, 100, ['1', '2–3'], ['Знаеш ли какво означава думата', 'На международния път Е-87']],
    ['official-nvo10-bel-2022', 23, 14, 100, ['1–2', '3', '4'], ['президентът на община Неца', 'Удивителната българска пещера', 'Питаш ме как се казвам']],
    ['official-nvo10-bel-2021', 23, 14, 50, ['2–3', '3–4'], ['Макар корените от маниока', 'Ако нямаше преводачи, щяхме']],
  ] as const)('%s: %i задачи (%i с избираем отговор), 90 мин, %i т.; защитените текстове сочат PDF-а на МОН', (id, count, choice, max, pages, fragments) => {
    const paper = EXAM_PAPERS.find((x) => x.id === id)!;
    const qs = allQuestions(paper);
    expect(qs).toHaveLength(count);
    expect(qs.map((q) => q.number)).toEqual(Array.from({ length: count }, (_, i) => i + 1));
    expect(qs.filter((q) => q.kind === 'choice')).toHaveLength(choice);
    expect(paper.durationMinutes).toBe(90);
    expect(paper.maxPoints).toBe(max);
    const external = paper.sections.filter((s) => s.externalText).map((s) => s.externalText!);
    expect(external.map((e) => e.pages)).toEqual(pages);
    for (const e of external) expect(e.url).toBe(paper.officialSourceUrl);
    const all = JSON.stringify(paper);
    for (const fragment of fragments) expect(all.includes(fragment), fragment).toBe(false);
  });
});

describe('ДЗИ по БЕЛ — официални варианти', () => {
  it('official-dzi-bel-2026: 41 задачи в три части, 240 мин, 100 т.; защитените текстове сочат PDF-а на МОН', () => {
    const paper = EXAM_PAPERS.find((x) => x.id === 'official-dzi-bel-2026')!;
    expect(allQuestions(paper)).toHaveLength(41);
    expect(paper.durationMinutes).toBe(240);
    expect(paper.maxPoints).toBe(100);
    const external = paper.sections.filter((s) => s.externalText).map((s) => s.externalText!);
    expect(external.map((e) => e.pages)).toEqual(['2–3', '6', '8']);
    for (const e of external) expect(e.url).toBe(paper.officialSourceUrl);
    // Защитените текстове не са копирани
    const all = JSON.stringify(paper);
    for (const fragment of ['Ние двамата!', 'Внезапно я обхвана ненавист', 'От всяко свое пътуване', 'Ела! Ще измием', 'Над 80% от младите хора']) {
      expect(all.includes(fragment), fragment).toBe(false);
    }
  });

  // id, страници на външните текстове, откъси, които не бива да са копирани
  it.each([
    ['official-dzi-bel-2025', ['2–3', '6', '7', '8', '9–10'], ['Спортните занимания са важен фактор', 'Нищо че ни вразумява Санчо', 'Постепенно липата бе станала', 'Каквото съм изпял дотук', 'Не беше той на никого известен', 'Върху светлия, рязко изрязан фон']],
    ['official-dzi-bel-2024', ['2–3', '7', '8'], ['Рекламата е навлязла дълбоко', 'Толкова радост извика', 'На 23 животът ме е хванал', 'С живота под вежди']],
    ['official-dzi-bel-2023', ['2–3', '6', '7', '8', '9'], ['Ян Вацлав Мърквичка е чешки художник', 'Не съм аз за свещеник', 'Тежко живееше въшкарчето', 'Затъкава му дъжд', 'Мъглата като балтон', 'В студените нощи, когато пиян']],
    ['official-dzi-bel-2022', ['2–3', '5', '6', '7', '8'], ['Как можем да мотивираме децата', 'Вместо да бъдат първенци на народа си', 'Към края на седмицата задуха', 'Изнизва се, изнизва броеницата', 'Ако някой протестира, ако е опасен']],
    ['official-dzi-bel-2021', ['4–5', '7–8', '9–10'], ['В гористите местности на Западен', 'Дългогодишната работа на природозащитниците', 'Стресни се, племе закъсняло']],
  ] as const)('%s: 41 задачи, 240 мин, 100 т.; защитените текстове сочат PDF-а на МОН', (id, pages, fragments) => {
    const paper = EXAM_PAPERS.find((x) => x.id === id)!;
    const qs = allQuestions(paper);
    expect(qs.map((q) => q.number)).toEqual(Array.from({ length: 41 }, (_, i) => i + 1));
    expect(paper.durationMinutes).toBe(240);
    expect(paper.maxPoints).toBe(100);
    expect(qs.find((q) => q.number === 41)!.points).toBe(30);
    const external = paper.sections.filter((s) => s.externalText).map((s) => s.externalText!);
    expect(external.map((e) => e.pages)).toEqual(pages);
    for (const e of external) expect(e.url).toBe(paper.officialSourceUrl);
    const all = JSON.stringify(paper);
    for (const fragment of fragments) expect(all.includes(fragment), fragment).toBe(false);
  });
});

describe('НВО 10 по БЕЛ през 2027 г. — примерни задачи от модела на МОН', () => {
  const p = EXAM_PAPERS.find((x) => x.id === 'sample-nvo10-bel-2027')!;

  it('набор без таймер, сочи модела на МОН; задачите са по БЕЛ, литература, история и философия', () => {
    expect(p.kind).toBe('sample');
    expect(p.untimed).toBe(true);
    expect(p.officialSourceUrl).toBe('https://www.mon.bg/nfs/2026/09/10.-klas-bel-model-nvo-2027.pdf');
    const qs = allQuestions(p);
    expect(qs.map((q) => q.number)).toEqual(Array.from({ length: qs.length }, (_, i) => i + 1));
    expect(new Set(qs.map((q) => q.topic))).toEqual(new Set(['Български език', 'Литература', 'История и цивилизации', 'Философия']));
    expect(p.sections[0].externalText?.pages).toBe('5');
  });

  it('ключът на StudyBG: „Под игото“, Паисий — националното самосъзнание, секуларизацията, Априлското въстание', () => {
    const q = (id: string) => allQuestions(p).find((x) => x.id === id)!;
    const choice = (id: string) => { const x = q(id); return x.kind === 'choice' ? x.options[x.correctIndex] : null; };
    expect(choice('bel27-s1')).toBe('рецептори – визуални рецептори');
    expect(choice('bel27-s2')).toBe('„Под игото“ (Иван Вазов)');
    expect(choice('bel27-s3')).toBe('националното самосъзнание');
    expect(choice('bel27-s4')).toBe('секуларизацията');
    const s8 = q('bel27-s8');
    expect(s8.kind === 'multi' && getPartAnswer(s8.parts[0]).type === 'text' && (getPartAnswer(s8.parts[0]) as { type: 'text'; acceptedAnswers: string[] }).acceptedAnswers[0]).toBe('Априлското въстание');
  });
});

describe('ДЗИ — оценка по единната скала на МОН', () => {
  it('всички официални варианти на ДЗИ дават оценка; НВО — само точки', () => {
    for (const p of EXAM_PAPERS.filter((x) => x.kind === 'official')) expect(p.gradeScale, p.id).toBe(p.exam === 'ДЗИ' ? DZI_SCALE : null);
    const p = EXAM_PAPERS.find((x) => x.id === 'official-dzi-bel-2025')!;
    const r = scorePaper(p, keyAnswers(p), fullOpenScores(p));
    expect(r.grade?.numeric).toBe(6);

    const profileSubjects = [
      'Английски език',
      'Немски език',
      'Френски език',
      'Испански език',
      'Руски език',
      'Биология и здравно образование',
      'Химия и опазване на околната среда',
      'Физика и астрономия',
      'История и цивилизации',
      'География и икономика',
      'Философия',
      'Информатика',
      'Информационни технологии',
      'Предприемачество',
      'Изобразително изкуство',
      'Музика',
      'Български език и литература',
      'Математика',
    ];
    for (const subj of ['Български език и литература', 'Математика']) {
      const practiceForSubj = EXAM_PAPERS.filter((x) => x.exam === 'ДЗИ' && x.kind === 'practice' && x.subject === subj);
      expect(practiceForSubj.length, `Очакваме поне 2 тренировъчни варианта за ДЗИ по ${subj}`).toBeGreaterThanOrEqual(2);
    }
    for (const subj of profileSubjects) {
      const papersForSubj = EXAM_PAPERS.filter((x) => x.exam === 'ДЗИ' && x.subject === subj);
      expect(papersForSubj.length, `Липсва вариант за Втори ДЗИ по ${subj}`).toBeGreaterThanOrEqual(1);
      for (const p2 of papersForSubj) {
        expect(p2.durationMinutes, p2.id).toBe(240);
        expect(p2.maxPoints, p2.id).toBe(100);
        expect(p2.gradeScale, p2.id).toBe(DZI_SCALE);
        const r2 = scorePaper(p2, keyAnswers(p2), fullOpenScores(p2));
        expect(r2.totalPoints, p2.id).toBe(100);
        expect(r2.grade?.numeric, p2.id).toBe(6);
      }
    }

    const subjectsWithVariant2 = [
      'Английски език',
      'Немски език',
      'Френски език',
      'Испански език',
      'Руски език',
      'Биология и здравно образование',
      'Химия и опазване на околната среда',
      'Физика и астрономия',
      'История и цивилизации',
      'География и икономика',
      'Философия',
      'Информатика',
      'Информационни технологии',
      'Предприемачество',
      'Изобразително изкуство',
      'Музика',
      'Български език и литература',
      'Математика',
    ];
    for (const subj of ['Български език и литература', 'Математика']) {
      const practiceForSubj = EXAM_PAPERS.filter((x) => x.exam === 'ДЗИ' && x.kind === 'practice' && x.subject === subj);
      expect(practiceForSubj.length, `Очакваме поне 2 тренировъчни варианта за ДЗИ по ${subj}`).toBeGreaterThanOrEqual(2);
    }
    for (const subj of subjectsWithVariant2) {
      const papersForSubj = EXAM_PAPERS.filter((x) => x.exam === 'ДЗИ' && x.subject === subj);
      expect(papersForSubj.length, `Очакваме поне 2 варианта за Втори ДЗИ по ${subj}`).toBeGreaterThanOrEqual(2);
    }

    const integrated2027Ids = [
      'practice-nvo10-math-2027-1',
      'practice-nvo10-math-2027-2',
      'practice-nvo10-bel-2027-1',
      'practice-nvo10-bel-2027-2',
    ];
    for (const id of integrated2027Ids) {
      const pInt = EXAM_PAPERS.find((x) => x.id === id);
      expect(pInt, `Липсва интегриран вариант НВО 10 2027: ${id}`).toBeDefined();
      expect(pInt!.durationMinutes, id).toBe(120);
      expect(pInt!.maxPoints, id).toBe(100);
      const rInt = scorePaper(pInt!, keyAnswers(pInt!), fullOpenScores(pInt!));
      expect(rInt.totalPoints, id).toBe(100);
    }

    const dippkSubjects = [
      'Системно и приложно програмиране',
      'Компютърни мрежи, системна администрация и киберсигурност',
      'Икономика, банково дело и счетоводство',
      'Транспортна логистика, спедиция и митническо дело',
      'Строителство, архитектура и геодезия',
      'Електротехника, мехатроника и енергетика',
      'Машиностроене, автотранспортна техника и CNC технологии',
      'Хотелиерство, ресторантьорство и туризъм',
      'Хранително-вкусова промишленост и контрол на качеството',
      'Биотехнологии, агроекология и ветеринарна медицина',
      'Графичен дизайн, полиграфия и мултимедия',
      'Моден, текстилен и интериорен дизайн',
    ];
    for (const subj of dippkSubjects) {
      const papersForDippk = EXAM_PAPERS.filter((x) => x.exam === 'ДИППК' && x.subject === subj);
      expect(papersForDippk.length, `Очакваме поне 2 варианта за ДИППК по ${subj}`).toBeGreaterThanOrEqual(2);
      for (const pd of papersForDippk) {
        expect(pd.durationMinutes, pd.id).toBe(240);
        expect(pd.maxPoints, pd.id).toBe(100);
        expect(pd.gradeScale, pd.id).toBe(DIPPK_SCALE);
        const rd = scorePaper(pd, keyAnswers(pd), fullOpenScores(pd));
        expect(rd.totalPoints, pd.id).toBe(100);
        expect(rd.grade?.numeric, pd.id).toBe(6);
      }
    }

    const seenIds = new Set<string>();
    for (const paper of EXAM_PAPERS.filter((x) => x.kind !== 'sample')) {
      for (const q of allQuestions(paper)) {
        expect(seenIds.has(q.id), `Дублирано глобално question ID: ${q.id} в ${paper.id}`).toBe(false);
        seenIds.add(q.id);
      }
    }

    const pattern = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
    for (const paper of EXAM_PAPERS.filter((x) => x.kind === 'practice')) {
      for (const text of paperTexts(paper)) {
        for (const m of text.matchAll(pattern)) {
          const tex = (m[1] ?? m[2]).trim();
          expect(() => katex.renderToString(tex, { throwOnError: true, strict: 'ignore' }), `${paper.id}: ${tex}`).not.toThrow();
        }
        expect((text.match(/\$/g) ?? []).length % 2, `${paper.id}: ${text.slice(0, 60)}`).toBe(0);
      }
    }
  });
});
