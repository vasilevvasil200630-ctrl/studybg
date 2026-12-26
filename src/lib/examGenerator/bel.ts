import type { ExamPaper, PaperQuestion, QuestionPart, Stimulus } from '../examPaperScoring';
import { DZI_SCALE } from '../monGradeScale';
import * as LANG from '../../data/belExam/languageBank';
import * as LIT from '../../data/belExam/literatureBank';
import { BEL_TEXT_SETS, type BelTextSet } from '../../data/belExam/readingTexts';
import { DZI_BEL_2022 } from '../../data/officialPapers/dziBel2022';
import { DZI_BEL_2023 } from '../../data/officialPapers/dziBel2023';
import { DZI_BEL_2024 } from '../../data/officialPapers/dziBel2024';
import { DZI_BEL_2025 } from '../../data/officialPapers/dziBel2025';
import { DZI_BEL_2026 } from '../../data/officialPapers/dziBel2026';
import { assemble, choice, LETTERS, toDraft, type DraftQuestion } from './build';
import { createRng, type Rng } from './rng';

/**
 * ДЗИ по БЕЛ във формата на изпита от 20 май 2026: 41 задачи, 100 точки, 60 + 60 + 120 минути.
 * Видът и точките на всяка задача следват официалния вариант; съдържанието е от банките в
 * data/belExam, а при част от номерата може да се падне и задача от минала матура (2022–2026).
 */

const OFFICIAL = [DZI_BEL_2022, DZI_BEL_2023, DZI_BEL_2024, DZI_BEL_2025, DZI_BEL_2026];

/** Задачи от минали матури с дадения номер, които се разбират сами (без текст от PDF-а) */
function officialAt(number: number, prompt: RegExp): { q: PaperQuestion; year: number }[] {
  return OFFICIAL.flatMap((p) =>
    p.sections
      .filter((s) => !s.externalText && !s.sourceText)
      .flatMap((s) => s.questions)
      .filter((q) => q.number === number && prompt.test(q.prompt) && !/PDF|стр\./.test(q.prompt))
      .map((q) => ({ q, year: p.year! })),
  );
}

function fromOfficial({ q, year }: { q: PaperQuestion; year: number }): DraftQuestion {
  const source = `Задача ${q.number} от ДЗИ, май ${year} г.`;
  const d = toDraft(q);
  return d.kind === 'open' ? { ...d, modelAnswer: `${d.modelAnswer}\n${source}` } : { ...d, explanation: `${d.explanation} (${source})` };
}

/** Собствена задача или задача от минала матура — тежестта следва броя налични задачи */
function mixed(rng: Rng, own: () => DraftQuestion, ownCount: number, number: number, prompt: RegExp): DraftQuestion {
  const official = officialAt(number, prompt);
  return official.length > 0 && rng.chance(official.length / (official.length + ownCount)) ? fromOfficial(rng.pick(official)) : own();
}

const within = (title: string) => (/^„[ВФ]/.test(title) ? `във ${title}` : `в ${title}`);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const inline = (s: string) => s.replace(/\n+/g, ' / ');

// ---------------------------------------------------------------------------
// Част 1: език (1.–13.)
// ---------------------------------------------------------------------------

function wordChoice(rng: Rng): DraftQuestion {
  const words = rng.sample(LANG.SPELLING_WORDS, 4);
  return choice(rng, 'В кой ред думата е изписана правилно?', words[0][0], words.slice(1).map((w) => w[1]),
    `Правилно е „${words[0][0]}“. Останалите се пишат ${words.slice(1).map((w) => `„${w[0]}“`).join(', ')}.`);
}

