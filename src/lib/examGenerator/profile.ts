import type { ExamPaper, PaperQuestion, Stimulus } from '../examPaperScoring';
import type { LessonData } from '../../types';
import { EXAM_BLUEPRINTS, blueprintMax, blueprintMinutes, type ExamBlueprint } from '../../data/examBlueprints';
import * as OPEN from '../../data/profileExam/openTasks';
import * as NUM from '../../data/profileExam/numberTasks';
import { MATH_CHOICE } from '../../data/profileExam/mathChoice';
import { DZI_SCALE } from '../monGradeScale';
import { assemble, choice, toDraft, type DraftQuestion, type DraftSection } from './build';
import { splitPoints, toMulti, type TaskDraft, type TaskTemplate } from './points';
import { createRng, type Rng } from './rng';

/**
 * Профилираните матури: броят, видът и точките на задачите идват от EXAM_BLUEPRINTS (преброени от
 * вариантите на МОН от май 2026 г.). Съдържанието е от уроците за профилирана подготовка,
 * от задачите в досегашните варианти на StudyBG и от задачи с генерирани числа.
 */
export interface GeneratorBank {
  lessons: readonly LessonData[];
  papers: readonly ExamPaper[];
}

export const GENERATED_NOTE = 'Форматът (брой задачи, точки и време по части) е от официалния вариант на МОН. Задачите са на StudyBG, а не на МОН.';

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Във физиката гърбът е „отговор — дълго обяснение“; за ключ стига отговорът */
const shortBack = (s: string) => { const cut = s.split(' — ')[0]; return cut.length >= 12 && s.length > 160 ? cut : s; };
const YES_NO = /^(да|не)(?![\p{L}])/iu;

interface Card { front: string; back: string; lesson: number }
export interface Bank {
  /** Въпросите по уроци, за да се редуват темите */
  choices: { q: DraftQuestion & { kind: 'choice' }; lesson: number }[][];
  cards: Card[][];
  tasks: DraftQuestion[];
  opens: (DraftQuestion & { kind: 'open' })[];
}

const cache = new WeakMap<GeneratorBank, Map<string, Bank>>();
export function profileBank(b: ExamBlueprint, source: GeneratorBank): Bank {
  const known = cache.get(source) ?? new Map<string, Bank>();
  cache.set(source, known);
  const bank = known.get(b.id) ?? buildBank(b, source);
  known.set(b.id, bank);
  return bank;
}

function buildBank(b: ExamBlueprint, source: GeneratorBank): Bank {
  const lessons = b.lessons ? source.lessons.filter((l) => l.id.startsWith(b.lessons!)) : [];
  const questions = source.papers
    .filter((p) => p.id.startsWith(`practice-dzi-${b.id}-`))
    .flatMap((p) => p.sections.flatMap((s) => s.questions.map((q) => {
      const text: Stimulus[] = s.sourceText ? [{ kind: 'text', title: s.sourceText.title, body: s.sourceText.text, source: s.sourceText.attribution }] : [];
      return { ...toDraft(q), ...(text.length || q.stimulus ? { stimulus: [...text, ...(q.stimulus ?? [])] } : {}) } as DraftQuestion;
    })));
  return {
    choices: lessons.map((l, lesson) => (l.quiz ?? []).map((q) => ({
      lesson, q: { kind: 'choice', points: 1, prompt: q.question, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation },
    }))),
    cards: lessons.map((l, lesson) => (l.flashcards ?? []).map((c) => ({ front: c.front, back: shortBack(c.back), lesson }))),
    tasks: questions.filter((q) => q.kind === 'multi' || q.kind === 'short'),
    opens: questions.filter((q): q is DraftQuestion & { kind: 'open' } => q.kind === 'open'),
  };
}

const flat = (q: DraftQuestion): boolean => !!q.stimulus?.some((s) => s.kind === 'text');

