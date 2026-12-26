import type { ExamPaper } from '../lib/examPaperScoring';

/**
 * Истинските формати на държавните изпити: брой задачи, точки за всяка и време по части.
 * Преброени са от официалните варианти на МОН от май 2026 г. (sourceUrl). Генераторът
 * следва точно тези числа, а екранът на симулатора показва същите.
 */
export interface BlueprintPart {
  minutes: number;
  /** Точките на всяка задача, поред */
  points: number[];
  about: string;
}
export interface ExamBlueprint {
  id: string;
  subject: string;
  exam: ExamPaper['exam'];
  group: 'Задължителна матура' | 'Втора матура: профилирана подготовка' | 'Втора матура: чужд език (B2)' | 'Държавен изпит за професия (ДИППК)';
  sourceUrl: string;
  sourceLabel: string;
  parts: BlueprintPart[];
  /** Известно е официално превръщане на точките в оценка само за изпитите до 100 т. */
  note?: string;
  formulaSheet?: ExamPaper['formulaSheet'];
  /** id-префикс на уроците в банката */
  lessons?: string;
}

const X = (n: number, points: number): number[] => Array.from({ length: n }, () => points);
const mon = (file: string) => `https://www.mon.bg/nfs/2026/05/${file}`;
const PROFILE = 'Втора матура: профилирана подготовка' as const;
const LANGUAGE = 'Втора матура: чужд език (B2)' as const;
const MAY = 'ДЗИ, май 2026 г.';

const LANGUAGE_PARTS: BlueprintPart[] = [
  { minutes: 60, points: X(25, 1), about: 'Слушане с разбиране: пет текста по пет задачи, всеки се чува два пъти' },
  { minutes: 180, points: [...X(11, 1), ...X(7, 2), 20, 30], about: 'Три текста за четене, официално писмо (120–130 думи) и есе (200–220 думи)' },
];
const LANGUAGE_NOTE = 'Текстовете за слушане се четат от гласа на браузъра, а на изпита се пуска запис.';