function underlined(rng: Rng): DraftQuestion {
  const t = rng.pick(LANG.UNDERLINED_TEXTS);
  const wrong = rng.int(0, 3);
  const shown = t.words.map((w, i) => w[i === wrong ? 1 : 0]);
  const text = t.text.replace(/\{(\d)\}/g, (_, i: string) => `${shown[Number(i)]} (${LETTERS[Number(i)]})`);
  return {
    kind: 'choice', points: 1, options: shown, correctIndex: wrong,
    prompt: `В коя от означените с буква думи е допусната правописна грешка?\n„${text}“`,
    explanation: `Правилно е „${t.words[wrong][0]}“.`,
  };
}

/** Четири изречения: търси се или единственото вярно, или единственото с грешка */
function sentences(rng: Rng, bank: LANG.SentencePair[], used: Set<string>, prompt: string, find: 'ok' | 'bad'): DraftQuestion {
  const four = rng.sample(bank.filter((p) => !used.has(p.ok)), 4);
  four.forEach((p) => used.add(p.ok));
  const [target, ...rest] = four;
  if (find === 'bad') return choice(rng, prompt, target.bad, rest.map((p) => p.ok), `Грешката: ${target.why}.`);
  const d = choice(rng, prompt, target.ok, rest.map((p) => p.bad), '');
  const reasons = rest.map((p) => ({ i: d.options.indexOf(p.bad), why: p.why })).sort((a, b) => a.i - b.i);
  return { ...d, explanation: `${LETTERS[d.correctIndex]}) е правилно. ${reasons.map((r) => `В ${LETTERS[r.i]}): ${r.why}`).join('; ')}.` };
}

const form = (rng: Rng, bank: LANG.FormTask[], prompt: string) => (): DraftQuestion => {
  const t = rng.pick(bank);
  return { kind: 'short', points: 2, answerType: 'text', prompt: `${prompt}\n„${t.s}“`, acceptedAnswers: t.answers, explanation: `Отговор: „${t.answers[0]}“ — ${t.why}.` };
};

const MARK = /\{([^|}]+)\|([^|}]*)(?:\|([^}]*))?\}/g;

/** Текст с пропуснати точно пет знака (чифт кавички се брои за един) */
export function punctuationTask(rng: Rng, source: string): DraftQuestion {
  const labels: { key: string; label: string }[] = [];
  const keyOf = (sign: string, name: string, label: string | undefined, at: number) => (sign === '„' || sign === '“' ? `q${name}` : `m${at}${label ?? ''}`);
  for (const m of source.matchAll(MARK)) if (m[1] !== '“') labels.push({ key: keyOf(m[1], m[2], m[3], m.index), label: m[3] ?? m[2] });
  const missing = new Set(rng.sample(labels, 5).map((l) => l.key));
  const shown = source.replace(MARK, (_, sign: string, name: string, label: string | undefined, at: number) => (missing.has(keyOf(sign, name, label, at)) ? '' : sign));
  return {
    kind: 'open', points: 5,
    prompt: `В текста са пропуснати САМО ПЕТ препинателни знака. Препишете целия текст, като поставите пропуснатите знаци.\n${shown}`,
    criteria: labels.filter((l) => missing.has(l.key)).map((l) => ({ label: l.label, points: 1 })),
    modelAnswer: source.replace(MARK, '$1'),
  };
}

