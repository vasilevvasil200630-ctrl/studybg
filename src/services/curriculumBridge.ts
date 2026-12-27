import type { LessonMeta } from '../types';
import type { UnsolvedMysteryItem, HeritageItem } from '../data/generalKnowledgeData';
import type { HistoryTimelineEvent } from '../data/bulgarianHistoryTimeline';

/**
 * Intelligent Curriculum Bridge
 * Seamlessly connects curiosity/general knowledge (mysteries, heritage, timeline)
 * directly to the 100-point МОН Exam Simulator and academic lessons.
 */

// Explicit high-priority overrides for specific culture entities
const MYSTERY_LESSON_MAP: Record<string, string> = {
  // Simeon the Great and Golden Age
  'mystery-simeon-golden-age': 'history-simeon-golden-age',
  
  // April Uprising and Liberation
  'mystery-levski-grave': 'mon10-hist-levski-botev-karavelov',
  'mystery-botev-death': 'mon10-hist-levski-botev-karavelov',
  
  // First Bulgarian Empire
  'mystery-madara-rider': 'history-asparukh-681',
  'mystery-pliska-rosetta': 'history-asparukh-681',
  
  // Second Bulgarian Empire & Medieval Books
  'mystery-kaloyan-death': 'mon10-hist-kaloyan',
  'mystery-tarnovo-lost-library': 'mon10-hist-second-tsardom-culture',
  
  // Folk & Revival
  'mystery-valchan-gold': 'history-april-uprising',

  // New Conspiracy & Esoteric Dossiers -> Connected School Lessons
  'mystery-magura-cosmic-code': 'mon10-hist-prehistory',
  'mystery-belintash-energy-triangle': 'mon10-hist-thracian-heritage',
  'mystery-bogomils-secret-book-grail': 'hist-christianization-boris-cyrillic',
  'mystery-voynich-bulgarian-trace': 'hist-christianization-boris-cyrillic',
  'mystery-black-sea-deluge-ships': 'mon10-geo-natural-regions',
  'mystery-tesla-wardencliffe-files': 'phys-electricity-ohm-joule',
  'mystery-thracian-110hz-resonance': 'mon9-phys-sound',
  'mystery-lozanov-suggestopedia-vanga': 'mon8-phil-personal-development',
  'mystery-krum-greek-fire-mesembria': 'mon10-hist-krum-omurtag',
  'mystery-danov-paneurhythmy-rila-code': 'phil-ethics-law-democracy-economy',
  'conspiracy-bastet-malko-tarnovo': 'mon10-hist-thracian-heritage',
  'conspiracy-devil-throat-harman-kaya': 'geo-bulgaria-climate-waters-dzi',
  'conspiracy-tsar-boris-iii-death': 'mon10-hist-ww2-bulgaria',
  'conspiracy-boyan-magus-venice': 'history-simeon-golden-age',
  'conspiracy-atanasoff-abc-enigma': 'cs-algorithms-oop-databases-8-12',
  'conspiracy-surva-kukeri-pineal-frequency': 'mon10-hist-thracian-heritage',
  'conspiracy-ivan-rila-testament': 'hist-christianization-boris-cyrillic',
  'conspiracy-samuil-blinded-army-secret-vault': 'mon10-hist-samuil',
  'conspiracy-nestinarstvo-quantum-biophysics': 'phys-thermodynamics-ideal-gas-dzi',
  'conspiracy-musala-cosmic-station-stalin': 'phys-quantum-nuclear-astrophysics',
  'conspiracy-orpheus-severed-head-oracle': 'mon10-hist-thracian-heritage',
  'conspiracy-varna-gold-golden-ratio': 'mon10-hist-prehistory',
  'conspiracy-pobiti-kamani-energy-matrix': 'geo-bulgaria-relief-climate-waters',
  'conspiracy-rakovski-secret-diplomacy-ciphers': 'mon10-hist-rakovski',
  'conspiracy-bulgaria-space-superpower-svet-lyulin': 'phys-quantum-nuclear-astrophysics',
  'conspiracy-vmro-secret-gold-archives': 'bel-talev-dimov-romani-dzi',
  'conspiracy-strandzha-sveta-marina-indipasha': 'mon10-hist-thracian-heritage',
  'conspiracy-kardzhali-stone-wedding-mushrooms': 'geo-bulgaria-relief-climate-waters',
};

const HERITAGE_LESSON_MAP: Record<string, string> = {
  'heritage-preslav-school': 'history-simeon-golden-age',
  'heritage-madara-rider': 'history-asparukh-681',
  'heritage-pliska-great-basilica': 'history-asparukh-681',
  'heritage-rila-monastery': 'mon10-hist-golden-age',
  'heritage-cyrillic-alphabet': 'hist-christianization-boris-cyrillic',
  'heritage-nadjakov-photoelectrets': 'phys-quantum-nuclear-astrophysics',
  'heritage-petar-petrov-pulsar': 'mon9-phys-semiconductors',
  'heritage-space-greenhouse-svet': 'bio-dna-replication-protein',
  'heritage-viden-tabakov-apollo11': 'phys-newton-laws-mechanics',
};

