import type { ExamPaper } from '../examPaperScoring';
import { EXAM_BLUEPRINTS } from '../../data/examBlueprints';
import { DE } from '../../data/languageExam/de';
import { EN } from '../../data/languageExam/en';
import { ES } from '../../data/languageExam/es';
import { FR } from '../../data/languageExam/fr';
import { RU } from '../../data/languageExam/ru';
import type { ChoiceStory, LanguagePack, TrueFalseStory } from '../../data/languageExam/types';
import { DZI_SCALE } from '../monGradeScale';
import { assemble, choice, toDraft, type DraftQuestion, type DraftSection } from './build';
import { GENERATED_NOTE } from './profile';
import { createRng, type Rng } from './rng';

export const LANGUAGE_PACKS: Record<string, LanguagePack> = { en: EN, de: DE, fr: FR, es: ES, ru: RU };

interface ReadingText { title: string; text: string; questions: (DraftQuestion & { kind: 'choice' })[] }

/** Текстовете с по пет въпроса от досегашните варианти на StudyBG */
export function readingTexts(id: string, papers: readonly ExamPaper[]): ReadingText[] {
  return papers.filter((p) => p.id.startsWith(`practice-dzi-${id}-b2-`)).flatMap((p) => p.sections).flatMap((s) => {
    const q = s.questions.filter((x) => x.kind === 'choice').map((x) => toDraft(x) as DraftQuestion & { kind: 'choice' });
    const starts = q.flatMap((x, i) => { const t = x.stimulus?.find((y) => y.kind === 'text'); return t && t.kind === 'text' ? [{ i, title: t.title ?? '', text: t.body ?? t.text ?? '' }] : []; });
    if (starts.length === 0 && s.sourceText && q.length >= 5) starts.push({ i: 0, title: s.sourceText.title, text: s.sourceText.text });
    return starts.map(({ i, title, text }) => ({ title: title.replace(/^\s*\p{L}+\s+[AB12АБ]\s*[:.–—-]\s*/u, '').trim(), text, questions: q.slice(i, i + 5).map(({ stimulus: _s, ...x }) => x as DraftQuestion & { kind: 'choice' }) }));
  }).filter((t) => t.questions.length === 5);
}

const trueFalse = (rng: Rng, s: TrueFalseStory, pack: LanguagePack): DraftQuestion[] => {
  const keep = new Set(rng.sample(s.items.map((_, i) => i), 5));
  return s.items.filter((_, i) => keep.has(i)).map(([prompt, correct]) => ({
    kind: 'choice', points: 1, prompt, options: [pack.trueLabel, pack.falseLabel], correctIndex: correct ? 0 : 1, explanation: `${correct ? pack.trueLabel : pack.falseLabel}. Виж текста „${s.title}“.`,
  }));
};
const multiple = (rng: Rng, s: ChoiceStory): DraftQuestion[] => s.items.map(([q, right, ...wrong]) => choice(rng, q, right, wrong, `Верният отговор е „${right}“. Виж текста „${s.title}“.`));