function languageTasks(rng: Rng): DraftQuestion[] {
  const used = new Set<string>();
  const g = rng;
  return [
    mixed(g, () => wordChoice(g), 30, 1, /^В кой ред/),
    mixed(g, () => underlined(g), LANG.UNDERLINED_TEXTS.length, 2, /подчертаните/),
    mixed(g, () => sentences(g, LANG.SPELLING_PAIRS, used, 'В кое изречение е допусната правописна грешка?', 'bad'), 20, 3, /е допусната правописна/),
    mixed(g, () => sentences(g, LANG.GRAMMAR_PAIRS, used, 'В кое изречение НЕ е допусната граматична грешка?', 'ok'), 15, 4, /НЕ е допусната граматична/),
    mixed(g, () => sentences(g, LANG.GRAMMAR_PAIRS, used, 'В кое изречение е допусната граматична грешка?', 'bad'), 15, 5, /изречение е допусната граматична/),
    mixed(g, () => sentences(g, LANG.PUNCTUATION_PAIRS, used, 'В кое изречение НЕ е допусната пунктуационна грешка?', 'ok'), 15, 6, /НЕ е допусната пункт/),
    mixed(g, () => sentences(g, LANG.PUNCTUATION_PAIRS, used, 'В кое изречение е допусната пунктуационна грешка?', 'bad'), 15, 7, /изречение е допусната пункт/),
    mixed(g, form(g, LANG.BRACKET_FORMS, 'Запишете правилната за изречението форма на думата, поставена в скоби.'), LANG.BRACKET_FORMS.length, 8, /в скоби/),
    mixed(g, form(g, LANG.MISSPELLED, 'Запишете правилно САМО думата, в която е допусната правописна грешка.'), LANG.MISSPELLED.length, 9, /правописна/),
    mixed(g, form(g, LANG.ARTICLE_FORMS, 'Запишете правилната за изречението форма на думата, поставена в скоби.'), LANG.ARTICLE_FORMS.length, 10, /в скоби/),
    mixed(g, form(g, LANG.GRAMMAR_FIX, 'Запишете САМО думата, с която да поправите граматичната грешка в изречението.'), LANG.GRAMMAR_FIX.length, 11, /граматичн/),
    mixed(g, form(g, LANG.WRONG_FORMS, 'Запишете САМО правилната за изречението форма на думата, в която е допусната граматична грешка.'), LANG.WRONG_FORMS.length, 12, /граматична/),
    mixed(g, () => punctuationTask(g, g.pick(LANG.PUNCTUATION_TEXTS)), LANG.PUNCTUATION_TEXTS.length, 13, /ПЕТ препинателни/),
  ];
}

// ---------------------------------------------------------------------------
// Част 1: Текст 1 и диаграма (14.–21.)
// ---------------------------------------------------------------------------

function chartValues(rng: Rng, n: number): number[] {
  // Различни стойности с ясна разлика, за да се отчитат без колебание
  const base = rng.sample([14, 19, 24, 29, 34, 39, 44, 49, 54, 59, 64, 69], n);
  return base.map((v) => v + rng.int(0, 2));
}

