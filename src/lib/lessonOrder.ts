import type { LessonMeta } from '../types';
import { LESSON_SUBJECTS } from '../types';

// Единният ред на уроците в сайта: клас → предмет → вид подготовка → реда на темите в програмата на МОН.
// По него вървят каталогът, бързата смяна, картите, планът и бутоните „Предишна / Следваща тема“.

/** Вид подготовка в рамките на класа; числото е и редът */
const SECTION = { general: 0, profile: 1, overview: 2, vocational: 3 } as const;

export interface TopicPlace {
  programId: string;
  /** „Български език“, „ПП: Математика“… */
  programTitle: string;
  /** Мястото на темата в целия каталог */
  order: number;
  grades: readonly number[];
  section: number;
}

export type TopicIndex = ReadonlyMap<string, TopicPlace>;

interface OrderableProgram {
  id: string;
  title: string;
  modules: { topics: { id: string }[] }[];
}

/** Класовете, в които се учи дадено ниво по чужд език */
function languageGrades(programId: string): readonly number[] {
  if (/-(a1|a2-8-neint|b1\.1-8-int)$/.test(programId)) return [8];
  if (/-a2-11-12$|-b2\.1$/.test(programId)) return [11, 12];
  return [9, 10];
}

function programPlace(programId: string): Pick<TopicPlace, 'grades' | 'section'> {
  if (programId.startsWith('pp-')) return { grades: [11, 12], section: SECTION.profile };
  if (programId.startsWith('lang-')) return { grades: languageGrades(programId), section: SECTION.general };
  return { grades: [Number.parseInt(programId, 10)], section: SECTION.general };
}

export function buildTopicIndex(programs: readonly OrderableProgram[], legacy: Record<string, string[]> = {}): TopicIndex {
  const index = new Map<string, TopicPlace>();
  let order = 0;
  for (const program of programs) {
    const place = programPlace(program.id);
    for (const mod of program.modules) {
      for (const topic of mod.topics) index.set(topic.id, { programId: program.id, programTitle: program.title, order: order++, ...place });
    }
  }
  // По-стари уроци без `monTopicIds` се намират по своя id
  for (const [lessonId, topicIds] of Object.entries(legacy)) {
    const place = index.get(topicIds[0]);
    if (place) index.set(`lesson:${lessonId}`, place);
  }
  return index;
}

export interface LessonPlace {
  grades: readonly number[];
  section: number;
  /** Уроците с еднакъв ключ са една поредица: една програма или обобщенията по предмет и клас */
  groupKey: string;
  groupLabel: string;
  order: number;
}

function gradesFromLabel(label: string): number[] {
  const nums = (label.match(/\d+/g) ?? []).map(Number);
  if (nums.length < 2 || !label.includes('–')) return nums.slice(0, 1);
  return Array.from({ length: nums[1] - nums[0] + 1 }, (_, i) => nums[0] + i);
}

const isVocational = (lesson: LessonMeta) =>
  lesson.subject === 'Професионални специалности и Инженерство' || Boolean(lesson.examType?.startsWith('ДИППК'));

const gradeText = (grades: readonly number[]) =>
  grades.length > 1 ? `${grades[0]}.–${grades[grades.length - 1]}. клас` : `${grades[0]}. клас`;