export function generateLanguageDzi(id: string, seed: number, papers: readonly ExamPaper[]): ExamPaper {
  const b = EXAM_BLUEPRINTS.find((x) => x.id === id)!;
  const pack = LANGUAGE_PACKS[id];
  const rng = createRng(seed);
  const L = pack.labels;

  const [hear1, hear2, readA] = rng.shuffle(pack.trueFalse);
  const heard = rng.sample(pack.choice, 3);
  const audio = (s: { title: string; text: string }, n: number, questions: DraftQuestion[], instructions: string): DraftSection => ({
    id: `listening-${n}`, part: 0, title: `${L.listening} ${n}`, instructions,
    questions: questions.map((q, i) => (i === 0 ? { ...q, stimulus: [{ kind: 'audio', title: `${L.listening} ${n}`, lang: pack.voice, text: s.text, plays: 2 }] } : q)),
  });
  const listening = [
    ...[hear1, hear2].map((s, i) => audio(s, i + 1, trueFalse(rng, s, pack), L.trueFalse)),
    ...heard.map((s, i) => audio(s, i + 3, multiple(rng, s), L.choice)),
  ];

  const texts = readingTexts(id, papers);
  const readB = rng.pick(texts);
  const readC = rng.pick(pack.open);
  const otherTitles = [...texts, ...pack.open, ...pack.choice, ...pack.trueFalse].map((t) => t.title).filter((t) => t !== readB.title);
  const own = 'Текст на StudyBG, написан за упражнението.';
  const reading: DraftSection[] = [
    { id: 'reading-1', part: 1, title: `${L.reading} 1`, instructions: L.trueFalse, sourceText: { title: readA.title, text: readA.text, attribution: own }, questions: trueFalse(rng, readA, pack) },
    { id: 'reading-2', part: 1, title: `${L.reading} 2`, instructions: L.choice, sourceText: { title: `${L.reading} 2`, text: readB.text, attribution: own }, questions: [
      ...readB.questions.map((q) => choice(rng, q.prompt.replace(/\s*\([^)]*(?:1|3)\s*(?:points?|Punkte?)[^)]*\)/i, ''), q.options[q.correctIndex], q.options.filter((_, i) => i !== q.correctIndex), q.explanation)),
      choice(rng, pack.bestTitle, readB.title, rng.sample([...new Set(otherTitles)], 3), `„${readB.title}“`),
    ] },
    { id: 'reading-3', part: 1, title: `${L.reading} 3`, instructions: L.open, sourceText: { title: readC.title, text: readC.text, attribution: own }, questions: readC.items.map(([prompt, modelAnswer]) => ({
      kind: 'open', points: 2, prompt, modelAnswer, criteria: [{ label: 'Вярно и пълно съдържание', points: 1 }, { label: 'Свои думи и правилен език', points: 1 }],
    })) },
  ];

  const ready = papers.filter((p) => p.id.startsWith(`practice-dzi-${id}-b2-`)).map((p) => p.sections.flatMap((s) => s.questions).filter((q) => q.kind === 'open'));
  // Досегашните задачи носят в условието стари точки и обем — оставаме при официалните
  const clean = (s: string) => s.split('\n').filter((line) => !/^\s*(?:Task|Aufgabe|Teil|Tâche|Exercice|Tarea|Задание|Schreibaufgabe|Schreiben|Writing)\b.*$/i.test(line) || line.length > 140).join('\n').trim();
  const pickPrompt = (list: string[], index: number, marks: RegExp) => {
    const old = ready.flatMap((q) => (q[index] ? [clean(q[index].prompt)] : [])).filter((s) => s.length > 60 && !marks.test(s));
    return rng.pick([...list, ...old]);
  };
  const numbers = /\d+\s*[–-]\s*\d+|\(\s*\d+\s*(?:points|Punkte|points|puntos|баллов)/i;
  const writing: DraftSection = {
    id: 'writing', part: 1, title: L.writing, instructions: 'Изпълнете и двете задачи.', questions: [
      { kind: 'open', points: 20, prompt: `${L.letter}\n\n${pickPrompt(pack.letters, 0, numbers)}`, criteria: [{ label: 'Съдържание, логика и регистър', points: 5 }, { label: 'Структура, обем и формат на писмото', points: 3 }, { label: 'Лексика', points: 5 }, { label: 'Граматика', points: 5 }, { label: 'Правопис', points: 2 }], modelAnswer: 'Проверете: официално обръщение и край; целта е ясна още в първото изречение; всяка от точките в условието е развита с по 1–2 изречения; учтива форма; 120–130 думи.' },
      { kind: 'open', points: 30, prompt: `${L.essay}\n\n${pickPrompt(pack.essays, 1, numbers)}`, criteria: [{ label: 'Съдържание, позиция и логика', points: 8 }, { label: 'Структура и обем', points: 2 }, { label: 'Лексика', points: 9 }, { label: 'Граматика', points: 9 }, { label: 'Правопис', points: 2 }], modelAnswer: 'Проверете: увод с проблема и позицията ви; два аргумента в отделни абзаци с примери; кратък отговор на възможно възражение; заключение без нови идеи; свързващи думи; 200–220 думи.' },
    ],
  };

  return assemble({
    id: `gen-${id}-${seed}`, title: `ДЗИ — ${b.subject}, ниво B2, тренировъчен вариант № ${seed}`,
    exam: 'ДЗИ', subject: b.subject, kind: 'practice', durationMinutes: 240, maxPoints: 100, gradeScale: DZI_SCALE, note: `${GENERATED_NOTE} ${b.note ?? ''}`.trim(),
    timedParts: b.parts.map((p, i) => ({ label: `Част ${i + 1}`, minutes: p.minutes })),
  }, [...listening, ...reading, writing]);
}