function readingTasks(rng: Rng, set: BelTextSet): DraftQuestion[] {
  const values = chartValues(rng, set.chart.items.length);
  const rows = set.chart.items.map((it, i) => ({ ...it, value: values[i] }));
  const sorted = [...rows].sort((a, b) => a.value - b.value);
  const chart: Stimulus = {
    kind: 'bars', title: `Текст 2. ${set.chart.title}`, unit: '%', rows: rows.map(({ label, value }) => ({ label, value })),
    source: 'Посочен е повече от един отговор. Примерни данни, съставени за упражнението.',
  };

  const pairs = rows.flatMap((a) => rows.filter((b) => b.value > a.value).map((b) => ({ low: a, high: b })));
  const [truePair, ...falsePairs] = rng.sample(pairs, 3);
  const top = sorted[sorted.length - 1];
  const half = top.value > 50 ? `Нито един от отговорите не е посочен от повече от половината анкетирани.` : `Поне един от отговорите е посочен от повече от половината анкетирани.`;
  const more = (a: { who: string }, b: { who: string }) => `${capital(a.who)}, са повече от ${b.who}.`;
  const chartQuestion = choice(rng, 'Кое твърдение е вярно според информацията в Текст 2?', more(truePair.high, truePair.low),
    [...falsePairs.map((p) => more(p.low, p.high)), half],
    `На диаграмата „${truePair.high.label}“ е ${truePair.high.value}%, а „${truePair.low.label}“ — ${truePair.low.value}%. Най-високата стойност е ${top.value}%.`);

  const askLeast = rng.chance(0.5);
  const target = askLeast ? sorted[0] : top;
  const phrase = rng.pick(set.phrases);
  const two = rng.pick(set.two);
  return [
    ...rng.sample(set.choices, 3).map((c) => choice(rng, c.prompt, c.options[0], c.options.slice(1), c.why)),
    { ...chartQuestion, stimulus: [chart] },
    { kind: 'short', points: 1, answerType: 'text', prompt: phrase.prompt, acceptedAnswers: phrase.answers, explanation: phrase.why },
    {
      kind: 'short', points: 2, answerType: 'text', stimulus: [chart], prompt: `Запишете ${askLeast ? set.chart.ask.least : set.chart.ask.most} според Текст 2.`,
      acceptedAnswers: target.accept, explanation: `${askLeast ? 'Най-ниска' : 'Най-висока'} е стойността за „${target.label}“ — ${target.value}%.`,
    },
    { kind: 'open', points: 2, prompt: two.prompt, criteria: [{ label: 'Първо вярно посочено нещо от текста', points: 1 }, { label: 'Второ вярно посочено нещо от текста', points: 1 }], modelAnswer: two.model },
    {
      kind: 'open', points: 6, prompt: `В текст до 5 изречения защитете или опровергайте твърдението от Текст 1: ${rng.pick(set.claims)}.`,
      criteria: [{ label: 'Ясно заявена позиция', points: 1 }, { label: 'Убедителна аргументация, свързана с твърдението', points: 3 }, { label: 'Свързан и завършен текст до 5 изречения, без езикови грешки', points: 2 }],
      modelAnswer: 'Няма един верен отговор. Добрият текст: 1) заявява позиция („Съгласен съм, защото…“ / „Не споделям това твърдение“); 2) дава един или два аргумента — от Текст 1, от диаграмата или от живота; 3) завършва с извод. Проверете: до 5 изречения ли е, има ли връзка между тях, повтаряте ли само думите на автора. Разпределението на точките е ориентир на StudyBG — МОН дава обща оценка до 6 т.',
    },
  ];
}

// ---------------------------------------------------------------------------
// Част 2: лексика и литература (22.–40.)
// ---------------------------------------------------------------------------

function gapTask(rng: Rng): DraftQuestion {
  const t = rng.pick(LANG.GAP_TEXTS);
  const parts: QuestionPart[] = t.gaps.map((gap, i) => {
    const options = rng.shuffle(gap);
    return { id: `p${i + 1}`, label: `(${LETTERS[i]})`, prompt: 'Уместната дума', points: 1, answer: { type: 'pick', single: true, options, correctIndices: [options.indexOf(gap[0])] } };
  });
  return { kind: 'multi', points: 3, prompt: `За всяко празно място изберете УМЕСТНАТА дума.\n„${t.text}“`, parts, explanation: `${capital(t.why)}.` };
}

type Work = LIT.LitWork;

function statement(rng: Rng, works: Work[]): DraftQuestion {
  const [w, ...rest] = works;
  return choice(rng, 'Кое от твърденията е вярно?', w.truth, rest.map((r) => r.lie[0]), `Останалите твърдения са неверни: ${rest.map((r) => `за ${r.title} — ${r.lie[1]}`).join('; ')}.`);
}

