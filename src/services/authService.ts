import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from './supabaseConfig';
import {
  studyProgressService,
  computeDailyStreakStats,
  computeUserXpAndLevel,
  evaluateUserAchievements,
  dropUntouchedSeed,
  getTodayDateKey,
  LOCAL_DATA_MUTATED_EVENT,
  type UserStudyProgress,
  type TargetExamTrack
} from './studyProgressService';
import { errorBankService, type SavedErrorItem } from './errorBankService';
import { examHistoryService, type ExamAttemptRecord } from './examHistoryService';
import { mailingService } from './mailingService';
import {
  readLeitnerStore,
  saveLeitnerStore,
  mergeLeitnerCardStores
} from '../lib/leitnerFlashcards';
import {
  parentPortalService,
  mergeParentPortalState
} from './parentPortalService';
import {
  COOKIE_STORAGE_KEY,
  clearAnalyticsCookies
} from '../lib/consent';
import {
  CACHED_PROFILE_KEY,
  LAST_SYNC_AT_KEY,
  LOCAL_OWNER_KEY,
  claimLocalData,
  hideLocalData,
  isOtherStudentsStash
} from '../lib/localDataOwner';

export interface GoogleUserProfile {
  id: string;
  email: string | null;
  fullName: string;
  avatarUrl: string | null;
  isAnonymous: boolean;
  provider: 'google' | 'anonymous' | 'other';
}

export type CloudSyncLiveStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface CloudProfileSyncResult {
  success: boolean;
  profileSynced: boolean;
  masteredLessonsCount: number;
  masteredAuthorsCount: number;
  errorBankCount: number;
  examDownloadedCount: number;
  examUploadedCount: number;
  syncedAt: string;
  error?: string;
}

export const AUTH_SYNC_EVENT = 'studybg:auth-or-progress-updated';

type AuthProfileListener = (profile: GoogleUserProfile | null) => void;
const listeners = new Set<AuthProfileListener>();
let authSubscriptionInitialized = false;
let autoSyncListenerAttached = false;
let autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
let currentSyncStatus: CloudSyncLiveStatus = 'idle';

function notifyListeners(profile: GoogleUserProfile | null): void {
  for (const listener of listeners) {
    try {
      listener(profile);
    } catch {
      // ignore listener errors
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(AUTH_SYNC_EVENT, {
        detail: { profile, syncStatus: currentSyncStatus }
      })
    );
  }
}

export function getCloudSyncLiveStatus(): CloudSyncLiveStatus {
  return currentSyncStatus;
}

export function getCachedGoogleProfile(): GoogleUserProfile | null {
  try {
    const raw = localStorage.getItem(CACHED_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleUserProfile>;
    if (!parsed || typeof parsed.id !== 'string' || !parsed.id.trim()) return null;
    return {
      id: parsed.id,
      email: typeof parsed.email === 'string' ? parsed.email : null,
      fullName:
        typeof parsed.fullName === 'string' && parsed.fullName.trim()
          ? parsed.fullName
          : 'Ученик в StudyBG',
      avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : null,
      isAnonymous: Boolean(parsed.isAnonymous),
      provider:
        parsed.provider === 'google' || parsed.provider === 'anonymous'
          ? parsed.provider
          : 'other'
    };
  } catch {
    return null;
  }
}

function setCachedGoogleProfile(profile: GoogleUserProfile | null): void {
  try {
    if (!profile || profile.isAnonymous) {
      localStorage.removeItem(CACHED_PROFILE_KEY);
      return;
    }
    localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export function getLastCloudSyncTimestamp(): string | null {
  try {
    return localStorage.getItem(LAST_SYNC_AT_KEY);
  } catch {
    return null;
  }
}

function setLastCloudSyncTimestamp(iso: string): void {
  try {
    localStorage.setItem(LAST_SYNC_AT_KEY, iso);
  } catch {
    // ignore storage errors
  }
}

/**
 * Проверява дали в URL адреса има върната грешка от OAuth редирект (?error_description=... или #error_description=...).
 */
export function hasOAuthCallbackErrorInUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const search = window.location.search || '';
  const hash = window.location.hash || '';
  return (
    search.includes('error_description=') ||
    search.includes('error_code=') ||
    hash.includes('error_description=') ||
    hash.includes('error_code=')
  );
}

/**
 * Извлича и изчиства от адресната лента евентуална OAuth грешка при връщане от Google / Supabase.
 */
export function consumeOAuthUrlError(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const hashRaw = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash;
    const hashParams = new URLSearchParams(hashRaw);

    const rawDesc =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');

    if (!rawDesc) return null;

    const cleanPath = window.location.pathname || '/';
    window.history.replaceState(null, '', cleanPath);
    return formatGoogleAuthError(rawDesc.replace(/\+/g, ' '));
  } catch {
    return null;
  }
}

function cleanOAuthSuccessParamsFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const search = window.location.search || '';
    const hash = window.location.hash || '';
    if (
      search.includes('code=') ||
      hash.includes('access_token=') ||
      hash.includes('refresh_token=')
    ) {
      window.history.replaceState(null, '', window.location.pathname || '/');
    }
  } catch {
    // ignore
  }
}