export function placeLesson(lesson: LessonMeta, topics: TopicIndex): LessonPlace {
  let best = topics.get(`lesson:${lesson.id}`);
  for (const id of lesson.monTopicIds ?? []) {
    const place = topics.get(id);
    if (place && (!best || place.order < best.order)) best = place;
  }
  if (best) {
    const isLanguage = best.programId.startsWith('lang-');
    return {
      grades: best.grades,
      section: best.section,
      // „Човекът и природата“ е една програма, но частите ѝ са в три предмета
      groupKey: `${best.programId}|${lesson.subject}`,
      groupLabel: isLanguage ? best.programTitle : `${best.programTitle.replace(/^ПП: /, '')}, ${gradeText(best.grades)}${best.section === SECTION.profile ? ' (профил)' : ''}`,
      order: best.order,
    };
  }
  const grades = gradesFromLabel(lesson.grade);
  const vocational = isVocational(lesson);
  // Уроците по професии са поредица за всяко направление (audience е името му)
  if (vocational && lesson.id.startsWith('voc-') && lesson.audience) {
    return { grades, section: SECTION.vocational, groupKey: `dippk|${lesson.audience}`, groupLabel: lesson.audience, order: Number.MAX_SAFE_INTEGER };
  }
  return {
    grades,
    section: vocational ? SECTION.vocational : SECTION.overview,
    groupKey: `${vocational ? 'dippk' : 'overview'}|${lesson.subject}|${lesson.grade}`,
    groupLabel: vocational ? 'Професионална подготовка' : `Обобщения: ${lesson.subject}, ${gradeText(grades)}`,
    order: Number.MAX_SAFE_INTEGER,
  };
}

const places = new Map<string, LessonPlace>();

/** Подрежда уроците и запомня мястото на всеки — за номера на темата и съседните теми */
export function orderLessons<T extends LessonMeta>(lessons: readonly T[], topics: TopicIndex): T[] {
  const subjectRank = new Map<string, number>(LESSON_SUBJECTS.map((s, i) => [s, i]));
  const items = lessons.map((lesson, i) => {
    const place = placeLesson(lesson, topics);
    places.set(lesson.id, place);
    // Урок за няколко класа стои при най-горния: профилът и обобщенията идват след темите за 11. и 12. клас
    const last = place.section === SECTION.general ? place.grades[0] : place.grades[place.grades.length - 1];
    return { lesson, i, key: [last, subjectRank.get(lesson.subject) ?? 99, place.section, place.order] };
  });
  items.sort((a, b) => {
    for (let k = 0; k < a.key.length; k++) if (a.key[k] !== b.key[k]) return a.key[k] - b.key[k];
    return a.i - b.i;
  });
  return items.map((x) => x.lesson);
}

/** Местата от указателя — сайтът не подрежда уроците отново */
export function registerLessonPlaces(entries: Iterable<[lessonId: string, place: LessonPlace]>): void {
  for (const [id, place] of entries) places.set(id, place);
}

export const lessonPlace = (lessonId: string): LessonPlace | undefined => places.get(lessonId);

/** Урокът се учи в този клас (профилираната подготовка е и за 11., и за 12.) */
export function isLessonForGrade(lesson: LessonMeta, grade: number): boolean {
  return (lessonPlace(lesson.id)?.grades ?? gradesFromLabel(lesson.grade)).includes(grade);
}

export interface LessonNeighbours<T extends LessonMeta = LessonMeta> {
  /** Номер на темата в нейната поредица, от 1 */
  position: number;
  total: number;
  groupLabel: string;
  previous?: T;
  next?: T;
}

/** Съседните теми в същата поредица; null за собствени уроци и докато каталогът още се зарежда */
export function lessonNeighbours<T extends LessonMeta>(lessons: readonly T[], lessonId: string): LessonNeighbours<T> | null {
  const own = lessonPlace(lessonId);
  if (!own) return null;
  const group = lessons.filter((l) => lessonPlace(l.id)?.groupKey === own.groupKey);
  const at = group.findIndex((l) => l.id === lessonId);
  if (at < 0) return null;
  return { position: at + 1, total: group.length, groupLabel: own.groupLabel, previous: group[at - 1], next: group[at + 1] };
}

/** Редува предметите (по един урок от всеки) — само за смесения тренажор, където темата трябва да се сменя */
export function interleaveBySubject<T extends LessonMeta>(lessons: readonly T[]): T[] {
  const buckets = new Map<string, T[]>();
  for (const lesson of lessons) {
    const bucket = buckets.get(lesson.subject);
    if (bucket) bucket.push(lesson);
    else buckets.set(lesson.subject, [lesson]);
  }
  const lists = [...buckets.values()];
  const out: T[] = [];
  for (let round = 0; out.length < lessons.length; round++) {
    for (const list of lists) if (round < list.length) out.push(list[round]);
  }
  return out;
}
