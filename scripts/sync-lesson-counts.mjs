#!/usr/bin/env node
// Обновява броя на уроците и въпросите навсякъде, където е изписан (мета описания, правни текстове, тест),
// и указателя, от който сайтът знае кои уроци има и в кой файл е всеки (src/data/lessonIndex).
// Пуска се след добавяне на уроци: node scripts/sync-lesson-counts.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { INDEX_FILE, SEARCH_FILE, buildLessonIndex } from './lib/lessonIndex.mjs';

const DB = 'src/data/curriculumDatabase.ts';
const LEGAL = 'src/components/LegalPoliciesModal.tsx';
const FILES = [DB, LEGAL, 'index.html', 'public/manifest.webmanifest', 'src/components/SiteSections.tsx', 'tests/routing.test.ts'];

const server = await createServer({ configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false } });
let built;
try {
  built = await buildLessonIndex((url) => server.ssrLoadModule(url));
} finally {
  await server.close();
}
const { lessons } = built;
writeFileSync(INDEX_FILE, built.index);
writeFileSync(SEARCH_FILE, built.search);
const next = { lessons: String(lessons.length), questions: String(lessons.reduce((sum, l) => sum + l.quiz.length, 0)) };
const old = {
  lessons: readFileSync(DB, 'utf8').match(/TOTAL_CURRICULUM_LESSONS_COUNT = (\d+)/)[1],
  questions: readFileSync(LEGAL, 'utf8').match(/(\d+) тестови въпроса/)[1],
};

for (const file of FILES) {
  const before = readFileSync(file, 'utf8');
  const after = before
    .replace(new RegExp(`(?<!\\d)${old.lessons}(?!\\d)`, 'g'), next.lessons)
    .replace(new RegExp(`(?<!\\d)${old.questions}(?!\\d)`, 'g'), next.questions);
  if (after !== before) {
    writeFileSync(file, after);
    console.log(`обновен ${file}`);
  }
}
console.log(`Уроци: ${old.lessons} → ${next.lessons}, въпроси: ${old.questions} → ${next.questions}`);
process.exit(0);