function literatureTasks(rng: Rng, prose: (typeof LIT.PROSE_EXCERPTS)[number]) {
  // Всяка творба се пада най-много веднъж в задачите по конспекта
  const deck = rng.shuffle(LIT.LIT_WORKS);
  const take = () => deck.pop()!;
  const [w24, w25, w36, w38] = [take(), take(), take(), take()];
  const statements = [take(), take(), take(), take()];

  const motif = (): DraftQuestion =>
    choice(rng, `Кой от мотивите НЕ е интерпретиран ${within(w25.title)}?`, `Мотивът за ${w25.notMotif}`, rng.sample(w25.motifs, 3).map((m) => `Мотивът за ${m}`),
      `${capital(within(w25.title))} са интерпретирани мотивите за ${w25.motifs.join(', ')}. Мотив за ${w25.notMotif} няма.`);
  const shared = (): DraftQuestion => {
    const s = rng.pick(LIT.SHARED_PROBLEMS);
    return { ...choice(rng, 'Кой от проблемите е интерпретиран и в двата посочени откъса?', s.right, s.wrong, s.why), stimulus: [{ kind: 'text', text: s.a[0], source: s.a[1] }, { kind: 'text', text: s.b[0], source: s.b[1] }] };
  };

  const climax = rng.pick(LIT.CLIMAXES);
  const verses = rng.pick(LIT.VERSE_IDEAS);
  const [verse, ...otherVerses] = rng.sample(verses.items, 4);
  const quote = rng.pick(LIT.QUOTE_MEANINGS);
  const poem = rng.pick(LIT.UNSEEN_POEMS);
  const presence = rng.pick(LIT.PRESENCE);
  const pair = rng.pick(LIT.PRESENCE.filter((p) => p !== presence && p.inn.length === 2));
  const and = (a: string, b: string) => `${a} и ${b}`;

  const beforeExcerpt: DraftQuestion[] = [
    mixed(rng, form(rng, LANG.PARONYM_TASKS, 'Запишете САМО паронима, с който да поправите лексикалната грешка в изречението.'), LANG.PARONYM_TASKS.length, 22, /паронима/),
    mixed(rng, () => gapTask(rng), LANG.GAP_TEXTS.length, 23, /УМЕСТНАТА/),
    mixed(rng, () => choice(rng, `Кой проблем е заложен в интерпретацията на темата за ${w24.theme} ${within(w24.title)}?`, `Проблемът ${w24.problem}`, w24.notProblems.map((p) => `Проблемът ${p}`), `${capital(within(w24.title))} е поставен проблемът ${w24.problem}. ${w24.truth}`), 27, 24, /Кой проблем е заложен/),
    mixed(rng, () => (rng.chance(0.25) ? shared() : motif()), 27, 25, /мотивите НЕ|проблемите е интерпретиран/),
    mixed(rng, () => choice(rng, `Като кулминационен ${within(climax.work)} може да се определи моментът, в който:`, climax.right, climax.wrong, climax.why), LIT.CLIMAXES.length, 26, /кулминационен/),
    mixed(rng, () => choice(rng, `Кои стихове от ${verses.work} насочват към идеята, че ${verse.idea}?`, inline(verse.q), otherVerses.map((v) => inline(v.q)), `Останалите стихове внушават друго: ${otherVerses.map((v) => v.idea).join('; ')}.`), 20, 27, /Кои стихове/),
    mixed(rng, () => choice(rng, `Кое тълкуване на цитирания израз от ${quote.work} съответства на смисъла на творбата?\n${quote.q}`, quote.right, quote.wrong, quote.why), LIT.QUOTE_MEANINGS.length, 28, /тълкуване/),
    mixed(rng, () => statement(rng, statements), 27, 29, /^Кое от твърденията е вярно\?/),
    { ...choice(rng, 'Коя тема е интерпретирана в откъса?', capital(`темата ${poem.right}`), poem.wrong.map((w) => capital(`темата ${w}`)), poem.why), stimulus: [{ kind: 'text', text: poem.text, source: poem.title }] },
    mixed(rng, () => choice(rng, `${presence.what} присъства:`, within(rng.pick(presence.inn)), presence.out.map(within), presence.why), LIT.PRESENCE.length, 31, /присъства/),
    mixed(rng, () => choice(rng, `В коя от посочените двойки творби присъства ${lower(pair.what)}?`, and(pair.inn[0], pair.inn[1]), [and(pair.inn[0], pair.out[0]), and(pair.inn[1], pair.out[1]), and(pair.out[1], pair.out[2])], pair.why), LIT.PRESENCE.length, 32, /двойки/),
  ];

  const meta = rng.pick(prose.meta);
  const excerptTasks: DraftQuestion[] = [
    ...rng.sample(prose.choices, 2).map((c) => choice(rng, c.prompt, c.options[0], c.options.slice(1), c.why)),
    { kind: 'open', points: 2, prompt: `Запишете ЕДНО преносно значение на ${meta.ask} в контекста на цялата творба.`, criteria: [{ label: 'Вярно и ясно формулирано преносно значение', points: 2 }], modelAnswer: `${meta.model} (Приемат се и други обосновани тълкувания.)` },
  ];

  const trope = rng.pick(LIT.TROPES);
  const compare = rng.pick(LIT.COMPARISONS);
  const three: Work[] = [];
  for (const w of rng.shuffle(LIT.LIT_WORKS)) if (three.length < 3 && !three.some((t) => t.author === w.author)) three.push(w);
  const extras = rng.sample([...new Set(LIT.LIT_WORKS.map((w) => w.author))].filter((a) => !three.some((t) => t.author === a)), 2);
  const authors = rng.shuffle([...three.map((w) => w.author), ...extras]);

  const afterExcerpt: DraftQuestion[] = [
    mixed(rng, () => ({ kind: 'open', points: 2, prompt: `Запишете ЕДНО значение на заглавието ${w36.title} за смисъла на творбата.`, criteria: [{ label: 'Вярно тълкуване, свързано със смисъла на творбата', points: 2 }], modelAnswer: `${w36.titleMeaning} (Приемат се и други обосновани тълкувания.)` }), 27, 36, /заглавието/),
    { kind: 'short', points: 2, answerType: 'text', prompt: trope.prompt, stimulus: [{ kind: 'text', text: trope.text }], acceptedAnswers: trope.answers, explanation: trope.why },
    { kind: 'open', points: 2, prompt: `Обяснете накратко ${w38.link.ask} ${within(w38.title)}.`, criteria: [{ label: 'Вярно обяснена връзка с опора в творбата', points: 2 }], modelAnswer: w38.link.model },
    {
      kind: 'multi', points: 3, prompt: 'Свържете заглавието на всяка от творбите с нейния автор.',
      parts: three.map((w, i) => ({ id: `p${i + 1}`, label: `${i + 1}.`, prompt: w.title, points: 1, answer: { type: 'pick', single: true, options: authors, correctIndices: [authors.indexOf(w.author)] } })),
      explanation: `${three.map((w) => `${w.title} — ${w.author}`).join('; ')}.`,
    },
    {
      kind: 'open', points: 6,
      prompt: `В текст до 5 изречения съпоставете интерпретациите на темата за ${compare.theme} в двата откъса, като коментирате:\n– ${compare.points.join(';\n– ')}.`,
      stimulus: [{ kind: 'text', title: compare.a[0], text: compare.a[1] }, { kind: 'text', title: compare.b[0], text: compare.b[1] }],
      criteria: compare.points.map((p) => ({ label: capital(p), points: 2 })),
      modelAnswer: `${compare.model}\n(Примерен отговор на StudyBG — МОН дава обща оценка до 6 т. и не публикува примерен текст.)`,
    },
  ];
  return { beforeExcerpt, excerptTasks, afterExcerpt };
}

