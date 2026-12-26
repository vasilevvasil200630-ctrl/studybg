import type { PartAnswer, QuestionPart, Stimulus } from '../examPaperScoring';
import type { DraftQuestion } from './build';
import { LETTERS } from './build';
import type { Rng } from './rng';

/** Разпределя total точки по тежести на стъпки от 0,5 — всяка част получава поне 0,5 */
export function splitPoints(weights: readonly number[], total: number): number[] {
  const units = Math.round(total * 2);
  if (weights.length > units) throw new Error(`${weights.length} подточки за ${total} т.`);
  const sum = weights.reduce((a, b) => a + b, 0);
  const free = units - weights.length;
  const exact = weights.map((w) => (w / sum) * free);
  const out = exact.map((x) => 1 + Math.floor(x));
  const order = exact.map((x, i) => ({ i, rest: x - Math.floor(x) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (let left = units - out.reduce((a, b) => a + b, 0), k = 0; left > 0; left--, k++) out[order[k % order.length].i] += 1;
  return out.map((u) => u / 2);
}

export interface PartDraft { prompt: string; answer: PartAnswer; weight?: number }
/** Задача, чиито точки се определят от мястото ѝ във варианта */
export interface TaskDraft { prompt: string; parts: PartDraft[]; explanation: string; stimulus?: Stimulus[] }
export type TaskTemplate = (rng: Rng) => TaskDraft;

export function toMulti(task: TaskDraft, points: number): DraftQuestion {
  const parts = task.parts.slice(0, Math.floor(points * 2));
  const share = splitPoints(parts.map((p) => p.weight ?? 1), points);
  return {
    kind: 'multi', points, prompt: task.prompt, explanation: task.explanation, stimulus: task.stimulus,
    parts: parts.map((p, i): QuestionPart => ({ id: `p${i + 1}`, label: `${LETTERS[i] ?? i + 1})`, prompt: p.prompt, points: share[i], answer: p.answer })),
  };
}

/** Число в българския запис: 1234.5 → „1234,5“ */
export const bg = (x: number, digits = 4): string => String(Number(x.toFixed(digits))).replace('.', ',');

export const num = (prompt: string, value: number, unit?: string, weight?: number): PartDraft => ({ prompt, weight, answer: { type: 'number', acceptedAnswers: [bg(value)], unit } });
export const self = (prompt: string, modelAnswer: string, weight?: number): PartDraft => ({ prompt, weight, answer: { type: 'self', modelAnswer } });
export const pickOne = (rng: Rng, prompt: string, right: string, wrong: readonly string[], weight?: number): PartDraft => {
  const options = rng.shuffle([right, ...wrong]);
  return { prompt, weight, answer: { type: 'pick', single: true, options, correctIndices: [options.indexOf(right)] } };
};
export const tf = (prompt: string, correct: boolean, weight?: number): PartDraft => ({ prompt, weight, answer: { type: 'truefalse', correct } });