const TIMELINE_YEAR_MAP: Record<number, string> = {
  681: 'history-asparukh-681',
  864: 'hist-christianization-boris-cyrillic',
  886: 'hist-christianization-boris-cyrillic',
  893: 'history-simeon-golden-age',
  917: 'history-simeon-golden-age',
  927: 'history-simeon-golden-age',
  1876: 'history-april-uprising',
  1877: 'bel-7-opalchentsite-shipka',
  1885: 'hist-10-unification-independence-1885-1908',
  1908: 'hist-10-unification-independence-1885-1908',
  1912: 'history-balkan-wars-ww1-catastrophes',
  1913: 'history-balkan-wars-ww1-catastrophes',
  1919: 'history-balkan-wars-ww1-catastrophes',
};

/**
 * Finds the corresponding curriculum lesson for an unsolved mystery item.
 */
export function findLessonForMystery(
  mystery: UnsolvedMysteryItem,
  lessons: LessonMeta[]
): LessonMeta | undefined {
  if (!lessons || lessons.length === 0) return undefined;

  // 1. Direct key override
  const directLessonId = MYSTERY_LESSON_MAP[mystery.id];
  if (directLessonId) {
    // Още незареден урок → няма връзка, вместо друг урок по прилика в заглавието
    return lessons.find(l => l.id === directLessonId);
  }

  // 2. Specific title/keyword matching for Simeon and the Golden Age
  const mTitle = mystery.title.toLowerCase();
  const mSub = mystery.subtitle.toLowerCase();
  if (mTitle.includes('симеон') || mTitle.includes('златен век') || mSub.includes('симеон') || mSub.includes('преслав')) {
    const simeonLesson = lessons.find(l => l.id === 'history-simeon-golden-age' || l.title.toLowerCase().includes('симеон'));
    if (simeonLesson) return simeonLesson;
  }

  // 3. April Uprising & Botev & Levski
  if (mTitle.includes('левски') || mTitle.includes('ботев') || mTitle.includes('априлск')) {
    const aprilLesson = lessons.find(l => l.id === 'history-april-uprising' || l.id === 'bel-7-edna-balgarka');
    if (aprilLesson) return aprilLesson;
  }

  // 4. Asparukh & 681
  if (mTitle.includes('аспарух') || mTitle.includes('мадар') || mTitle.includes('плиска') || mTitle.includes('681')) {
    const asparukhLesson = lessons.find(l => l.id === 'history-asparukh-681');
    if (asparukhLesson) return asparukhLesson;
  }

  // Без сигурна връзка не препращаме към случаен урок
  return undefined;
}

/**
 * Finds the corresponding curriculum lesson for a heritage site/achievement.
 */
export function findLessonForHeritageItem(
  item: HeritageItem,
  lessons: LessonMeta[]
): LessonMeta | undefined {
  if (!lessons || lessons.length === 0) return undefined;

  const directLessonId = HERITAGE_LESSON_MAP[item.id];
  if (directLessonId) {
    // Още незареден урок → няма връзка, вместо друг урок по прилика в заглавието
    return lessons.find(l => l.id === directLessonId);
  }

  const titleLower = item.title.toLowerCase();
  if (titleLower.includes('кирилиц') || titleLower.includes('преслав') || titleLower.includes('симеон')) {
    const simeonLesson = lessons.find(l => l.id === 'history-simeon-golden-age');
    if (simeonLesson) return simeonLesson;
  }

  if (titleLower.includes('мадар') || titleLower.includes('плиска') || titleLower.includes('аспарух')) {
    const asparukhLesson = lessons.find(l => l.id === 'history-asparukh-681');
    if (asparukhLesson) return asparukhLesson;
  }

  return undefined;
}

/**
 * Finds the corresponding curriculum lesson for a timeline event.
 */
export function findLessonForTimelineEvent(
  event: HistoryTimelineEvent,
  lessons: LessonMeta[]
): LessonMeta | undefined {
  if (!lessons || lessons.length === 0) return undefined;

  const eventYear = Number(event.year);
  const directLessonId = TIMELINE_YEAR_MAP[eventYear];
  if (directLessonId) {
    // Още незареден урок → няма връзка, вместо друг урок по прилика в заглавието
    return lessons.find(l => l.id === directLessonId);
  }

  const eTitle = event.title.toLowerCase();
  const ruler = event.rulerOrLeader.toLowerCase();

  if (eTitle.includes('симеон') || ruler.includes('симеон') || eTitle.includes('ахелой') || eTitle.includes('преслав')) {
    const simeonLesson = lessons.find(l => l.id === 'history-simeon-golden-age');
    if (simeonLesson) return simeonLesson;
  }

  if (eTitle.includes('аспарух') || ruler.includes('аспарух') || eTitle.includes('онгъл') || eventYear === 681) {
    const asparukhLesson = lessons.find(l => l.id === 'history-asparukh-681');
    if (asparukhLesson) return asparukhLesson;
  }

  if (eTitle.includes('априлск') || eTitle.includes('копривщица') || eventYear === 1876) {
    const aprilLesson = lessons.find(l => l.id === 'history-april-uprising');
    if (aprilLesson) return aprilLesson;
  }

  if (eTitle.includes('шипка') || eventYear === 1877) {
    const shipkaLesson = lessons.find(l => l.id === 'bel-7-opalchentsite-shipka');
    if (shipkaLesson) return shipkaLesson;
  }

  return undefined;
}

/** Всички уроци, към които препраща „Обща култура“ (за проверка, че съществуват) */
export const linkedCultureLessonIds = (): string[] => [
  ...Object.values(MYSTERY_LESSON_MAP),
  ...Object.values(HERITAGE_LESSON_MAP),
  ...Object.values(TIMELINE_YEAR_MAP)
];