// ---------------------------------------------------------------------------
// Част 3: есе или интерпретативно съчинение (41.)
// ---------------------------------------------------------------------------

function essayTask(rng: Rng, avoid: string) {
  const work = rng.pick(LIT.LIT_WORKS.filter((w) => w.source && !avoid.includes(w.title)));
  const essay = rng.pick(LIT.ESSAY_TOPICS);
  const lis = rng.pick(work.essays);
  const task: DraftQuestion = {
    kind: 'open', points: 30,
    prompt: `Напишете аргументативен текст в обем до 4 страници по ЕДНА от следните две теми:\n– Тема за есе: „${essay}“\n– Тема за интерпретативно съчинение: „${lis}“ (${work.title} от ${work.author})`,
    criteria: [
      { label: 'Разбиране на темата и ясна теза', points: 6 },
      { label: 'Аргументи: примери и разсъждения (при есе) или тълкуване на текста с цитати (при съчинение)', points: 12 },
      { label: 'Композиция: увод, изложение, заключение и връзка между абзаците', points: 4 },
      { label: 'Стил и точен изказ', points: 4 },
      { label: 'Граматика, правопис и пунктуация', points: 4 },
    ],
    modelAnswer: [
      'Няма един верен текст. Разпределението на точките е ориентир на StudyBG: МОН дава обща оценка до 30 т.',
      `План за есе „${essay}“: 1) започнете с наблюдение или въпрос и заявете теза — какво ВИЕ твърдите; 2) два или три аргумента, всеки с пример (личен опит, общество, книга); 3) разгледайте и противоположната гледна точка; 4) завършете с извод, който надгражда тезата, без да я повтаря.`,
      `Опори за съчинение „${lis}“ върху ${work.title}: темата за ${work.theme}; проблемът ${work.problem}; мотивите за ${work.motifs.join(', ')}. ${work.truth} ${work.titleMeaning} ${work.link.model}`,
    ].join('\n'),
  };
  return { work, task };
}