export const EXAM_BLUEPRINTS: ExamBlueprint[] = [
  {
    id: 'bel', subject: 'Български език и литература', exam: 'ДЗИ', group: 'Задължителна матура', sourceUrl: mon('dzi_bel_otgovori_20.05.2026.pdf'), sourceLabel: MAY,
    parts: [
      { minutes: 60, points: [...X(7, 1), 2, 2, 2, 2, 2, 5, 1, 1, 1, 1, 1, 2, 2, 6], about: 'Граматика, правопис, пунктуация и четене с разбиране на текст и диаграма' },
      { minutes: 60, points: [2, 3, ...X(11, 1), 2, 2, 2, 2, 3, 6], about: 'Лексика, литературни въпроси, работа с откъс и съпоставка до 5 изречения' },
      { minutes: 120, points: [30], about: 'Задача 41: есе или интерпретативно съчинение до 4 страници' },
    ],
  },
  {
    id: 'math', subject: 'Математика', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_matematika_v2-otgovori.pdf'), sourceLabel: MAY, formulaSheet: 'dzi-math',
    parts: [
      { minutes: 90, points: [3, 3, 3, 4, 4, 3, 4, 4, 4, 3, 4, 4, 4, 4, 4], about: '15 задачи с избираем отговор' },
      { minutes: 150, points: X(3, 15), about: '3 задачи с пълно решение' },
    ],
  },
  {
    id: 'bio', subject: 'Биология и здравно образование', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_bzo_v2otgovori.pdf'), sourceLabel: MAY, formulaSheet: 'dzi-biology', lessons: 'mon-pp-bio-',
    parts: [
      { minutes: 90, points: X(35, 1), about: '35 задачи с избираем отговор' },
      { minutes: 150, points: [5, 4, 4, 5, 4, 4, 6, 4, 4, 5, 4, 4, 4, 4, 4], about: '15 задачи със свободен отговор: схеми, данни, генетика' },
    ],
  },
  {
    id: 'chem', subject: 'Химия и опазване на околната среда', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_himia_v2otgovori.pdf'), sourceLabel: MAY, formulaSheet: 'dzi-chemistry', lessons: 'mon-pp-himia-',
    parts: [
      { minutes: 90, points: X(30, 1.5), about: '30 задачи с избираем отговор' },
      { minutes: 150, points: [16, 15, 12, 12], about: '4 големи задачи с изчисления и преходи' },
    ],
  },
  {
    id: 'phys', subject: 'Физика и астрономия', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_fizika_v2otgovori.pdf'), sourceLabel: MAY, formulaSheet: 'dzi-physics', lessons: 'mon-pp-fa-', note: 'Изпитът е до 60 точки.',
    parts: [
      { minutes: 90, points: X(30, 1), about: '30 задачи с избираем отговор' },
      { minutes: 150, points: X(10, 3), about: '10 задачи с решение' },
    ],
  },
  {
    id: 'hist', subject: 'История и цивилизации', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_history_v2otgovori.pdf'), sourceLabel: MAY, lessons: 'mon-pp-hist-',
    parts: [
      { minutes: 60, points: X(15, 1), about: '15 задачи с избираем отговор' },
      { minutes: 180, points: [5, 4, 4, 4, 5, 5, 4, 4, 5, 5, 40], about: '10 задачи с кратък и разширен отговор и писмен текст по исторически проблем' },
    ],
  },
  {
    id: 'geo', subject: 'География и икономика', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_geography_v2otgovori.pdf'), sourceLabel: MAY, formulaSheet: 'dzi-geography-econ', lessons: 'mon-pp-geo-',
    parts: [
      { minutes: 60, points: [...X(20, 1), 10], about: '20 задачи с избираем отговор и една голяма за свързване' },
      { minutes: 180, points: [2, 1, 2, 4, 2, 2, 3, 2, 3, 4, 2, 4, 2, 2, 1, 3, 4, 3, 4, 20], about: '19 задачи с отговор и аргументиран текст до 300 думи' },
    ],
  },
  {
    id: 'phil', subject: 'Философия', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_philosophia_v2otgovori.pdf'), sourceLabel: MAY, lessons: 'mon-pp-phil-',
    parts: [
      { minutes: 90, points: [...X(20, 1), 4, 3, 3, 2, 4, 6, 2], about: '20 задачи с избираем отговор и 7 с кратък' },
      { minutes: 150, points: [2, 6, 7, 6, 35], about: 'Работа с философски текст и есе или казус' },
    ],
  },
  {
    id: 'inf', subject: 'Информатика', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_informatika_v2otgovori.pdf'), sourceLabel: MAY, formulaSheet: 'dzi-informatics', lessons: 'mon-pp-informatika-',
    parts: [
      { minutes: 90, points: [...X(16, 1), 2, 2, 2, ...X(6, 3)], about: '16 задачи с избираем отговор и 9 с кратък' },
      { minutes: 150, points: [15, 20, 25], about: '3 практически задачи на компютър: алгоритъм, бази данни, приложение' },
    ],
  },
  {
    id: 'it', subject: 'Информационни технологии', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_it_v2otgovori.pdf'), sourceLabel: MAY, lessons: 'mon-pp-it-',
    parts: [
      { minutes: 90, points: [...X(15, 1), ...X(10, 3)], about: '15 задачи с избираем отговор и 10 с кратък' },
      { minutes: 150, points: [15, 20, 20], about: '3 практически задачи на компютър: таблица, графика, мултимедия или уеб' },
    ],
  },
  {
    id: 'entr', subject: 'Предприемачество', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_predpriemachestvo_v2otgovori.pdf'), sourceLabel: MAY, lessons: 'mon-pp-predpriemachestvo-',
    parts: [
      { minutes: 60, points: X(30, 1), about: '30 задачи с избираем отговор' },
      { minutes: 180, points: [3, 4, 4, 4, 5, 3, 5, 3, 4, 5, 3, 5, 4, 3, 15], about: '14 задачи с отговор или изчисление и един бизнес казус' },
    ],
  },
  {
    id: 'arts', subject: 'Изобразително изкуство', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_izobr_izk_v2otgovori.pdf'), sourceLabel: MAY, lessons: 'mon-pp-arts-',
    parts: [
      { minutes: 60, points: X(30, 1), about: '30 задачи с избираем отговор' },
      { minutes: 180, points: [...X(10, 3), 40], about: '10 задачи с кратък отговор и творческа задача' },
    ],
  },
  {
    id: 'music', subject: 'Музика', exam: 'ДЗИ', group: PROFILE, sourceUrl: mon('2dzi_muzika_v2-otgovori.pdf'), sourceLabel: MAY, lessons: 'mon-pp-muzika-',
    note: 'Изпитът е до 60 точки. В част 1 на изпита се слушат музикални примери; тук записите липсват, затова задачите са върху теорията и върху творба, която сам избираш.',
    parts: [
      { minutes: 90, points: [...X(8, 1), 3, 7], about: '10 задачи върху музикални примери' },
      { minutes: 150, points: [...X(22, 1), 3, 2, 2, 2, 3, 3, 2, 3], about: '22 задачи с избираем отговор и 8 с кратък' },
    ],
  },
  ...([['en', 'Английски език', '2dzi_ae_nivo-b2_v2otgovori.pdf'], ['de', 'Немски език', '2dzi_ne_nivo-b2_v2otgovori.pdf']] as const).map(([id, subject, file]): ExamBlueprint => ({
    id, subject, exam: 'ДЗИ', group: LANGUAGE, sourceUrl: mon(file), sourceLabel: MAY, note: LANGUAGE_NOTE, parts: LANGUAGE_PARTS,
  })),
  ...([['fr', 'Френски език'], ['es', 'Испански език'], ['ru', 'Руски език']] as const).map(([id, subject]): ExamBlueprint => ({
    id, subject, exam: 'ДЗИ', group: LANGUAGE, sourceUrl: mon('2dzi_ae_nivo-b2_v2otgovori.pdf'), sourceLabel: `${MAY} (английски, ниво B2)`, note: LANGUAGE_NOTE, parts: LANGUAGE_PARTS,
  })),
];

export const DIPPK_SOURCE_URL = 'https://www.mon.bg/nfs/2021/12/2-model_s_pismen_test-dzi-prof_031221.pdf';
/** Матрица от модела на МОН: по равнища Знание, Разбиране, Приложение, Анализ */
export const DIPPK_LEVELS = [
  { name: 'Знание', tasks: 9, points: 2 },
  { name: 'Разбиране', tasks: 8, points: 4 },
  { name: 'Приложение', tasks: 3, points: 6 },
  { name: 'Анализ', tasks: 4, points: 8 },
] as const;

export const blueprintTasks = (b: Pick<ExamBlueprint, 'parts'>): number => b.parts.reduce((n, p) => n + p.points.length, 0);
export const blueprintMax = (b: Pick<ExamBlueprint, 'parts'>): number => b.parts.reduce((n, p) => n + p.points.reduce((a, c) => a + c, 0), 0);
export const blueprintMinutes = (b: Pick<ExamBlueprint, 'parts'>): number => b.parts.reduce((n, p) => n + p.minutes, 0);
