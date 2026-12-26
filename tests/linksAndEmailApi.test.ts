import { afterEach, describe, expect, it, vi } from 'vitest';
import { linkedCultureLessonIds } from '../src/services/curriculumBridge';
import { AUTHOR_LINKED_LESSON_MAP } from '../src/services/infiniteLabGenerators';
import { SCHOOL_SPECIALTIES_SECTIONS, GRADE_8_TO_12_COMPLETE_SUBJECT_MATRIX } from '../src/data/schoolsSpecialtiesDatabase';
import { CURRICULUM_LESSONS, loadFullCurriculumLessons } from '../src/data/curriculumDatabase';
import { buildWeeklyDigestHtml, mailingService } from '../src/services/mailingService';
// @ts-expect-error — сървърната функция е обикновен JS без типове
import handler, { hasForeignContent, isOwnOrigin } from '../api/send-email.js';

const HOST = 'studybg.vercel.app';

describe('препратките отварят съществуващи уроци', () => {
  it('литература, обща култура, училища и предмети по класове', async () => {
    const ids = new Set((await loadFullCurriculumLessons()).map((l) => l.id));
    const linked = [
      ...linkedCultureLessonIds(),
      ...Object.values(AUTHOR_LINKED_LESSON_MAP),
      ...SCHOOL_SPECIALTIES_SECTIONS.flatMap((s) => [...s.linkedLessonIds, ...s.specialties.map((x) => x.linkedLessonId)]),
      ...GRADE_8_TO_12_COMPLETE_SUBJECT_MATRIX.flatMap((g) => g.subjects.map((x) => x.linkedLessonId))
    ];
    expect(linked.filter((id) => !ids.has(id))).toEqual([]);
  });
});

describe('/api/send-email не е отворен за чужди писма', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('приема само заявки от самия сайт', () => {
    expect(isOwnOrigin(`https://${HOST}`, HOST)).toBe(true);
    expect(isOwnOrigin('https://evil.example', HOST)).toBe(false);
    expect(isOwnOrigin(undefined, HOST)).toBe(false);
  });

  it('собствените ни писма минават', () => {
    const lesson = CURRICULUM_LESSONS[0];
    const lessonHtml = mailingService.generateLessonEmailHtml({ lesson, toEmail: 'a@example.com' } as never);
    const digest = buildWeeklyDigestHtml({
      studentName: 'Ученик', weekNumber: 1, activeDays: 2, testsCompleted: 1, avgScorePercent: 80, streakDays: 2,
      weakAreasResolved: [], weakAreasToFocus: ['Правопис'], adviceForParent: 'Продължавайте.'
    } as never);
    for (const html of [lessonHtml, digest, mailingService.generateWelcomeNewsletterHtml('a@example.com', '12. клас')]) {
      expect(html.length).toBeGreaterThan(200);
      expect(hasForeignContent(html, HOST)).toBe(false);
    }
  });

  it('чужди връзки, картинки и формуляри се отказват', () => {
    for (const html of [
      '<a href="https://evil.example/login">Вход</a>',
      `<a href="https://${HOST}.evil.example">Вход</a>`,
      `<a href='https://${HOST}@evil.example'>Вход</a>`,
      '<a href="javascript:alert(1)">x</a>',
      '<img src="http://evil.example/p.gif">',
      '<form><input name="p"></form>'
    ]) {
      expect(hasForeignContent(html, HOST)).toBe(true);
    }
  });

  it('заявка извън сайта получава 403 и нищо не се изпраща', async () => {
    vi.stubEnv('RESEND_API_KEY', 'test');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const res = { code: 0, setHeader() {}, status(c: number) { this.code = c; return this; }, json() {}, end() {} };
    await handler({ method: 'POST', headers: { host: HOST }, body: { to: 'a@example.com', subject: 's', text: 't' } }, res);
    expect(res.code).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
