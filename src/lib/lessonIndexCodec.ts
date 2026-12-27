import type { LessonCard, LessonData } from '../types';
import type { LessonPlace } from './lessonOrder';

// Указателят на уроците: лек списък за каталога, търсенето и подредбата. Самите уроци се свалят при отваряне.
// Първият ред е JSON с повтарящите се стойности, после — по един ред за урок, полетата са разделени с табулация.

const SNIPPET = 160;
const PREFIX = 6;
const MIN_WORD = 4;
/** Дума в повече уроци от това не помага при търсене */
const MAX_LESSONS_PER_WORD = 300;

interface Tables {
  subjects: string[];
  grades: string[];
  exams: string[];
  packs: string[];
  groups: [groupKey: string, groupLabel: string, grades: readonly number[], section: number][];
}

export interface LessonIndexEntry {
  card: LessonCard;
  place: LessonPlace;
  /** Началото на id на картите, когато не е „<id на урока>-fc-“ */
  cardStems: string[];
}

export const cardStem = (cardId: string): string => cardId.replace(/\d+[a-z]?$/, '');

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Началото на конспекта, без отрязана дума или отворена формула */
export function snippet(text: string): string {
  const t = clean(text);
  if (t.length <= SNIPPET) return t;
  let cut = t.slice(0, SNIPPET);
  cut = cut.slice(0, Math.max(cut.lastIndexOf(' '), SNIPPET - 40));
  if ((cut.match(/\$/g) ?? []).length % 2) cut = cut.slice(0, cut.lastIndexOf('$'));
  return `${cut.replace(/[\s,;:–—-]+$/, '')}…`;
}

export function toLessonCard(l: LessonData, pack = ''): LessonCard {
  return {
    id: l.id,
    title: l.title,
    subject: l.subject,
    grade: l.grade,
    ...(l.audience ? { audience: l.audience } : {}),
    ...(l.examType ? { examType: l.examType } : {}),
    ...(l.monTopicIds?.length ? { monTopicIds: l.monTopicIds } : {}),
    overview: snippet(l.summary.overview),
    quizCount: l.quiz.length,
    cardCount: l.flashcards.length,
    noteCount: l.notebookChecklist?.length ?? 0,
    pack,
  };
}

export function encodeLessonIndex(lessons: readonly LessonData[], packOf: (id: string) => string, placeOf: (id: string) => LessonPlace): string {
  const tables: Tables = { subjects: [], grades: [], exams: [], packs: [], groups: [] };
  const at = (list: string[], value: string) => {
    const i = list.indexOf(value);
    return i >= 0 ? i : list.push(value) - 1;
  };
  const groupKeys: string[] = [];
  const rows = lessons.map((l) => {
    const c = toLessonCard(l, packOf(l.id));
    const p = placeOf(l.id);
    const group = [p.groupKey, p.groupLabel, p.grades, p.section] as Tables['groups'][number];
    const g = at(groupKeys, JSON.stringify(group));
    tables.groups[g] = group;
    const stems = [...new Set(l.flashcards.map((f) => cardStem(f.id)))];
    return [
      c.id, clean(c.title), at(tables.subjects, c.subject), at(tables.grades, c.grade), clean(c.audience ?? ''),
      c.examType ? at(tables.exams, c.examType) : '', (c.monTopicIds ?? []).join(','), c.overview,
      c.quizCount, c.cardCount, c.noteCount, at(tables.packs, c.pack), g,
      stems.length === 1 && stems[0] === `${l.id}-fc-` ? '' : stems.join(','),
    ].join('\t');
  });
  return `${[JSON.stringify(tables), ...rows].join('\n')}\n`;
}

export function decodeLessonIndex(raw: string): LessonIndexEntry[] {
  const [head, ...rows] = raw.trimEnd().split(/\r?\n/);
  const t = JSON.parse(head) as Tables;
  return rows.map((row, i) => {
    const f = row.split('\t');
    const [groupKey, groupLabel, grades, section] = t.groups[Number(f[12])];
    const card: LessonCard = {
      id: f[0],
      title: f[1],
      subject: t.subjects[Number(f[2])] as LessonCard['subject'],
      grade: t.grades[Number(f[3])] as LessonCard['grade'],
      ...(f[4] ? { audience: f[4] } : {}),
      ...(f[5] ? { examType: t.exams[Number(f[5])] as LessonCard['examType'] } : {}),
      ...(f[6] ? { monTopicIds: f[6].split(',') } : {}),
      overview: f[7],
      quizCount: Number(f[8]),
      cardCount: Number(f[9]),
      noteCount: Number(f[10]),
      pack: t.packs[Number(f[11])],
    };
    return { card, place: { groupKey, groupLabel, grades, section, order: i }, cardStems: f[13] ? f[13].split(',') : [`${f[0]}-fc-`] };
  });
}

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Обърнат указател: начало на дума → уроците, в чийто конспект или карти я има */
export function encodeSearchIndex(lessons: readonly LessonData[]): string {
  const found = new Map<string, number[]>();
  lessons.forEach((l, i) => {
    const visible = `${l.title} ${snippet(l.summary.overview)}`.toLowerCase();
    const text = [l.summary.overview, ...l.summary.keyPoints, ...l.flashcards.flatMap((f) => [f.front, f.back])].join(' ');
    for (const w of new Set(words(text).filter((x) => x.length >= MIN_WORD).map((x) => x.slice(0, PREFIX)))) {
      if (visible.includes(w)) continue;
      const list = found.get(w);
      if (list) list.push(i);
      else found.set(w, [i]);
    }
  });
  const lines = [...found]
    .filter(([, list]) => list.length <= MAX_LESSONS_PER_WORD)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([w, list]) => `${w} ${list.map((n, k) => (n - (k ? list[k - 1] : 0)).toString(36)).join(' ')}`);
  return `${lines.join('\n')}\n`;
}

export type WordSearch = (word: string) => ReadonlySet<number>;

export function decodeSearchIndex(raw: string): WordSearch {
  const lines = raw.trimEnd().split(/\r?\n/);
  const none: ReadonlySet<number> = new Set();
  return (word) => {
    if (word.length < MIN_WORD) return none;
    const w = word.slice(0, PREFIX);
    let lo = 0;
    let hi = lines.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid] < w) lo = mid + 1;
      else hi = mid;
    }
    const out = new Set<number>();
    for (; lo < lines.length && lines[lo].startsWith(w); lo++) {
      let n = 0;
      for (const d of lines[lo].split(' ').slice(1)) out.add((n += Number.parseInt(d, 36)));
    }
    return out;
  };
}

/** Уроците, в които се среща всяка дума от заявката, в същия ред */
export function searchLessonCards(cards: readonly LessonCard[], query: string, deep?: { search: WordSearch; indexOf: (id: string) => number | undefined }): LessonCard[] {
  const q = query.toLowerCase().trim();
  if (!q) return [...cards];
  const terms = words(q);
  const hits = terms.map((w) => deep?.search(w));
  return cards.filter((c) => {
    const visible = `${c.title} ${c.subject} ${c.grade} ${c.overview}`.toLowerCase();
    if (visible.includes(q)) return true;
    const at = deep?.indexOf(c.id);
    return terms.length > 0 && terms.every((w, k) => visible.includes(w) || (at !== undefined && hits[k]?.has(at)));
  });
}