function ensureAutoSyncWindowListener(): void {
  if (autoSyncListenerAttached || typeof window === 'undefined') return;
  autoSyncListenerAttached = true;

  // Друг ученик е влязъл в съседен раздел: този още държи стари данни в паметта
  window.addEventListener('storage', (e) => {
    if (e.key === LOCAL_OWNER_KEY && e.oldValue && e.oldValue !== e.newValue) window.location.reload();
  });

  window.addEventListener(LOCAL_DATA_MUTATED_EVENT, () => {
    const cached = getCachedGoogleProfile();
    if (!cached || cached.isAnonymous) return;

    if (autoSyncTimer) {
      clearTimeout(autoSyncTimer);
    }
    autoSyncTimer = setTimeout(() => {
      autoSyncTimer = null;
      void authService.syncUserProfileAndProgressWithCloud();
    }, 1200);
  });
}

function purgeSupabaseSessionTokens(): void {
  const cleanStorage = (storage: Storage | undefined) => {
    if (!storage) return;
    try {
      for (let i = storage.length - 1; i >= 0; i--) {
        const k = storage.key(i);
        if (k && k.startsWith('sb-')) {
          storage.removeItem(k);
        }
      }
    } catch {
      // ignore storage errors
    }
  };
  cleanStorage(typeof localStorage !== 'undefined' ? localStorage : undefined);
  cleanStorage(typeof sessionStorage !== 'undefined' ? sessionStorage : undefined);
}

/**
 * Проверява дали има активен Supabase токен в localStorage или OAuth редирект параметри в URL-а,
 * за да не зареждаме 214 kB @supabase/supabase-js при първо отваряне от анонимен посетител.
 */
