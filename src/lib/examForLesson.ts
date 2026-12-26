import type { LessonData } from '../types';
import { EXAM_BLUEPRINTS } from '../data/examBlueprints';

const BY_SUBJECT: Partial<Record<string, string>> = {
  'Български език и литература': 'bel', 'Математика': 'math', 'Биология и ЗО': 'bio', 'Химия и ООС': 'chem', 'Физика и астрономия': 'phys', 'История и цивилизации': 'hist',
  'География и икономика': 'geo', 'Гражданско образование и философия': 'phil', 'Информатика, ИТ и Програмиране': 'it', 'Икономика, Бизнес и Предприемачество': 'entr', 'Английски език': 'en',
  'Професионални специалности и Инженерство': 'dippk-auto',
};

/** Матурата, която съответства на отворения урок */
export function examIdForLesson(lesson: Pick<LessonData, 'id' | 'title' | 'subject'>): string {
  const exact = EXAM_BLUEPRINTS.find((b) => b.lessons && lesson.id.startsWith(b.lessons));
  if (exact) return exact.id;
  if (lesson.subject.startsWith('Чужди езици')) return /френск/i.test(lesson.title) || /-fr/.test(lesson.id) ? 'fr' : /испанск/i.test(lesson.title) || /-es/.test(lesson.id) ? 'es' : 'de';
  if (lesson.subject === 'Изкуства и музика') return /muzik|music/.test(lesson.id) || /музик/i.test(lesson.title) ? 'music' : 'arts';
  return BY_SUBJECT[lesson.subject] ?? 'bel';
}