/** Задачи с избираем отговор от различни уроци, в реда на програмата */
export function pickChoices(rng: Rng, bank: Bank, count: number, points: number, used: Set<string>): DraftQuestion[] {
  const pools = rng.shuffle(bank.choices.map((c) => rng.shuffle(c)));
  const out: { q: DraftQuestion; lesson: number }[] = [];
  for (let round = 0; out.length < count; round++) {
    const layer = pools.filter((p) => p.length > round);
    if (layer.length === 0) throw new Error(`Няма ${count} въпроса с избираем отговор`);
    for (const p of layer) {
      const item = p[round];
      if (out.length === count) break;
      if (used.has(norm(item.q.prompt))) continue;
      used.add(norm(item.q.prompt));
      const { q } = item;
      const right = q.options[q.correctIndex];
      out.push({ lesson: item.lesson, q: choice(rng, q.prompt, right, q.options.filter((_, i) => i !== q.correctIndex), q.explanation, points) });
    }
  }
  return out.sort((a, b) => a.lesson - b.lesson).map((x) => x.q);
}

/** Кратки отговори по картите от един урок: или свързване, или самопроверка с ключ */
function cardTask(rng: Rng, bank: Bank, points: number, used: Set<string>, usedLessons: Set<number>): DraftQuestion {
  const free = bank.cards.map((cards) => cards.filter((c) => !used.has(norm(c.front))));
  const want = points <= 1 ? 1 : Math.min(points >= 10 ? 5 : 4, Math.max(2, Math.ceil(points)));
  const min = Math.min(want, 2);
  let pools = free.filter((c) => c.length >= min && !usedLessons.has(c[0].lesson));
  if (pools.length === 0) pools = free.filter((c) => c.length >= min);
  if (pools.length === 0) throw new Error('Картите свършиха');
  const pool = rng.pick(pools);
  usedLessons.add(pool[0].lesson);
  const matchable = pool.filter((c) => c.back.length <= 90 && !YES_NO.test(c.back));
  const distinct = matchable.filter((c, i) => matchable.findIndex((d) => norm(d.back) === norm(c.back)) === i);
  if (want >= 3 && distinct.length >= 3 && rng.chance(points >= 10 ? 1 : 0.5)) {
    const cards = rng.sample(distinct, Math.min(want, distinct.length));
    const options = rng.shuffle(cards.map((c) => c.back));
    cards.forEach((c) => used.add(norm(c.front)));
    return toMulti({
      prompt: 'Свържете всеки въпрос с верния отговор. Всеки отговор се използва веднъж.',
      parts: cards.map((c) => ({ prompt: c.front, answer: { type: 'pick', single: true, options, correctIndices: [options.indexOf(c.back)] } })),
      explanation: cards.map((c) => `${c.front} — ${c.back}`).join('\n'),
    }, points);
  }
  const cards = rng.sample(pool, Math.min(want, pool.length));
  cards.forEach((c) => used.add(norm(c.front)));
  return toMulti({
    prompt: cards.length === 1 ? 'Отговорете с едно изречение.' : 'Отговорете кратко и точно на въпросите.',
    parts: cards.map((c) => ({ prompt: c.front, answer: { type: 'self', modelAnswer: c.back } })),
    explanation: 'Сравнете отговорите си с ключа. Точка се дава за вярно съдържание, а не за същите думи.',
  }, points);
}

/** Готова задача с точките на мястото, на което попада */
export function rescale(q: DraftQuestion, points: number): DraftQuestion | null {
  if (q.kind === 'multi') {
    if (q.parts.length > points * 2) return null;
    const share = splitPoints(q.parts.map((p) => p.points), points);
    return { ...q, points, parts: q.parts.map((p, i) => ({ ...p, points: share[i] })) };
  }
  if (q.kind === 'open') {
    if (q.criteria.length > points * 2) return null;
    const share = splitPoints(q.criteria.map((c) => c.points ?? c.maxPoints ?? 1), points);
    return { ...q, points, criteria: q.criteria.map((c, i) => ({ label: c.label.replace(/\s*\(\d+(?:[.,]\d+)?\s*т\.?\)/g, ''), points: share[i] })) };
  }
  return { ...q, points };
}

