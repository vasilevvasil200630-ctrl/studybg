import type { ExamPaper } from '../examPaperScoring';
import { DIPPK_LEVELS } from '../../data/examBlueprints';
import { DIPPK_DIRECTIONS } from '../../data/profileExam/dippkTasks';
import { DIPPK_SCALE } from '../monGradeScale';
import { assemble, choice, toDraft, type DraftQuestion } from './build';
import { toMulti } from './points';
import { openTask, rescale } from './profile';
import { createRng } from './rng';

/**
 * Изпит по теория на професията по модела на МОН: един писмен тест до 4 астрономически часа, 100 точки,
 * задачи по равнища Знание (2 т.), Разбиране (4 т.), Приложение (6 т.) и Анализ (8 т.).
 */
export function generateDippk(id: string, seed: number, papers: readonly ExamPaper[]): ExamPaper {
  const d = DIPPK_DIRECTIONS.find((x) => x.id === id);
  if (!d) throw new Error(`Няма направление ${id}`);
  const rng = createRng(seed);
  const source = papers.filter((p) => p.id.startsWith(`practice-dippk-${id}-`));
  const all = source.flatMap((p) => p.sections.flatMap((s) => s.questions)).map(toDraft);
  const [know, understand, apply, analyse] = DIPPK_LEVELS;

  const tests = rng.shuffle(all.filter((q): q is DraftQuestion & { kind: 'choice' } => q.kind === 'choice'));
  const knowledge = tests.splice(0, know.tasks).map((q) => choice(rng, q.prompt, q.options[q.correctIndex], q.options.filter((_, i) => i !== q.correctIndex), q.explanation, know.points));
  const short = rng.shuffle(all.filter((q) => q.kind === 'short')).slice(0, rng.int(2, 4)).map((q) => ({ ...q, points: understand.points }));
  const reasoned = tests.slice(0, understand.tasks - short.length).map((q) => toMulti({
    prompt: `${q.prompt}\nИзберете верния отговор и го обосновете.`, stimulus: q.stimulus, explanation: q.explanation,
    parts: [{ prompt: 'Верният отговор е:', answer: { type: 'pick', single: true, options: q.options, correctIndices: [q.correctIndex] } }, { prompt: 'Обосновка в 1–2 изречения:', answer: { type: 'self', modelAnswer: q.explanation } }],
  }, understand.points));
  const application = rng.shuffle([toMulti(d.application(rng), apply.points), ...rng.shuffle(all.filter((q) => q.kind === 'multi')).slice(0, apply.tasks - 1).map((q) => rescale(q, apply.points)!)]);
  const analysis = rng.sample([...d.analysis.map((t) => openTask(t, analyse.points)), ...all.filter((q) => q.kind === 'open').map((q) => rescale(q, analyse.points)!)], analyse.tasks);

  const formulaSheet = source[0]?.formulaSheet;
  return assemble({
    id: `gen-dippk-${id}-${seed}`, title: `ДИППК, теория — ${d.name}, тренировъчен вариант № ${seed}`,
    exam: 'ДИППК', subject: d.name, kind: 'practice', durationMinutes: 240, maxPoints: 100, gradeScale: DIPPK_SCALE, formulaSheet,
    note: 'Структурата следва модела на МОН за писмен тест: 24 задачи по четири равнища, до 4 астрономически часа, праг 50 точки. Задачите са на StudyBG. Точната матрица за твоята професия е в националната изпитна програма.',
  }, [
    { id: 'know', title: `Знание — ${know.tasks} задачи по ${know.points} т.`, instructions: 'Изберете един верен отговор.', questions: knowledge },
    { id: 'understand', title: `Разбиране — ${understand.tasks} задачи по ${understand.points} т.`, instructions: 'Отговорете кратко и обосновете избора си.', questions: rng.shuffle([...short, ...reasoned]) },
    { id: 'apply', title: `Приложение — ${apply.tasks} задачи по ${apply.points} т.`, instructions: 'Покажете пресмятанията. Закръгляйте до два знака, ако не е посочено друго.', questions: application },
    { id: 'analyse', title: `Анализ — ${analyse.tasks} задачи по ${analyse.points} т.`, instructions: 'Опишете причините, решението и проверката. След предаването се оценете по критериите.', questions: analysis },
  ]);
}