export function hasPotentialAuthSession(): boolean {
  if (!isSupabaseConfigured()) return false;
  try {
    if (getCachedGoogleProfile()) return true;
    if (typeof window !== 'undefined') {
      const search = window.location.search || '';
      const hash = window.location.hash || '';
      if (
        search.includes('code=') ||
        search.includes('error_description=') ||
        hash.includes('access_token=') ||
        hash.includes('refresh_token=')
      ) {
        return true;
      }
    }
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        key &&
        key.startsWith('sb-') &&
        (key.endsWith('-auth-token') || key.endsWith('-code-verifier'))
      ) {
        return true;
      }
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Извлича профил от обект User на Supabase (вкл. Google метаданни: full_name, name, avatar_url, picture).
 */
export function mapSupabaseUserToProfile(user: User | null | undefined): GoogleUserProfile | null {
  if (!user || !user.id) return null;

  const isAnonymous = Boolean(user.is_anonymous);
  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
  const userMeta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const providersList = Array.isArray(appMeta.providers) ? appMeta.providers : [];
  const identitiesList = Array.isArray(user.identities) ? user.identities : [];

  const hasGoogleIdentity =
    appMeta.provider === 'google' ||
    providersList.includes('google') ||
    identitiesList.some((identity) => identity?.provider === 'google');

  const email =
    typeof user.email === 'string' && user.email.trim()
      ? user.email.trim()
      : typeof userMeta.email === 'string' && userMeta.email.trim()
      ? userMeta.email.trim()
      : null;

  const fullName =
    typeof userMeta.full_name === 'string' && userMeta.full_name.trim()
      ? userMeta.full_name.trim()
      : typeof userMeta.name === 'string' && userMeta.name.trim()
      ? userMeta.name.trim()
      : email
      ? email.split('@')[0]
      : isAnonymous
      ? 'Анонимен ученик'
      : 'Ученик в StudyBG';

  const avatarUrl =
    typeof userMeta.avatar_url === 'string' && userMeta.avatar_url.trim()
      ? userMeta.avatar_url.trim()
      : typeof userMeta.picture === 'string' && userMeta.picture.trim()
      ? userMeta.picture.trim()
      : null;

  const provider: GoogleUserProfile['provider'] =
    hasGoogleIdentity && !isAnonymous ? 'google' : isAnonymous ? 'anonymous' : 'other';

  return {
    id: user.id,
    email,
    fullName,
    avatarUrl,
    isAnonymous,
    provider
  };
}

const VALID_TRACKS: ReadonlySet<TargetExamTrack> = new Set([
  'dzi_bel',
  'dzi_history',
  'nvo_10',
  'dzi_stem'
]);
const VALID_GOALS: ReadonlySet<30 | 45 | 60 | 90> = new Set([30, 45, 60, 90]);
const VALID_GRADES: ReadonlySet<5.0 | 5.5 | 6.0> = new Set([5.0, 5.5, 6.0]);

function uniqueStrings(a: unknown, b: unknown): string[] {
  const out = new Set<string>();
  if (Array.isArray(a)) {
    for (const item of a) {
      if (typeof item === 'string' && item.trim()) out.add(item.trim());
    }
  }
  if (Array.isArray(b)) {
    for (const item of b) {
      if (typeof item === 'string' && item.trim()) out.add(item.trim());
    }
  }
  return Array.from(out);
}

/**
 * Слива локалния и облачния учебен прогрес без загуба на усвоени теми, автори, решени задачи или дневен Streak.
 */
export function mergeStudyProgress(
  local: UserStudyProgress,
  cloud: Partial<UserStudyProgress> | null | undefined
): UserStudyProgress {
  if (!cloud || typeof cloud !== 'object') {
    return local;
  }
  cloud = dropUntouchedSeed(cloud);

  const targetExam =
    typeof cloud.targetExam === 'string' && VALID_TRACKS.has(cloud.targetExam as TargetExamTrack)
      ? (cloud.targetExam as TargetExamTrack)
      : local.targetExam;

  const dailyGoalMinutes =
    typeof cloud.dailyGoalMinutes === 'number' &&
    VALID_GOALS.has(cloud.dailyGoalMinutes as 30 | 45 | 60 | 90)
      ? (cloud.dailyGoalMinutes as 30 | 45 | 60 | 90)
      : local.dailyGoalMinutes;

  const targetGrade =
    typeof cloud.targetGrade === 'number' && VALID_GRADES.has(cloud.targetGrade as 5.0 | 5.5 | 6.0)
      ? (cloud.targetGrade as 5.0 | 5.5 | 6.0)
      : local.targetGrade;

  const mergedActiveDays = uniqueStrings(local.activeDaysHistory, cloud.activeDaysHistory);
  const streakStats = computeDailyStreakStats(mergedActiveDays);

  const merged: UserStudyProgress = {
    targetExam: local.targetExam || targetExam,
    dailyGoalMinutes: local.dailyGoalMinutes || dailyGoalMinutes,
    targetGrade: local.targetGrade || targetGrade,
    masteredLessonIds: uniqueStrings(local.masteredLessonIds, cloud.masteredLessonIds),
    masteredAuthorIds: uniqueStrings(local.masteredAuthorIds, cloud.masteredAuthorIds),
    // Отметките от облака важат само ако са от същата седмица
    completedWeeklyDays:
      cloud.weeklyDaysWeek === local.weeklyDaysWeek
        ? uniqueStrings(local.completedWeeklyDays, cloud.completedWeeklyDays)
        : local.completedWeeklyDays,
    weeklyDaysWeek: local.weeklyDaysWeek,
    bestWeeklyDays: Math.max(
      Number(local.bestWeeklyDays) || 0,
      Number(cloud.bestWeeklyDays) || 0,
      Array.isArray(cloud.completedWeeklyDays) ? cloud.completedWeeklyDays.length : 0
    ),
    grammarQuestionsSolved: Math.max(
      Number(local.grammarQuestionsSolved) || 0,
      Number(cloud.grammarQuestionsSolved) || 0
    ),
    grammarBestStreak: Math.max(
      Number(local.grammarBestStreak) || 0,
      Number(cloud.grammarBestStreak) || 0
    ),
    activeDaysHistory: streakStats.activeDaysHistory,
    currentDailyStreak: streakStats.currentDailyStreak,
    longestDailyStreak: Math.max(
      streakStats.longestDailyStreak,
      Number(local.longestDailyStreak) || 1,
      Number(cloud.longestDailyStreak) || 1
    ),
    bonusXp: Math.max(Number(local.bonusXp) || 0, Number(cloud.bonusXp) || 0)
  };

  if (local.leitnerCards || cloud.leitnerCards) {
    merged.leitnerCards = mergeLeitnerCardStores(local.leitnerCards ?? {}, cloud.leitnerCards);
  }
  if (local.parentPortal || cloud.parentPortal) {
    merged.parentPortal = mergeParentPortalState(
      local.parentPortal ?? parentPortalService.getState(),
      cloud.parentPortal
    );
  }

  return merged;
}

/**
 * Слива локалната и облачната Банка с грешки по id (ако грешка е маркирана като решена на едно от устройствата, остава решена).
 */
export function mergeErrorBankItems(
  local: SavedErrorItem[],
  cloud: SavedErrorItem[] | null | undefined
): SavedErrorItem[] {
  if (!Array.isArray(cloud) || cloud.length === 0) {
    return local;
  }

  const byId = new Map<string, SavedErrorItem>();
  for (const item of cloud) {
    if (item && typeof item.id === 'string' && item.id.trim()) {
      byId.set(item.id, item);
    }
  }

  for (const localItem of local) {
    if (!localItem || typeof localItem.id !== 'string' || !localItem.id.trim()) continue;
    const existingCloud = byId.get(localItem.id);
    if (!existingCloud) {
      byId.set(localItem.id, localItem);
    } else {
      byId.set(localItem.id, {
        ...existingCloud,
        ...localItem,
        resolved: Boolean(localItem.resolved || existingCloud.resolved)
      });
    }
  }

  return Array.from(byId.values()).slice(0, 200);
}

/**
 * Слива локалните и облачните опити от 100-точковия Изпитен симулатор по id.
 */
export function mergeExamHistoryRecords(
  local: ExamAttemptRecord[],
  cloud: ExamAttemptRecord[] | null | undefined
): ExamAttemptRecord[] {
  if (!Array.isArray(cloud) || cloud.length === 0) {
    return local;
  }

  const byId = new Map<string, ExamAttemptRecord>();
  for (const item of cloud) {
    if (item && typeof item.id === 'string' && item.id.trim()) {
      byId.set(item.id, item);
    }
  }
  for (const localItem of local) {
    if (localItem && typeof localItem.id === 'string' && localItem.id.trim()) {
      byId.set(localItem.id, localItem);
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 200);
}

/** Съобщение за ученика. Техническата причина отива само в конзолата — адресът може да е подправен. */
export function formatGoogleAuthError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  console.info('Google sign-in error:', rawMessage);
  if (lower.includes('access_denied') || lower.includes('denied')) {
    return 'Входът с Google беше отказан. Можеш да опиташ отново, когато пожелаеш.';
  }
  if (
    lower.includes('provider is not enabled') ||
    lower.includes('unsupported provider') ||
    lower.includes('redirect') ||
    lower.includes('invalid_client') ||
    lower.includes('unauthorized_client')
  ) {
    return SIGN_IN_UNAVAILABLE;
  }
  return 'Входът с Google не успя. Опитай отново след малко — прогресът ти е запазен на това устройство.';
}

const SIGN_IN_UNAVAILABLE =
  'Входът с Google временно не работи. Можеш да учиш и без профил — прогресът ти се пази на това устройство.';

/** Проверява сървъра, преди да напуснем сайта — иначе ученикът попада на празна страница на браузъра. */
async function isGoogleSignInAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_ANON_KEY },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return false;
    const settings = (await res.json()) as { external?: { google?: boolean } };
    return settings.external?.google === true;
  } catch {
    return false;
  }
}