export function openTask(topic: OPEN.OpenTopic, points: number): DraftQuestion {
  const share = splitPoints(topic.criteria.map(([, w]) => w), points);
  return { kind: 'open', points, prompt: topic.prompt, criteria: topic.criteria.map(([label], i) => ({ label, points: share[i] })), modelAnswer: topic.model };
}

const TEMPLATES: Record<string, { list: TaskTemplate[]; share: number }> = {
  phys: { list: NUM.PHYSICS_TASKS, share: 0.85 }, bio: { list: NUM.BIOLOGY_TASKS, share: 0.3 }, geo: { list: NUM.GEOGRAPHY_TASKS, share: 0.22 },
  entr: { list: NUM.BUSINESS_TASKS, share: 0.3 }, inf: { list: NUM.INFORMATICS_TASKS, share: 0.45 }, it: { list: NUM.IT_TASKS, share: 0.4 },
};

/** Кратките и разширените отговори във втората половина на изпита */
export function shortTasks(rng: Rng, bank: Bank, slots: number[], templates: { list: TaskTemplate[]; share: number } | undefined, used: Set<string>): DraftQuestion[] {
  const numbers = templates ? rng.shuffle(templates.list) : [];
  const ready = rng.shuffle(bank.tasks);
  const lessons = new Set<number>();
  return slots.map((points) => {
    if (numbers.length > 0 && points >= 2 && rng.chance(templates!.share)) {
      const task: TaskDraft = numbers.pop()!(rng);
      if (task.parts.length <= points * 2) return toMulti(task, points);
    }
    if (points >= 2 && ready.length > 0 && (rng.chance(0.3) || bank.cards.length === 0)) {
      const i = ready.findIndex((q) => (q.kind === 'multi' ? points >= 3 && q.parts.length <= points * 2 : points <= 3) && !(flat(q) && points < 4));
      if (i >= 0) return rescale(ready.splice(i, 1)[0], points)!;
    }
    return cardTask(rng, bank, points, used, lessons);
  });
}

const twoTasks = (a: TaskDraft, b: TaskDraft): TaskDraft => ({
  prompt: `I. ${a.prompt}\n\nII. ${b.prompt}`,
  parts: [...a.parts.map((p) => ({ ...p, prompt: `(I) ${p.prompt}` })), ...b.parts.map((p) => ({ ...p, prompt: `(II) ${p.prompt}` }))],
  explanation: `I. ${a.explanation}\nII. ${b.explanation}`,
  stimulus: [...(a.stimulus ?? []), ...(b.stimulus ?? [])],
});

// ---------------------------------------------------------------------------
// Математика
// ---------------------------------------------------------------------------

function mathSections(rng: Rng, b: ExamBlueprint, source: GeneratorBank): DraftSection[] {
  const official = source.papers.filter((p) => /^official-dzi-math-202[2-6]$/.test(p.id));
  const tasks = official.flatMap((p) => p.sections.flatMap((s) => s.questions).map((q) => ({ q, year: p.year! })));
  const cite = ({ q, year }: { q: PaperQuestion; year: number }): DraftQuestion => {
    const src = `Задача ${q.number} от ДЗИ по математика, май ${year} г.`;
    const d = toDraft(q);
    return d.kind === 'open' ? { ...d, modelAnswer: `${d.modelAnswer}\n${src}` } : { ...d, explanation: `${d.explanation} (${src})` };
  };
  const taken = new Set<string>();
  const own = { 3: rng.shuffle(MATH_CHOICE.filter((t) => t.points === 3)), 4: rng.shuffle(MATH_CHOICE.filter((t) => t.points === 4)) };
  const first = b.parts[0].points.map((points, i): DraftQuestion => {
    const list = own[points as 3 | 4];
    if (list.length > 0 && rng.chance(0.55)) {
      const t = list.pop()!.make(rng);
      return choice(rng, t.prompt, t.right, t.wrong, t.explanation, points);
    }
    const pool = rng.shuffle(tasks.filter(({ q, year }) => q.kind === 'choice' && q.points === points && !taken.has(`${year}-${q.number}`)))
      .sort((x, y) => Math.abs(x.q.number - i - 1) - Math.abs(y.q.number - i - 1));
    // Едно от петте най-близки по място — така темата отговаря на номера
    const one = rng.pick(pool.slice(0, 5));
    taken.add(`${one.year}-${one.q.number}`);
    return cite(one);
  });
  const last = [16, 17, 18].map((n) => cite(rng.pick(tasks.filter(({ q }) => q.number === n))));
  return [
    { id: 'part1', part: 0, title: 'Част 1 — задачи 1.–15.', instructions: 'Изберете един верен отговор.', questions: first },
    { id: 'part2', part: 1, title: 'Част 2 — задачи 16.–18.', instructions: 'Запишете пълно решение с обосновка.', questions: last },
  ];
}

