#!/usr/bin/env node
// Кои теми от програмите на МОН още нямат урок.
//   node scripts/missing-lessons.mjs                 — обобщение по програми
//   node scripts/missing-lessons.mjs 5-math          — списък на липсващите теми в програма (или пакет: grade-5, pp-lang…)
//   node scripts/missing-lessons.mjs voc             — уроци по професии (поне 8 за всяко направление на ДИППК)
//   node scripts/missing-lessons.mjs --thin          — по-старите уроци с под 5 въпроса или под 4 карти
//   node scripts/missing-lessons.mjs --strict 5-math — изход 1, ако нещо липсва или урок е твърде кратък
import { createServer } from 'vite';

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const target = args.find((a) => !a.startsWith('--'));

const server = await createServer({ configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false } });
let exitCode = 0;
try {
  const { loadFullCurriculumLessons } = await server.ssrLoadModule('/src/data/curriculumDatabase.ts');
  const { MON_PROGRAMS } = await server.ssrLoadModule('/src/data/monCurriculum/catalog.generated.ts');
  const { PLANNED_PROGRAMS, PLANNED_BATCHES, LEGACY_LESSON_TOPICS } = await server.ssrLoadModule('/src/data/monCurriculum/plannedPrograms.ts');
  const { practiceTopics } = await server.ssrLoadModule('/src/data/monCurriculum/index.ts');
  const lessons = await loadFullCurriculumLessons();
  const covered = new Set([...lessons.flatMap((l) => l.monTopicIds ?? []), ...Object.values(LEGACY_LESSON_TOPICS).flat()]);

  if (args.includes('--thin')) {
    const thin = lessons.filter((l) => l.quiz.length < 5 || l.flashcards.length < 4);
    for (const l of thin) console.log(`${l.id} — ${l.title}: ${l.quiz.length} въпроса, ${l.flashcards.length} карти`);
    console.log(`\nКратки уроци: ${thin.length}`);
    await server.close();
    process.exit(0);
  }

  const { DIPPK_DIRECTIONS } = await server.ssrLoadModule('/src/data/profileExam/dippkTasks.ts');
  if (!target || target === 'voc' || target.startsWith('voc-')) {
    let short = 0;
    for (const d of DIPPK_DIRECTIONS.filter((x) => !target || target === 'voc' || target === `voc-${x.id}`)) {
      const own = lessons.filter((l) => l.id.startsWith(`voc-${d.id}-`));
      if (own.length < 8) short++;
      console.log(`voc-${d.id} — ${d.name}: ${own.length} урока (нужни са поне 8)`);
    }
    if (target) {
      await server.close();
      process.exit(strict && short ? 1 : 0);
    }
    console.log('');
  }

  const programs = [
    ...PLANNED_PROGRAMS.map((p) => ({ id: p.id, batch: p.batch, title: `${p.title}, ${p.grade}`, url: p.url, topics: p.modules.flatMap((m) => m.topics.map((t) => ({ ...t, module: m.title, subject: m.subject }))) })),
    ...MON_PROGRAMS.filter((p) => p.testable).map((p) => ({ id: p.id, batch: 'catalog', title: p.title, url: p.url, topics: practiceTopics(p) })),
  ].filter((p) => !target || p.id === target || p.batch === target);
  if (!programs.length) throw new Error(`Няма програма или пакет „${target}“. Пакети: ${Object.keys(PLANNED_BATCHES).join(', ')}`);

  let missing = 0;
  let total = 0;
  for (const p of programs) {
    const open = p.topics.filter((t) => !covered.has(t.id));
    missing += open.length;
    total += p.topics.length;
    if (!target && !open.length) continue;
    console.log(`${p.id} — ${p.title}: ${p.topics.length - open.length}/${p.topics.length}`);
    if (!target) continue;
    console.log(`  ${p.url}`);
    for (const t of open) console.log(`  ✗ ${t.id} — ${t.title}${t.subject ? `  [${t.subject}]` : ''}`);
  }
  console.log(`\nТеми: ${total}, с урок: ${total - missing}, липсват: ${missing}`);

  if (strict) {
    const ids = new Set(programs.flatMap((p) => p.topics.map((t) => t.id)));
    const thin = lessons.filter((l) => l.monTopicIds?.some((id) => ids.has(id)) && (l.quiz.length < 6 || l.flashcards.length < 6 || l.summary.keyPoints.length < 4));
    for (const l of thin) console.log(`  ! ${l.id}: ${l.quiz.length} въпроса, ${l.flashcards.length} карти, ${l.summary.keyPoints.length} тези (нужни са поне 6, 6 и 4)`);
    if (missing || thin.length) exitCode = 1;
  }
} catch (err) {
  console.error('✗ missing-lessons —', err instanceof Error ? err.message : err);
  exitCode = 1;
} finally {
  await server.close();
}
process.exit(exitCode);
