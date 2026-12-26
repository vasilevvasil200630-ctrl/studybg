#!/usr/bin/env node
// Записва пълния списък на темите без урок в docs/MISSING_LESSONS.md: node scripts/write-missing-list.mjs
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false } });
try {
  const { loadFullCurriculumLessons } = await server.ssrLoadModule('/src/data/curriculumDatabase.ts');
  const { PLANNED_PROGRAMS, PLANNED_BATCHES, LEGACY_LESSON_TOPICS } = await server.ssrLoadModule('/src/data/monCurriculum/plannedPrograms.ts');
  const { DIPPK_DIRECTIONS } = await server.ssrLoadModule('/src/data/profileExam/dippkTasks.ts');
  const lessons = await loadFullCurriculumLessons();
  const covered = new Set([...lessons.flatMap((l) => l.monTopicIds ?? []), ...Object.values(LEGACY_LESSON_TOPICS).flat()]);
  const out = [];
  let total = 0;
  for (const batch of ['pp-lang', 'lang-french', 'lang-spanish', 'lang-russian', 'lang-italian', 'grade-7', 'grade-5', 'grade-6']) {
    out.push(`## ${PLANNED_BATCHES[batch]} (\`${batch}\`)`, '');
    for (const p of PLANNED_PROGRAMS.filter((x) => x.batch === batch)) {
      const modules = p.modules.map((m) => ({ ...m, topics: m.topics.filter((t) => !covered.has(t.id)) })).filter((m) => m.topics.length);
      const n = modules.reduce((sum, m) => sum + m.topics.length, 0);
      if (!n) continue;
      total += n;
      out.push(`### ${p.title}, ${p.grade} — \`${p.id}\`, ${n} теми`, '', `Програма: ${p.url}`, '');
      for (const m of modules) {
        out.push(`**${m.title}** · subject: \`${m.subject}\``, '', ...m.topics.map((t) => `- \`${t.id}\` ${t.title}`), '');
      }
    }
  }
  const voc = DIPPK_DIRECTIONS.map((d) => ({ d, n: lessons.filter((l) => l.id.startsWith(`voc-${d.id}-`)).length })).filter((x) => x.n < 8);
  if (voc.length) out.push('## Професии за ДИППК (`voc`)', '', 'За всяко направление са нужни поне 8 урока; темите се вземат от националната изпитна програма на професията.', '', ...voc.map(({ d, n }) => `- \`voc-${d.id}\` ${d.name} (има ${n})`), '');
  writeFileSync('docs/MISSING_LESSONS.md', [`# Теми без урок: ${total}`, '', 'Файлът се пише от `node scripts/write-missing-list.mjs`. Не го редактирай на ръка.', '', ...out].join('\n'));
  console.log(`docs/MISSING_LESSONS.md: ${total} теми, ${voc.length} професионални направления`);
} finally {
  await server.close();
}
process.exit(0);