// ---------------------------------------------------------------------------

const EXAM_INSTRUCTIONS = 'При задачите с избираем отговор само един е верен. При останалите отговорете кратко и точно.';

function profileSections(rng: Rng, b: ExamBlueprint, bank: Bank): DraftSection[] {
  const used = new Set<string>();
  const [p1, p2] = b.parts.map((p) => p.points);
  const templates = TEMPLATES[b.id];
  const opens = rng.shuffle(bank.opens);
  const lead = p1.findIndex((x) => x !== p1[0]);
  const choiceCount = lead === -1 ? p1.length : lead;
  const first = [...pickChoices(rng, bank, choiceCount, p1[0], used)];
  const rest = p1.slice(choiceCount);
  let second: DraftQuestion[];

  const title = (part: number, from: number, to: number) => `Част ${part} — задачи ${from}.–${to}.`;
  const part1 = (extra: DraftQuestion[]): DraftSection => ({ id: 'part1', part: 0, title: title(1, 1, p1.length), instructions: EXAM_INSTRUCTIONS, questions: [...first, ...extra] });
  const part2 = (questions: DraftQuestion[]): DraftSection => ({ id: 'part2', part: 1, title: title(2, p1.length + 1, p1.length + p2.length), instructions: 'Пишете ясно и по същество. При задачите с ключ за самооценка сравнете отговора си след предаването.', questions });

  switch (b.id) {
    case 'chem': {
      const numbers = rng.shuffle(NUM.CHEMISTRY_TASKS).map((t) => t(rng));
      const withOpen = rng.int(0, 1);
      second = p2.map((points, i) => (i === withOpen && opens.length > 0 ? rescale(opens.pop()!, points) : null) ?? toMulti(twoTasks(numbers.pop()!, numbers.pop()!), points));
      return ([part1([]), part2(second)]);
    }
    case 'hist': {
      const short = shortTasks(rng, bank, p2.slice(0, 9), undefined, used);
      const card = rng.pick(bank.cards.flat().filter((c) => c.back.length > 110 && !used.has(norm(c.front))));
      const text: DraftQuestion = openTask({ prompt: `Напишете текст от 5–6 изречения по въпроса:\n${card.front}`, criteria: [['Верни исторически факти', 2], ['Обяснение на връзките между тях', 2], ['Термини и свързан текст', 1]], model: `Опори: ${card.back}` }, p2[9]);
      return ([part1([]), part2([...short, text, openTask(rng.pick(OPEN.HISTORY_TOPICS), p2[10])])]);
    }
    case 'geo':
      return ([part1(rest.map((p) => cardTask(rng, bank, p, used, new Set()))), part2([...shortTasks(rng, bank, p2.slice(0, -1), templates, used), openTask(rng.pick(OPEN.GEOGRAPHY_TOPICS), p2[p2.length - 1])])]);
    case 'phil': {
      const set = rng.pick(OPEN.PHILOSOPHY_SETS);
      return ([
        part1(shortTasks(rng, { ...bank, tasks: bank.tasks.filter((q) => !flat(q)) }, rest, undefined, used)),
        { id: 'part2-text', part: 1, title: 'Част 2 — задачи 28.–31. към текста', sourceText: { title: set.title, text: set.text, attribution: 'Текст на StudyBG, написан за упражнението.' }, questions: set.tasks.map((t, i) => openTask(t, p2[i])) },
        { id: 'part2-essay', part: 1, title: 'Част 2 — задача 32.', questions: [openTask(OPEN.philosophyEssay((items, n) => rng.sample(items, n)), p2[4])] },
      ]);
    }
    case 'inf':
    case 'it': {
      const banks = b.id === 'inf' ? OPEN.INFORMATICS_PRACTICAL : OPEN.IT_PRACTICAL;
      // Дългите задачи от досегашните варианти отиват при вида, към който принадлежат
      const place = (q: DraftQuestion) => (b.id === 'inf' ? (/SQL|релационн/i.test(q.prompt) ? 1 : 2) : /електронн\S* таблиц/i.test(q.prompt) ? 0 : 2);
      second = p2.map((points, i) => {
        const ready = opens.filter((q) => place(q) === i);
        const n = rng.int(0, banks[i].length + ready.length - 1);
        return (n >= banks[i].length ? rescale(ready[n - banks[i].length], points) : null) ?? openTask(banks[i][n % banks[i].length], points);
      });
      return ([part1(shortTasks(rng, bank, rest, templates, used)), part2(second)]);
    }
    case 'entr': {
      const last = p2[p2.length - 1];
      const n = rng.int(0, OPEN.BUSINESS_TOPICS.length + opens.length - 1);
      const big = (n >= OPEN.BUSINESS_TOPICS.length ? rescale(opens[n - OPEN.BUSINESS_TOPICS.length], last) : null) ?? openTask(OPEN.BUSINESS_TOPICS[n % OPEN.BUSINESS_TOPICS.length], last);
      return ([part1([]), part2([...shortTasks(rng, bank, p2.slice(0, -1), templates, used), big])]);
    }
    case 'arts':
      return ([part1([]), part2([...shortTasks(rng, bank, p2.slice(0, -1), undefined, used), openTask(rng.pick(OPEN.ART_TOPICS), p2[p2.length - 1])])]);
    case 'music': {
      const [three, seven] = rest;
      const choices = pickChoices(rng, bank, 22, 1, used);
      const [listening, ...short] = shortTasks(rng, bank, [three, ...p2.slice(22)], undefined, used);
      return ([part1([listening, openTask(rng.pick(OPEN.MUSIC_TOPICS), seven)]), part2([...choices, ...short])]);
    }
    default:
      return ([part1([]), part2(shortTasks(rng, bank, p2, templates, used))]);
  }
}

export function generateProfileDzi(id: string, seed: number, source: GeneratorBank): ExamPaper {
  const b = EXAM_BLUEPRINTS.find((x) => x.id === id);
  if (!b) throw new Error(`Няма формат за ${id}`);
  const rng = createRng(seed);
  const max = blueprintMax(b);
  return assemble({
    id: `gen-${id}-${seed}`, title: `ДЗИ — ${b.subject}, тренировъчен вариант № ${seed}`,
    exam: 'ДЗИ', subject: b.subject, kind: 'practice', durationMinutes: blueprintMinutes(b), maxPoints: max,
    gradeScale: max === 100 ? DZI_SCALE : null,
    note: [GENERATED_NOTE, b.id === 'math' ? 'Част от задачите са от матурите 2022–2026 г. и източникът им е посочен в решението.' : '', b.note ?? '', max === 100 ? '' : 'Резултатът е само в точки, защото нямаме официалната таблица за превръщането им в оценка.'].filter(Boolean).join(' '),
    formulaSheet: b.formulaSheet,
    timedParts: b.parts.map((p, i) => ({ label: `Част ${i + 1}`, minutes: p.minutes })),
  }, id === 'math' ? mathSections(rng, b, source) : profileSections(rng, b, profileBank(b, source)));
}
