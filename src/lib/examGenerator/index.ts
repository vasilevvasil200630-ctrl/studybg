import { DIPPK_DIRECTIONS } from '../../data/profileExam/dippkTasks';
import { loadFullCurriculumLessons } from '../../data/curriculumDatabase';
import { EXAM_PAPERS } from '../../data/examPapers';
import type { ExamPaper } from '../examPaperScoring';
import { generateDziBel } from './bel';
import { generateDippk } from './dippk';
import { LANGUAGE_PACKS, generateLanguageDzi } from './language';
import { generateProfileDzi, type GeneratorBank } from './profile';

const DIPPK = 'dippk-';
let bank: Promise<GeneratorBank> | null = null;
const loadBank = (): Promise<GeneratorBank> => {
  bank ??= loadFullCurriculumLessons().then((lessons) => ({ lessons, papers: EXAM_PAPERS })).catch((e: unknown) => { bank = null; throw e; });
  return bank;
};

/** Вариант № seed за изпит: „bel“, „math“, „bio“ …, „en“ … или „dippk-software“ … */
export async function generateExam(examId: string, seed: number): Promise<ExamPaper> {
  if (examId === 'bel') return generateDziBel(seed);
  if (examId.startsWith(DIPPK)) return generateDippk(examId.slice(DIPPK.length), seed, EXAM_PAPERS);
  if (examId in LANGUAGE_PACKS) return generateLanguageDzi(examId, seed, EXAM_PAPERS);
  if (examId === 'math') return generateProfileDzi(examId, seed, { lessons: [], papers: EXAM_PAPERS });
  return generateProfileDzi(examId, seed, await loadBank());
}

export const DIPPK_EXAMS = DIPPK_DIRECTIONS.map((d) => ({ id: `${DIPPK}${d.id}`, name: d.name }));

const GENERATED_QUESTION = /^gen-(.+)-(\d+)-q\d+$/;

/** Вариантите, от които са дадените задачи — за „Реши отново“ в Банката с грешки */
export async function generatedPapersFor(questionIds: readonly string[]): Promise<ExamPaper[]> {
  const wanted = new Map<string, [string, number]>();
  for (const id of questionIds) {
    const m = GENERATED_QUESTION.exec(id);
    if (m) wanted.set(`${m[1]}-${m[2]}`, [m[1], Number(m[2])]);
  }
  const papers = await Promise.all([...wanted.values()].map(([exam, seed]) => generateExam(exam, seed).catch(() => null)));
  return papers.filter((p): p is ExamPaper => p !== null);
}