export const BEL_GENERATED_NOTE =
  'Форматът е от ДЗИ на 20 май 2026: 41 задачи, 100 точки, три части по 60, 60 и 120 минути. Задачите са на StudyBG, а някои са от минали матури — това е отбелязано в обяснението. Банката е голяма, но не е безкрайна, затова между вариантите има и повторения.';

export function generateDziBel(seed: number): ExamPaper {
  const rng = createRng(seed);
  const set = rng.pick(BEL_TEXT_SETS);
  const language = languageTasks(rng);
  const reading = readingTasks(rng, set);
  const prose = rng.pick(LIT.PROSE_EXCERPTS);
  const lit = literatureTasks(rng, prose);
  const { work, task } = essayTask(rng, prose.title);
  return assemble(
    {
      id: `gen-bel-${seed}`,
      title: `ДЗИ по БЕЛ — тренировъчен вариант № ${seed}`,
      exam: 'ДЗИ', subject: 'Български език и литература', kind: 'practice',
      durationMinutes: 240, maxPoints: 100, gradeScale: DZI_SCALE, note: BEL_GENERATED_NOTE,
      timedParts: [{ label: 'Част 1', minutes: 60 }, { label: 'Част 2', minutes: 60 }, { label: 'Част 3', minutes: 120 }],
    },
    [
      { id: 'part1-language', part: 0, title: 'Част 1 — езикови задачи 1.–13.', questions: language },
      { id: 'part1-texts', part: 0, title: 'Част 1 — четене с разбиране, задачи 14.–21.', instructions: 'Прочетете Текст 1 и диаграмата (Текст 2) и изпълнете задачите към тях.', sourceText: { title: `Текст 1. ${set.title}`, text: set.text, attribution: 'Текст на StudyBG, написан за упражнението.' }, questions: reading },
      { id: 'part2-literature', part: 1, title: 'Част 2 — лексика и литература, задачи 22.–32.', questions: lit.beforeExcerpt },
      { id: 'part2-excerpt', part: 1, title: 'Част 2 — задачи 33.–35. към откъса', sourceText: { title: prose.title, text: prose.text, attribution: 'Обществено достояние.' }, questions: lit.excerptTasks },
      { id: 'part2-open', part: 1, title: 'Част 2 — задачи 36.–40.', instructions: 'Отговорете кратко и точно.', questions: lit.afterExcerpt },
      { id: 'part3', part: 2, title: 'Част 3 — задача 41.', instructions: 'Изберете ЕДНА от двете теми. Текстът по-долу е към темата за интерпретативно съчинение.', sourceText: { title: `${work.author} — ${work.title}${work.genre === 'лирическа миниатюра' ? '' : ' (откъси)'}`, text: work.source!, attribution: 'Обществено достояние. Прочетете и цялата творба.' }, questions: [task] },
    ],
  );
}
