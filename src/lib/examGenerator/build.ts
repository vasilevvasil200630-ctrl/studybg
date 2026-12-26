import type { ChoiceQuestion, ExamPaper, PaperQuestion, PaperSection } from '../examPaperScoring';
import type { Rng } from './rng';

type Distribute<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** Задача без номер и id — те се слагат накрая, според мястото ѝ във варианта */
export type DraftQuestion = Distribute<PaperQuestion, 'id' | 'number'>;
export type DraftSection = Omit<PaperSection, 'questions'> & { questions: DraftQuestion[] };

export const LETTERS = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'З', 'И', 'Й', 'К', 'Л', 'М', 'Н'];

export function choice(
  rng: Rng,
  prompt: string,
  right: string,
  wrong: readonly string[],
  explanation: string,
  points = 1,
): Omit<ChoiceQuestion, 'id' | 'number'> {
  const options = rng.shuffle([right, ...wrong]);
  return { kind: 'choice', points, prompt, options, correctIndex: options.indexOf(right), explanation };
}

/** Номерира задачите 1..n и им дава id от вида „<id на варианта>-q7“ */
export function assemble(paper: Omit<ExamPaper, 'sections'>, sections: DraftSection[]): ExamPaper {
  let n = 0;
  return {
    ...paper,
    sections: sections.map((s) => ({
      ...s,
      questions: s.questions.map((q) => {
        n += 1;
        return { ...q, id: `${paper.id}-q${n}`, number: n } as PaperQuestion;
      }),
    })),
  };
}

/** Маха id и номера на съществуваща задача, за да влезе в нов вариант */
export function toDraft(q: PaperQuestion): DraftQuestion {
  const { id: _id, number: _number, ...rest } = q;
  return rest as DraftQuestion;
}