export interface AccountDeletionResult {
  ok: boolean;
  /** none = нямало е облачен профил; data = само данните; account = и записът за вход */
  cloud: 'none' | 'data' | 'account';
  error?: string;
}

/** Казва точно какво е изтрито — без обещания за неща, които не са станали. */
export function describeAccountDeletion(res: AccountDeletionResult): string {
  if (!res.ok) {
    return `Нищо не беше изтрито: ${res.error ?? 'няма връзка с облака'} Опитай отново по-късно.`;
  }
  if (res.cloud === 'account') return 'Акаунтът ти и данните ти в облака и на това устройство бяха изтрити (чл. 17 от GDPR).';
  if (res.cloud === 'data') {
    return 'Прогресът ти в облака и данните на това устройство бяха изтрити. Записът за вход (име и имейл) още не е — пиши ни, за да го премахнем.';
  }
  return 'Данните ти на това устройство бяха изтрити.';
}

export const authService = {
  /**
   * Връща текущия потребителски профил от активната сесия (или null).
   */
  async getCurrentUserProfile(): Promise<GoogleUserProfile | null> {
    if (!isSupabaseConfigured()) return null;
    try {
      const { getExistingSupabaseSession } = await import('./supabaseClient');
      const session = await getExistingSupabaseSession();
      const profile = mapSupabaseUserToProfile(session?.user);
      setCachedGoogleProfile(profile);
      return profile;
    } catch {
      return getCachedGoogleProfile();
    }
  },

  /**
   * Стартира OAuth 2.0 вход с Google акаунт.
   * При завръщане на потребителя syncUserProfileAndProgressWithCloud() автоматично слива
   * целия му досегашен локален прогрес, Банка с грешки и решени матури към Google профила.
   */
  async signInWithGoogle(redirectPath?: string): Promise<{
    ok: boolean;
    mode?: 'oauth';
    url?: string | null;
    error?: string;
  }> {
    if (!isSupabaseConfigured()) {
      return {
        ok: false,
        error: SIGN_IN_UNAVAILABLE
      };
    }

    if (!(await isGoogleSignInAvailable())) {
      return { ok: false, error: SIGN_IN_UNAVAILABLE };
    }

    try {
      const { supabase } = await import('./supabaseClient');
      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}${redirectPath ?? window.location.pathname}`
          : undefined;

      const oauthRes = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          // Без access_type=offline: не ни трябва дълготраен ключ към Google профила
          queryParams: {
            prompt: 'select_account'
          }
        }
      });

      if (oauthRes.error) {
        return {
          ok: false,
          error: formatGoogleAuthError(oauthRes.error.message)
        };
      }

      return {
        ok: true,
        mode: 'oauth',
        url: oauthRes.data?.url ?? null
      };
    } catch (err: unknown) {
      return {
        ok: false,
        error: formatGoogleAuthError(err instanceof Error ? err.message : String(err))
      };
    }
  },

  /**
   * Изход от Google профила. По подразбиране учебните данни остават на устройството;
   * с `hideData` (общ компютър) се прибират и се връщат при следващ вход със същия профил.
   */
  async signOut(options?: { hideData?: boolean }): Promise<{ ok: boolean; error?: string }> {
    const leavingId = getCachedGoogleProfile()?.id;
    if (options?.hideData && leavingId) {
      try {
        if (autoSyncTimer) clearTimeout(autoSyncTimer);
        autoSyncTimer = null;
        hideLocalData(leavingId, localStorage);
      } catch {
        return { ok: false, error: 'Данните не можаха да се скрият от това устройство, затова не излязохме от профила.' };
      }
    }
    setCachedGoogleProfile(null);
    try {
      localStorage.removeItem(LAST_SYNC_AT_KEY);
    } catch {
      // ignore
    }
    currentSyncStatus = 'idle';
    if (!isSupabaseConfigured()) {
      purgeSupabaseSessionTokens();
      notifyListeners(null);
      return { ok: true };
    }

    try {
      const { supabase } = await import('./supabaseClient');
      const { error } = await supabase.auth.signOut();
      purgeSupabaseSessionTokens();
      notifyListeners(null);
      if (error) {
        return { ok: false, error: error.message };
      }
      return { ok: true };
    } catch (err: unknown) {
      purgeSupabaseSessionTokens();
      notifyListeners(null);
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  },

  /**
   * Двупосочна синхронизация на:
   * 1) Учебен прогрес (План за 6.00 — усвоени теми, автори, седмичен график, граматика, Дневен Streak и XP)
   * 2) Интерактивна банка с грешки
   * 3) История от 100-точковия Изпитен симулатор (както в user_profiles.exam_history, така и в exam_attempts)
   */
  async syncUserProfileAndProgressWithCloud(): Promise<CloudProfileSyncResult> {
    const nowIso = new Date().toISOString();
    const localProgress = studyProgressService.getProgress();
    const localErrors = errorBankService.getAllErrors();
    const localExams = examHistoryService.getAllAttempts();
    const localLeitner = readLeitnerStore();
    const localParentPortal = parentPortalService.getState();

    if (!isSupabaseConfigured()) {
      return {
        success: false,
        profileSynced: false,
        masteredLessonsCount: localProgress.masteredLessonIds.length,
        masteredAuthorsCount: localProgress.masteredAuthorIds.length,
        errorBankCount: localErrors.length,
        examDownloadedCount: 0,
        examUploadedCount: 0,
        syncedAt: nowIso,
        error: 'Облачната синхронизация не е конфигурирана.'
      };
    }

    try {
      currentSyncStatus = 'syncing';
      notifyListeners(getCachedGoogleProfile());

      const { supabase, getExistingSupabaseSession } = await import('./supabaseClient');
      const session = await getExistingSupabaseSession();
      const profile = mapSupabaseUserToProfile(session?.user);

      if (!session || !profile || profile.isAnonymous) {
        currentSyncStatus = 'idle';
        notifyListeners(null);
        return {
          success: false,
          profileSynced: false,
          masteredLessonsCount: localProgress.masteredLessonIds.length,
          masteredAuthorsCount: localProgress.masteredAuthorIds.length,
          errorBankCount: localErrors.length,
          examDownloadedCount: 0,
          examUploadedCount: 0,
          syncedAt: nowIso,
          error: 'Няма активна потребителска сесия. Влезте с Google акаунт.'
        };
      }

      setCachedGoogleProfile(profile);

      // Данните в браузъра може да са на друг ученик — тогава първо ги сменяме, без да качваме нищо
      let switched = false;
      try {
        switched = claimLocalData(profile.id, localStorage);
      } catch {
        throw new Error('На това устройство има данни на друг ученик и няма място да ги отделим. Нищо не е качено.');
      }
      if (switched) {
        window.location.reload();
        return {
          success: true,
          profileSynced: false,
          masteredLessonsCount: 0,
          masteredAuthorsCount: 0,
          errorBankCount: 0,
          examDownloadedCount: 0,
          examUploadedCount: 0,
          syncedAt: nowIso
        };
      }

      let mergedProgress = localProgress;
      let mergedErrors = localErrors;
      let mergedExams = localExams;
      let mergedLeitner = localLeitner;
      let mergedParentPortal = localParentPortal;
      let profileSynced = false;
      let profileSyncWarning: string | undefined;

      const { data: cloudRow, error: selectError } = await supabase
        .from('user_profiles')
        .select('study_progress, error_bank, exam_history, updated_at')
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (!selectError && cloudRow) {
        const cloudProgressObj = cloudRow.study_progress as Partial<UserStudyProgress> | null;
        mergedProgress = mergeStudyProgress(localProgress, cloudProgressObj);
        mergedLeitner = mergeLeitnerCardStores(localLeitner, cloudProgressObj?.leitnerCards);
        mergedParentPortal = mergeParentPortalState(
          localParentPortal,
          cloudProgressObj?.parentPortal
        );
        mergedErrors = mergeErrorBankItems(
          localErrors,
          cloudRow.error_bank as SavedErrorItem[] | null
        );
        mergedExams = mergeExamHistoryRecords(
          localExams,
          cloudRow.exam_history as ExamAttemptRecord[] | null
        );
        studyProgressService.saveProgress(
          {
            ...mergedProgress,
            leitnerCards: mergedLeitner,
            parentPortal: mergedParentPortal
          },
          { silentCloudTrigger: true }
        );
        saveLeitnerStore(mergedLeitner, { silentCloudTrigger: true });
        parentPortalService.saveState(mergedParentPortal, { silentCloudTrigger: true });
        errorBankService.saveErrors(mergedErrors, { silentCloudTrigger: true });
        if (mergedExams.length !== localExams.length) {
          examHistoryService.saveAttempts(mergedExams, { silentCloudTrigger: true });
        }
      } else if (selectError && selectError.code !== '42P01') {
        profileSyncWarning = selectError.message;
      }

      const { error: upsertError } = await supabase.from('user_profiles').upsert(
        {
          user_id: session.user.id,
          email: profile.email,
          full_name: profile.fullName,
          avatar_url: profile.avatarUrl,
          auth_provider: profile.provider,
          study_progress: {
            ...mergedProgress,
            leitnerCards: mergedLeitner,
            parentPortal: mergedParentPortal
          },
          error_bank: mergedErrors.slice(0, 200),
          exam_history: mergedExams.slice(0, 200),
          updated_at: nowIso
        },
        { onConflict: 'user_id' }
      );

      if (!upsertError) {
        profileSynced = true;
      } else if (upsertError.code !== '42P01') {
        profileSyncWarning = upsertError.message;
      }

      const examSync = await examHistoryService.syncWithCloud();
      setLastCloudSyncTimestamp(nowIso);
      currentSyncStatus = profileSyncWarning ? 'error' : 'synced';
      notifyListeners(profile);

      return {
        success: true,
        profileSynced,
        masteredLessonsCount: mergedProgress.masteredLessonIds.length,
        masteredAuthorsCount: mergedProgress.masteredAuthorIds.length,
        errorBankCount: mergedErrors.length,
        examDownloadedCount:
          examSync.downloaded + Math.max(0, mergedExams.length - localExams.length),
        examUploadedCount: examSync.uploaded,
        syncedAt: nowIso,
        error: profileSyncWarning ?? examSync.error
      };
    } catch (err: unknown) {
      currentSyncStatus = 'error';
      notifyListeners(getCachedGoogleProfile());
      return {
        success: false,
        profileSynced: false,
        masteredLessonsCount: localProgress.masteredLessonIds.length,
        masteredAuthorsCount: localProgress.masteredAuthorIds.length,
        errorBankCount: localErrors.length,
        examDownloadedCount: 0,
        examUploadedCount: 0,
        syncedAt: nowIso,
        error: err instanceof Error ? err.message : String(err)
      };
    }
  },

  /**
   * Абонира компонент за промени в Google профила и активира автоматичния слушател за облачна синхронизация.
   */
  subscribeToAuthChanges(
    listener: AuthProfileListener,
    options?: { forceInit?: boolean }
  ): () => void {
    listeners.add(listener);
    ensureAutoSyncWindowListener();

    if (options?.forceInit || hasPotentialAuthSession()) {
      void this.ensureAuthListenerInitialized();
    }

    return () => {
      listeners.delete(listener);
    };
  },

  async ensureAuthListenerInitialized(): Promise<GoogleUserProfile | null> {
    if (!isSupabaseConfigured()) return null;
    ensureAutoSyncWindowListener();

    try {
      const { supabase, getExistingSupabaseSession } = await import('./supabaseClient');

      if (!authSubscriptionInitialized) {
        authSubscriptionInitialized = true;
        supabase.auth.onAuthStateChange((event, session) => {
          const profile = mapSupabaseUserToProfile(session?.user);
          setCachedGoogleProfile(profile);
          notifyListeners(profile);

          if (
            (event === 'SIGNED_IN' || event === 'USER_UPDATED') &&
            profile &&
            !profile.isAnonymous
          ) {
            cleanOAuthSuccessParamsFromUrl();
            void this.syncUserProfileAndProgressWithCloud();
          }
        });
      }

      const session = await getExistingSupabaseSession();
      const profile = mapSupabaseUserToProfile(session?.user);
      setCachedGoogleProfile(profile);
      notifyListeners(profile);

      if (profile && !profile.isAnonymous) {
        cleanOAuthSuccessParamsFromUrl();
        if (!getLastCloudSyncTimestamp()) {
          void this.syncUserProfileAndProgressWithCloud();
        }
      }

      return profile;
    } catch {
      return getCachedGoogleProfile();
    }
  },

  /**
   * Чл. 15 и Чл. 20 от GDPR (Регламент (ЕС) 2016/679) — Право на достъп и преносимост на данните.
   * Генерира и сваля пълен машинночетим JSON архив с профила, прогреса, XP нивата, значките,
   * банката с грешки и историята на изпитните симулации.
   */
  exportCompleteUserDataJson(): { ok: boolean; filename?: string; error?: string } {
    try {
      const profile = getCachedGoogleProfile();
      const progress = studyProgressService.getProgress();
      const allErrors = errorBankService.getAllErrors();
      const examAttempts = examHistoryService.getAllAttempts();
      const examAnalytics = examHistoryService.getAnalytics();
      const extraStats = {
        examAttemptsCount: examAnalytics.totalAttempts,
        highestExamScore: examAnalytics.highestScore,
        resolvedErrorsCount: allErrors.filter((e) => e.resolved).length
      };
      const xpAndLevel = computeUserXpAndLevel(progress, extraStats);
      const achievements = evaluateUserAchievements(progress, extraStats);

      const safeReadJson = (key: string): unknown => {
        try {
          const raw = localStorage.getItem(key);
          return raw ? JSON.parse(raw) : null;
        } catch {
          return null;
        }
      };

      const personalLessonNotes: Record<string, string> = {};
      const essayDrafts: Record<string, string> = {};
      const essayChecklists: Record<string, unknown> = {};
      const notebookAudits: Record<string, unknown> = {};

      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          if (k.startsWith('studybg_lesson_notes_v1_')) {
            personalLessonNotes[k.replace('studybg_lesson_notes_v1_', '')] =
              localStorage.getItem(k) ?? '';
          } else if (k.startsWith('studybg_essay_draft_')) {
            essayDrafts[k.replace('studybg_essay_draft_', '')] =
              localStorage.getItem(k) ?? '';
          } else if (k.startsWith('studybg_essay_checklist_')) {
            essayChecklists[k.replace('studybg_essay_checklist_', '')] = safeReadJson(k);
          } else if (k.startsWith('studybg_notebook_audit_')) {
            notebookAudits[k.replace('studybg_notebook_audit_', '')] = safeReadJson(k);
          }
        }
      } catch {
        // ignore storage iteration errors
      }

      const oralExamHistory = safeReadJson('studybg_oral_exam_history_v1') ?? [];

      const payload = {
        platform: 'StudyBG — Национална дигитална академия (8.–12. клас)',
        exportedAt: new Date().toISOString(),
        euCompliance: {
          regulation: 'Регламент (ЕС) 2016/679 (GDPR) — Чл. 15 (Право на достъп) и Чл. 20 (Право на преносимост на данните)',
          bulgarianLaw: 'Закон за защита на личните данни (ЗЗЛД — чл. 25в)',
          securityStandard: 'OAuth 2.0 (PKCE) + TLS 1.3 + PostgreSQL Row-Level Security (RLS: user_id = auth.uid())'
        },
        accountProfile: profile
          ? {
              userId: profile.id,
              email: profile.email,
              fullName: profile.fullName,
              provider: profile.provider,
              lastCloudSyncAt: getLastCloudSyncTimestamp()
            }
          : {
              mode: 'anonymous_local_only',
              lastCloudSyncAt: null
            },
        cookieConsent: safeReadJson(COOKIE_STORAGE_KEY),
        studentProfile: safeReadJson('studybg_student_profile_v1'),
        gamification: {
          level: xpAndLevel.level,
          title: xpAndLevel.title,
          totalXp: xpAndLevel.totalXp,
          currentDailyStreak: progress.currentDailyStreak ?? 1,
          longestDailyStreak: progress.longestDailyStreak ?? 1,
          unlockedAchievements: achievements.filter((a) => a.unlocked).map((a) => ({
            id: a.id,
            title: a.title,
            xpReward: a.xpReward
          }))
        },
        studyProgress: progress,
        topicMastery: safeReadJson('studybg_topic_mastery_v1'),
        diagnosticResults: safeReadJson('studybg_diagnostic_v1'),
        topicLessonProgress: safeReadJson('studybg_topic_lesson_v1'),
        seenTopicQuestions: safeReadJson('studybg_topic_seen_v1'),
        leitnerFlashcards: readLeitnerStore(),
        parentPortal: parentPortalService.getState(),
        errorBank: allErrors,
        examHistory: examAttempts,
        examMistakes: safeReadJson('studybg_exam_mistakes_v1'),
        oralExamHistory,
        oralGradebook: safeReadJson('studybg_oral_gradebook'),
        engagementStats: safeReadJson('studybg_engagement_stats_v1'),
        feedbackHistory: safeReadJson('studybg_feedback_history_v1'),
        newsletterSubscription: safeReadJson('studybg_newsletter_subscribers'),
        bookmarks: {
          heritage: safeReadJson('studybg_bookmarked_heritage'),
          mysteries: safeReadJson('studybg_bookmarked_mysteries'),
          wonders: safeReadJson('studybg_bookmarked_wonders')
        },
        personalLessonNotes,
        essayDrafts,
        essayChecklists,
        notebookAudits
      };

      const filename = `studybg-gdpr-account-export-${getTodayDateKey()}.json`;
      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        const blob = new Blob([JSON.stringify(payload, null, 2)], {
          type: 'application/json;charset=utf-8'
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }

      return { ok: true, filename };
    } catch (err: unknown) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Грешка при експортиране на данните.'
      };
    }
  },

  /**
   * Чл. 17 от GDPR (Регламент (ЕС) 2016/679) — Право на изтриване („Право да бъдеш забравен“).
   * Първо изтрива акаунта в облака (delete_own_account); ако това не стане, не пипа нищо локално и
   * връща грешка, за да може ученикът да опита пак. После отписва имейла от бюлетина (ако има такъв), изчиства всички локални данни и прекратява Google OAuth сесията.
   */
  async deleteCloudAccountDataAndSignOut(): Promise<AccountDeletionResult> {
    let cloud: AccountDeletionResult['cloud'] = 'none';
    const cached = getCachedGoogleProfile();
    let userId: string | null = cached?.id ?? null;
    let email: string | null = cached?.email ?? null;

    if (isSupabaseConfigured()) {
      try {
        const { supabase, getExistingSupabaseSession } = await import('./supabaseClient');
        const session = await getExistingSupabaseSession();
        if (!session && cached) {
          return { ok: false, cloud, error: 'сесията ти е изтекла или няма връзка с облака. Влез отново с Google.' };
        }
        if (session) {
          userId = session.user.id;
          email = session.user.email ?? email;
          const { error: accountErr } = await supabase.rpc('delete_own_account');
          if (!accountErr) {
            cloud = 'account';
          } else {
            const results = await Promise.all([
              supabase.from('user_profiles').delete().eq('user_id', userId),
              supabase.from('exam_attempts').delete().eq('user_id', userId)
            ]);
            // Липсваща таблица = там няма какво да се трие
            const failed = results.find((r) => r.error && r.error.code !== '42P01' && r.error.code !== 'PGRST205');
            if (!failed) {
              cloud = 'data';
            } else if (!session.user.is_anonymous) {
              console.info('Account deletion failed:', failed.error?.message);
              return { ok: false, cloud, error: 'облакът не отговори.' };
            }
          }
          await supabase.auth.signOut({ scope: 'local' });
        }
      } catch (err: unknown) {
        console.info('Account deletion failed:', err);
        if (cached) return { ok: false, cloud, error: 'облакът не отговори.' };
      }
    }

    try {
      const subInfo = mailingService.isSubscribed();
      const emails = new Set([subInfo.subscribed ? subInfo.subscription?.email : null, email]);
      for (const e of emails) if (e) await mailingService.unsubscribe(e);
    } catch {
      // ignore newsletter cleanup errors
    }

    // Изчистваме аналитичните бисквитки (_ga, _clck и др.)
    clearAnalyticsCookies();

    // Пълно изтриване на всички локални и сесийни записи на StudyBG и Supabase OAuth/PKCE (Чл. 17 GDPR)
    const wipeStorageByPrefix = (storage: Storage | undefined) => {
      if (!storage) return;
      try {
        for (let i = storage.length - 1; i >= 0; i--) {
          const k = storage.key(i);
          if (k && (k.startsWith('studybg_') || k.startsWith('sb-')) && !isOtherStudentsStash(k, userId)) {
            storage.removeItem(k);
          }
        }
      } catch {
        // ignore storage errors
      }
    };

    try {
      wipeStorageByPrefix(typeof localStorage !== 'undefined' ? localStorage : undefined);
      wipeStorageByPrefix(typeof sessionStorage !== 'undefined' ? sessionStorage : undefined);
    } catch {
      // ignore storage errors
    }

    currentSyncStatus = 'idle';
    notifyListeners(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(LOCAL_DATA_MUTATED_EVENT));
    }

    return {
      ok: true,
      cloud
    };
  }
};
